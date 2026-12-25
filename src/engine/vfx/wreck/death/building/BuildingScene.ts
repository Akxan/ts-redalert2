import { fallSeconds, PACE } from "@/engine/view3d/things/proportions";
import type { BodyType } from "../../../core/BodyPool";
import { Ring, type GroundZero } from "../../../core/GroundZeros";
import type { LightColor } from "../../../core/VfxKit";
import type { BlastKind } from "../../../core/VfxSignals";
import type { ShellArt } from "../../art/shellArt";
import type { Piece, PieceOptions } from "../../solid/Piece";
import { directions } from "../../solid/directions";
import { createFrame } from "../../solid/frame";
import { createFloor, createRooms, type RoomPlane } from "../../solid/rooms";
import { fromDirection, rotateBy, turnVector, yaw, type Rotation } from "../../solid/rotation";
import { separate, shatterSolid } from "../../solid/carve";
import type { Part, Place } from "../../solid/Solid";
import { VOXEL } from "../../units";
import type { WreckTools } from "../../WreckTools";
import { getRazing, getSinge, type Blow } from "../blow";
import type { BuildingDeath } from "../BuildingCollapse";
import { getDustRow, getFabricTypes, getMaterial } from "../fabric";
import { Block, type Spot } from "./Block";
import { pileUp } from "./heaps";
const TILE = 256;
const LEVEL = 104.5;
/** Pixels on each side that the picture of a standing part may have. */
const LARGEST_PART = 246;
/** Share of the heat that flying pieces keep after one second. */
const COOLING = 0.4;
/** Soot and dirt on every broken piece, of 255. */
const DIRT = [25, 105] as const;
/** Seconds the remains lie on the ground, and how much longer if they are models. */
const KEEP_SECONDS = 24;
const SKIN_KEEP = 3.4;
/** The yard of a building goes with its rubble. */
const YARD_SECONDS = 172;
/** Share of its height that is left when a block has gone down, and of its weight that the storeys below still carry while they break. */
const REST = 0.14;
const CRUSHING = 0.3;
/** A piece of a building that was cut out of its model is about so large, in square voxels. */
const CHUNK = 950;
const LEAST_CHUNKS = 5;
/** Share of the room for pieces that one building may take. */
const MOST_CHUNKS = 0.42;
/** The strongest explosions take many at once, so each gets this many at most, and as many more for its size. */
const BLASTED_CHUNKS = 9;
/** Its foundation breaks into so many slabs, which tilt by this angle in radians and go so many world units with the pressure. */
const SLABS = 3;
const TILT = [0.1, 0.42] as const;
const PUSHED = [20, 170] as const;
const SLAB_SOOT = 0.8;
/** How often a large piece breaks again when it hits the ground. */
const BREAKING = 0.6;
/** Rubble grows no longer than this, in seconds. The walls still hide it then. */
const PILING = 1.3;
const HEAP_SECONDS = 62;
/** Later the rubble covers it. */
const FLOOR_SECONDS = 5;
/** Pixels that a chimney is in front of its building, across which it falls. */
const SPIRE_NEARER = 60;
/** Voxels from which on a piece breaks again when it hits the ground. */
const BREAKABLE = 420;
/** Steps of a motion, more often than pictures are drawn. */
const STEPS_PER_SECOND = 60;
/** So many places on it are looked at to find one at the right height. */
const TRIES = 6;
export interface BuildingEnd extends BuildingDeath {
    blow: Blow;
}
/** How something is put in the place of the building. */
type Look = Partial<Pick<PieceOptions, "behind" | "heat" | "soot" | "rust" | "mud" | "cover">> & Partial<Pick<Piece, "cooling">> & {
    /** Turned within the space of the building. */
    turn?: Rotation;
};
/** Something on the roof of the building and where it stands in the world. */
export interface Standing {
    block: Block;
    place: Place;
}
/** A building that comes to its end, still standing at first, and everything that can happen to it. */
export class BuildingScene {
    /** Middle of its footprint on the ground. */
    readonly foot: Place;
    /** In tiles. */
    readonly tiles: number;
    /** 1 = a building on four tiles. */
    readonly size: number;
    /** Was it cut out of its model? */
    readonly isSkinned: boolean;
    private startedAt = 0;
    /**
     * @param spires What sticks out of its roof, it still belongs to the whole
     * @param look What the weather and the war have done to it
     * @param inside Floors and walls between the rooms of a model, they still belong to the whole
     */
    constructor(readonly tools: WreckTools, readonly shell: ShellArt, readonly row: number, readonly end: BuildingEnd, readonly whole: Block,
        private spires: Standing[], private readonly look: Look = {}, private inside?: Block) {
        this.isSkinned = !!shell.whole.solid.skin;
        this.foot = whole.foot;
        this.tiles = (end.width * end.depth) / (TILE * TILE);
        this.size = Math.sqrt(this.tiles) / 2;
    }
    /**
     * Builds it out of voxels exactly where the match showed it. Undefined if there is no room for it.
     * @param row Of the palette of solids. Every part of it takes this row for itself
     */
    static create(tools: WreckTools, shell: ShellArt, row: number, end: BuildingEnd): BuildingScene | undefined {
        // The model stands exactly where the match showed it.
        const figure = end.look?.figure, { x: left, y, z: top } = figure?.isVisible ? figure.place : end;
        const foot = { x: left + end.width / 2, y, z: top + end.depth / 2 };
        // What lies flat gets its soot when it is torn apart.
        const singe = getRazing(end) ? 0 : getSinge(end);
        const look: Look = figure ? { rust: figure.rust, mud: figure.mud, soot: Math.max(figure.soot, singe), cover: figure } : singe ? { soot: singe } : {};
        const { solids } = tools, area = shell.whole.solid.size + (shell.inside?.solid.size ?? 0);
        const isRazed = !!getRazing(end), tiles = (end.width * end.depth) / (TILE * TILE);
        const most = isRazed ? BLASTED_CHUNKS + tiles : Infinity;
        const chunks = Math.max(LEAST_CHUNKS, Math.round(Math.min(area / CHUNK, solids.space * MOST_CHUNKS, most)));
        solids.makeRoom(shell.whole.solid.skin ? chunks : 0);
        const whole = raise(tools, end, foot, row, shell.whole, shell.height, look);
        if (!whole) {
            return undefined;
        }
        const inside = shell.inside && raise(tools, end, foot, row, shell.inside, shell.height, look);
        const spires = shell.spires.flatMap(({ part, foot: at }): Standing[] => {
            const block = raise(tools, end, foot, row, part, part.solid.half[2] * 2, { ...look, behind: -SPIRE_NEARER })?.hingeAt(at);
            return block ? [{ block, place: toWorld(foot, at) }] : [];
        });
        if (shell.gun) {
            const { part: { solid, center }, foot: at } = shell.gun, turn = yaw((end.gunDirection ?? 0) + 90);
            const { x, y: left, z } = turnVector(turn, center.x - at.x, center.y - at.y, center.z - at.z);
            const block = raise(tools, end, foot, row, { solid, center: { x: at.x + x, y: at.y + left, z: at.z + z } }, solid.half[2] * 2, { ...look, turn })?.hingeAt(at);
            spires.push(...block ? [{ block, place: toWorld(foot, at) }] : []);
        }
        if (whole.pieces[0].isSkinned) {
            // Now it can come apart anywhere, without another model for every step.
            const share = shell.whole.solid.size / area;
            whole.fracture(chunks * share);
            inside?.fracture(chunks * (1 - share));
        }
        inside && whole.join(inside);
        spires.forEach(({ block }) => whole.join(block));
        const scene = new BuildingScene(tools, shell, row, end, whole, spires, look, inside);
        if (!isRazed) {
            end.load ? scene.dropYard() : scene.leaveYard();
        }
        return scene;
    }
    /** @param collapse One of the ways in which it can come down */
    start(collapse: (scene: BuildingScene) => void): void {
        this.startedAt = this.tools.schedule.now;
        collapse(this);
    }
    get random() {
        return this.tools.ctx.random;
    }
    /** Height in world units. */
    get height(): number {
        return this.shell.height * VOXEL;
    }
    /** Height of its walls in voxels, towers and masts can be higher. */
    get wallHeight(): number {
        return Math.min(this.shell.height, (Math.max(1, this.end.levels) * LEVEL) / VOXEL);
    }
    /** Seconds in which a block goes down on its own ground floor. */
    getFall(block: Block, rest = REST): number {
        return fallSeconds(block.top * VOXEL * (1 - rest), CRUSHING);
    }
    /** The floors of a model stay behind when the whole falls, or go down with something else. */
    takeInside(): Block | undefined {
        const { inside } = this;
        this.inside = undefined;
        if (inside) {
            this.whole.part(inside);
        }
        return inside;
    }
    /** The chimneys, masts and statues that nothing has happened to yet. */
    takeSpires(): Standing[] {
        return this.spires.splice(0);
    }
    /** Lets one of them move for itself. */
    partSpire({ block }: Standing): void {
        this.whole.part(block);
        block.shift(0, 0);
        block.dim(1);
    }
    after(seconds: number, run: () => void): void {
        this.tools.schedule.after(seconds, run);
    }
    during(seconds: number, perSecond: number, run: (progress: number) => void): void {
        this.tools.schedule.during(seconds, perSecond, run);
    }
    /** Moves something in small steps, `run` gets the share of the time that has passed. */
    animate(seconds: number, run: (progress: number) => void): void {
        this.during(seconds, STEPS_PER_SECOND, run);
        this.after(seconds, () => run(1));
    }
    /** Somewhere along the edge of its footprint. Most of the time where it can be seen. */
    pickWall(up = this.random.range(0.1, 0.8)): Spot {
        const { random, end: { x, z, width, depth }, foot, height } = this;
        const isLeft = random.chance(width / (width + depth));
        const isFar = random.chance(0.2);
        const share = random.range(0.08, 0.92);
        const y = foot.y + up * Math.min(height, this.end.levels * LEVEL);
        return isLeft ? { x: x + width * share, y, z: isFar ? z : z + depth, outX: 0, outZ: isFar ? -1 : 1, up }
            : { x: isFar ? x : x + width, y, z: z + depth * share, outX: isFar ? -1 : 1, outZ: 0, up };
    }
    /** Somewhere on the ground that it covers. */
    pickGround(share = 0.8): Place {
        const { random, end: { width, depth }, foot } = this;
        return { x: foot.x + random.spread(0.5) * width * share, y: foot.y, z: foot.z + random.spread(0.5) * depth * share };
    }
    /**
     * Somewhere on it, exactly where its picture shows something.
     * @param up Share of its height at which that should be, 1 = as high as possible
     */
    pickSurface(up = 1): Spot {
        const { random, isSkinned, shell: { whole: { solid: { places, facings, count }, center }, height } } = this;
        let best = 0;
        let least = Infinity;
        for (let n = TRIES; n > 0; n--) {
            const voxel = random.int(0, count - 1);
            const facing = facings[voxel] * 3;
            // The front and the left side of a picture are turned away from the viewer.
            const isHidden = !isSkinned && directions[facing] + directions[facing + 1] > 0;
            const off = Math.abs(places[voxel * 3 + 2] + center.z - up * height) + (isHidden ? height : 0);
            if (off < least) {
                best = voxel;
                least = off;
            }
        }
        return this.locate(best);
    }
    /** A window or a door, or somewhere on it if it has none. */
    pickOpening(): Spot {
        const { random, shell: { openings } } = this;
        return openings.length ? this.locate(openings[random.int(0, openings.length - 1)]) : this.pickSurface(random.range(0.1, 0.7));
    }
    boom(power: number, { x, y, z }: Place, kind: BlastKind = "building"): void {
        // The first explosion of a building full of explosives comes from its own weapon.
        if (this.end.hasBlast || this.tools.schedule.now > this.startedAt) {
            this.tools.ctx.signals.blast.emit({ x, y, z, power, kind });
        }
    }
    /** Charges that go off one after the other. */
    charges(seconds: number, count: number, power: number, up?: number): void {
        for (let i = 0; i < count; i++) {
            this.after((seconds * (i + this.random.next() * 0.7)) / count, () => {
                const spot = this.pickWall(up);
                this.boom(power, spot);
                this.blowDust(spot, 3);
                this.glass(4, spot);
            });
        }
    }
    shake(block: Block, seconds: number, pixels = 1): void {
        const { random } = this;
        this.during(seconds, 26, () => block.shift(random.int(-pixels, pixels) * VOXEL, random.int(0, pixels) * VOXEL * 0.6));
        this.after(seconds, () => block.shift(0, 0));
    }
    /** Its lamps go on and off as the power fails. */
    flicker(block: Block, seconds: number): void {
        this.during(seconds, 14, (progress) => block.dim(this.random.chance(0.35 + progress * 0.3) ? 0.5 : 1));
        this.after(seconds, () => block.dim(1));
    }
    /** Fire that shoots out of the windows. */
    jets(seconds: number, perSecond: number, strength = 1): void {
        const { ctx: { particles, random }, debris } = this.tools;
        for (let n = Math.max(1, Math.round(perSecond * seconds)); n > 0; n--) {
            const spot = this.pickOpening();
            this.after(random.next() * seconds, () => this.during(random.range(0.25, 0.6), 34, (progress) => {
                const speed = (1 - progress * 0.6) * strength * random.range(260, 520);
                particles.spawn(debris.fireTrail, spot.x, spot.y + random.spread(12), spot.z,
                    spot.outX * speed + random.spread(40), random.range(20, 160), spot.outZ * speed + random.spread(40), 1, -1, random.range(0.2, 0.45));
            }));
        }
    }
    /** Flames all over it. */
    burn(seconds: number, perSecond: number): void {
        const { ctx: { particles, kit, random, amount } } = this.tools;
        this.during(seconds, amount(perSecond * this.size), () => {
            const { x, y, z } = this.pickSurface(random.range(0.2, 1.2));
            const isFlame = random.chance(0.7);
            particles.spawn(isFlame ? kit.flame : kit.blackSmoke, x, y + 8, z, random.spread(20), isFlame ? 80 : 210, random.spread(20), !isFlame && random.chance(0.4) ? 2 : 1);
        });
    }
    glass(count: number, place?: Place): void {
        const { ctx: { particles, random, amount }, debris } = this.tools;
        for (let n = amount(count); n > 0; n--) {
            const spot = this.pickOpening();
            const { x, y, z } = place ?? spot;
            const speed = random.range(120, 420);
            particles.spawn(debris.glass, x, y, z, spot.outX * speed + random.spread(130), random.range(60, 360), spot.outZ * speed + random.spread(130));
        }
    }
    /** Discharges that crawl over it. `from` and `to` are shares of its height. */
    arcs(count: number, from = 0.1, to = 1): void {
        const { ctx: { particles, kit, palette }, effects } = this.tools;
        const { random } = this;
        for (let n = count; n > 0; n--) {
            const { x, y, z } = this.pickSurface(random.range(from, to));
            particles.spawn(effects.arc, x, y, z);
            if (random.chance(0.3)) {
                kit.flash(x, y, z, 260, "electric", 0.1, 0.8);
                kit.burst(kit.spark, 3, x, y, z, 300, 360, 1, palette.row("electric"));
            }
        }
    }
    flash(place: Place, radius: number, color: LightColor, seconds: number, strength = 1): void {
        this.tools.ctx.kit.flash(place.x, place.y, place.z, radius, color, seconds, strength);
    }
    /**
     * Small pieces of what it was made of, some of them from its picture.
     * @param middle They fly away from there
     */
    fling(count: number, getPlace: () => Place, reach: number, rise: number, middle: Pick<Place, "x" | "z"> = this.foot): void {
        const { ctx: { random, bodies, amount }, debris, art } = this.tools;
        const { end: { look, color, fabric } } = this, isRazed = !!getRazing(this.end), singe = getSinge(this.end);
        const types = getFabricTypes(debris, fabric, isRazed), charred = singe ? getFabricTypes(debris, fabric, true) : types;
        const own = look && !singe ? art.getFragments(look) : undefined;
        const row = look && art.getRow(look, color);
        const paint = art.getPaintRow(color);
        for (let n = amount(count); n > 0; n--) {
            const { x, y, z } = getPlace();
            const flat = Math.hypot(x - middle.x, z - middle.z) || 1;
            const speed = PACE * reach * random.range(0.2, 1);
            const isOwn = own && row !== undefined && random.chance(0.45);
            bodies.spawn(isOwn ? own : random.pick(singe && random.chance(singe) ? charred : types), x, y, z, ((x - middle.x) / flat) * speed + random.spread(PACE * reach * 0.3), PACE * rise * random.range(0.3, 1),
                ((z - middle.z) / flat) * speed + random.spread(PACE * reach * 0.3), -1, isOwn ? row : paint);
        }
    }
    /** Things from inside. */
    spillGoods(count: number, isBurning = false): void {
        const { ctx: { random, bodies, particles, amount }, goods } = this.tools;
        const { purpose } = this.end;
        const furniture = isBurning || getSinge(this.end) ? goods.burningFurniture : goods.furniture;
        const types: BodyType[] = purpose === "house" ? [goods.tile, goods.tile, furniture] : purpose === "tanks" ? [goods.drum] : purpose === "hall" ? [furniture] : [];
        for (let n = types.length ? amount(count) : 0; n > 0; n--) {
            const { x, y, z, outX, outZ } = this.pickWall(random.range(0.3, 1));
            const speed = random.range(25, 175);
            bodies.spawn(random.pick(types), x, y, z, outX * speed + random.spread(50), random.range(35, 245), outZ * speed + random.spread(50));
        }
        for (let n = purpose === "house" || purpose === "hall" ? amount(count) : 0; n > 0; n--) {
            const { x, y, z } = this.pickSurface();
            particles.spawn(goods.paper, x, y, z, random.spread(260), random.range(160, 620), random.spread(260));
        }
    }
    /** Dust pressed out of a wall. */
    blowDust({ x, y, z, outX, outZ }: Spot, count: number): void {
        const { ctx: { particles, random, amount }, debris } = this.tools;
        for (let n = amount(count * this.dryness); n > 0; n--) {
            const speed = random.range(120, 380);
            particles.spawn(debris.rollingDust, x, y, z, outX * speed + random.spread(50), random.range(-30, 60), outZ * speed + random.spread(50), 1, this.dustRow);
        }
    }
    /** A ring of dust that runs through the streets. */
    rollDust(strength: number, place: Place = this.foot): void {
        const { end: { width, depth }, tiles } = this;
        this.tools.dust.spread({
            x: place.x, z: place.z, width: width * 0.4, depth: depth * 0.4, speed: (460 + 100 * Math.sqrt(tiles)) * strength,
            count: (7 + tiles * 1.4) * strength * this.dryness, size: tiles >= 4 ? 2 : 1, row: this.dustRow,
        });
    }
    /** Dust that rises where it stood and hides the ruin for a moment. */
    raiseDust(count: number, rise = 120): void {
        const { ctx: { particles, random, amount, palette }, debris } = this.tools;
        for (let n = amount(count * this.dryness); n > 0; n--) {
            const { x, y, z } = this.pickGround(1);
            particles.spawn(debris.rollingDust, x, y + random.range(20, 110), z, random.spread(90), random.range(0.4, 1) * rise, random.spread(90),
                this.tiles >= 3 ? 2 : 1, random.chance(0.18) ? palette.row("smoke") : this.dustRow, random.range(0.8, 1.7));
        }
    }
    /**
     * Lets a block go down floor by floor into its own dust until this share of it is left.
     * @param options.spread How far its walls are pushed aside, 1 = as far as nothing holds them
     * @returns Seconds it takes
     */
    goDown(block: Block, { angle = 0.05, rest = REST, dirX = 1, dirZ = 0, spread = 1 } = {}): number {
        const { random } = this;
        const { top } = block;
        const seconds = this.getFall(block, rest);
        const floors = Math.max(2, Math.round(top / 17));
        const depth = top * VOXEL * (1 - rest);
        const middle = toWorld(this.foot, { ...block.center, z: 0 });
        this.giveWay(seconds, top / this.shell.height, middle);
        this.animate(seconds, (progress) => {
            // Every floor holds for a moment before it gives way.
            const fallen = progress * progress * floors;
            const sunk = ((Math.floor(fallen) + Math.pow(fallen % 1, 1.3)) / floors) * depth;
            block.move({ dirX, dirZ, angle: angle * progress, sunk });
            this.crush(block, spread);
            if (random.chance(0.7)) {
                this.blowDust(this.pickWall(0.05), 1 + 2.2 * progress);
            }
        });
        for (const [share, strength] of [[0.3, 0.7], [0.8, 1]]) {
            this.after(seconds * share, () => this.rollDust(strength, middle));
        }
        this.during(seconds, 5, (progress) => this.clatter(400 + 500 * progress));
        this.after(seconds, () => {
            this.raiseDust(8 * this.size + 3);
            this.release(block, 4 + this.tiles * 0.6, ({ outX, outZ }) => ({
                vx: outX * random.range(20, 120) * spread, vy: random.range(25, 150), vz: outZ * random.range(20, 120) * spread, wx: random.spread(1.5), wz: random.spread(1.5),
            }));
        });
        return seconds;
    }
    /** What a block presses into the ground breaks out of it to the side, and stays there with the rubble. Of a picture nothing is left of that. */
    crush(block: Block, spread = 1): void {
        if (!this.isSkinned) {
            return;
        }
        const { random } = this;
        const pieces = block.crush(({ outX, outZ }) => {
            const push = random.range(20, 190) * spread, turn = random.range(0.1, 1.1) * spread;
            return { ...this.getRubble(), vx: outX * push, vy: random.range(0, 90), vz: outZ * push, wx: outZ * turn, wy: random.spread(0.5), wz: -outX * turn };
        });
        pieces.forEach((piece) => piece.cooling = COOLING);
    }
    /**
     * Breaks a block into pieces of a wall that fall, break again on the ground and stay there for a while.
     * @param count Of its pieces, 1 = it stays whole until it hits the ground
     */
    release(block: Block, count: number, getOptions: (spot: Spot) => Partial<PieceOptions>, glow = 0): Piece[] {
        const { random, tools: { ctx: { amount } } } = this;
        const pieces = block.shatter(count > 1 ? Math.max(2, amount(count)) : 1, (spot) => ({ ...this.getRubble(), ...getOptions(spot) }), glow);
        for (const piece of pieces) {
            piece.cooling = COOLING;
            piece.wear.soot = Math.max(piece.wear.soot, random.range(...DIRT));
        }
        return pieces;
    }
    /** What all pieces of its walls have in common. */
    private getRubble(): Partial<PieceOptions> {
        const { random, isSkinned, end: { fabric } } = this;
        return {
            material: getMaterial(fabric), friction: 0.7, bounce: 0.12, keep: (KEEP_SECONDS + random.range(-6, 14)) * (isSkinned ? SKIN_KEEP : 1),
            burn: random.chance(0.12) ? random.range(3, 8) : 0, flutter: fabric === "steel" ? 0.08 : 0, onStrike: (piece, speed) => this.smash(piece, speed),
        };
    }
    /** The floor inside, for whoever loses its roof. Not in the first frame, that has enough to do. A model has left its own one with its yard. */
    layFloor(): void {
        if (this.isSkinned || this.end.load) {
            return;
        }
        this.after(0.1, () => {
            const { tools: { solids }, end: { width, depth }, shell: { whole }, foot, row, random } = this;
            const scale = (0.94 / VOXEL) * Math.min(1, LARGEST_PART / (((width + depth) / VOXEL) * Math.SQRT1_2));
            const floor = createFloor(depth * scale, width * scale, whole, random);
            if (floor) {
                solids.palette.share(row);
                solids.add({
                    members: [{ solid: floor.solid, x: 0, y: 0, z: 0 }], row, rotation: fromDirection(0), isFixed: true, keep: FLOOR_SECONDS,
                    ...toWorld(foot, floor.center),
                });
            }
        });
    }
    /** The frame that a fire leaves of it, inside of the walls. */
    createFrame(): Block | undefined {
        const { end: { width, depth }, shell: { whole, frame: beams }, random, look } = this;
        const height = this.wallHeight * 0.94;
        if (this.isSkinned) {
            return beams && this.raise(beams, this.shell.height, { ...look, heat: 1, cooling: 0.8, soot: 0.8 });
        }
        const frame = createFrame((depth / VOXEL) * 0.88, (width / VOXEL) * 0.88, height, whole, random);
        return frame && this.raise(frame, height, { behind: 26, heat: 1, cooling: 0.8 });
    }
    /** The rooms along its rear walls, hidden as long as those in front of them stand. */
    createRear(heat = 0): Block | undefined {
        const { end: { width, depth }, wallHeight } = this;
        if (this.isSkinned) {
            // A model has its rooms already.
            const inside = this.takeInside();
            inside?.heat(heat, 0.85);
            return inside;
        }
        const front = (depth / 2 / VOXEL) * 0.94;
        const left = (width / 2 / VOXEL) * 0.94;
        return this.createRooms([{ axis: 0, at: front, from: -left, to: left }, { axis: 1, at: left, from: -front, to: front }], wallHeight * 0.95, { behind: 60, heat, cooling: 0.85 });
    }
    /** Rooms cut open along one plane. */
    createSection(axis: 0 | 1, at: number, heat = 0): Block | undefined {
        const { end: { width, depth }, wallHeight } = this;
        if (this.isSkinned) {
            return undefined;
        }
        const half = ((axis ? depth : width) / 2 / VOXEL) * 0.96;
        return this.createRooms([{ axis, at, from: -half, to: half }], wallHeight * 1.05, { behind: -4, heat, cooling: 0.85 });
    }
    /**
     * What is left: rubble in its own colours, soot on the ground.
     * @param fires How much burns on it, 1 = as after most ways
     */
    settle(seconds = 0.4, fires = 1): void {
        const { random, tools: { ctx: { terrain, ground, zeros }, fires: burning, solids }, foot, tiles, row, shell, end } = this;
        if (!shell.heap && !ground.isWater(foot.x, foot.z)) {
            pileUp(this.tools, end, shell.height, Math.min(seconds, PILING));
        }
        else if (shell.heap && !end.leavesRuin && !end.load && !ground.isWater(foot.x, foot.z)) {
            const { solid, center } = shell.heap;
            solids.palette.share(row);
            const heap = solids.add({
                members: [{ solid, x: 0, y: 0, z: 0 }], row, rotation: fromDirection(random.chance(0.5) ? 0 : 180), isFixed: true, floor: foot.y,
                ...toWorld(foot, center),
                soot: Math.max(getSinge(end), random.range(0.25, 0.5)), heat: Math.min(1, fires * 0.6), keep: HEAP_SECONDS + random.range(0, 24), material: getMaterial(end.fabric),
            });
            if (heap) {
                heap.isLined = true;
                heap.cooling = 0.94;
                // It grows while the building comes down on it.
                const height = solid.half[2] * 2 * VOXEL;
                heap.sinkTo(height);
                this.animate(seconds, (progress) => heap.sinkTo(height * (1 - progress)));
            }
        }
        this.after(seconds, () => {
            terrain.scorch(foot.x, foot.z, 90 + 60 * Math.sqrt(tiles), 0.6);
            if (end.load) {
                // All of it lies there now and goes down with the earth.
                zeros.relieve(end.load);
                return;
            }
            for (let n = Math.min(4, Math.round((0.6 + tiles / 3) * fires)); n > 0; n--) {
                const { x, z } = this.pickGround(0.7);
                if (!ground.isWater(x, z)) {
                    burning.add({ x, y: ground.groundY(x, z) + 30, z, size: tiles > 1 ? random.range(0.7, 1.25) : 0.6, seconds: random.range(14, 26), isOily: random.chance(0.4) });
                }
            }
        });
    }
    /**
     * Lets everybody hear that a part of it loses its hold.
     * @param seconds Until it hits the ground
     * @param share Of the whole building, about
     * @param place Where it comes down
     */
    giveWay(seconds: number, share: number, { x, y, z }: Place = this.foot): void {
        this.tools.ctx.signals.downfall.emit({ x, y, z, what: "house", fabric: this.end.fabric, size: this.size * Math.min(1, share), seconds });
    }
    clatter(speed: number): void {
        const { ctx: { signals, ground } } = this.tools;
        const { x, y, z } = this.pickGround();
        signals.clatter.emit({ x, y, z, speed, material: getMaterial(this.end.fabric), surface: ground.surfaceAt(x, z, y) });
    }
    /** The ground around a building and its lowest floor belong to its model, but they do not fall with it. */
    private leaveYard(): void {
        const { shell: { ground, floor }, tools: { solids }, foot, row, end, random, look: { soot = 0, ...look } } = this;
        const keep = YARD_SECONDS + random.spread(20);
        for (const part of end.leavesRuin ? [] : [ground, floor]) {
            if (part) {
                solids.palette.share(row);
                solids.add({
                    members: [{ solid: part.solid, x: 0, y: 0, z: 0 }], row, rotation: fromDirection(0), isFixed: true, floor: foot.y, ...look,
                    ...toWorld(foot, part.center),
                    soot: Math.max(soot, 0.3), keep, material: getMaterial(end.fabric),
                });
            }
        }
    }
    /** The same on earth that will not hold: it breaks, and its slabs lie loose. */
    private dropYard(): void {
        const { shell: { ground, floor }, tools: { solids }, foot, row, end, random, look: { soot = 0, ...look } } = this;
        for (const part of [ground, floor]) {
            for (const { solid, center: { x, y, z } } of part ? shatterSolid(part.solid, SLABS, random, 0) : []) {
                solids.palette.share(row);
                solids.add({
                    members: [{ solid, x: 0, y: 0, z: 0 }], row, rotation: fromDirection(0), ...look,
                    ...toWorld(foot, { x: part!.center.x + x, y: part!.center.y + y, z: part!.center.z + z }),
                    soot: Math.max(soot, 0.3), keep: (KEEP_SECONDS + random.range(-6, 14)) * SKIN_KEEP, material: getMaterial(end.fabric), friction: 0.75, bounce: 0.05,
                });
            }
        }
    }
    /** The pressure gets below the foundation: its slabs break, tilt and are pushed away from the centre. */
    breakYard(zero: GroundZero): void {
        const { shell: { ground, floor }, tools: { solids, ctx: { ground: land } }, foot, row, end, random, look } = this;
        for (const part of [ground, floor]) {
            const count = part ? Math.min(SLABS, solids.yardRoom) : 0;
            for (const { solid, center: { x, y, z } } of count ? shatterSolid(part!.solid, count, random, 0) : []) {
                const place = toWorld(foot, { x: part!.center.x + x, y: part!.center.y + y, z: part!.center.z + z }), way = random.range(...PUSHED);
                const { dirX, dirZ } = zero.pushAt(place.x, place.z, 0), turn = random.range(...TILT), aside = random.spread(turn);
                const atX = place.x + dirX * way, atZ = place.z + dirZ * way, rotation = fromDirection(0);
                if (zero.ringAt(atX, atZ) === Ring.Core || land.isWater(atX, atZ)) {
                    continue;
                }
                // The end that faces the centre is lifted, the other one digs in.
                rotateBy(rotation, dirZ * turn + dirX * aside, random.spread(0.2), -dirX * turn + dirZ * aside);
                solids.palette.share(row);
                solids.add({
                    members: [{ solid, x: 0, y: 0, z: 0 }], row, rotation, isFixed: true, ...look, x: atX, y: place.y + Math.sin(turn) * solid.radius * VOXEL * 0.2, z: atZ,
                    soot: SLAB_SOOT, keep: YARD_SECONDS + random.spread(20), material: getMaterial(end.fabric),
                });
            }
        }
    }
    private createRooms(planes: RoomPlane[], height: number, look: Look): Block | undefined {
        const rooms = createRooms(planes, height, this.shell.whole, this.random);
        return rooms && this.raise(rooms, height, look);
    }
    private raise(part: Part, height: number, look: Look): Block | undefined {
        const { tools, end, foot, row } = this;
        return raise(tools, end, foot, row, part, height, look);
    }
    private get dustRow(): number {
        return getDustRow(this.tools.ctx.palette, this.end.fabric);
    }
    /** Rain binds most of the dust. */
    private get dryness(): number {
        const { wetness, rain } = this.tools.ctx.weather;
        return 1 - 0.75 * Math.max(wetness, rain);
    }
    private locate(voxel: number): Spot {
        const { foot, shell: { whole: { solid: { places, facings }, center }, height } } = this;
        const place = { x: center.x + places[voxel * 3], y: center.y + places[voxel * 3 + 1], z: center.z + places[voxel * 3 + 2] };
        const facing = facings[voxel] * 3;
        const out = turnVector(fromDirection(0), directions[facing], directions[facing + 1], directions[facing + 2]);
        return { ...toWorld(foot, place), outX: out.x, outZ: out.z, up: place.z / height };
    }
    /** A large piece breaks when it hits the ground. */
    private smash(piece: Piece, speed: number): void {
        const { random, tools: { solids, debris, ctx } } = this;
        const { x, z } = piece.body;
        const floor = ctx.ground.floorY(x, z, piece.body.y);
        const { solid } = piece.members[0];
        debris.puff(x, floor, z, piece.reach * 1.6);
        this.fling(solid.size / 260, () => ({ x: x + random.spread(piece.reach * 5), y: floor + 20, z: z + random.spread(piece.reach * 5) }), 190, 330);
        const count = Math.min(4, Math.round(solid.size / BREAKABLE), Math.round(speed / 190));
        if (count < 2 || solids.room < count || (piece.isSkinned && !random.chance(BREAKING))) {
            return;
        }
        const { vx, vz } = piece.body;
        solids.divide(piece, shatterSolid(solid, count, random, 0), ({ center }) => {
            const out = turnVector(piece.body.rotation, center.x, center.y, center.z);
            const flat = Math.hypot(out.x, out.z) || 1;
            const push = PACE * random.range(30, 130);
            return {
                vx: vx * 0.5 + (out.x / flat) * push, vy: PACE * random.range(20, 140), vz: vz * 0.5 + (out.z / flat) * push,
                wx: PACE * random.spread(3), wy: PACE * random.spread(1), wz: PACE * random.spread(3),
                friction: 0.75, bounce: 0.1, keep: piece.keep + random.range(-4, 4), burn: 0,
            };
        });
    }
}
/** Lets something stand upright in the place of a building until it is moved. Undefined if there is no room for it. */
function raise(tools: WreckTools, { fabric }: BuildingEnd, foot: Place, row: number, part: Part, height: number, { cooling = 0.6, turn, ...look }: Look = {}): Block | undefined {
    const parts = fit(part);
    tools.solids.makeRoom(parts.length + 2);
    const placed = parts.flatMap(({ solid, center }): [Piece, Place][] => {
        tools.solids.palette.share(row);
        const piece = tools.solids.add({
            members: [{ solid, x: 0, y: 0, z: 0, turn }], row, rotation: fromDirection(0), isHeld: true, floor: foot.y, material: getMaterial(fabric),
            ...toWorld(foot, center), ...look,
        });
        return piece ? [[Object.assign(piece, { cooling }), center]] : [];
    });
    return placed.length ? new Block(tools, foot, placed, height) : undefined;
}
/** Where a place in the space of a building is. */
function toWorld(foot: Place, { x, y, z }: Place): Place {
    const place = turnVector(fromDirection(0), x, y, z);
    return { x: foot.x + place.x * VOXEL, y: foot.y + place.y * VOXEL, z: foot.z + place.z * VOXEL };
}
/** Cuts something in halves until every part fits into one picture. */
function fit(part: Part): Part[] {
    const { solid, center } = part;
    if (solid.skin || solid.radius * 2 <= LARGEST_PART) {
        return [{ solid: solid.clone(), center }];
    }
    const axis = solid.half.indexOf(Math.max(...solid.half));
    return separate(solid, (voxel) => solid.places[voxel * 3 + axis] > 0).flatMap((half) => half ? fit({
        solid: half.solid, center: { x: center.x + half.center.x, y: center.y + half.center.y, z: center.z + half.center.z },
    }) : []);
}
