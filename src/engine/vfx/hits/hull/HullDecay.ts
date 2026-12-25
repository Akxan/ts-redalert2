import * as THREE from "three";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { approachLight, waver } from "../../core/fireLight";
import { Fluid } from "../../core/Terrain";
import { Condition, MarkKind, Part, type SurfacePoint, type TargetState } from "../HitState";
import type { Struck } from "../HitSurfaces";
import type { HitTools } from "../HitTools";
import type { HitTarget } from "../matchTypes";
import type { Shell } from "./HullModel";
import type { SpriteRef } from "../../core/SpriteBank";
import { definePartSprites } from "../../wreck/sprites/partSprites";
/** Per second, for all holes of a hull together. */
const HOT_PLUMES = 5;
const PLUMES = 5;
const FLAMES = 7;
/** The same of a hull that burning fuel sticks to, and of a leak that has caught fire. */
const BURNING_FLAMES = 20;
const BURNING_DROPS = 0.45;
const SHOCK_SPARKS = 16;
const LAMP_FLASHES = 9;
const DROPS = 7;
/** Percent of health from which on thin steam rises and until which it does, the engine coughs, tracks run unevenly and the hull groans. */
const STEAMING = 78;
const SMOKING = 40;
const COUGHING = 60;
const WOBBLING = 55;
const GROANING = 25;
/** The same per second, at the end. */
const STEAM = 6;
const COUGHS = 0.8;
const GROANS = 0.22;
/** Radians and turns per second of an uneven track. */
const WOBBLE = 0.022;
const WOBBLE_PACE = 8;
/** World units that a ship lies deeper just before it goes down, and radians that it lies over because water runs in on one side. */
const DEEPER = 17;
const SHIP_LIST = 0.11;
/** A tank runs dry after so many seconds. One drop in so many adds to the puddle below, by this amount. */
const LEAK_SECONDS = 45;
const DROPS_PER_SPILL = 15;
const SPILL = 0.12;
/** One drop in so many leaves a spot on the way of a vehicle that drives on, for so many seconds. */
const DROPS_PER_SPOT = 4;
const SPOT_SECONDS = 45;
/** Seconds between two calls to everybody who listens for fires, and its size then, 1 = a tank. */
const CRACKLING = 6;
const FIRE_SIZE = 0.44;
/** How bright a burning hull is, 1 = a lamp, and the share of the way to its newest flame that this light goes per second, as an exponent. */
const SHINE = 0.28;
const FOLLOWING = 2.5;
/** Middle of the engine: shares of the length behind the middle and of the height. */
const ENGINE_BACK = 0.3;
const ENGINE_UP = 0.8;
/** Lamps at the front: shares of the height and of half the width. */
const LAMP_UP = 0.45;
const LAMP_ASIDE = 0.7;
/** The fire on a hull that burning fuel sticks to. */
interface Blaze {
    /** When it was heard last. */
    heard: number;
    /** What it gives to what is around it, 1 = a lamp. */
    light: number;
    /** From the middle of the hull to its light, and to its newest flame. */
    readonly place: THREE.Vector3;
    readonly flame: THREE.Vector3;
}
/** What a damaged vehicle, ship or aircraft does between the hits: steam, smoke out of its holes, leaks, an engine that coughs. */
export class HullDecay {
    private readonly spot: SpriteRef;
    private readonly blazes = new WeakMap<TargetState, Blaze>();
    constructor(private tools: HitTools) {
        this.spot = definePartSprites(tools.ctx.sprites).drop;
    }
    /** Call it once per frame, also while nothing happens: it holds the hull in its place. */
    update(target: HitTarget, state: TargetState, dt: number): void {
        const { health, loose } = state;
        const { ctx: { random }, hits, motion } = this.tools;
        const uneven = target.isMoving && health < WOBBLING && target.zone === ZoneType.Ground ? WOBBLE * worse(health, WOBBLING) : 0;
        const id = target.id ?? 0;
        const beat = hits.now * WOBBLE_PACE + id;
        const flooded = target.rules?.naval ? SHIP_LIST * worse(health, WOBBLING) * (id % 2 ? 1 : -1) : 0;
        motion.list(target, state.listFront + (loose?.listFront ?? 0) + uneven * Math.sin(beat) + flooded * 0.3, state.listRight + (loose?.listRight ?? 0) + uneven * Math.sin(beat * 0.61) + flooded,
            DEEPER * (1 - health / 100) ** 2);
        if (dt <= 0) {
            return;
        }
        const share = this.tools.ctx.amount(100) / 100;
        if (health < STEAMING && health > SMOKING && random.chance(share * dt * STEAM * Math.sqrt(worse(health, STEAMING)))) {
            this.steam(target);
        }
        if (health < COUGHING && target.isMoving && target.isVehicle() && random.chance(dt * COUGHS * worse(health, COUGHING))) {
            this.cough(target);
        }
        if (health < GROANING && random.chance(dt * GROANS)) {
            const { x, y, z } = target.position.worldPosition;
            this.tools.ctx.signals.creak.emit({ x, y, z, size: target.rules?.naval ? 2.5 : 1 });
        }
        if (state.shocked > 0 && target.isVehicle() && random.chance(share * dt * LAMP_FLASHES)) {
            this.flicker(target);
        }
        if (state.marks.length) {
            this.smoulder(target, state, dt, share);
        }
        this.shine(target, state, dt);
    }
    private steam(target: HitTarget): void {
        const { ctx: { random, particles, palette }, types } = this.tools;
        const engine = this.findEngine(target);
        if (engine) {
            particles.spawn(types.plume, engine.x + random.spread(12), engine.y, engine.z + random.spread(12), random.spread(20), 90, random.spread(20), 1,
                palette.row("steam"), 1.2);
        }
    }
    /** The current lets the lamps go on and off. */
    private flicker(target: HitTarget): void {
        const { ctx: { random, particles }, types } = this.tools;
        const lamp = this.findOnModel(target, "lamp") ?? this.findOnHull(target, ({ max }) =>
            ({ part: Part.Body, x: max[0], y: max[1] * LAMP_UP, z: random.sign() * max[2] * LAMP_ASIDE, nx: 1, ny: 0, nz: 0 }));
        if (lamp) {
            particles.spawn(types.star[0], lamp.x, lamp.y, lamp.z, 0, 0, 0, 1, -1, 0.6);
        }
    }
    /** Misfires: a jerk, a flash and a few black clouds. */
    private cough(target: HitTarget): void {
        const { ctx: { random, particles, kit, amount }, types, motion } = this.tools;
        const engine = this.findEngine(target);
        if (!engine) {
            return;
        }
        const { x, y, z, outX, outZ } = engine;
        motion.shake(target, 0, 0.16);
        particles.spawn(types.star[0], x, y, z, 0, 0, 0, 1, -1, 0.7);
        for (let n = amount(3); n > 0; n--) {
            particles.spawn(kit.blackSmoke, x + random.spread(14), y, z + random.spread(14), outX * 70 + random.spread(30), random.range(90, 170),
                outZ * 70 + random.spread(30), 1, -1, 0.5);
        }
    }
    /** One place at a time is enough, all of them take turns. */
    private smoulder(target: HitTarget, state: TargetState, dt: number, share: number): void {
        const { ctx: { random }, hits } = this.tools;
        const { marks, condition } = state;
        const mark = random.pick(marks);
        const isOpen = mark.kind === MarkKind.Hole || mark.kind === MarkKind.Gap;
        const isHot = mark.heat > 0.3 && hits.now - mark.born < 2.5;
        const crackles = state.shocked > 0 && random.chance(dt * SHOCK_SPARKS * Math.min(1, state.shocked));
        const smokes = random.chance(share * dt * (isHot ? HOT_PLUMES * mark.heat : isOpen && condition >= Condition.Damaged ? PLUMES : 0));
        const isAlight = state.burning > 0 && (mark.kind === MarkKind.Scorch || mark.kind === MarkKind.Blister);
        const burns = isAlight ? random.chance(share * dt * BURNING_FLAMES * Math.min(1, state.burning)) : isOpen && condition === Condition.Dying && random.chance(share * dt * FLAMES);
        const drips = mark.kind === MarkKind.Leak && hits.now - mark.born < LEAK_SECONDS && random.chance(share * dt * DROPS);
        const struck = crackles || smokes || burns || drips ? this.tools.surfaces.show(target, mark) : undefined;
        if (!struck) {
            return;
        }
        const { ctx: { particles, kit }, types } = this.tools;
        const { x, y, z, outX, outZ } = struck;
        if (crackles) {
            kit.burst(types.crackle, 1, x, y, z, 170, 260);
        }
        if (smokes) {
            particles.spawn(types.plume, x, y + 4, z, outX * 40, 70, outZ * 40);
        }
        if (burns) {
            particles.spawn(types.lick, x + (isAlight ? random.spread(12) : 0), y + 2, z + (isAlight ? random.spread(12) : 0), outX * 30, 60, outZ * 30);
            if (isAlight) {
                this.blaze(target, state, struck);
            }
        }
        if (drips) {
            // Fuel that runs out over a hot hull does not stay oil for long.
            this.leak(target, struck, condition === Condition.Dying && random.chance(state.burning > 0 ? 0.9 : BURNING_DROPS));
        }
    }
    /** Napalm on the plates: larger flames now and then, and somebody who hears it. */
    private blaze(target: HitTarget, state: TargetState, { x, y, z, outX, outZ }: Struck): void {
        const { ctx: { random, particles, kit, signals }, hits } = this.tools, { worldPosition: middle } = target.position;
        let blaze = this.blazes.get(state);
        if (!blaze) {
            this.blazes.set(state, (blaze = { heard: -CRACKLING, light: 0, place: new THREE.Vector3(), flame: new THREE.Vector3() }));
        }
        blaze.flame.set(x + outX * 14 - middle.x, y + 10 - middle.y, z + outZ * 14 - middle.z);
        if (blaze.light <= 0) {
            blaze.place.copy(blaze.flame);
        }
        if (random.chance(0.4)) {
            particles.spawn(kit.flame, x + outX * 6, y + 4, z + outZ * 6, outX * 25, random.range(40, 90), outZ * 25, 1, -1, 0.45);
        }
        if (hits.now - blaze.heard >= CRACKLING) {
            blaze.heard = hits.now;
            signals.fire.emit({ x, y, z, seconds: Math.min(CRACKLING, state.burning), size: FIRE_SIZE, isOily: true });
        }
    }
    /** One light for the whole hull that follows its flames. A new one for each of them would make the ground around it flicker. */
    private shine(target: HitTarget, state: TargetState, dt: number): void {
        const blaze = this.blazes.get(state);
        if (!blaze || (blaze.light <= 0 && state.burning <= 0)) {
            return;
        }
        const { ctx: { kit }, hits } = this.tools, { x, y, z } = target.position.worldPosition, { place } = blaze;
        blaze.light = approachLight(blaze.light, SHINE * Math.min(1, state.burning), dt);
        place.lerp(blaze.flame, 1 - Math.exp(-dt * FOLLOWING));
        kit.glow(x + place.x, y + place.y, z + place.z, 190, "fire", dt, blaze.light * waver(hits.now, target.id ?? 0));
    }
    /** Fuel and oil run down the hull. They make a puddle below a vehicle that stands, and a trail behind one that drives. */
    private leak(target: HitTarget, { x, y, z, outX, outZ }: Struck, isBurning: boolean): void {
        const { ctx: { random, particles, terrain, kit }, types } = this.tools;
        if (isBurning) {
            particles.spawn(types.lick, x, y - 4, z, outX * 20, -70, outZ * 20);
            particles.spawn(kit.ember, x, y, z, outX * 40 + random.spread(20), 30, outZ * 40 + random.spread(20));
        }
        particles.spawn(types.oil, x, y, z, outX * 35 + random.spread(14), -20, outZ * 35 + random.spread(14));
        if (target.zone !== ZoneType.Ground) {
            return;
        }
        if (!target.isMoving && random.chance(1 / DROPS_PER_SPILL)) {
            terrain.spill(Fluid.Oil, x + outX * 12, z + outZ * 12, SPILL);
        }
        else if (target.isMoving && random.chance(1 / DROPS_PER_SPOT)) {
            this.stain(x + outX * 10, y, z + outZ * 10);
        }
    }
    private stain(x: number, y: number, z: number): void {
        const { ctx: { random, decals, ground, palette, weather } } = this.tools, floor = ground.floorY(x, z, y), { spot } = this;
        // Marks do not show on the deck of a high bridge.
        if (floor === ground.groundY(x, z) && !ground.isWater(x, z)) {
            decals.add({ sprite: spot, image: random.int(0, spot.variants - 1), palette: palette.row("master"), x, y: floor, z, seconds: SPOT_SECONDS * (1 - 0.7 * weather.wetness) });
        }
    }
    private findEngine(target: HitTarget): Struck | undefined {
        return this.findOnModel(target, "exhaust") ?? this.findOnHull(target, ({ min, max }) =>
            ({ part: Part.Body, x: min[0] * ENGINE_BACK * 2, y: max[1] * ENGINE_UP, z: 0, nx: -1, ny: 0, nz: 0 }));
    }
    /** One of the places with this name on the model of the 3D view. */
    private findOnModel(target: HitTarget, name: string): Struck | undefined {
        const { ctx: { random }, surfaces } = this.tools;
        const figure = surfaces.getFigure(target);
        const count = figure?.count(name) ?? 0;
        if (!figure || !count) {
            return undefined;
        }
        const { x, y, z } = figure.locate(name, new THREE.Vector3(), random.int(0, count - 1))!;
        const back = new THREE.Vector3(-1, 0, 0).applyQuaternion(figure.turn);
        return { point: { part: Part.Body, x: 0, y: 0, z: 0, nx: -1, ny: 0, nz: 0 }, x, y, z, outX: back.x, outY: back.y, outZ: back.z };
    }
    private findOnHull(target: HitTarget, choose: (hull: Shell) => SurfacePoint): Struck | undefined {
        const { surfaces } = this.tools;
        const body = surfaces.getHull(target)?.body;
        return body && !surfaces.getFigure(target) ? surfaces.show(target, choose(body)) : undefined;
    }
}
/** 0 at the given health, 1 at the end. */
function worse(health: number, from: number): number {
    return Math.min(1, Math.max(0, 1 - health / from));
}
