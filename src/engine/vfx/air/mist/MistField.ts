import * as THREE from "three";
import { TextureParts } from "@/engine/gfx/TextureParts";
import { Coords } from "@/game/Coords";
import { type GroundModel, Surface } from "../../core/GroundModel";
import { PIXEL_IN_WORLD } from "../../core/SpriteBatch";
import type { ViewWindow } from "../../core/ViewWindow";
import { average } from "../../weather/tileFilters";
import { type AirField, AirKind, type Flow } from "../AirField";
const TILE = Coords.LEPTONS_PER_TILE;
/** Cells along a tile, world units along a cell, and cells along a block that wakes and sleeps as one. */
const PER_TILE = 2;
const CELL = TILE / PER_TILE;
const BLOCK = 8;
const STEP_SECONDS = 1 / 15;
/** Blocks at work at the same time. More only happens in a great battle, and there nobody looks at the fog. */
const MOST_BLOCKS = 170;
/** A block without news goes to sleep when nothing in it differs from still air by more than this. */
const STILL = 0.02;
/** World units above the ground at which the air is asked, share of its speed that the whole depth of the fog takes on, and the most of it. */
const ASKED = 110;
const CARRIED = 0.6;
const MOST_SPEED = 820;
/** A flow of this speed is a full step of the picture. */
export const FLOW_RANGE = 640;
/** Depth of the fog that clean air from above has to replace. */
const DEPTH = 330;
/** Share per second of the difference to its neighbours that a cell loses, more where it has heaped up: it runs apart by its own weight. */
const SPREADING = 0.32;
const SLUMPING = 1.4;
/** Fullest picture of a cell, 1 = still air. */
export const FULLEST = 2;
/** Walls from this height on hold it up. */
const WALL = 170;
/** Tiles over which the floor of the fog is evened out, so that it stands level in hollows, and what water adds to it in world units. */
const LEVELLING = 3;
const OVER_WATER = 90;
/** Seconds a blast needs to push the fog aside, how far its rim reaches, and how much heaps up there. */
const BLAST_SECONDS = 0.4;
const RIM = 0.4;
const HEAPED = 0.55;
const MOST_HOLES = 24;
/** World units around the view in which anything happens. */
const MARGIN = 900;
interface Hole {
    x: number;
    z: number;
    radius: number;
    age: number;
}
/**
 * How much fog stands at every place of the map, 1 = as much as in still air. What blows there carries it away: below a rotor clean air
 * comes down and the fog runs out into a rim, an explosion tears a hole, whatever drives through it leaves a lane. Nothing gets lost on the
 * way, it only heaps up elsewhere, and it closes again slowly from the edges. Only those blocks of the map are worked out where something
 * happens, some times per second; in still air it costs nothing.
 */
