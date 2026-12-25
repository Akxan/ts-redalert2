import { GRAVITY, PACE } from "@/engine/view3d/things/proportions";
import { Surface } from "../../core/GroundModel";
import { LoosePiece, type PieceLook } from "../../core/pieces/LoosePiece";
import { PIXEL_RISE, type SpriteBatch } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import { WHEEL_PHASES, type PartSprites } from "../sprites/partSprites";
import { WET_DEPTH, type DebrisTypes } from "./DebrisTypes";
import type { PieceGroup } from "./LargePieces";
import { drawShadow, floorBelow, hitsWall, liftOverMap } from "./motion";
const MAX_WHEELS = 40;
const RADIUS = 4.5 * PIXEL_RISE;
/** Way between two phases of the turning wheel. */
const PHASE_WAY = 26;
const FALL_SPEED = 75 * PACE;
const MAX_SECONDS = 12;
/** Falling faster than this it bounces. */
const BOUNCE_SPEED = 170 * PACE;
/** How fast a wheel loses its speed, per second. */
const DRAG: Record<Surface, number> = {
    [Surface.Soil]: 0.8, [Surface.Grass]: 0.95, [Surface.Hard]: 0.45, [Surface.Rock]: 0.7,
    [Surface.Sand]: 1.7, [Surface.Snow]: 1.5, [Surface.Water]: 3,
};
/** In the 3D view, if nobody says what it looks like. */
const MODELS: readonly PieceLook[] = [{ model: "TIRE" }, { model: "PC_WHEEL" }];
/** Narrowest view of the disc for each drawn angle. */
const DISC_SHARES = [0.89, 0.62, 0.22];
export enum WheelKind {
    Tyre = 0,
    /** Steel wheel from inside a track. */
    Road = 1
}
interface Wheel {
    kind: WheelKind;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    way: number;
    age: number;
    curl: number;
}
/** Wheels that come off and roll away until they fall over. */
export class RollingWheels implements PieceGroup {
    private wheels: Wheel[] = [];
    private slope = { x: 0, y: 0 };
    private row: number;
    constructor(private ctx: VfxContext, private debris: DebrisTypes, private parts: PartSprites) {
        this.row = ctx.palette.row("master");
    }
    get count(): number {
        return this.wheels.length;
    }
    /** @param look What it is in the 3D view, and what the way and the weather had left on it */
    add(kind: WheelKind, x: number, y: number, z: number, vx: number, vy: number, vz: number, look?: Partial<PieceLook>): void {
        const { models, bodies, random } = this.ctx;
        const piece = LoosePiece.create(models, { ...MODELS[kind], ...look }, random);
        if (piece) {
            piece.roll(vx, vz);
            bodies.spawn(this.debris.fallenWheel, x, y, z, vx, vy, vz, kind, -1, piece);
            return;
        }
        if (this.wheels.length < MAX_WHEELS) {
            this.wheels.push({ kind, x, y, z, vx, vy, vz, way: 0, age: 0, curl: this.ctx.random.spread(0.5) });
        }
    }
    update(dt: number): void {
        for (let i = this.wheels.length - 1; i >= 0; i--) {
            if (!this.roll(this.wheels[i], dt)) {
                this.wheels.splice(i, 1);
            }
        }
    }
    draw(batch: SpriteBatch): void {
        const { wheel: sprite } = this.parts;
        for (const wheel of this.wheels) {
            const { x, z, vx, vz } = wheel;
            const y = wheel.y + RADIUS;
            const share = Math.abs(vx - vz) / (Math.hypot(vx, vz) * Math.SQRT2 || 1);
            const angle = DISC_SHARES.filter((limit) => share < limit).length;
            const image = (Math.floor(wheel.way / PHASE_WAY) % WHEEL_PHASES) + angle * WHEEL_PHASES;
            batch.add(sprite, image + wheel.kind * sprite.frames, this.row, x, y, z, 1, 0, 1, this.ctx.light.tintAt(x, z),
                sprite.h[image] * 0.5 + 2 + liftOverMap(this.ctx.ground, x, wheel.y, z));
            drawShadow(batch, this.ctx, x, wheel.y, z, 9);
        }
    }
    /** False when it is gone. */
    private roll(wheel: Wheel, dt: number): boolean {
        const { ground, random, kit, particles, weather } = this.ctx;
        wheel.age += dt;
        wheel.vy -= GRAVITY * dt;
        let x = wheel.x + wheel.vx * dt;
        let z = wheel.z + wheel.vz * dt;
        if (hitsWall(ground, x, wheel.y, z)) {
            const crossedX = hitsWall(ground, x, wheel.y, wheel.z);
            wheel.vx *= crossedX ? -0.5 : 0.8;
            wheel.vz *= crossedX ? 0.8 : -0.5;
            x = wheel.x;
            z = wheel.z;
        }
        wheel.x = x;
        wheel.z = z;
        wheel.y += wheel.vy * dt;
        const floor = floorBelow(ground, x, wheel.y, z);
        const speed = Math.hypot(wheel.vx, wheel.vz);
        wheel.way += speed * dt;
        if (wheel.y > floor + 2) {
            return true;
        }
        const surface = ground.surfaceAt(x, z, floor);
        if (ground.isAwash(x, z, floor)) {
            this.debris.plunge(x, floor, z, 1.2);
            return false;
        }
        if (wheel.vy < -BOUNCE_SPEED) {
            this.debris.hitHard(x, floor, z, (-wheel.vy * 0.6) / PACE, "metal", 3, wheel.kind === WheelKind.Tyre ? "tyre" : "wheel");
            wheel.vy *= -0.46;
        }
        else {
            // Small bumps keep it hopping while it is fast.
            wheel.vy = random.chance(dt * speed * 0.03) ? PACE * random.range(60, 170) : 0;
        }
        wheel.y = floor;
        ground.slope(x, z, this.slope);
        const pool = ground.poolDepth(x, z, floor);
        const isWading = pool > WET_DEPTH;
        const keep = Math.exp(-DRAG[isWading ? Surface.Water : surface] * dt);
        // It leans into a curve that gets tighter as it slows down.
        const bend = (wheel.curl * dt * 260 * PACE) / Math.max(90 * PACE, speed);
        const { vx, vz } = wheel;
        wheel.vx = (vx * Math.cos(bend) - vz * Math.sin(bend)) * keep - this.slope.x * GRAVITY * 0.5 * dt;
        wheel.vz = (vx * Math.sin(bend) + vz * Math.cos(bend)) * keep - this.slope.y * GRAVITY * 0.5 * dt;
        if (isWading) {
            kit.burst(kit.droplet, this.ctx.amount((dt * speed) / 14), x, floor + pool, z, 90, 260, 1, kit.waterRow(x, z));
        }
        else if (surface !== Surface.Hard && speed > 200 * PACE && random.chance(dt * 11 * (1 - weather.wetness)) && this.ctx.amount(1)) {
            particles.spawn(kit.wisp, x, floor + 6, z, 0, 20, 0, 1, kit.surfaceRow(surface));
        }
        if (speed > FALL_SPEED && wheel.age < MAX_SECONDS) {
            return true;
        }
        const { fallenWheel } = this.parts;
        this.ctx.decals.add({ sprite: fallenWheel, image: wheel.kind, palette: this.row, x, y: floor + 10, z, loose: this.debris.fallenWheel });
        return false;
    }
}
