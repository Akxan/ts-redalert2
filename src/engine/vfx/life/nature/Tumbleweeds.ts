import * as THREE from "three";
import { GRAVITY } from "@/engine/view3d/things/proportions";
import { NEUTRAL_TINT } from "../../core/LightGrid";
import type { LoosePiece } from "../../core/pieces/LoosePiece";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import { PIXEL_STEP, type Point } from "../Facade";
import type { GroundDust } from "../GroundDust";
import { WEED_FRAMES, type LifeSprites } from "../lifeSprites";
import type { LifeStage } from "../LifeStage";
import type { Scout } from "./Scout";
interface Weed extends Point {
    vx: number;
    vy: number;
    vz: number;
    /** Distance it has rolled. */
    rolled: number;
    variant: number;
    /** Seconds it has been held up by something. */
    stuck: number;
    /** Its model in the 3D view. */
    piece?: LoosePiece;
}
const MAX_WEEDS = 3;
/** World units it rolls for one turn. */
const ROUND = 15 * Math.PI * 6;
const LIGHT_GRAVITY = GRAVITY * 0.9;
/** Pulls it down a slope: a fresh wind drives it up a ramp and out of a crater, a light one does not. */
const SLOPE_PULL = GRAVITY * 0.6;
const MIN_WIND = 60;
const GIVE_UP = 5;
const MAX_STEP_UP = 40;
const point: Point = { x: 0, y: 0, z: 0 };
const slope = { x: 0, y: 0 };
const across = new THREE.Vector3();
const MODELS = [{ model: "PC_TUMBLEWEED", isFine: true }];
/** Dry balls of twigs that the wind chases through the desert. */
export class Tumbleweeds {
    private weeds: Weed[] = [];
    private pause: number;
    constructor(private ctx: VfxContext, private stage: LifeStage, private sprites: LifeSprites, private scout: Scout, private dust: GroundDust) {
        this.pause = ctx.random.range(4, 12);
    }
    get count(): number {
        return this.weeds.length;
    }
    update(dt: number): void {
        const { random, wind, weather } = this.ctx;
        this.pause -= dt;
        if (this.pause <= 0) {
            this.pause = random.range(10, 28);
            // Wet ones are too heavy.
            if (Math.hypot(wind.x, wind.z) > MIN_WIND && weather.wetness < 0.3) {
                this.enter();
            }
        }
        for (const weed of this.weeds) {
            this.roll(weed, dt);
        }
        this.weeds = this.weeds.filter(({ x, y, z, stuck, piece }) => {
            const stays = stuck < GIVE_UP && this.ctx.view.contains(x, y, z, 160);
            if (!stays) {
                piece?.remove();
            }
            return stays;
        });
    }
    draw(): void {
        const { palette, light, ground, kit, models, pieces } = this.ctx;
        const master = palette.row("master");
        for (const weed of this.weeds) {
            const { x, y, z, rolled, variant, stuck } = weed;
            weed.piece ??= pieces.pick(MODELS);
            if (weed.piece && models.isShown) {
                // One that is held up falls to pieces and is gone with the next wind.
                const { radius } = weed.piece.tumbler;
                weed.piece.show(x, y + radius * (0.85 - 2 * Math.max(0, stuck - GIVE_UP + 1)), z);
                continue;
            }
            const turn = Math.floor((rolled / ROUND) * WEED_FRAMES) % WEED_FRAMES;
            const coverage = Math.min(1, (GIVE_UP - stuck) * 2);
            this.stage.put(this.sprites.tumbleweed, variant * WEED_FRAMES + (turn + WEED_FRAMES) % WEED_FRAMES, master, x, y, z, coverage, light.tintAt(x, z), 9);
            this.stage.put(kit.shadow, 2, master, x, ground.groundY(x, z), z, 0.45 * coverage, NEUTRAL_TINT, 2);
        }
    }
    /** Throws every ball within a radius away from a place. */
    push(x: number, z: number, radius: number, speed: number): void {
        for (const weed of this.weeds) {
            const dx = weed.x - x;
            const dz = weed.z - z;
            const distance = Math.hypot(dx, dz) || 1;
            if (distance < radius) {
                const force = speed * (1 - distance / radius);
                weed.vx += (dx / distance) * force;
                weed.vz += (dz / distance) * force;
                weed.vy += force * 0.8;
            }
        }
    }
    clear(): void {
        this.weeds.forEach(({ piece }) => piece?.remove());
        this.weeds.length = 0;
    }
    /** Lets one roll in from where the wind comes from. */
    enter(): void {
        if (this.weeds.length >= MAX_WEEDS) {
            return;
        }
        const { view, wind, random } = this.ctx;
        const speed = Math.hypot(wind.x, wind.z) || 1;
        const right = viewFrame.toScreenX(wind.x, wind.z) * PIXEL_STEP / speed;
        const down = viewFrame.toScreenY(wind.x, 0, wind.z) * PIXEL_STEP / speed;
        const reach = Math.min((view.halfWidth + 40) / Math.max(0.01, Math.abs(right)), (view.halfHeight + 40) / Math.max(0.01, Math.abs(down)));
        const startX = view.centerX - right * reach + down * random.spread(view.halfHeight);
        const startY = view.centerY - down * reach - right * random.spread(view.halfHeight * 0.8);
        if (this.scout.find(startX, startY, point) && !this.isBlocked(point.x, point.z, point.y)) {
            this.weeds.push({ ...point, vx: wind.x * 0.6, vy: 0, vz: wind.z * 0.6, rolled: 0, variant: random.int(0, 1), stuck: 0 });
        }
    }
    private roll(weed: Weed, dt: number): void {
        const { wind, ground, random } = this.ctx;
        const pull = Math.min(1, dt * (weed.y > ground.groundY(weed.x, weed.z) + 4 ? 1.4 : 0.8));
        weed.vx += (wind.x * 0.95 - weed.vx) * pull;
        weed.vz += (wind.z * 0.95 - weed.vz) * pull;
        weed.vy -= LIGHT_GRAVITY * dt;
        const x = weed.x + weed.vx * dt;
        const z = weed.z + weed.vz * dt;
        if (weed.piece) {
            const { tumbler } = weed.piece;
            tumbler.rotate(across.set(weed.vz, 0, -weed.vx), (Math.hypot(weed.vx, weed.vz) * dt) / tumbler.radius);
        }
        if (this.isBlocked(x, z, weed.y)) {
            weed.vx *= -0.35;
            weed.vz *= -0.35;
            weed.stuck += 0.5;
        }
        else {
            weed.x = x;
            weed.z = z;
        }
        weed.y += weed.vy * dt;
        weed.rolled += (weed.vx - weed.vz) * 0.7 * dt;
        const bed = ground.groundY(weed.x, weed.z);
        const floor = bed + ground.poolDepth(weed.x, weed.z, bed);
        if (weed.y <= floor) {
            weed.y = floor;
            ground.slope(weed.x, weed.z, slope);
            weed.vx -= slope.x * SLOPE_PULL * dt;
            weed.vz -= slope.y * SLOPE_PULL * dt;
            const speed = Math.hypot(weed.vx, weed.vz);
            weed.stuck = speed < 25 ? weed.stuck + dt : Math.max(0, weed.stuck - dt * 0.2);
            const isBump = weed.vy < -105;
            weed.vy = isBump ? -weed.vy * 0.45 : random.chance(dt * 2.2) ? random.range(100, 270) * Math.min(1, speed / 150) : 0;
            if (isBump && random.chance(0.6)) {
                this.dust.puff(weed.x, weed.z, weed.vx * 0.2, 25, weed.vz * 0.2);
            }
        }
    }
    private isBlocked(x: number, z: number, y: number): boolean {
        const { ground } = this.ctx;
        return ground.hasRoof(x, z) || ground.isWater(x, z) || ground.groundY(x, z) > y + MAX_STEP_UP;
    }
}