export class MistField {
    /** Red: amount, 1 = `FULLEST`. Green, blue: speed along x and z, 0.5 = none and `FLOW_RANGE` more or less at the ends. Alpha: the floor. */
    readonly texture: THREE.DataTexture;
    /** World units of height for a value of 1 in the last channel. */
    readonly highest: number;
    private readonly width: number;
    private readonly height: number;
    private readonly columns: number;
    private readonly parts: TextureParts;
    private readonly data: Uint8Array;
    private readonly amount: Float32Array;
    private readonly next: Float32Array;
    private readonly flowX: Float32Array;
    private readonly flowZ: Float32Array;
    /** Air that comes down there, world units per second. */
    private readonly sinks: Float32Array;
    private readonly walls: Uint8Array;
    /** Of every block: 1 = at work. And of which state of the houses its walls are. */
    private readonly awake: Uint8Array;
    private readonly built: Int32Array;
    private readonly list = new Uint16Array(MOST_BLOCKS);
    private readonly holes: Hole[] = [];
    private clock = 0;
    constructor(private readonly ground: GroundModel, private readonly air: AirField, private readonly view: ViewWindow) {
        const width = this.width = ground.width * PER_TILE, height = this.height = ground.height * PER_TILE, size = width * height;
        this.columns = Math.ceil(width / BLOCK);
        const blocks = this.columns * Math.ceil(height / BLOCK);
        this.data = new Uint8Array(size * 4);
        this.amount = new Float32Array(size).fill(1);
        this.next = new Float32Array(size).fill(1);
        this.flowX = new Float32Array(size);
        this.flowZ = new Float32Array(size);
        this.sinks = new Float32Array(size);
        this.walls = new Uint8Array(size);
        this.awake = new Uint8Array(blocks);
        this.built = new Int32Array(blocks).fill(-1);
        this.highest = this.fillFloor();
        this.texture = new THREE.DataTexture(this.data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
        this.texture.generateMipmaps = false;
        this.texture.colorSpace = THREE.NoColorSpace;
        this.parts = new TextureParts(this.texture);
    }
    /** An explosion pushes the fog aside: a hole with a rim. */
    blow(x: number, z: number, radius: number): void {
        if (this.holes.length >= MOST_HOLES) {
            this.holes.shift();
        }
        this.holes.push({ x, z, radius, age: 0 });
    }
    /** Something stands or moves here. To be called in every step for as long as it does. @param strength 0 to 1 */
    stir(x: number, z: number, radius: number, strength: number): void {
        const { amount } = this;
        this.forCells(x, z, radius, (at, far) => {
            const left = 1 - strength * (1 - far * far);
            if (left < amount[at]) {
                amount[at] = left;
            }
        });
    }
    /**
     * @param closing Share of a hole that fills again per second
     * @param windX World units per second at which all of it drifts
     * @returns True if a step was made and `stir` should be called
     */
    update(seconds: number, closing: number, windX: number, windZ: number): boolean {
        this.clock += seconds;
        if (this.clock < STEP_SECONDS) {
            return false;
        }
        const dt = Math.min(this.clock, 2 * STEP_SECONDS);
        this.clock = 0;
        this.air.forEachSource(this.wakeUp);
        this.push(dt);
        const { awake, list } = this;
        let count = 0;
        for (let block = 0; block < awake.length && count < MOST_BLOCKS; block++) {
            if (awake[block]) {
                list[count++] = block;
            }
        }
        for (let n = 0; n < count; n++) {
            this.feel(list[n]);
        }
        const kept = Math.exp(-closing * dt);
        for (let n = 0; n < count; n++) {
            this.carry(list[n], dt, kept, windX, windZ);
        }
        for (let n = 0; n < count; n++) {
            this.settle(list[n]);
        }
        return true;
    }
    /** Lets everything be as in still air. */
    clear(): void {
        this.amount.fill(1);
        this.next.fill(1);
        this.flowX.fill(0);
        this.flowZ.fill(0);
        this.sinks.fill(0);
        this.holes.length = 0;
        for (let block = 0; block < this.awake.length; block++) {
            if (this.awake[block]) {
                this.awake[block] = 0;
                this.write(block);
            }
        }
    }
    /** Call after the GL context was lost. */
    invalidate(): void {
        this.parts.sendAll();
    }
    dispose(): void {
        this.texture.dispose();
    }
    private readonly wakeUp = (x: number, z: number, reach: number, strength: number, kind: AirKind, _before: number, y: number): void => {
        if (strength > 0.05 && kind !== AirKind.Heat && this.view.contains(x, y, z, (reach + MARGIN) / PIXEL_IN_WORLD)) {
            const size = BLOCK * CELL;
            for (let row = Math.floor((z - reach) / size); row <= (z + reach) / size; row++) {
                for (let column = Math.floor((x - reach) / size); column <= (x + reach) / size; column++) {
                    this.wake(column, row);
                }
            }
        }
    };
    private wake(column: number, row: number): void {
        const { awake, columns } = this;
        if (column >= 0 && row >= 0 && column < columns && row < awake.length / columns) {
            awake[column + row * columns] = 1;
        }
    }
    /** The holes that explosions tear: they grow quickly, and what was in them lies around them as a rim. */
    private push(dt: number): void {
        const { holes, amount } = this;
        for (let i = holes.length - 1; i >= 0; i--) {
            const hole = holes[i];
            hole.age += dt;
            const rest = 1 - Math.min(1, hole.age / BLAST_SECONDS), reach = hole.radius * (1 - rest * rest);
            this.forCells(hole.x, hole.z, reach * (1 + RIM), (at, far) => {
                const share = far * (1 + RIM);
                amount[at] = share < 1 ? Math.min(amount[at], share * share) : Math.max(amount[at], 1 + HEAPED * (1 + RIM - share) / RIM);
            });
            if (!rest) {
                holes.splice(i, 1);
            }
        }
    }
    /** Asks the air of a block, one question for four cells. */
    private feel(block: number): void {
        const { air, ground, width, height, flowX, flowZ, sinks, walls, built } = this, left = (block % this.columns) * BLOCK, top = Math.floor(block / this.columns) * BLOCK;
        if (built[block] !== ground.version) {
            built[block] = ground.version;
            for (let row = top; row < Math.min(height, top + BLOCK); row++) {
                for (let column = left; column < Math.min(width, left + BLOCK); column++) {
                    const x = (column + 0.5) * CELL, z = (row + 0.5) * CELL;
                    walls[column + row * width] = ground.roofY(x, z) > ground.mapY(x, z) + WALL ? 1 : 0;
                }
            }
        }
        for (let row = top; row < Math.min(height, top + BLOCK); row += 2) {
            for (let column = left; column < Math.min(width, left + BLOCK); column += 2) {
                const x = (column + 1) * CELL, z = (row + 1) * CELL, at = column + row * width;
                flow.x = flow.y = flow.z = 0;
                if (!air.isCalm(x, z)) {
                    air.extraAt(x, ground.mapY(x, z) + ASKED, z, flow);
                }
                const speed = Math.sqrt(flow.x * flow.x + flow.z * flow.z) * CARRIED, share = speed > MOST_SPEED ? CARRIED * MOST_SPEED / speed : CARRIED;
                // Quick to answer, slow to calm down again.
                const soon = speed * speed > flowX[at] * flowX[at] + flowZ[at] * flowZ[at] ? 0.75 : 0.22;
                const nextX = flowX[at] + (flow.x * share - flowX[at]) * soon, nextZ = flowZ[at] + (flow.z * share - flowZ[at]) * soon, down = Math.max(0, -flow.y);
                for (let k = 0; k < 4; k++) {
                    const one = at + (k & 1) + (k >> 1) * width;
                    flowX[one] = nextX;
                    flowZ[one] = nextZ;
                    sinks[one] = down;
                }
            }
        }
    }
    /** Moves the fog from cell to cell: what one side loses the other one gets. */
    private carry(block: number, dt: number, kept: number, windX: number, windZ: number): void {
        const { width, height, amount, next, flowX, flowZ, sinks, walls } = this, way = dt / CELL, spread = SPREADING * dt;
        const left = Math.max(1, (block % this.columns) * BLOCK), top = Math.max(1, Math.floor(block / this.columns) * BLOCK);
        const right = Math.min(width - 1, (block % this.columns + 1) * BLOCK), bottom = Math.min(height - 1, (Math.floor(block / this.columns) + 1) * BLOCK);
        for (let row = top; row < bottom; row++) {
            for (let at = left + row * width; at < right + row * width; at++) {
                if (walls[at]) {
                    continue;
                }
                const own = amount[at], weight = own > 1 ? own + SLUMPING * (own - 1) * (own - 1) : own;
                let sum = 0;
                for (let side = 0; side < 4; side++) {
                    const isAlong = side < 2, sign = side & 1 ? 1 : -1, other = at + (isAlong ? sign : sign * width);
                    if (walls[other]) {
                        continue;
                    }
                    const theirs = amount[other], pace = isAlong ? flowX : flowZ;
                    // Speed out of this cell through this side, as a share of the cell in one step.
                    const out = Math.max(-0.45, Math.min(0.45, ((pace[at] + pace[other]) * 0.5 + (isAlong ? windX : windZ)) * sign * way));
                    sum -= out > 0 ? out * own : out * theirs;
                    sum += ((theirs > 1 ? theirs + SLUMPING * (theirs - 1) * (theirs - 1) : theirs) - weight) * spread;
                }
                const stays = Math.max(0, own + sum) * Math.exp(-sinks[at] * dt / DEPTH);
                next[at] = Math.min(FULLEST, 1 + (stays - 1) * kept);
            }
        }
    }
    /** Takes over what has been worked out, wakes the neighbours, and goes to sleep when all is still. */
    private settle(block: number): void {
        const { width, height, columns, amount, next, flowX, flowZ, awake } = this, own = block % columns, line = Math.floor(block / columns);
        const left = own * BLOCK, top = line * BLOCK, right = Math.min(width, left + BLOCK), bottom = Math.min(height, top + BLOCK);
        let most = 0;
        for (let row = top; row < bottom; row++) {
            for (let column = left; column < right; column++) {
                const at = column + row * width, differs = Math.max(Math.abs(next[at] - 1), (Math.abs(flowX[at]) + Math.abs(flowZ[at])) / FLOW_RANGE);
                amount[at] = next[at];
                if (differs > STILL) {
                    most = Math.max(most, differs);
                    // The neighbours have to take what flows out here.
                    this.wake(own + (column === left ? -1 : column === right - 1 ? 1 : 0), line);
                    this.wake(own, line + (row === top ? -1 : row === bottom - 1 ? 1 : 0));
                }
            }
        }
        if (most <= STILL) {
            awake[block] = 0;
            for (let row = top; row < bottom; row++) {
                const from = left + row * width, to = right + row * width;
                amount.fill(1, from, to);
                next.fill(1, from, to);
                flowX.fill(0, from, to);
                flowZ.fill(0, from, to);
            }
        }
        this.write(block);
    }
    private write(block: number): void {
        const { width, height, columns, data, amount, flowX, flowZ, parts } = this, left = (block % columns) * BLOCK, top = Math.floor(block / columns) * BLOCK, right = Math.min(width, left + BLOCK);
        for (let row = top; row < Math.min(height, top + BLOCK); row++) {
            for (let at = left + row * width; at < right + row * width; at++) {
                data[at * 4] = amount[at] * (255 / FULLEST);
                data[at * 4 + 1] = 128 + Math.max(-1, Math.min(1, flowX[at] / FLOW_RANGE)) * 127;
                data[at * 4 + 2] = 128 + Math.max(-1, Math.min(1, flowZ[at] / FLOW_RANGE)) * 127;
            }
            parts.add((left + row * width) * 4, (right - left) * 4);
        }
    }
    /** The floor on which the fog stands: the land, evened out. A hollow lies below it and is full, a hill looks out. @returns Its greatest height */
    private fillFloor(): number {
        const { ground, data, width, height } = this, tiles = new Float32Array(ground.width * ground.height);
        for (let index = 0; index < tiles.length; index++) {
            const x = ((index % ground.width) + 0.5) * TILE, z = (Math.floor(index / ground.width) + 0.5) * TILE;
            tiles[index] = ground.contains(index) ? ground.mapY(x, z) + (ground.surfaceOf(index) === Surface.Water ? OVER_WATER : 0) : NaN;
        }
        const even = average(average(tiles, ground.width, ground.height, LEVELLING), ground.width, ground.height, LEVELLING);
        const highest = even.reduce((most, value) => Math.max(most, value), 1), last = ground.width - 1, end = ground.height - 1;
        for (let row = 0; row < height; row++) {
            for (let column = 0; column < width; column++) {
                const x = Math.max(0, Math.min(last, (column + 0.5) / PER_TILE - 0.5)), z = Math.max(0, Math.min(end, (row + 0.5) / PER_TILE - 0.5));
                const x0 = Math.floor(x), z0 = Math.floor(z), x1 = Math.min(last, x0 + 1), z1 = Math.min(end, z0 + 1), fx = x - x0, fz = z - z0;
                const near = even[x0 + z0 * ground.width] * (1 - fx) + even[x1 + z0 * ground.width] * fx, far = even[x0 + z1 * ground.width] * (1 - fx) + even[x1 + z1 * ground.width] * fx;
                const at = (column + row * width) * 4;
                data[at] = 255 / FULLEST;
                data[at + 1] = data[at + 2] = 128;
                data[at + 3] = Math.round((near * (1 - fz) + far * fz) / highest * 255);
            }
        }
        return highest;
    }
    /** @param visit Gets the index of a cell and how far it is from the middle, 1 = at the edge */
    private forCells(x: number, z: number, radius: number, visit: (at: number, far: number) => void): void {
        const { width, height, columns, awake } = this, reach = radius / CELL, cx = x / CELL, cz = z / CELL;
        for (let row = Math.max(0, Math.ceil(cz - reach - 0.5)); row <= Math.min(height - 1, cz + reach - 0.5); row++) {
            for (let column = Math.max(0, Math.ceil(cx - reach - 0.5)); column <= Math.min(width - 1, cx + reach - 0.5); column++) {
                const far = Math.sqrt((column + 0.5 - cx) ** 2 + (row + 0.5 - cz) ** 2) / reach;
                if (far < 1) {
                    visit(column + row * width, far);
                    awake[Math.floor(column / BLOCK) + Math.floor(row / BLOCK) * columns] = 1;
                }
            }
        }
    }
}
const flow: Flow = { x: 0, y: 0, z: 0 };
