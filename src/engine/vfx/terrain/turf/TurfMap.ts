import * as THREE from "three";
import { TextureParts } from "@/engine/gfx/TextureParts";
import type { GroundModel } from "../../core/GroundModel";
import { Demise } from "../../core/Terrain";
import { getPuddleDepth, getPuddleLevel, type Climate } from "../TerrainFlow";
import { CELL, PAGE, PAGE_TILES, STRIDE, type TerrainPage } from "../TerrainPage";
import { getTerrainNoise, hollowNoise, NOISE_SIZE } from "../terrainNoise";
import * as rules from "./turfRules";
const TILE = 256;
/** Cells along the side of a tile, about one tuft each. Huge maps get by with half of them, so that no map needs more than 16 MB. */
const FINE = 8;
const COARSE = 4;
const LARGEST = 65536;
/** Only such textures can be sent to the graphics card in parts. */
const CHANNELS = 4;
/** What the channels of the texture hold, one byte each. */
export enum TurfLayer {
    /** A building or the end of a bridge stands here, with a soft edge of half a tile. */
    Built = 0,
    /** See `turfRules`: 0 = the meadow as it has always been, 255 = not a blade left. */
    Bare = 1,
    /** 255 = burnt just now. Falls as long as anything reminds of the fire. */
    Ash = 2,
    /** Dead grass that still stands. Falls while it crumbles, and `Bare` rises. */
    Withered = 3
}
const { Built, Bare, Ash, Withered } = TurfLayer;
/** What a look at a block has found. */
enum Growth {
    Done,
    Slow,
    /** Something changes while one looks at it. */
    Quick
}
/** Seconds between two looks at a block that is seen, and at one that is not, and while something changes quickly. */
const SEEN = 2.4;
const UNSEEN = 7;
const HURRIED = 0.25;
/** Seconds between two looks for new buildings: ore that grows or is gathered changes the map all the time as well. And tiles to look at in one frame. */
const ROOFS_EVERY = 0.4;
const ROOFS_PER_FRAME = 8192;
/** Blocks that may grow, and be sent to the graphics card, in one frame. */
const GROW_PER_FRAME = 6;
const SEND_PER_FRAME = 4;
/** Real seconds until a block is sent again: what somebody has just trodden down, what grows, and what nobody sees. */
const SEND_FRESH = 0.15;
const SEND_SEEN = 1.6;
const SEND_UNSEEN = 20;
/** World units from a place to those that tell how much turf there is around it. */
const NEAR = 64;
const FAR = 192;
/** Edge of a building: people wear the grass down from the first value of `Built` on, and from the second one on there is nothing left. */
const YARD = [0.3, 0.62] as const;
/** World units by which that edge is ragged, and how fine the edges of all other places are. */
const RAGGED = 70;
const FRAYED = 5;
/** Thin dirt between the blades does no harm. What the grass is closing over is that much more than what is missing of it at most. */
const HARMLESS = 0.12;
const STALE = 0.26;
/** Soot that does nothing. */
const FAINT = 0.06;
/** Radii of a burnt place up to which its heat dries the grass, how much of it at most, and ash as a byte where nothing is left to dry. */
const HOT = 1.42;
const DRIED = 0.5;
const CHARRED = 200;
/** Turf as a byte from which on every tuft has sprouted, and from which on a rut is no more than a trace. */
const RIPE = rules.STAGES.closed * 255;
const TRACED = rules.TRACED * 255;
/** What is missing of the turf where rushes stand, as a byte, how wet earth has to be for them, and cells of a page from there to the last ones. */
const MARSH = Math.round(rules.RUSHES * 255);
const WET = 0.7;
const BANK = 3;
/** How much tougher the turf is at one place than at the next: paths and lanes get ragged edges and lawns between their ruts. */
const TOUGHEST = 0.3;
const WEAKEST = 1.7;
/** A square of the map as large as a page of the terrain in which something happens to the turf. */
interface Block {
    readonly px: number;
    readonly pz: number;
    steppedAt: number;
    dueAt: number;
    sentAt: number;
    /** Not on the graphics card yet, and whether that is because of more than growth. */
    isDirty: boolean;
    isFresh: boolean;
    isDone: boolean;
}
/** Finds the page of the terrain in a square of the map: water, earth and snow slow the grass down. */
export type PageAt = (px: number, pz: number) => TerrainPage | undefined;
type Square = Pick<TerrainPage, "px" | "pz">;
interface Box {
    left: number;
    right: number;
    top: number;
    bottom: number;
}
/**
 * The memory of the meadow: how much of the grass is left at every place of the map. Tracks, fire, shells and buildings destroy
 * it, and wherever the ground is left alone it comes back by itself, from the edge inward. It costs nothing where nothing has
 * happened, and goes on in places that nobody looks at. Both views draw with the texture, see `TURF_SHADER`.
 */
