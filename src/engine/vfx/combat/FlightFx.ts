import * as THREE from "three";
import { blowRocket } from "../air/rockets";
import { PIXEL_IN_WORLD } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import { ONE_FRAME } from "../core/VfxKit";
import { viewFrame } from "../core/ViewFrame";
import { TRACE_PIXELS, type CombatTypes } from "./CombatTypes";
import type { GroundMatter } from "./GroundMatter";
import type { Point } from "./Shot";
export enum Trail {
    /** Tank and artillery shells: a thin line of smoke. */
    Shell = 0,
    Rocket = 1,
    /** V3 and the missiles of the dreadnought, which start from a ramp. */
    BigRocket = 2,
    Torpedo = 3,
    /** Nuclear missile on its way up. */
    Launch = 4,
    /** Nuclear missile that comes down, glowing from the heat of the air. */
    Reentry = 5
}
interface TrailLook {
    /** World units between two puffs. */
    step: number;
    /** Size of the fire at the tail, 0 = none. */
    fire: number;
    /** World units from the middle to the tail, for what has no model. */
    tail: number;
    /** How far the fire lights up the ground in the 3D view, and how much. */
    light?: [radius: number, strength: number];
    /** Blows dust and fire over the ground when it takes off. */
    ramp: boolean;
}
const LOOKS: Record<Trail, TrailLook> = {
    [Trail.Shell]: { step: 46, fire: 0, tail: 12, light: [150, 0.5], ramp: false },
    [Trail.Rocket]: { step: 21, fire: 1, tail: 34, light: [210, 0.75], ramp: false },
    [Trail.BigRocket]: { step: 34, fire: 2, tail: 70, light: [340, 1], ramp: true },
    [Trail.Torpedo]: { step: 34, fire: 0, tail: 40, ramp: false },
    [Trail.Launch]: { step: 40, fire: 3, tail: 110, light: [620, 1.25], ramp: true },
    [Trail.Reentry]: { step: 30, fire: 2, tail: 60, light: [520, 1], ramp: false },
};
interface Track extends Point {
    trail: Trail;
    locate: (target: Point) => boolean;
    moving: boolean;
    /** Distance since the last puff. */
    gone: number;
    /** Places where it was seen, the latest one last. */
    way: Point[];
    owner?: object;
}
/** World units between two of them, and how many are kept: enough to cross the largest building. */
const WAY_STEP = 40;
const WAY_LENGTH = 24;
const TRACE_LENGTH = TRACE_PIXELS * PIXEL_IN_WORLD;
/** A jump further than this is no flight. */
const MAX_JUMP = 1200;
/** World units that the rear end of a great rocket is drawn away from its place in the match at most. */
const MAX_ASIDE = 200;
/** Where the nose points, and where the tail is. */
const nose = new THREE.Vector3();
const tail = new THREE.Vector3();
/** Smoke, fire and foam behind everything that flies slowly enough to be seen. */
export class FlightFx {
    private tracks: Track[] = [];
    private at: Point = { x: 0, y: 0, z: 0 };
    /** @param isVisible Leaves out what flies where the player sees nothing */
    constructor(private ctx: VfxContext, private types: CombatTypes, private matter: GroundMatter, private capacity: number,
        private isVisible: (x: number, z: number) => boolean) { }
    get count(): number {
        return this.tracks.length;
    }
    /**
     * @param locate Writes the current position, returns false when the projectile is gone
     * @param owner The projectile, to ask for its way later
     */
    follow(trail: Trail, locate: (target: Point) => boolean, owner?: object): void {
        const start = { x: 0, y: 0, z: 0 };
        if (this.tracks.length < this.capacity && locate(start)) {
            this.tracks.push({ ...start, trail, locate, moving: false, gone: 0, way: [{ ...start }], owner });
        }
    }
    /** Places where a projectile was seen, the latest one last. Undefined if nobody followed it. */
    getWay(owner: object): readonly Point[] | undefined {
        const track = this.tracks.find((other) => other.owner === owner);
        return track && [...track.way, { x: track.x, y: track.y, z: track.z }];
    }
    update(dt: number): void {
        const { tracks, at } = this;
        for (let i = tracks.length - 1; i >= 0; i--) {
            const track = tracks[i];
            if (!track.locate(at)) {
                tracks[i] = tracks[tracks.length - 1];
                tracks.pop();
                continue;
            }
            const distance = Math.hypot(at.x - track.x, at.y - track.y, at.z - track.z);
            if (distance > 0.5) {
                if (distance < MAX_JUMP) {
                    this.draw(track, at, distance, dt);
                }
                track.x = at.x;
                track.y = at.y;
                track.z = at.z;
                remember(track);
            }
        }
    }
    clear(): void {
        this.tracks.length = 0;
    }
    private draw(track: Track, at: Point, distance: number, dt: number): void {
        const { ctx } = this;
        const look = LOOKS[track.trail];
        const dx = (at.x - track.x) / distance;
        const dy = (at.y - track.y) / distance;
        const dz = (at.z - track.z) / distance;
        const starts = !track.moving;
        track.moving = true;
        if (!ctx.view.contains(at.x, at.y, at.z, 120) || !this.isVisible(at.x, at.z)) {
            return;
        }
        if (starts && look.ramp) {
            this.liftOff(at, track.trail);
        }
        this.findTail(track, at, nose.set(dx, dy, dz));
        const { x, y, z } = tail;
        blowRocket(ctx, track, tail, nose, distance / Math.max(dt, 0.001), look.fire);
        if (viewFrame.isSolid) {
            this.shine(track, x, y, z, dx * distance, dy * distance, dz * distance, dt);
        }
        else if (look.fire && dt > 0) {
            ctx.particles.spawn(this.types.exhaust, x, y, z, dx * 260, dy * 260, dz * 260, look.fire);
        }
        track.gone += distance;
        const puffs = Math.min(24, Math.floor(track.gone / look.step));
        for (let i = 0; i < puffs; i++) {
            const back = track.gone - (i + 1) * look.step;
            this.puff(track.trail, x - dx * back, y - dy * back, z - dz * back);
        }
        track.gone %= look.step;
    }
    /** The model of a rocket turns into its way more slowly than the match does, and its fire comes out of the model. */
    private findTail({ trail, owner, x, y, z }: Track, at: Point, way: THREE.Vector3): void {
        const figure = owner && this.ctx.models.find(owner);
        const point = figure && (figure.locate("exhaust", tail) ?? figure.locate("trail", tail));
        const length = point && figure ? point.sub(figure.place).length() : 0;
        if (length > 1) {
            way.copy(tail).multiplyScalar(-1 / length);
            if (trail === Trail.BigRocket && figure) {
                // The match means its rear end, and it leaves its launcher a little beside that. The model is still where the last picture had it.
                tail.add(figure.place);
                tail.set(tail.x - x, tail.y - y, tail.z - z).clampLength(0, MAX_ASIDE);
            }
        }
        else {
            tail.copy(way).multiplyScalar(-LOOKS[trail].tail);
        }
        tail.add(at as THREE.Vector3);
    }
    /**
     * Fire of a rocket or the tracer of a shell, and its light on everything around. Both only last until the next frame.
     * @param x The tail
     * @param stepX Way since the last frame
     */
    private shine({ trail, way: [start] }: Track, x: number, y: number, z: number, stepX: number, stepY: number, stepZ: number, dt: number): void {
        const { fire, light } = LOOKS[trail], { ctx: { particles, kit }, types } = this;
        if (!light || dt <= 0) {
            return;
        }
        kit.glow(x, y, z, light[0], "fire", dt, light[1]);
        // It grows out of the barrel.
        const size = Math.min(1, Math.hypot(x - start.x, y - start.y, z - start.z) / TRACE_LENGTH), half = TRACE_LENGTH * size / 2;
        // Particles move on once before they are drawn.
        const vx = stepX / dt, vy = stepY / dt, vz = stepZ / dt;
        x -= stepX;
        y -= stepY;
        z -= stepZ;
        if (fire) {
            particles.spawnAimed(types.rocketFire, x, y, z, -nose.x, -nose.y, -nose.z, vx, vy, vz, fire);
            return;
        }
        // A picture is placed by its middle, but the head of a tracer sits in the tail of the shell.
        particles.spawnAimed(types.shellTrace, x - nose.x * half, y - nose.y * half, z - nose.z * half, nose.x, nose.y, nose.z, vx, vy, vz, size,
            dt * ONE_FRAME);
    }
    private puff(trail: Trail, x: number, y: number, z: number): void {
        const { ctx, types } = this;
        const { random, particles, kit } = ctx;
        const spread = 16;
        switch (trail) {
            case Trail.Shell:
                particles.spawn(types.thread, x, y, z);
                break;
            case Trail.Rocket:
                particles.spawn(types.rocketSmoke, x, y, z, random.spread(spread), random.spread(spread), random.spread(spread));
                break;
            case Trail.Torpedo: {
                const level = ctx.ground.groundY(x, z);
                particles.spawn(kit.wisp, x + random.spread(14), level + 2, z + random.spread(14),
                    random.spread(20), 0, random.spread(20), 1, ctx.palette.row("water"));
                if (random.chance(0.25)) {
                    particles.spawn(kit.ripple, x, level, z);
                }
                break;
            }
            case Trail.Reentry:
                particles.spawn(types.fire, x, y, z, random.spread(40), random.spread(20), random.spread(40));
                particles.spawn(types.rocketSmoke, x, y + 30, z, random.spread(40), 30, random.spread(40), 2);
                break;
            default:
                particles.spawn(types.rocketSmoke, x, y, z, random.spread(40), random.spread(40), random.spread(40), 1, -1, 1.5);
                particles.spawn(types.cannonSmoke, x, y, z, random.spread(70), random.spread(50), random.spread(70),
                    trail === Trail.Launch ? 2 : 1, -1, 1.9);
        }
    }
    private liftOff(at: Point, trail: Trail): void {
        const { ctx, types } = this;
        const { random, particles, kit, ground } = ctx;
        const strong = trail === Trail.Launch;
        const floor = Math.max(ground.floorY(at.x, at.z, at.y), Math.min(at.y, ground.roofY(at.x, at.z)));
        const row = this.matter.getDustRow(at.x, at.z, ground.surfaceAt(at.x, at.z, at.y));
        kit.flash(at.x, floor, at.z, strong ? 700 : 380, "fire", strong ? 1.6 : 0.6, 1);
        ctx.signals.launch.emit({ x: at.x, y: floor, z: at.z, strength: strong ? 1 : 0.4 });
        particles.spawn(types.ring, at.x, floor + 4, at.z, 0, 0, 0, strong ? 2 : 1, row);
        for (let i = ctx.amount(strong ? 46 : 18); i > 0; i--) {
            const angle = random.next() * Math.PI * 2;
            const speed = random.range(200, strong ? 1300 : 800);
            particles.spawn(i % 4 ? types.cannonSmoke : types.rollingDust, at.x, floor + 12, at.z, Math.cos(angle) * speed, random.range(10, 110),
                Math.sin(angle) * speed, strong && i % 2 ? 2 : 1, i % 4 ? -1 : row, 1.6);
        }
        for (let i = 0; i < (strong ? 6 : 3); i++) {
            particles.spawn(types.fire, at.x + random.spread(50), floor + 20, at.z + random.spread(50),
                random.spread(260), random.range(20, 120), random.spread(260));
        }
    }
}
function remember({ way, x, y, z }: Track): void {
    const last = way[way.length - 1];
    if (Math.hypot(x - last.x, y - last.y, z - last.z) >= WAY_STEP) {
        way.push({ x, y, z });
        if (way.length > WAY_LENGTH) {
            way.shift();
        }
    }
}
