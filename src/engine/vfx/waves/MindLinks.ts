import { EventType } from "@/game/event/EventType";
import { hash } from "../beams/arcs";
import type { BeamAct, Beams } from "../beams/Beams";
import type { Rift } from "../chrono/Rifts";
import { getWorldPlace } from "../core/drawnPlace";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { energyHum } from "../energy/energyHum";
import type { Point } from "../energy/ScreenLine";
import { WaveKind } from "./Waves";
const VIOLET = 0xc04dff;
const ROSE = 0xff8cf0;
/** Seconds in which a mind is taken over, and in which it gets free again. */
const TAKES = 1.05;
const BREAKS = 0.7;
/** Heartbeats per second of the foreign will. */
const PULSE = 0.95;
const THREADS = 4;
const BENDS = 14;
/** Pieces of the ring over the head. */
const PIECES = 14;
const lens: Rift = { x: 0, y: 0, z: 0, radius: 0, bend: 0, light: 0, fog: 0, hull: 0, arcs: 0, whirl: 0, seed: 0 };
/** Half the width and the height of what is held, in world units. */
interface Body {
    radius: number;
    height: number;
}
/** The minds that belong to somebody else: the moment in which they are taken, the ring that shows it, and how they get free. For the 3D view. */
export class MindLinks {
    /** Who is held, in view or not. */
    private readonly held = new Set<any>();
    constructor(private readonly ctx: VfxContext, private readonly world: VfxWorld, private readonly beams: Beams) {
        const { held } = this, { game } = world;
        for (const object of game.getWorld().getAllObjects()) {
            if (object.mindControllableTrait?.isActive()) {
                held.add(object);
            }
        }
        world.on(EventType.ObjectOwnerChange, ({ target }: any) => {
            const trait = target?.mindControllableTrait;
            if (held.has(target)) {
                held.delete(target);
                if (target.isSpawned && this.isSeen(target)) {
                    this.release(target);
                }
            }
            else if (trait?.isActive()) {
                held.add(target);
                if (target.isSpawned && this.isSeen(target)) {
                    this.take(trait.getController(), target);
                }
            }
        });
    }
    /** @param time Seconds of the match, for the heartbeat */
    update(time: number): void {
        const { held, beams, ctx, world } = this;
        if (!held.size || !beams.isOn) {
            return;
        }
        for (const object of held) {
            if (!object.isSpawned) {
                held.delete(object);
            }
            else if (this.isSeen(object)) {
                const place = getWorldPlace(world, ctx.ground, object);
                if (ctx.view.contains(place.x, place.y, place.z, 60)) {
                    strokeHold(beams, place, bodyOf(object), time, object.id ?? 0);
                    energyHum.add("mindHold", place.x, place.y, place.z, 0.4 + 0.5 * beatAt(time, object.id ?? 0));
                }
            }
        }
    }
    private take(controller: any, target: any): void {
        const { ctx, world, beams } = this, end = () => target.isSpawned ? getWorldPlace(world, ctx.ground, target) : undefined;
        const start = controller?.position ? () => controller.isSpawned ? getWorldPlace(world, ctx.ground, controller, headOf(controller)) : undefined : end;
        beams.add(new Taking(start, end, bodyOf(target), ctx.random.range(1, 90)));
        const { x, y, z } = end()!;
        ctx.signals.energy.emit({ x, y: y + 60, z, noise: "mindTake", strength: 1 });
    }
    private release(target: any): void {
        const { ctx, world, beams } = this, place = getWorldPlace(world, ctx.ground, target);
        beams.add(new Breaking(place, bodyOf(target), ctx.random.range(1, 90)));
        ctx.signals.energy.emit({ ...place, noise: "mindBreak", strength: 1 });
    }
    private isSeen({ position: { worldPosition: { x, z } } }: any): boolean {
        return this.world.isRevealed(x, z);
    }
}
function headOf(object: any): number {
    return object.isInfantry?.() ? 92 : object.isBuilding?.() ? 0.8 * bodyOf(object).height : 130;
}
function bodyOf(object: any): Body {
    if (object.isInfantry?.()) {
        return { radius: 34, height: 104 };
    }
    if (object.isBuilding?.()) {
        const { width = 1, height = 1 } = object.getFoundation?.() ?? {};
        return { radius: Math.min(width, height) * 100, height: Math.max(180, (object.art?.height ?? 2) * 104) };
    }
    return { radius: 78 + Math.min(1000, object.rules?.strength ?? 300) / 22, height: 128 };
}
/** Two beats, close to each other, and a rest. */
function beatAt(time: number, salt: number): number {
    const t = (time * PULSE + hash(salt, 9)) % 1, first = (t - 0.08) / 0.055, second = (t - 0.3) / 0.075;
    return Math.exp(-first * first) + 0.65 * Math.exp(-second * second);
}
/** The ring that floats over its head, threads that lead down from it, and nerves that light up with every beat. */
function strokeHold(beams: Beams, { x, y, z }: Point, { radius, height }: Body, time: number, salt: number): void {
    const { strokes, detail } = beams, beat = beatAt(time, salt), top = y + height + 34 + 5 * Math.sin(time * 1.7 + salt), wide = radius * (0.92 + 0.12 * beat), turn = time * 0.9 + salt;
    if (!strokes) {
        return;
    }
    for (let i = 0; i < PIECES; i++) {
        const a = turn + i / PIECES * Math.PI * 2, b = a + Math.PI * 2 / PIECES * 0.82, knot = i % 5 === 0;
        strokes.add(x + Math.cos(a) * wide, top, z + Math.sin(a) * wide, x + Math.cos(b) * wide, top, z + Math.sin(b) * wide, knot ? 2 * beat : 0, 22 + 18 * beat, knot ? ROSE : VIOLET, 0.7 + 0.5 * beat, undefined, 0, 26);
    }
    if (detail > 0.4) {
        for (let i = 0; i < 3; i++) {
            const a = turn + i / 3 * Math.PI * 2, sway = Math.sin(time * 2.3 + i * 2 + salt) * 0.3;
            strokes.add(x + Math.cos(a) * wide, top, z + Math.sin(a) * wide, x + Math.cos(a + sway) * radius * 0.45, y + height * 0.72, z + Math.sin(a + sway) * radius * 0.45, 0, 14, VIOLET, 0.3 + 0.55 * beat, 0.1 + 0.4 * beat, 0, 26);
        }
    }
    if (beat > 0.06) {
        const phase = (time * PULSE + hash(salt, 9)) % 1;
        beams.waves?.add(WaveKind.Psychic, x, y + height * 0.7, z, radius * (0.5 + phase * 2.4), radius * 1.3, VIOLET, 0.7 * beat * detail, salt % 90);
    }
    beams.lamp(x, top, z, 190 + radius, VIOLET, 0.16 + 0.34 * beat);
}
/** Threads reach out from one head to the other, rings run along them, and then the nerves of the victim burn. */
class Taking implements BeamAct {
    private age = 0;
    private readonly from = { x: 0, y: 0, z: 0 };
    private readonly to = { x: 0, y: 0, z: 0 };
    constructor(private readonly start: () => Point | undefined, private readonly end: () => Point | undefined, private readonly body: Body, private readonly seed: number) { }
    play(beams: Beams, dt: number): boolean {
        this.age += dt;
        const { from, to, body: { radius, height }, seed, age } = this, t = age / TAKES, start = this.start(), end = this.end(), { strokes, detail } = beams;
        if (start) {
            Object.assign(from, start);
        }
        if (end) {
            to.x = end.x;
            to.y = end.y + height * 0.8;
            to.z = end.z;
        }
        if (t >= 1 || !strokes || !from.x && !from.z) {
            return false;
        }
        const wayX = to.x - from.x, wayY = to.y - from.y, wayZ = to.z - from.z, flat = Math.hypot(wayX, wayZ) || 1, sideX = -wayZ / flat, sideZ = wayX / flat;
        const reach = Math.min(1, t / 0.32) ** 0.7, tail = Math.max(0, (t - 0.6) / 0.4), fade = 1 - tail * tail, wide = Math.min(60, flat * 0.09);
        for (let thread = 0; thread < THREADS; thread++) {
            if (thread > 1 && detail < 0.5) {
                break;
            }
            let px = 0, py = 0, pz = 0;
            for (let step = 0; step <= BENDS; step++) {
                const s = (tail + (reach - tail) * step / BENDS), belly = Math.sin(s * Math.PI) * wide, angle = s * (5 + thread) + age * (7 + thread * 1.7) + thread * 1.9 + seed;
                const side = Math.cos(angle) * belly, up = Math.sin(angle) * belly * 0.8 + belly * 0.5;
                const nx = from.x + wayX * s + sideX * side, ny = from.y + wayY * s + up, nz = from.z + wayZ * s + sideZ * side;
                if (step) {
                    strokes.add(px, py, pz, nx, ny, nz, thread ? 0.9 : 2, 30, thread & 1 ? ROSE : VIOLET, 0.95 * fade, 0.95 * fade, 0, 20);
                }
                px = nx;
                py = ny;
                pz = nz;
            }
        }
        // Rings of force that get wider on their way.
        for (let ring = 0; ring < 3; ring++) {
            const s = t * 2.1 - ring * 0.24;
            if (s > 0.02 && s < 1) {
                strokeRing(beams, from.x + wayX * s, from.y + wayY * s, from.z + wayZ * s, sideX, sideZ, wayX / flat, wayZ / flat, 16 + 58 * s, 0.8 * Math.sin(s * Math.PI) + 0.2);
            }
        }
        const glow = Math.sin(Math.min(1, t * 1.6) * Math.PI);
        strokes.add(from.x, from.y, from.z, from.x, from.y, from.z, 6 * glow, 76, VIOLET, 0.95 * glow);
        beams.lamp(from.x, from.y, from.z, 300, VIOLET, 0.8 * glow);
        const hit = Math.max(0, (t - 0.28) / 0.72);
        if (hit > 0) {
            const burst = (1 - hit) ** 1.5;
            beams.waves?.add(WaveKind.Psychic, to.x, to.y, to.z, radius * (0.3 + 3.4 * hit), radius * 2.2, VIOLET, burst ** 0.5, seed);
            strokes.add(to.x, to.y, to.z, to.x, to.y, to.z, 9 * burst, radius * 1.5, VIOLET, 0.9 * burst);
            beams.lamp(to.x, to.y + 40, to.z, 520, VIOLET, 1.2 * burst);
            Object.assign(lens, { x: to.x, y: to.y, z: to.z, radius: radius * (0.7 + 1.2 * hit), bend: 0.75 * burst, light: 0, fog: 0, hull: 0, arcs: 0, whirl: 1.4 * burst, seed });
            beams.bend(lens);
        }
        return true;
    }
}
/** The ring breaks and flies apart, and the threads snap. */
class Breaking implements BeamAct {
    private age = 0;
    constructor(private readonly place: Point, private readonly body: Body, private readonly seed: number) { }
    play(beams: Beams, dt: number): boolean {
        this.age += dt;
        const { place: { x, y, z }, body: { radius, height }, seed, age } = this, t = age / BREAKS, { strokes } = beams;
        if (t >= 1 || !strokes) {
            return false;
        }
        const top = y + height + 34, out = 1 - (1 - t) ** 2.4, power = (1 - t) ** 1.3;
        for (let i = 0; i < PIECES; i++) {
            // Each piece turns and falls on its own.
            const a = seed + i / PIECES * Math.PI * 2, far = radius * (0.92 + (0.8 + 1.3 * hash(i, seed)) * out), size = radius * 0.2, spin = a + Math.PI / 2 + (hash(i, seed + 1) - 0.5) * 7 * out;
            const cx = x + Math.cos(a) * far, cz = z + Math.sin(a) * far, cy = top + (60 * hash(i, seed + 2) - 10) * out - 90 * t * t;
            strokes.add(cx - Math.cos(spin) * size, cy - 8 * out, cz - Math.sin(spin) * size, cx + Math.cos(spin) * size, cy + 8 * out, cz + Math.sin(spin) * size, 2 * power, 26, i & 1 ? ROSE : VIOLET, power);
        }
        beams.waves?.add(WaveKind.Psychic, x, y + height * 0.5, z, radius * (0.6 + 3 * out), radius * 1.4, ROSE, power * 0.8, seed);
        beams.lamp(x, top, z, 360, ROSE, 0.9 * power);
        return true;
    }
}
/** A ring that stands upright across a way. */
function strokeRing({ strokes }: Beams, x: number, y: number, z: number, sideX: number, sideZ: number, alongX: number, alongZ: number, radius: number, power: number): void {
    const pieces = 12;
    let px = 0, py = 0, pz = 0;
    for (let i = 0; i <= pieces; i++) {
        const angle = i / pieces * Math.PI * 2, side = Math.cos(angle) * radius, up = Math.sin(angle) * radius, lean = up * 0.12;
        const nx = x + sideX * side + alongX * lean, ny = y + up, nz = z + sideZ * side + alongZ * lean;
        if (i) {
            strokes!.add(px, py, pz, nx, ny, nz, 0.8, 18, ROSE, power * 0.8);
        }
        px = nx;
        py = ny;
        pz = nz;
    }
}