export class TurfMap {
    readonly texture: THREE.DataTexture;
    /** Sunshine that reaches the ground, 0 to 1. */
    sun = 0;
    /** World units along the side of a cell. */
    readonly cell: number;
    private readonly cells: number;
    private readonly width: number;
    private readonly height: number;
    private readonly data: Uint8Array<ArrayBuffer>;
    private readonly parts: TextureParts;
    /** Cells along the side of a block, and what shifts the index of a cell of a page to that of a cell of the turf. */
    private readonly size: number;
    private readonly shift: number;
    private readonly pagesWide: number;
    private readonly blocks = new Map<number, Block>();
    /** Tiles with something on them that hides the ground. */
    private readonly roofs: Uint8Array;
    private roofVersion = -1;
    private roofsDueAt = 0;
    /** Tiles that this look has got through so far. */
    private roofsSeen = 0;
    private time = 0;
    private clock = 0;
    private seed = 90001;
    private readonly box: Box = { left: 0, right: 0, top: 0, bottom: 0 };
    constructor(private readonly ground: GroundModel) {
        const { width, height } = ground;
        this.cells = width * height > LARGEST ? COARSE : FINE;
        this.cell = TILE / this.cells;
        this.shift = Math.log2(this.cell / CELL);
        this.size = PAGE >> this.shift;
        this.pagesWide = Math.ceil(width / PAGE_TILES);
        this.width = width * this.cells;
        this.height = height * this.cells;
        this.data = new Uint8Array(this.width * this.height * CHANNELS);
        this.roofs = new Uint8Array(width * height);
        this.texture = new THREE.DataTexture(this.data, this.width, this.height, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
        this.texture.colorSpace = THREE.NoColorSpace;
        this.parts = new TextureParts(this.texture);
        this.watchRoofs();
    }
    /** Squares in which something happens, for tests. */
    get awake(): number {
        return this.blocks.size;
    }
    /** How much of the turf is missing at a place, 0 to 1, see `turfRules`. */
    bareAt(x: number, z: number): number {
        return this.read(x, z, Bare);
    }
    /** How much of a fire can still be seen, 1 = it has just gone out. */
    ashAt(x: number, z: number): number {
        return this.read(x, z, Ash);
    }
    /** The same for a cell of a page of the terrain, without steps from one cell of the turf to the next. */
    bareOf(page: Square, i: number): number {
        return this.smoothOf(page, i, Bare);
    }
    ashOf(page: Square, i: number): number {
        return this.smoothOf(page, i, Ash);
    }
    /**
     * Tracks, wheels, boots or a body go over a place.
     * @param dirX, dirZ Direction of the length
     * @param cost Share of the turf that it takes away in the middle
     */
    wear(x: number, z: number, dirX: number, dirZ: number, halfLength: number, halfWidth: number, cost: number): void {
        const { cell, data, width } = this, half = cell / 2;
        const { left, right, top, bottom } = this.boxAround(x, z, halfLength + halfWidth + half);
        for (let row = top; row <= bottom; row++) {
            for (let column = left; column <= right; column++) {
                const cx = (column + 0.5) * cell;
                const cz = (row + 0.5) * cell;
                const along = (halfLength + half - Math.abs((cx - x) * dirX + (cz - z) * dirZ)) / cell;
                const across = (halfWidth + half - Math.abs((cz - z) * dirX - (cx - x) * dirZ)) / cell;
                if (along > 0 && across > 0) {
                    const at = (column + row * width) * CHANNELS + Bare;
                    const weak = TOUGHEST + (WEAKEST - TOUGHEST) * hollowNoise(cx * FRAYED, cz * FRAYED);
                    data[at] = Math.min(255, data[at] + this.round(cost * weak * Math.min(1, along) * Math.min(1, across) * 255));
                }
            }
        }
        this.wakeBox(left, top, right, bottom, true);
    }
    /**
     * Destroys what grows around a place, see `TerrainSurface.killTurf`.
     * @param strength 0 to 1
     */
    kill(x: number, z: number, radius: number, strength: number, demise: Demise): void {
        const { cell, data, width } = this;
        const { left, right, top, bottom } = this.boxAround(x, z, radius * 1.3);
        for (let row = top; row <= bottom; row++) {
            for (let column = left; column <= right; column++) {
                const cx = (column + 0.5) * cell;
                const cz = (row + 0.5) * cell;
                const way = Math.hypot(cx - x, cz - z) / radius + (hollowNoise(cx * FRAYED, cz * FRAYED) - 0.5) * 0.55;
                const share = strength * Math.min(1, (1 - way) * 2.6);
                if (share <= 0) {
                    continue;
                }
                const at = (column + row * width) * CHANNELS;
                if (demise === Demise.Withered) {
                    // What has gone already cannot wither.
                    data[at + Withered] = Math.min(255 - data[at + Bare], data[at + Withered] + this.round(share * 255));
                    continue;
                }
                data[at + Bare] = Math.max(data[at + Bare], share * 255);
                data[at + Withered] *= 1 - share;
                data[at + Ash] = demise === Demise.Burnt ? Math.max(data[at + Ash], share * 255) : data[at + Ash] * (1 - share);
            }
        }
        this.wakeBox(left, top, right, bottom, true);
    }
    /**
     * What has just been dug up, buried or charred on the pages of the terrain around a place takes the grass with it.
     * @param share Less than 1 for old scars that have begun to grow over
     */
    follow(x: number, z: number, reach: number, pageAt: PageAt, share: number = 1): void {
        const { data, width, size, shift } = this, last = (1 << shift) - 1;
        const { left, right, top, bottom } = this.boxAround(x, z, reach);
        for (let row = top; row <= bottom; row++) {
            for (let column = left; column <= right; column++) {
                const px = Math.floor(column / size);
                const pz = Math.floor(row / size);
                const page = pageAt(px, pz);
                if (!page) {
                    continue;
                }
                const i = ((column - px * size) << shift) + 1 + (((row - pz * size) << shift) + 1) * STRIDE;
                const j = i + last * STRIDE;
                const { soil, soot } = page, at = (column + row * width) * CHANNELS;
                const earth = (soil[i] + soil[i + last] + soil[j] + soil[j + last]) / 4;
                const heat = (soot[i] + soot[i + last] + soot[j] + soot[j + last]) / 4;
                // What has been there before and is growing over does not count again.
                if (earth > data[at + Bare] / 255 + STALE) {
                    data[at + Bare] = Math.max(data[at + Bare], share * Math.min(1, (earth - HARMLESS) * 1.35) * 255);
                }
                if (heat > FAINT && share === 1 && heat > data[at + Ash] / 255 + STALE / 2) {
                    const burnt = Math.min(1, heat * 1.3) * 255;
                    data[at + Bare] = Math.max(data[at + Bare], burnt);
                    data[at + Ash] = Math.max(data[at + Ash], burnt);
                }
            }
        }
        this.wakeBox(left, top, right, bottom, true);
    }
    /**
     * A fire has gone over a place. What it has burnt is black, what it has not burnt dries in its heat: a ragged edge of straw.
     * @param radius Of the burnt place
     * @param heatAt Tells for a way from the middle how much has burnt there, 0 to 1
     */
    burn(x: number, z: number, radius: number, strength: number, heatAt: (dx: number, dz: number) => number): void {
        const { cell, data, width } = this;
        const { left, right, top, bottom } = this.boxAround(x, z, radius * (HOT + 0.2));
        for (let row = top; row <= bottom; row++) {
            for (let column = left; column <= right; column++) {
                const dx = (column + 0.5) * cell - x, dz = (row + 0.5) * cell - z, at = (column + row * width) * CHANNELS;
                const heat = heatAt(dx, dz);
                if (heat > FAINT) {
                    data[at + Bare] = Math.max(data[at + Bare], Math.min(1, heat * 1.3) * 255);
                    data[at + Ash] = Math.max(data[at + Ash], Math.min(1, heat * 2.2) * 255);
                    data[at + Withered] *= 1 - heat;
                }
                const share = strength * Math.min(1, (HOT - Math.hypot(dx, dz) / radius + (hollowNoise((x + dx) * FRAYED, (z + dz) * FRAYED) - 0.5) * 0.7) * 3);
                if (share > 0 && data[at + Ash] < CHARRED) {
                    data[at + Withered] = Math.max(data[at + Withered], Math.min(255 - data[at + Bare], share * DRIED * 255));
                }
            }
        }
        this.wakeBox(left, top, right, bottom, true);
    }
    /**
     * One of the strongest explosions has gone over a place of the ground. Call `wakePage` for every page on which that has happened.
     * @param bare How much of the grass is gone, burnt or buried @param burnt How black it is @param dried How much of it dies standing: 0 to 1 each
     */
    sear(x: number, z: number, bare: number, burnt: number, dried: number): void {
        const { data, width, height, cell } = this, column = Math.floor(x / cell), row = Math.floor(z / cell);
        if (column < 0 || row < 0 || column >= width || row >= height) {
            return;
        }
        const at = (column + row * width) * CHANNELS;
        data[at + Bare] = Math.max(data[at + Bare], Math.min(1, bare) * 255);
        data[at + Ash] = Math.max(data[at + Ash], Math.min(1, burnt) * 255);
        data[at + Withered] = Math.min(255 - data[at + Bare], Math.max(data[at + Withered], dried * 255));
    }
    wakePage({ px, pz }: Square): void {
        this.wakeBlock(px, pz, true);
    }
    /** Something has come over the ground that grass does not stand, such as oil or blood. */
    wake(x: number, z: number, reach: number): void {
        const { left, right, top, bottom } = this.boxAround(x, z, reach);
        this.wakeBox(left, top, right, bottom, false);
    }
    /** Water stands in a hole of that square: what grows on its bottom drowns, and rushes come up at its edge. */
    soak({ px, pz }: Square): void {
        const left = px * this.size, top = pz * this.size;
        this.wakeBox(left, top, left, top, false);
    }
    /** Lets everything grow. @param isVisible Whether a square of the map is on the screen */
    update(dt: number, climate: Climate, pageAt: PageAt, isVisible: (square: Square) => boolean): void {
        this.time += dt;
        this.watchRoofs();
        let left = GROW_PER_FRAME;
        for (const [key, block] of this.blocks) {
            if (this.time < block.dueAt) {
                continue;
            }
            const isSeen = isVisible(block);
            const growth = this.grow(block, this.time - block.steppedAt, climate, pageAt(block.px, block.pz));
            block.steppedAt = this.time;
            block.dueAt = this.time + (isSeen ? growth === Growth.Quick ? HURRIED : SEEN : UNSEEN) * (0.8 + 0.4 * this.random());
            block.isDone = growth === Growth.Done;
            // To the end of the line: on a slow computer everybody has a turn before it has a second one.
            this.blocks.delete(key);
            if (!block.isDone || block.isDirty) {
                this.blocks.set(key, block);
            }
            if (--left <= 0) {
                break;
            }
        }
    }
    /** Brings what has changed to the graphics card, a little of it with every frame. */
    send(realDt: number, isVisible: (square: Square) => boolean): void {
        this.clock += realDt;
        let left = SEND_PER_FRAME;
        for (const [key, block] of this.blocks) {
            const age = this.clock - block.sentAt;
            if (!block.isDirty || age < SEND_FRESH || (age < SEND_UNSEEN && ((age < SEND_SEEN && !block.isFresh) || !isVisible(block)))) {
                continue;
            }
            const { size, width, height, parts } = this, first = block.px * size, top = block.pz * size;
            const count = Math.min(size, width - first) * CHANNELS;
            for (let row = top; row < Math.min(top + size, height); row++) {
                parts.add((first + row * width) * CHANNELS, count);
            }
            block.sentAt = this.clock;
            block.isDirty = block.isFresh = false;
            if (block.isDone) {
                this.blocks.delete(key);
            }
            if (--left <= 0) {
                break;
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
    /** One step of everything that lives and dies in a block. */
    private grow(block: Block, dt: number, climate: Climate, page: TerrainPage | undefined): Growth {
        const { data, width, height, size, shift, cell } = this;
        const { snow, frozen, wetness, mud, parched, rain } = climate;
        const noise = getTerrainNoise();
        const perByte = (seconds: number) => (dt * 255) / seconds;
        const sky = 1 + rules.SUNSHINE * this.sun + rules.AFTER_RAIN * Math.max(wetness, mud) - rules.DROUGHT * parched;
        const grown = perByte(rules.FULL_SECONDS) * (this.ground.isSnowy ? rules.WINTER : frozen ? 0 : Math.max(0.1, sky));
        const cooled = perByte(rules.ASH_SECONDS), crumbled = perByte(rules.WITHER_SECONDS) * (1 + rain), trodden = perByte(rules.YARD_SECONDS);
        const soaked = (dt * MARSH) / rules.RUSH_SECONDS, drowned = perByte(rules.DROWN_SECONDS), poisoned = perByte(rules.OIL_SECONDS), bled = perByte(rules.BLOOD_SECONDS);
        const puddles = frozen ? 0 : getPuddleLevel(climate);
        const near = Math.round(NEAR / cell), far = Math.round(FAR / cell);
        const left = block.px * size, top = block.pz * size;
        let growth = Growth.Done;
        for (let row = top; row < Math.min(top + size, height); row++) {
            for (let column = left; column < Math.min(left + size, width); column++) {
                const at = (column + row * width) * CHANNELS;
                const built = data[at + Built], ash = data[at + Ash], bare = data[at + Bare], withered = data[at + Withered];
                const i = page ? ((column - left) << shift) + 1 + (((row - top) << shift) + 1) * STRIDE : 0;
                const water = page ? page.water[i] : 0, isOily = page !== undefined && page.oil[i] > rules.OILY;
                const poison = isOily ? poisoned : page && page.blood[i] > rules.BLOODY ? bled : 0;
                const drowns = water > rules.DROWNING && !frozen && bare < 255;
                const marsh = page && isMarshy(page, i) ? MARSH : 0;
                if (!built && !bare && !ash && !withered && !poison && !drowns && !marsh) {
                    continue;
                }
                let next = bare;
                let dead = withered;
                // Workers and soldiers wear down the grass at the walls.
                const yard = built ? this.yardAt(column, row) : 0, least = Math.max(yard, marsh);
                if (bare < yard) {
                    next = Math.min(yard, bare + this.round(trodden));
                    growth = Growth.Quick;
                }
                if (poison && bare + withered < 255) {
                    dead = Math.min(255 - bare, withered + this.round(poison + (isOily ? crumbled : 0)));
                }
                if (dead) {
                    const fallen = Math.min(dead, this.round(crumbled));
                    dead -= fallen;
                    next = Math.min(255, next + fallen);
                    growth = Growth.Quick;
                }
                else if (drowns) {
                    next = Math.min(255, next + this.round(drowned));
                }
                else if (next < marsh && grown) {
                    next = Math.min(marsh, next + this.round(soaked));
                }
                else if (next > least && grown && !poison && water <= (marsh ? rules.RUSH_DEPTH : rules.FLOODED)) {
                    const x = (column + 0.5) * cell, z = (row + 0.5) * cell;
                    const relief = page ? page.relief[i] : 0, cover = page ? page.cover[i] : 1;
                    if (snow * cover <= rules.SNOWED_IN && (marsh || !puddles || getPuddleDepth(puddles, hollowNoise(x, z) / 0.7, relief) <= rules.FLOODED)) {
                        const l = Math.min(far, column), r = Math.min(far, width - 1 - column), u = Math.min(far, row), d = Math.min(far, height - 1 - row);
                        const beside = Math.min(data[at - Math.min(near, l) * CHANNELS + Bare], data[at + Math.min(near, r) * CHANNELS + Bare],
                            data[at - Math.min(near, u) * width * CHANNELS + Bare], data[at + Math.min(near, d) * width * CHANNELS + Bare]);
                        const missing = data[at - l * CHANNELS + Bare] + data[at + r * CHANNELS + Bare]
                            + data[at - u * width * CHANNELS + Bare] + data[at + d * width * CHANNELS + Bare];
                        const own = noise[(((column << shift) & (NOISE_SIZE - 1)) + ((row << shift) & (NOISE_SIZE - 1)) * NOISE_SIZE) * 4 + 1] / 255;
                        const depth = relief < 0 ? Math.min(1, -relief / rules.PIT_DEPTH) : 0;
                        const loose = page && page.mire[i] + page.stir[i] > 0.3 ? rules.RAW_EARTH : 1;
                        const earth = !page ? 1 : (!page.grit[i] && relief < -rules.PACKED_DEPTH ? bare < TRACED ? rules.TRACE : rules.PACKED : loose) * (page.meadow[i] ? 1 : rules.POOR_GROUND);
                        const ripe = bare < RIPE ? rules.RIPENING : 1;
                        next = Math.max(least, next - this.round(grown * earth * ripe * (rules.ALONE + rules.RUNNERS * (1 - beside / 255) + rules.TOGETHER * (1 - missing / 1020))
                            * (rules.SLOWEST + (rules.FASTEST - rules.SLOWEST) * own) * (1 - (1 - rules.PIT_BOTTOM) * depth)));
                    }
                }
                const left_ = Math.max(0, ash - this.round(cooled));
                if (next !== bare || left_ !== ash || dead !== withered) {
                    data[at + Bare] = next;
                    data[at + Ash] = left_;
                    data[at + Withered] = dead;
                    block.isDirty = true;
                }
                if (growth === Growth.Done && (next !== least || left_ || poison || drowns)) {
                    growth = Growth.Slow;
                }
            }
        }
        block.isFresh ||= growth === Growth.Quick && block.isDirty;
        return growth;
    }
    /** How bare the ground at the walls of a building is, as a byte. */
    private yardAt(column: number, row: number): number {
        const { cell } = this, x = (column + 0.5) * cell, z = (row + 0.5) * cell;
        const built = this.roofAt(x + (hollowNoise(x * 3, z * 3) - 0.5) * RAGGED, z + (hollowNoise(z * 3, x * 3) - 0.5) * RAGGED);
        const share = Math.min(1, Math.max(0, (built - YARD[0]) / (YARD[1] - YARD[0])));
        return Math.round(share * share * (3 - 2 * share) * 255);
    }
    /** 1 below the middle of a roof, 0 half a tile away from its walls. */
    private roofAt(x: number, z: number): number {
        const { roofs, ground: { width, height } } = this;
        const u = x / TILE - 0.5, v = z / TILE - 0.5;
        const rx = Math.floor(u), ry = Math.floor(v), fx = u - rx, fy = v - ry;
        const at = (dx: number, dy: number) => rx + dx < 0 || ry + dy < 0 || rx + dx >= width || ry + dy >= height ? 0 : roofs[rx + dx + (ry + dy) * width];
        return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
    }
    /** Buildings that have appeared since the last look, or have been sold. A part of the map at a time, all of it at the start. */
    private watchRoofs(): void {
        const { ground, roofs, cells, cell, data } = this, { width } = ground;
        const isFirst = this.roofVersion < 0, changed: number[] = [];
        if (isFirst || this.roofsSeen >= roofs.length) {
            if (ground.version === this.roofVersion || this.time < this.roofsDueAt) {
                return;
            }
            this.roofVersion = ground.version;
            this.roofsDueAt = this.time + ROOFS_EVERY;
            this.roofsSeen = 0;
        }
        const first = this.roofsSeen, end = this.roofsSeen = isFirst ? roofs.length : Math.min(roofs.length, first + ROOFS_PER_FRAME);
        for (let index = first; index < end; index++) {
            const x = ((index % width) + 0.5) * TILE, z = (Math.floor(index / width) + 0.5) * TILE;
            // On the deck of a low bridge the ground below it counts as hard.
            const isBuilt = ground.hasRoof(x, z) || ground.surfaceAt(x, z, ground.mapY(x, z)) !== ground.surfaceOf(index) ? 1 : 0;
            if (roofs[index] !== isBuilt) {
                roofs[index] = isBuilt;
                changed.push(index);
            }
        }
        for (const index of changed) {
            const rx = index % width, ry = Math.floor(index / width);
            const left = Math.max(0, (rx - 1) * cells), right = Math.min(this.width, (rx + 2) * cells) - 1;
            const top = Math.max(0, (ry - 1) * cells), bottom = Math.min(this.height, (ry + 2) * cells) - 1;
            for (let row = top; row <= bottom; row++) {
                for (let column = left; column <= right; column++) {
                    const at = (column + row * this.width) * CHANNELS;
                    data[at + Built] = Math.round(this.roofAt((column + 0.5) * cell, (row + 0.5) * cell) * 255);
                    if (isFirst) {
                        // It has been there for long.
                        data[at + Bare] = Math.max(data[at + Bare], this.yardAt(column, row));
                    }
                }
            }
            this.wakeBox(left, top, right, bottom, true);
        }
    }
    private read(x: number, z: number, layer: TurfLayer): number {
        const column = Math.floor(x / this.cell), row = Math.floor(z / this.cell);
        return column < 0 || row < 0 || column >= this.width || row >= this.height ? 0 : this.data[(column + row * this.width) * CHANNELS + layer] / 255;
    }
    /** A cell of a page lies in a quarter of a cell of the turf: the three neighbours next to that quarter count as well. */
    private smoothOf({ px, pz }: Square, i: number, layer: TurfLayer): number {
        const { width, height, shift, data } = this, half = 1 << (shift - 1);
        const x = px * PAGE + (i % STRIDE) - 1, z = pz * PAGE + Math.floor(i / STRIDE) - 1;
        const column = Math.min(width - 1, Math.max(0, x >> shift)), row = Math.min(height - 1, Math.max(0, z >> shift)) * width;
        const beside = Math.min(width - 1, Math.max(0, column + (x & half ? 1 : -1)));
        const beyond = Math.min((height - 1) * width, Math.max(0, row + (z & half ? width : -width)));
        const at = (cell: number) => data[cell * CHANNELS + layer];
        return (at(column + row) * 9 + (at(beside + row) + at(column + beyond)) * 3 + at(beside + beyond)) / 4080;
    }
    /** Cells around a place, limited to the map. The same object every time. */
    private boxAround(x: number, z: number, reach: number): Box {
        const { box, cell } = this;
        box.left = Math.max(0, Math.floor((x - reach) / cell));
        box.right = Math.min(this.width - 1, Math.floor((x + reach) / cell));
        box.top = Math.max(0, Math.floor((z - reach) / cell));
        box.bottom = Math.min(this.height - 1, Math.floor((z + reach) / cell));
        return box;
    }
    /** @param isChanged Whether what is on the graphics card is outdated */
    private wakeBox(left: number, top: number, right: number, bottom: number, isChanged: boolean): void {
        const { size } = this;
        for (let pz = Math.floor(top / size); pz * size <= bottom; pz++) {
            for (let px = Math.floor(left / size); px * size <= right; px++) {
                this.wakeBlock(px, pz, isChanged);
            }
        }
    }
    private wakeBlock(px: number, pz: number, isChanged: boolean): void {
        const { blocks } = this, key = px + pz * this.pagesWide;
        let block = blocks.get(key);
        if (!block) {
            blocks.set(key, (block = { px, pz, steppedAt: this.time, dueAt: this.time, sentAt: 0, isDirty: false, isFresh: false, isDone: false }));
        }
        block.isDone = false;
        block.isDirty ||= isChanged;
        block.isFresh ||= isChanged;
    }
    /** Up or down by chance, so that small steps add up to the right sum. */
    private round(value: number): number {
        return Math.floor(value + this.random());
    }
    private random(): number {
        this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0;
        return (this.seed >>> 8) / 16777216;
    }
}
/** Whether rushes rather than grass are at home in a cell: in a hole with water and on its bank, or where it is so deep that it never dries. */
function isMarshy({ relief, grit, damp }: TerrainPage, i: number): boolean {
    return grit[i] > 0 && relief[i] < rules.RUSH_BANK && (relief[i] < rules.RUSH_PIT
        || damp[i] > WET || damp[i - BANK] > WET || damp[i + BANK] > WET || damp[i - BANK * STRIDE] > WET || damp[i + BANK * STRIDE] > WET);
}
