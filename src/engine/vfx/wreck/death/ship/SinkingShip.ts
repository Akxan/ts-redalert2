import * as THREE from "three";
import { Film } from "../../../core/OpenWater";
import type { Crew } from "../../../sea/Crew";
import type { Jetsam } from "../../../sea/Jetsam";
import { WATER_DROP } from "@/engine/view3d/ground/waterShader";
import { PACE } from "@/engine/view3d/things/proportions";
import type { VehicleArt } from "../../art/vehicleArt";
import { SKIN_PAINTS } from "../../skin/skinPart";
import type { Part } from "../../solid/Solid";
import { VOXEL } from "../../units";
import type { WreckTools } from "../../WreckTools";
import type { ShipDeath } from "../ShipWreck";
import { toWorld } from "../VehicleWreck";
import type { DeckLoad } from "./DeckLoad";
import { Foundering, type Course } from "./Foundering";
import { Hulk, type HulkOptions } from "./Hulk";
import { getRotation } from "./HulkSkin";
import type { HullShape } from "./HullShape";
import type { DeckFire, ShipFx } from "./ShipFx";
import { getCargo, Vessel } from "./vessel";
/** What the ends of ships are put together from. */
export interface Dockyard {
    readonly tools: WreckTools;
    readonly fx: ShipFx;
    readonly jetsam: Jetsam;
    readonly crew: Crew;
    readonly deck: DeckLoad;
}
/** A place in the space of the ship: forward, up, to the right. */
export interface Spot {
    x: number;
    y: number;
    z: number;
}
/** The state in which a hull starts: speeds in radians and world units per second, height above the water. */
export type Nudge = Partial<Pick<Foundering, "pitchSpeed" | "rollSpeed" | "heaveSpeed" | "heave" | "pitch" | "roll">>;
interface Burning extends DeckFire {
    hulk: Hulk;
}
/** Explosions higher than this above the water are not smothered by it. */
const DRY_HEIGHT = 134;
/** Length of a destroyer. Smaller ships move faster. */
const USUAL_LENGTH = 460;
/** Something this much on its side beats the water with everything that stands on its deck. */
const FLAT = 1.2;
/** Speed that throws pieces to all sides, so that few of them fall back on the ship. */
const ASIDE = 230;
/** Radius of the hole that an explosion on deck tears into a model: at least, and for each unit of its power. In world units for a scale of 1. */
const HOLE = 13;
const HOLE_POWER = 30;
/** Speeds of the plates that fly out of it: away from the explosion, up, and radians per second. */
const CHUNKS = { out: 210, up: [230, 640], turn: 5 } as const;
/** Seconds that they stay where they fall on land. */
const CHUNK_SECONDS = 40;
/** Nothing keeps a wreck longer than this. */
const MOST_SECONDS = 45;
/** Seconds until the water puts out the fires on a hull that goes down. */
const QUENCH_SECONDS = 2;
/** Shares of the time that a hull still holds after which it groans. */
const GROANS = [0.25, 0.7];
/** Lifeboats that are let down, on average. */
const BOATS: Partial<Record<Vessel, number>> = { [Vessel.Warship]: 0.7, [Vessel.Carrier]: 1.6, [Vessel.Liner]: 3 };
const TAU = Math.PI * 2;
const at = new THREE.Vector3();
/** One ship and its end: the parts of its hull, what burns on them, and what is still to happen. */
export class SinkingShip {
    readonly hulks: Hulk[] = [];
    age = 0;
    private fires: Burning[] = [];
    private events: { at: number; run: () => void }[] = [];
    private drowned = new Set<Hulk>();
    /** @param keel Leave out for something that is not meant to swim */
    constructor(readonly yard: Dockyard, readonly death: ShipDeath, readonly shape: HullShape, private keel: THREE.BufferGeometry | undefined,
        readonly level: number, readonly yaw: number, private hasDepth: boolean) { }
    get length(): number {
        return this.shape.front - this.shape.rear;
    }
    get size(): number {
        return this.death.size;
    }
    /** How much larger than its model it is, 1 in the classic view. */
    get scale(): number {
        return this.shape.skin?.figure.scale ?? 1;
    }
    /** 1 = moves like a destroyer. */
    get pace(): number {
        return Math.min(2, Math.max(0.7, Math.sqrt(USUAL_LENGTH / this.length)));
    }
    after(seconds: number, run: () => void): void {
        this.events.push({ at: this.age + seconds, run });
    }
    /** Returns false when nothing of it is left. */
    update(dt: number): boolean {
        const { yard: { fx }, hulks } = this;
        this.age += dt;
        const due = this.events.filter((event) => event.at <= this.age);
        if (due.length) {
            this.events = this.events.filter((event) => event.at > this.age);
            due.forEach(({ run }) => run());
        }
        for (const hulk of hulks) {
            const { isInAir, roll } = hulk.motion;
            hulk.update(dt);
            if (isInAir && !hulk.motion.isInAir) {
                this.hitWater(hulk);
            }
            if (Math.abs(roll) < FLAT && Math.abs(hulk.motion.roll) >= FLAT) {
                this.slap(hulk);
            }
            fx.stir(hulk, dt);
        }
        this.fires = this.fires.filter((fire) => fx.burn(fire.hulk, fire, dt));
        for (const hulk of hulks.filter(({ isGone }) => isGone || this.age > MOST_SECONDS)) {
            hulk.dispose();
            hulks.splice(hulks.indexOf(hulk), 1);
            this.fires = this.fires.filter((fire) => fire.hulk !== hulk);
        }
        return hulks.length > 0 || (this.events.length > 0 && this.age < MOST_SECONDS);
    }
    dispose(): void {
        this.hulks.forEach((hulk) => hulk.dispose());
        this.hulks.length = this.fires.length = this.events.length = 0;
    }
    addHulk(course: Course, options: Partial<HulkOptions> = {}, nudge: Nudge = {}): Hulk {
        const { death: { x, z, vx = 0, vz = 0, vessel, planes = 0 }, shape, keel, level, yaw, yard } = this;
        // It starts the way it was seen last.
        const { pitch, roll, y, skin } = shape;
        // In the 3D view the water lies lower than the ground around it.
        const surface = skin ? level - WATER_DROP : level;
        const motion = Object.assign(new Foundering(course, this.pace), { heave: y - surface, pitch, roll, ...nudge });
        const hulk = new Hulk(yard.tools.ctx, {
            shape, keel, bottom: vessel === Vessel.Submarine || vessel === Vessel.Lander ? "black" : "red", motion, x, level: surface, z, yaw,
            vx: vx * 0.6, vz: vz * 0.6, hasDepth: this.hasDepth, ...options,
        });
        this.hulks.push(hulk);
        const { cut } = options, chunks = cut && skin?.broken?.chunks.splice(0);
        if (chunks?.length) {
            this.throwChunks(hulk, chunks, { x: cut!.x, y: 10, z: 0 }, 1.2);
        }
        yard.deck.park(hulk, Math.round((planes * (hulk.front - hulk.rear)) / this.length));
        this.after(course.holds + 0.8, () => this.drown(hulk));
        GROANS.forEach((share) => this.after(course.holds * share, () => this.groan(hulk)));
        return hulk;
    }
    /** Somewhere on the deck. `share` runs from 0 at the stern of the part to 1 at its bow. */
    deckAt(hulk: Hulk, share: number): Spot {
        const { random } = this.yard.tools.ctx;
        const x = hulk.rear + (hulk.front - hulk.rear) * share;
        const { half, top } = hulk.sliceAt(x);
        return { x, y: top * random.range(0.45, 0.85), z: random.spread(half * 0.5) };
    }
    ignite(hulk: Hulk, place: Spot, size: number, delay: number, seconds: number): void {
        this.after(delay, () => {
            const { x, y, z } = hulk.toWorld(place.x, place.y, place.z, at);
            const { course, age } = hulk.motion;
            this.fires.push({ ...place, hulk, size, left: seconds });
            this.yard.tools.ctx.signals.fire.emit({ x, y, z, size, seconds: Math.min(seconds, course.holds - age + QUENCH_SECONDS) });
        });
    }
    /** Something on board blows up. Below the water only the water rises. */
    explode(hulk: Hulk, place: Spot, power: number): void {
        const { ctx } = this.yard.tools;
        const { x, y, z } = hulk.toWorld(place.x, place.y, place.z, at);
        ctx.signals.blast.emit({ x, y: y > this.level ? Math.max(y, this.level + DRY_HEIGHT) : this.level, z, power, kind: "shell" });
        this.tear(hulk, place, power);
    }
    /** The model of the 3D view loses the plates around an explosion. */
    private tear(hulk: Hulk, place: Spot, power: number): void {
        const radius = (HOLE + HOLE_POWER * power) * this.scale;
        this.throwChunks(hulk, hulk.tear(place.x, place.y, place.z, radius), place, power);
    }
    /** @param chunks Pieces of its model, with their places in the space of the solid that it is */
    private throwChunks(hulk: Hulk, chunks: readonly Part[], from: Spot, power: number): void {
        const { yard: { tools: { ctx: { random }, art, solids } }, shape: { skin }, death: { look, color } } = this;
        const row = skin && look && chunks.length ? art.takeRow(solids.palette, look, SKIN_PAINTS.metal, color) : undefined;
        if (row === undefined) {
            return;
        }
        const { figure } = skin!, middle = hulk.toWorld(from.x, from.y, from.z);
        solids.makeRoom(chunks.length);
        for (const { solid, center } of chunks) {
            const { x, y, z } = hulk.toWorld(center.x * VOXEL, center.z * VOXEL, -center.y * VOXEL, at);
            const away = Math.hypot(x - middle.x, z - middle.z) || 1, speed = CHUNKS.out * PACE * random.range(0.4, 1.2) * Math.sqrt(power);
            const turn = () => random.spread(CHUNKS.turn) * PACE;
            solids.palette.share(row);
            solids.add({
                members: [{ solid, x: 0, y: 0, z: 0 }], row, rotation: getRotation(hulk.place), x, y, z,
                vx: ((x - middle.x) / away) * speed + random.spread(60) * PACE, vy: random.range(...CHUNKS.up) * PACE * Math.sqrt(power),
                vz: ((z - middle.z) / away) * speed + random.spread(60) * PACE, wx: turn(), wy: turn(), wz: turn(),
                soot: Math.max(0.35, figure.soot), heat: 1, rust: figure.rust, mud: figure.mud, cover: figure, burn: random.chance(0.4) ? random.range(2, 6) : 0,
                keep: CHUNK_SECONDS + random.spread(10),
            });
        }
        solids.palette.release(row);
    }
    /** The hit that finished it off, unless a weapon of its own makes the explosion. */
    strike(hulk: Hulk, place: Spot, power: number): void {
        if (this.death.hasBlast) {
            this.explode(hulk, place, power);
        }
        else {
            this.tear(hulk, place, power);
        }
    }
    /** A torpedo or a mine: the water goes up as high as the ship is long. */
    throwJet({ x, z }: { x: number; z: number }): void {
        const { ctx: { particles, signals, kit, amount }, debris } = this.yard.tools;
        particles.spawn(debris.jet, x, this.level, z);
        kit.burst(kit.droplet, amount(46), x, this.level + 40, z, 300, 1250);
        signals.splash.emit({ x, y: this.level, z, size: 6 });
        this.after(0.5, () => debris.plunge(x, this.level, z, 2.6));
    }
    /** An explosion so deep that no fire comes out of the water. */
    throwDome(x: number, z: number): void {
        const { ctx: { particles, signals, kit, amount }, debris } = this.yard.tools;
        particles.spawn(debris.dome, x, this.level, z);
        // Its light comes from below.
        kit.flash(x, this.level, z, 230, "electric", 0.35, 0.75);
        signals.splash.emit({ x, y: this.level, z, size: 4 });
        this.after(0.62, () => {
            kit.burst(kit.droplet, amount(30), x, this.level + 30, z, 420, 520);
            debris.plunge(x, this.level, z, 2.2);
        });
    }
    /** Pieces of the hull itself, and what lay on deck. `share` 1 = an explosion that tears everything off. */
    throwPieces(share: number, pictures: VehicleArt | undefined = this.findPictures()): void {
        const { yard: { tools: { ctx, art } }, death, level, scale } = this;
        const { random, bodies } = ctx;
        const row = death.look && art.getRow(death.look, death.color);
        if (!pictures || row === undefined) {
            return;
        }
        pictures.centers.forEach((center, i) => {
            if (random.chance(Math.min(1, ctx.amount(share * 2) / 2))) {
                const offset = toWorld(center, i < pictures.turretChunks ? death.direction : death.turretDirection ?? death.direction);
                const length = Math.hypot(offset.x, offset.z) || 1;
                const speed = random.range(45, 175);
                bodies.spawn(random.chance(0.45) ? pictures.burning : pictures.cold, death.x + offset.x * scale, level + offset.y * scale + 20, death.z + offset.z * scale,
                    (offset.x / length) * speed + random.spread(ASIDE), random.range(245, 520), (offset.z / length) * speed + random.spread(ASIDE), i, row);
            }
        });
    }
    /** Cargo and people that an explosion throws off the whole ship. */
    scatter(count: number, people: number, torn: number, force: number = 1): void {
        const { yard: { tools: { ctx }, jetsam, crew }, death: { x, z, vessel, crew: look }, level, length } = this;
        const wide = length * 0.28;
        jetsam.scatter(getCargo(vessel), ctx.amount(count), x, level + 50, z, wide, 220 * force, 370 * force);
        if (look) {
            crew.throwOut(look, ctx.amount(people), ctx.amount(torn), x, level + 50, z, wide, 150 * force, 350 * force);
        }
    }
    /** Things and people slide off the deck of a hull that lies on its side or stands on end. */
    slideOff(hulk: Hulk, count: number, people: number): void {
        const { yard: { tools: { ctx }, jetsam, crew }, death: { vessel, crew: look } } = this;
        const { random } = ctx;
        const drop = () => hulk.toWorld(...toTuple(this.deckAt(hulk, random.next())), at);
        for (let i = ctx.amount(count); i > 0; i--) {
            const { x, y, z } = drop();
            jetsam.scatter(getCargo(vessel), 1, x, Math.max(this.level + 12, y), z, 8, 55, 70);
        }
        for (let i = look ? ctx.amount(people) : 0; i > 0; i--) {
            const { x, y, z } = drop();
            crew.throwOut(look!, 1, 0, x, Math.max(this.level + 12, y), z, 8, 65, 115);
        }
    }
    /** Some of the crew had the time to let down a boat. */
    launchBoats(hulk: Hulk, from: number, until: number): void {
        const { yard: { tools: { ctx }, jetsam }, death: { vessel }, level, yaw } = this;
        const { random } = ctx;
        for (let i = ctx.amount(BOATS[vessel ?? Vessel.Warship] ?? 0); i > 0; i--) {
            this.after(random.range(from, until), () => {
                const side = random.pick([-1, 1]);
                const { x, half, deck } = random.pick(hulk.slices);
                hulk.toWorld(x, deck, side * half, at);
                const speed = side * random.range(40, 75);
                jetsam.throwOut("lifeboat", at.x, Math.max(level + 10, at.y), at.z, Math.sin(yaw) * speed, 35, Math.cos(yaw) * speed);
            });
        }
    }
    /** What was held below comes up later, each thing on its own. */
    surface(count: number, people: number, from: number, until: number): void {
        const { yard: { tools: { ctx }, jetsam, crew }, death: { x, z, vessel, crew: look }, level, length } = this;
        const { random, kit } = ctx;
        const rise = (run: (x: number, z: number) => void) => this.after(random.range(from, until), () =>
            run(x + random.spread(length * 0.3), z + random.spread(length * 0.3)));
        for (let i = ctx.amount(count); i > 0; i--) {
            rise((toX, toZ) => jetsam.surface(getCargo(vessel), toX, level, toZ));
        }
        for (let i = look ? ctx.amount(people) : 0; i > 0; i--) {
            rise((toX, toZ) => {
                kit.splash(toX, level, toZ, 0.6);
                crew.throwOut(look!, 1, 0, toX, level + 4, toZ, 0, 12, 35);
            });
        }
    }
    /** Oil burns on both sides of the hull and drifts away. */
    burnOil(count: number, size: number, from: number = 0.4, until: number = 3): void {
        const { ctx } = this.yard.tools;
        const { random } = ctx;
        for (let i = 0; i < count; i++) {
            this.after(random.range(from, until), () => {
                const { x, z } = this.hulks[i % (this.hulks.length || 1)] ?? this.death;
                const along = random.spread(this.length * 0.42);
                const aside = random.pick([-1, 1]) * (this.shape.half + random.range(40, 130));
                const spotX = x + Math.cos(this.yaw) * along + Math.sin(this.yaw) * aside;
                const spotZ = z - Math.sin(this.yaw) * along + Math.cos(this.yaw) * aside;
                ctx.water.spill(Film.Oil, spotX, spotZ, 0.5);
                ctx.water.ignite(spotX, spotZ, size * random.range(0.6, 1.1), random.range(16, 30));
            });
        }
    }
    /** The bunkers run out little by little. */
    leakOil(amount: number, seconds: number): void {
        const { ctx } = this.yard.tools;
        const portions = Math.max(3, Math.round(seconds / 1.6));
        for (let i = 0; i < portions; i++) {
            this.after(0.5 + (i / portions) * seconds, () => {
                const { x, z } = this.hulks[i % (this.hulks.length || 1)] ?? this.death;
                ctx.water.spill(Film.Oil, x + ctx.random.spread(this.length * 0.2), z + ctx.random.spread(this.length * 0.2), (amount * 2) / portions);
            });
        }
    }
    /** Direction in the space of the ship to where the shot came from: 1 = right, -1 = left. */
    getHitSide(): 1 | -1 {
        const { death: { x, z, from }, yaw, yard: { tools: { ctx } } } = this;
        if (!from) {
            return ctx.random.chance(0.5) ? 1 : -1;
        }
        return (from.x - x) * Math.sin(yaw) + (from.z - z) * Math.cos(yaw) > 0 ? 1 : -1;
    }
    findPictures(): VehicleArt | undefined {
        const { look } = this.death;
        return look && this.yard.tools.art.getVehicle(look);
    }
    /** It falls out of the air. */
    private hitWater(hulk: Hulk): void {
        const { ctx: { signals, kit, random, amount }, debris } = this.yard.tools;
        for (let i = Math.round(this.length / 55); i > 0; i--) {
            const { x, half } = random.pick(hulk.slices);
            hulk.toWorld(x, 0, random.pick([-1, 1]) * half, at);
            kit.splash(at.x, this.level, at.z, 1.3);
        }
        debris.plunge(hulk.x, this.level, hulk.z, 2.4);
        kit.burst(kit.droplet, amount(26 * this.size), hulk.x, this.level + 10, hulk.z, 420, 560);
        signals.splash.emit({ x: hulk.x, y: this.level, z: hulk.z, size: 4 });
    }
    /** Everything on the deck comes down on the water along the whole length. */
    private slap(hulk: Hulk): void {
        const { ctx: { signals, kit, particles, random }, debris } = this.yard.tools;
        const side = Math.sign(hulk.motion.roll);
        const share = Math.min(1, this.length / USUAL_LENGTH);
        for (const { x, half, top } of hulk.slices.filter(() => random.chance(share))) {
            const out = Math.max(half, top) * random.range(0.7, 1);
            hulk.toWorld(x, out, side * half * 0.4, at);
            if (Math.abs(at.y - this.level) < 60) {
                kit.splash(at.x, this.level, at.z, 1.2);
                particles.spawn(debris.foam, at.x, this.level + 2, at.z);
            }
        }
        signals.splash.emit({ x: hulk.x, y: this.level, z: hulk.z, size: 4 });
    }
    /** Water presses on one end while the other hangs in the air, and the steel gives way. */
    private groan({ x, z, front, rear }: Hulk): void {
        this.yard.tools.ctx.signals.creak.emit({ x, y: this.level, z, size: 1 + (4 * (front - rear)) / USUAL_LENGTH });
    }
    /** The last of a hull is under water. */
    private drown(hulk: Hulk): void {
        if (this.drowned.has(hulk)) {
            return;
        }
        this.drowned.add(hulk);
        const length = hulk.front - hulk.rear;
        const share = length / this.length;
        this.yard.fx.startBoil(hulk.x, this.level, hulk.z, this.size * (0.5 + 0.6 * share), 14 + 8 * this.size);
        const { ctx, debris } = this.yard.tools;
        // The water closes above it.
        ctx.signals.ripple.emit({ x: hulk.x, z: hulk.z, radius: 40 + 0.14 * length, height: 30 + 22 * share });
        for (let i = 0; i < 3; i++) {
            this.after(0.7 + i * 0.8, () => {
                const angle = ctx.random.next() * TAU;
                debris.plunge(hulk.x + Math.cos(angle) * 30, this.level, hulk.z + Math.sin(angle) * 30, (1.8 - i * 0.4) * share + 0.5);
            });
        }
    }
}
function toTuple({ x, y, z }: { x: number; y: number; z: number }): [number, number, number] {
    return [x, y, z];
}
