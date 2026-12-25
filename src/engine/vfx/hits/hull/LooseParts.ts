import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { ModelDef } from "@/engine/view3d/model/ModelPack";
import { getSurface } from "@/engine/view3d/model/ModelSurface";
import type { Pose } from "@/engine/view3d/model/Pose";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { Surface } from "../../core/GroundModel";
import { MarkKind, Part, type LooseState, type OpenHatch, type TargetState } from "../HitState";
import { HitSource } from "../HitSource";
import type { Struck } from "../HitSurfaces";
import { Force, getForceLevel, type HitRow } from "../hitTable";
import type { HitTools } from "../HitTools";
import type { HitTarget } from "../matchTypes";
import type { Blow } from "../MatchBlows";
import type { MatterPieces } from "../MatterPieces";
import { isBullet } from "../model/traces";
import { LOUD } from "../sparks";
type Side = -1 | 1;
interface Wheel {
    readonly part: number;
    readonly side: Side;
    /** Shares of the half length and half width of the vehicle, seen from its middle. */
    readonly front: number;
    readonly right: number;
    readonly radius: number;
}
/** What can break on a model, found by the names of its parts. */
interface Gear {
    /** Links and belts on the left and on the right side, and the only ones of them that show while it stands. */
    readonly tracks: ReadonlyMap<Side, { readonly parts: readonly number[]; readonly resting: readonly number[] }>;
    /** Only of vehicles without tracks. */
    readonly wheels: readonly Wheel[];
    readonly hatches: readonly { readonly part: number; readonly axis: readonly [number, number, number]; readonly angle: number }[];
}
const LINKS = /^(track|belt)([RL])\d*$/;
const TYRES = /^(wheel|tyre)([RL])/;
/** Percent of health below which a track can break, and up to which repairs get before it is on again. */
const BREAKING = 32;
const REFITTED = 45;
/** The same for tyres and for hatches that nobody could close. */
const INFLATED = 65;
/** Chance that a hit on the running gear breaks a track, and that one higher up on the hull does. The other one is for tyres. */
const TRACK_CHANCE = [0.65, 0.22] as const;
const TYRE_CHANCE = [0.15, 0.55, 0.9] as const;
/** The same for one close to a hit that throws splinters around. */
const SPLINTER_CHANCE = 0.3;
/** World units that a wheel without air is lower, as a share of its radius, and the same for a side without its track. */
const SAG = 0.2;
const TRACKLESS_SAG = 4;
const MOST_LIST = 0.07;
/** Radians per second in which the hull settles on what is left. */
const SETTLING = 0.12;
/** Things that a crew can lose, and the chance for it. */
const MOST_LUGGAGE = 3;
const LUGGAGE_CHANCE = 0.34;
/** The same for the lid of a hatch, how large the hole below it is, and world units above it from which it is looked for. */
const LID_CHANCE = 0.4;
const LID_SIZE = 0.9;
const ABOVE = 40;
const DOWN = { x: 0, y: -1, z: 0 };
/** Pieces of a track that stay behind, and world units from one to the next. */
const RIBBONS = 3;
/** Seconds in which a hatch flies open, falls back and is closed by hand. */
const OPENING = 0.12;
const FALLING = 0.75;
const CLOSING = 0.9;
/** Per second, from the bare wheels of a vehicle that drives on. */
const SCRAPES = 13;
const gears = new WeakMap<ModelDef, Gear>();
const place = new THREE.Vector3();
/** What hits have broken on a vehicle of the 3D view: tracks come off, tyres lose their air, hatches jump, tools fall down. Its repairs put all back. */
export class LooseParts {
    /** Poses that show it, by what they show. */
    private readonly strained = new WeakMap<Pose, LooseState>();
    constructor(private readonly tools: HitTools, private readonly pieces: MatterPieces) { }
    strike(blow: Blow, row: HitRow, { point, outY }: Struck, state: TargetState): void {
        const { surfaces, ctx: { random } } = this.tools, { target, source, force, isBlocked } = blow, figure = surfaces.getFigure(target), level = getForceLevel(force);
        if (isBlocked || !figure || !target.isVehicle() || target.zone !== ZoneType.Ground || row.push <= 0 && source !== HitSource.Acid) {
            return;
        }
        const gear = getGear(figure.model.def), isLoud = row.push >= LOUD, name = figure.model.def.parts[point.piece ?? 0]?.name ?? "";
        const low = outY < 0.6 && (point.y < 45 || LINKS.test(name) || TYRES.test(name)), side: Side = point.z < 0 ? -1 : 1;
        if (gear.wheels.length && point.matter === "rubber" && random.chance(isLoud ? 0.9 : TYRE_CHANCE[level])) {
            this.puncture(blow, figure, gear, point.piece, side, state);
        }
        else if (gear.wheels.length && isLoud && level > Force.Graze && random.chance(SPLINTER_CHANCE * (1 + 0.4 * state.condition))) {
            this.puncture(blow, figure, gear, undefined, side, state);
        }
        else if (gear.tracks.size && state.health <= BREAKING && isLoud && level > Force.Graze && random.chance(TRACK_CHANCE[low || source === HitSource.Blast ? 0 : 1])) {
            this.unchain(blow, figure, gear, side, state);
        }
        if (!isLoud || isBullet(source)) {
            return;
        }
        if (level === Force.Heavy && gear.hatches.length) {
            const { part } = random.pick(gear.hatches);
            open(state).hatches.set(part, { born: this.tools.hits.now, force: random.range(0.35, 0.8), end: state.health < 50 && random.chance(0.6) ? "open" : "falls" });
        }
        else if (level === Force.Heavy && state.health <= BREAKING && !state.loose?.isOpen && random.chance(LID_CHANCE)) {
            this.throwLid(blow, figure, state);
        }
        const isTank = gear.tracks.size > 0 || (target.rules?.strength ?? 0) >= 250;
        if (level > Force.Graze && isTank && (state.loose?.dropped ?? 0) < MOST_LUGGAGE && random.chance(LUGGAGE_CHANCE * (0.6 + force))) {
            this.unload(blow, figure, state);
        }
    }
    /** Numbers of the parts of its model that are gone. */
    findLost(target: HitTarget, { loose }: TargetState): number[] {
        const figure = loose?.bare.size ? this.tools.surfaces.getFigure(target) : undefined, tracks = figure && getGear(figure.model.def).tracks;
        return tracks ? [...loose!.bare].flatMap((side) => tracks.get(side)?.parts ?? []) : [];
    }
    /** Repairs put on what is missing, one after the other. */
    mend({ loose }: TargetState, health: number): void {
        if (!loose) {
            return;
        }
        if (health > REFITTED) {
            loose.bare.clear();
        }
        if (health > INFLATED) {
            const [first] = loose.flat;
            loose.flat.delete(first);
            for (const [part, { end }] of loose.hatches) {
                if (end === "open") {
                    loose.hatches.set(part, { born: this.tools.hits.now, force: 1, end: "closes" });
                }
            }
        }
        if (health >= 99) {
            loose.flat.clear();
            loose.bare.clear();
            loose.dropped = 0;
            loose.isOpen = false;
        }
    }
    /** Call it once per frame for every vehicle on the screen that something has happened to. */
    update(target: HitTarget, state: TargetState, dt: number): void {
        const { loose } = state, figure = loose && this.tools.surfaces.getFigure(target);
        if (!loose || !figure) {
            return;
        }
        const { pose, model: { def } } = figure, gear = getGear(def), { hits } = this.tools;
        this.settle(figure, gear, loose, dt);
        if (!loose.bare.size && !loose.hatches.size) {
            if (this.strained.delete(pose)) {
                pose.strain = undefined;
                refit(pose, gear);
            }
            if (!loose.flat.size && !loose.dropped && !loose.isOpen && !loose.listFront && !loose.listRight) {
                state.loose = undefined;
            }
            return;
        }
        if (this.strained.get(pose) !== loose) {
            this.strained.set(pose, loose);
            pose.strain = (own) => strain(own, gear, loose, hits.now);
            pose.compute();
        }
        for (const [part, hatch] of loose.hatches) {
            const age = hits.now - hatch.born;
            if (age < Math.max(FALLING, CLOSING) + 0.1) {
                pose.compute();
            }
            else if (hatch.end !== "open") {
                loose.hatches.delete(part);
                pose.turn(part, 0, 1, 0, 0);
                pose.compute();
            }
        }
        if (loose.bare.size && target.isMoving && dt > 0) {
            this.scrape(figure, loose, dt);
        }
    }
    /** The hull sinks slowly to where something is missing below it. */
    private settle({ model: { def: { bounds } } }: Figure, { wheels }: Gear, loose: LooseState, dt: number): void {
        const halfWidth = Math.max(20, (bounds[5] - bounds[2]) / 2), halfLength = Math.max(20, (bounds[3] - bounds[0]) / 2);
        let front = 0, right = 0;
        for (const { part, front: ahead, right: aside, radius } of wheels) {
            if (loose.flat.has(part)) {
                front += ahead * radius * SAG / halfLength;
                right += aside * radius * SAG / halfWidth;
            }
        }
        for (const side of loose.bare) {
            right += side * TRACKLESS_SAG / halfWidth;
        }
        loose.listFront = approach(loose.listFront, Math.max(-MOST_LIST, Math.min(MOST_LIST, front)), dt * SETTLING);
        loose.listRight = approach(loose.listRight, Math.max(-MOST_LIST, Math.min(MOST_LIST, right)), dt * SETTLING);
    }
    /** Air rushes out of a tyre, bits of rubber fly. */
    private puncture({ target, force }: Blow, figure: Figure, { wheels }: Gear, piece: number | undefined, side: Side, state: TargetState): void {
        const { ctx: { random, particles, kit, palette, amount }, types, motion } = this.tools, loose = open(state);
        const hit = wheels.find(({ part }) => part === piece) ?? random.pick(wheels.filter((wheel) => wheel.side === side));
        if (!hit || loose.flat.has(hit.part)) {
            return;
        }
        loose.flat.add(hit.part);
        figure.pose.locate(hit.part, [0, 0, 0], place);
        const { x, y, z } = place.multiplyScalar(figure.scale).applyQuaternion(figure.turn).add(figure.place);
        const aside = new THREE.Vector3(0, 0, hit.side).applyQuaternion(figure.turn);
        for (let n = amount(7); n > 0; n--) {
            particles.spawn(types.plume, x + aside.x * 14, y, z + aside.z * 14, aside.x * random.range(90, 260) + random.spread(50), random.range(-10, 60), aside.z * random.range(90, 260) + random.spread(50), 0.8, palette.row("dust"));
        }
        kit.burst(kit.chip, amount(4 + 5 * force), x + aside.x * 10, y, z + aside.z * 10, 200, 240, 0.8, palette.row("oil"));
        motion.shake(target, hit.side * 0.12, -0.2);
    }
    /** The track breaks: links fly, the rest of it runs off the wheels and stays behind on the ground. */
    private unchain({ target, force }: Blow, figure: Figure, { tracks }: Gear, side: Side, state: TargetState): void {
        const { ctx: { random, bodies, kit, signals, amount }, motion } = this.tools, loose = open(state);
        if (!tracks.has(side) || loose.bare.has(side)) {
            return;
        }
        loose.bare.add(side);
        const { bounds } = figure.model.def, length = bounds[3] - bounds[0], beside = side * (bounds[5] - bounds[2]) * 0.4;
        const back = new THREE.Vector3(-1, 0, 0).applyQuaternion(figure.turn), out = new THREE.Vector3(0, 0, side).applyQuaternion(figure.turn);
        for (let i = 0; i < RIBBONS; i++) {
            // Behind each other along the way that the track lay on.
            place.set(length * (0.28 - i * 0.36), 8, beside).multiplyScalar(figure.scale).applyQuaternion(figure.turn).add(figure.place);
            bodies.spawn(this.pieces.ribbon, place.x, place.y + 6, place.z, back.x * 50 * i + out.x * random.range(15, 60), random.range(10, 60), back.z * 50 * i + out.z * random.range(15, 60));
        }
        place.set(length * 0.3, 20, beside).multiplyScalar(figure.scale).applyQuaternion(figure.turn).add(figure.place);
        const { x, y, z } = place;
        for (let n = amount(1 + 2 * force); n > 0; n--) {
            bodies.spawn(this.pieces.links, x, y, z, out.x * random.range(60, 220) + random.spread(70), random.range(80, 240), out.z * random.range(60, 220) + random.spread(70));
        }
        kit.burst(kit.spark, amount(8), x, y, z, 320, 300);
        kit.burst(kit.dust, amount(5), x, y, z, 160, 60);
        signals.clatter.emit({ x, y, z, speed: 520, material: "metal", surface: Surface.Hard });
        motion.shake(target, side * 0.5, -0.4);
    }
    /** The blow from inside takes the lid of a hatch along that is one with the hull: it flies off, and the hole below it burns for a moment. */
    private throwLid({ target, dx, dz }: Blow, { model, state: shown, place: at, turn, scale }: Figure, state: TargetState): void {
        const { ctx: { random, bodies, kit, amount, models, particles }, hits, surfaces } = this.tools, surface = getSurface(model, shown, models.isSimple), hatch = surface.locate("hatch");
        const spot = hatch && surface.cast({ x: hatch.x, y: hatch.y + ABOVE, z: hatch.z }, DOWN, { reach: ABOVE * 2, isSolid: (part) => surface.isFirm(part) });
        if (!spot || spot.ny < 0.7) {
            return;
        }
        open(state).isOpen = true;
        const { paint, ...lies } = spot, point = { ...lies, part: Part.Body, matter: "armour" as const, color: paint?.color };
        hits.mark(target, { ...point, kind: MarkKind.Hole, size: LID_SIZE, turn: random.next(), heat: 1, seed: random.int(1, 1e6) });
        const struck = surfaces.show(target, point), { x, y, z } = struck ?? place.set(spot.x, spot.y, spot.z).multiplyScalar(scale).applyQuaternion(turn).add(at);
        bodies.spawn(this.pieces.lid, x, y + 6, z, dx * random.range(20, 120) + random.spread(90), random.range(420, 680), dz * random.range(20, 120) + random.spread(90));
        kit.burst(kit.spark, amount(9), x, y, z, 260, 460);
        for (let n = amount(6); n > 0; n--) {
            particles.spawn(kit.flame, x, y, z, random.spread(24), random.range(110, 300), random.spread(24), random.range(0.6, 1), -1, 0.5);
        }
        kit.flash(x, y + 20, z, 220, "fire", 0.3, 0.8);
    }
    /** Something that the crew had strapped to the hull falls down on the side that was hit. */
    private unload({ target, dx, dz }: Blow, figure: Figure, state: TargetState): void {
        const { ctx: { random, bodies, particles, kit, amount } } = this.tools, { bounds } = figure.model.def, loose = open(state);
        loose.dropped++;
        const wayX = -dx, wayZ = -dz, reach = (bounds[5] - bounds[2]) * 0.42 * figure.scale;
        const x = figure.place.x + wayX * reach + random.spread(20), z = figure.place.z + wayZ * reach + random.spread(20), y = figure.place.y + bounds[4] * figure.scale * 0.42;
        bodies.spawn(this.pieces.luggage, x, y, z, wayX * random.range(40, 120) + random.spread(40), random.range(40, 170), wayZ * random.range(40, 120) + random.spread(40), -1, this.tools.ctx.palette.row("master"));
        for (let n = target.isMoving ? 0 : amount(2); n > 0; n--) {
            particles.spawn(kit.dust, x, figure.place.y + 6, z, random.spread(60), 20, random.spread(60), 0.8);
        }
    }
    /** Bare wheels strike sparks out of a road and dig up soft ground. */
    private scrape(figure: Figure, loose: LooseState, dt: number): void {
        const { ctx: { random, particles, ground, kit, amount } } = this.tools;
        if (!random.chance(dt * SCRAPES * amount(100) / 100)) {
            return;
        }
        const { bounds } = figure.model.def, side = random.pick([...loose.bare]);
        place.set(bounds[0] + (bounds[3] - bounds[0]) * random.range(0.15, 0.8), 3, side * (bounds[5] - bounds[2]) * 0.38).multiplyScalar(figure.scale).applyQuaternion(figure.turn).add(figure.place);
        const { x, y, z } = place, surface = ground.surfaceAt(x, z, y), isHard = surface === Surface.Hard || surface === Surface.Rock;
        particles.spawn(isHard ? kit.spark : kit.chip, x, y, z, random.spread(150), random.range(60, 230), random.spread(150), isHard ? 1 : 0.7, isHard ? -1 : kit.surfaceRow(surface));
    }
}
function open(state: TargetState): LooseState {
    return state.loose ??= { bare: new Set(), flat: new Set(), hatches: new Map(), listFront: 0, listRight: 0, dropped: 0 };
}
/** Runs before every `compute()` of the pose, after its own movements. */
function strain(pose: Pose, { tracks, hatches }: Gear, { bare, hatches: thrown }: LooseState, now: number): void {
    for (const side of bare) {
        for (const part of tracks.get(side)?.parts ?? []) {
            pose.show(part, false);
        }
    }
    for (const { part, axis, angle } of hatches) {
        const hatch = thrown.get(part);
        if (hatch) {
            pose.turn(part, ...axis, angle * findShare(hatch, now - hatch.born));
        }
    }
}
/** 0 = closed, 1 = open. */
function findShare({ force, end }: OpenHatch, age: number): number {
    switch (end) {
        case "closes":
            return Math.max(0, 1 - age / CLOSING);
        case "open":
            // It swings back a little after it has hit its stop.
            return age < OPENING ? age / OPENING : 1 - 0.16 * Math.exp(-(age - OPENING) * 6) * Math.abs(Math.sin((age - OPENING) * 13));
        default: {
            if (age < OPENING) {
                return force * age / OPENING;
            }
            const down = (age - OPENING) / (FALLING - OPENING), fallen = 1 - (down / 0.72) ** 2;
            return down < 0.72 ? force * fallen : Math.max(0, force * 0.14 * Math.sin((down - 0.72) / 0.28 * Math.PI));
        }
    }
}
/** The tracks are on again, as they lie while the vehicle stands. */
function refit(pose: Pose, { tracks }: Gear): void {
    for (const { parts, resting } of tracks.values()) {
        for (const part of parts) {
            pose.show(part, resting.includes(part));
        }
    }
    pose.compute();
}
function getGear(def: ModelDef): Gear {
    let gear = gears.get(def);
    if (!gear) {
        const { parts, anims = {}, bounds } = def, all = new Map<Side, number[]>(), wheels: Wheel[] = [], hatches: { part: number; axis: readonly [number, number, number]; angle: number }[] = [];
        const middle = (bounds[0] + bounds[3]) / 2, halfLength = Math.max(1, (bounds[3] - bounds[0]) / 2), halfWidth = Math.max(1, (bounds[5] - bounds[2]) / 2);
        const radii = new Map<number, number>(), later = new Set<number>();
        for (const anim of Object.values(anims)) {
            if (anim.kind === "wheel") {
                anim.parts.forEach((part) => radii.set(part, anim.radius));
            }
            else if (anim.kind === "tread") {
                // One of these shows after the other.
                anim.parts.slice(1).forEach((part) => later.add(part));
            }
        }
        parts.forEach(({ name, open: way }, part) => {
            const [, , letter] = LINKS.exec(name) ?? [];
            if (letter) {
                const side = letter === "L" ? -1 : 1;
                all.set(side, [...all.get(side) ?? [], part]);
            }
            if (/^hatch/.test(name) && way && "axis" in way) {
                hatches.push({ part, axis: way.axis as [number, number, number], angle: way.angle });
            }
        });
        if (!all.size) {
            parts.forEach(({ name, pivot, parent }, part) => {
                const [, , letter] = TYRES.exec(name) ?? [];
                if (letter && radii.has(part)) {
                    const x = pivot[0] + (parent > 0 ? parts[parent].pivot[0] : 0), z = pivot[2] + (parent > 0 ? parts[parent].pivot[2] : 0);
                    wheels.push({ part, side: letter === "L" ? -1 : 1, front: (x - middle) / halfLength, right: z / halfWidth, radius: radii.get(part)! });
                }
            });
        }
        gear = { tracks: new Map([...all].map(([side, own]) => [side, { parts: own, resting: own.filter((part) => !later.has(part)) }])), wheels, hatches };
        gears.set(def, gear);
    }
    return gear;
}
function approach(value: number, goal: number, step: number): number {
    return Math.abs(goal - value) <= step ? goal : value + Math.sign(goal - value) * step;
}
