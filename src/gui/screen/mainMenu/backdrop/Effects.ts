import type { Bitmap } from "./Bitmap";
import { Debris } from "./Debris";
import { Lights } from "./Lights";
import type { Noise } from "./Noise";
import { BLUE, FIRE, SNOW, type Bank } from "./Palette";
import { Grit, Particles } from "./Particles";
import { Puffs } from "./Puffs";
import { LaneId } from "./Stage";
import { CANNON_FLASH, HEAVY_FLASH, RIFLE_FLASH, SMALL_FLASH } from "./sprites/Flashes";
import { Flame, PuffKind, type PuffArt } from "./sprites/PuffArt";
import type { World } from "./World";
const UP = -Math.PI / 2;
const MAX_CRATERS = 26;
const FLASH_STEP = 0.045;
/** From this size on it was a machine full of fuel and ammunition. */
const WRECK_SIZE = 1.65;
/** Flames for fires in windows, they look different from house to house. */
const SMALL_FLAMES = [0, 3, 4] as const;
/** Light radius and new puffs per second of the three sizes of fire. */
const FIRE_LIGHT = [22, 40, 64] as const;
const FIRE_RATE = [0.9, 3.2, 5.5] as const;
interface Flash {
    art: readonly Bitmap[] | undefined;
    lane: LaneId;
    x: number;
    y: number;
    left: boolean;
    age: number;
}
interface Ball {
    lane: LaneId;
    x: number;
    y: number;
    radius: number;
    age: number;
}
export interface EffectLimits {
    readonly particles: number;
    readonly puffs: number;
    readonly debris: number;
    readonly lights: number;
}
/** Everything that burns, flies, smokes or flashes. Units only say what happened and where. */
export class Effects {
    readonly particles: Particles;
    readonly puffs: Puffs;
    readonly debris: Debris;
    readonly lights: Lights;
    /** 0..1, how dramatic the picture is right now. */
    drama = 0;
    private readonly flames: readonly Flame[];
    private readonly flashes: Flash[];
    private readonly balls: Ball[];
    private nextFlash = 0;
    private nextBall = 0;
    private flameClock = 0;
    private craters = 0;
    constructor(readonly world: World, art: PuffArt, noise: Noise, limits: EffectLimits) {
        this.particles = new Particles(world, limits.particles);
        this.puffs = new Puffs(world, art, limits.puffs);
        this.debris = new Debris(world, this.puffs, limits.debris);
        this.lights = new Lights(world, limits.lights);
        this.flames = [new Flame(7, 10, noise, 3), new Flame(14, 19, noise, 17), new Flame(23, 30, noise, 31), new Flame(6, 8, noise, 45), new Flame(8, 13, noise, 52)];
        this.flashes = Array.from({ length: 16 }, () => ({ art: undefined, lane: LaneId.Front, x: 0, y: 0, left: false, age: 0 }));
        this.balls = Array.from({ length: 6 }, () => ({ lane: LaneId.Front, x: 0, y: 0, radius: 0, age: 1 }));
    }
    update(dt: number): void {
        this.particles.update(dt);
        this.puffs.update(dt);
        this.debris.update(dt);
        this.lights.update(dt);
        for (let n = 0; n < this.flashes.length; n++) {
            const flash = this.flashes[n];
            if (flash.art && (flash.age += dt) >= flash.art.length * FLASH_STEP) {
                flash.art = undefined;
            }
        }
        for (let n = 0; n < this.balls.length; n++) {
            const ball = this.balls[n];
            ball.age += dt;
        }
        this.flameClock += dt;
        if (this.flameClock > 0.07) {
            this.flameClock = 0;
            for (let n = 0; n < this.flames.length; n++) {
                this.flames[n].step((this.world.wind * this.flames[n].bitmap.width) / 90);
            }
        }
        this.drama = Math.max(0, this.drama - dt * 1.3);
        this.world.shake = Math.max(0, this.world.shake - dt * 4.5);
    }
    draw(lane: LaneId): void {
        const { world } = this;
        const bank = world.stage.lanes[lane].bank;
        this.puffs.draw(lane);
        this.particles.draw(lane);
        for (let n = 0; n < this.balls.length; n++) {
            const ball = this.balls[n];
            if (ball.lane === lane && ball.age < 0.07) {
                this.drawBall(ball, bank);
            }
        }
        for (let n = 0; n < this.flashes.length; n++) {
            const flash = this.flashes[n];
            if (flash.art && flash.lane === lane) {
                const art = flash.art[Math.min(flash.art.length - 1, Math.floor(flash.age / FLASH_STEP))];
                const x = world.toScreen(flash.x, lane) - (flash.left ? art.width : 0);
                world.frame.draw(art, x, flash.y - (art.height >> 1), bank, flash.left, undefined, true);
            }
        }
    }
    private drawBall(ball: Ball, bank: Bank): void {
        const { frame } = this.world;
        const cx = this.world.toScreen(ball.x, ball.lane);
        const radius = ball.radius * (ball.age < 0.035 ? 1 : 1.35);
        const inner = ball.age < 0.035 ? radius + 1 : radius * 0.72;
        for (let y = -Math.ceil(radius); y <= radius; y++) {
            for (let x = -Math.ceil(radius); x <= radius; x++) {
                const square = x * x + y * y;
                if (square <= radius * radius) {
                    frame.glow(cx + x, Math.round(ball.y) + y, square < inner * inner ? FIRE + 6 : FIRE + 5, bank);
                }
            }
        }
    }
    private flash(art: Flash["art"], lane: LaneId, x: number, y: number, direction: number): void {
        const flash = this.flashes[this.nextFlash];
        this.nextFlash = (this.nextFlash + 1) % this.flashes.length;
        flash.art = art;
        flash.lane = lane;
        flash.x = x;
        flash.y = Math.round(y);
        flash.left = direction < 0;
        flash.age = 0;
    }
    /** Gun of a tank or a field gun. */
    cannon(lane: LaneId, x: number, y: number, direction: number, big: boolean): void {
        const { random } = this.world;
        this.flash(big ? CANNON_FLASH : SMALL_FLASH, lane, x, y, direction);
        this.lights.flash(lane, x + direction * 6, y, big ? 74 : 34, big ? 0.95 : 0.6, 0.16);
        this.world.tell("tankGun", lane, x, big ? 1 : 0.6);
        const size = big ? 1 : 0.5;
        for (let i = this.world.count(big ? 5 : 2); i > 0; i--) {
            this.puffs.add(PuffKind.Smoke, lane, x + direction * random.range(2, 9) * size, y + random.range(-2, 2) * size, direction * random.range(14, 58) * size, random.range(-14, 4) * size, 1.5 * size, random.range(4, 7) * size, random.range(0.7, 1.5), random.range(0.02, 0.09));
        }
        if (big) {
            this.particles.burst(Grit.Spark, lane, x, y, 5, direction > 0 ? 0 : Math.PI, 0.5, 90, 190, 0.3, y + 40);
            this.drama = Math.min(1, this.drama + 0.3);
        }
    }
    rifle(lane: LaneId, x: number, y: number, direction: number): void {
        const close = lane === LaneId.Close;
        const big = lane >= LaneId.Front;
        this.flash(close ? HEAVY_FLASH : big ? RIFLE_FLASH : SMALL_FLASH, lane, x, y, direction);
        this.lights.flash(lane, x, y, close ? 48 : big ? 28 : 16, close ? 0.75 : big ? 0.5 : 0.35, 0.09);
    }
    /** Bullet that hits the ground. */
    spurt(lane: LaneId, x: number, y: number): void {
        const { world } = this;
        const kind = world.wet > 0.5 ? Grit.Drop : Grit.Clod;
        this.particles.burst(kind, lane, x, y, 3, UP, 0.7, 25, 60, 0.5, y);
        this.puffs.add(this.groundDust(), lane, x, y - 1, 0, -9, 0.8, lane === LaneId.Front ? 2.4 : 1.5, 0.5);
    }
    ricochet(lane: LaneId, x: number, y: number, direction: number): void {
        this.world.tell("ricochet", lane, x);
        this.particles.burst(Grit.Spark, lane, x, y, 3, direction > 0 ? Math.PI + 0.6 : -0.6, 0.9, 50, 120, 0.3, y + 20);
    }
    groundDust(): PuffKind {
        const { world } = this;
        return world.snow > 0.35 ? PuffKind.Powder : world.wet > 0.5 ? PuffKind.Mist : PuffKind.Dust;
    }
    /**
     * Explosion on or above the ground.
     * @param size 0.5 grenade, 1 tank shell, 1.4 artillery, 2 a tank blows up
     */
    explode(lane: LaneId, x: number, y: number, size: number, floor: number = y): void {
        const { world, puffs, particles } = this;
        const { random } = world;
        world.tell(size >= WRECK_SIZE ? "wreck" : "blast", lane, x, size);
        const far = lane <= LaneId.Back;
        const scale = lane === LaneId.City ? size * 0.45 : far ? size * 0.62 : size;
        const ball = this.balls[this.nextBall];
        this.nextBall = (this.nextBall + 1) % this.balls.length;
        ball.lane = lane;
        ball.x = x;
        ball.y = y - 2 * scale;
        ball.radius = 2 + 4.6 * scale;
        ball.age = 0;
        this.lights.flash(lane, x, y - 6 * scale, 44 + 62 * scale, 1, 0.3 + 0.22 * size);
        for (let i = world.count(4 + 5 * scale); i > 0; i--) {
            const angle = random.range(-Math.PI, 0);
            const speed = random.range(8, 44) * scale;
            puffs.add(PuffKind.Fire, lane, x + Math.cos(angle) * 4 * scale, y - 3 * scale + Math.sin(angle) * 3 * scale,
                Math.cos(angle) * speed, Math.sin(angle) * speed - 10 * scale, 2 * scale + 1, random.range(4.5, 8) * scale, random.range(0.45, 0.95), random.range(0, 0.07));
        }
        for (let i = world.count(3 + 3 * scale); i > 0; i--) {
            puffs.add(random.chance(0.6) ? PuffKind.Soot : PuffKind.Smoke, lane, x + random.range(-5, 5) * scale, y - random.range(4, 14) * scale,
                random.range(-8, 8), random.range(-26, -12) * (0.6 + scale * 0.4), 3 * scale, random.range(6, 10.5) * scale, random.range(1.5, 3), random.range(0.12, 0.45));
        }
        particles.burst(Grit.Spark, lane, x, y - 2, 7 + 9 * scale, UP, 1.5, 40, 150 * (0.6 + scale * 0.4), 0.9, floor);
        particles.burst(Grit.Ember, lane, x, y - 6 * scale, 4 * scale, UP, 1.2, 10, 40, 2.4, floor);
        const grounded = floor - y < 8 * scale;
        if (grounded) {
            const dust = this.groundDust();
            particles.burst(world.wet > 0.5 ? Grit.Drop : Grit.Clod, lane, x, floor - 1, 6 * scale, UP, 1, 30, 110 * scale, 1, floor);
            particles.burst(Grit.Clod, lane, x, floor - 1, 9 + 10 * scale, UP, 0.55, 50, 60 + 100 * scale, 1.6, floor, far ? 1 : 3);
            for (let i = 0; i < 2 + 2 * scale; i++) {
                for (const direction of [-1, 1]) {
                    puffs.add(dust, lane, x + direction * 3 * scale, floor - 1, direction * random.range(16, 58) * scale, random.range(-9, -1), 1.5, random.range(3, 6) * scale, random.range(0.5, 1.1));
                }
            }
            if (lane >= LaneId.Back && size >= 0.8) {
                world.ground.scorch(x, floor + 1, 10 * scale);
                if (this.craters < MAX_CRATERS && random.chance(size >= 1.3 ? 0.8 : 0.35)) {
                    this.craters++;
                    world.ground.crater(x, floor + 2, 7.5 * scale);
                }
            }
        }
        const weight = lane === LaneId.Front ? 1 : 0.4;
        world.shake = Math.min(3, world.shake + (size - 0.6) * 1.6 * weight);
        this.drama = Math.min(1, this.drama + size * 0.5 * weight);
    }
    /** Flames for one frame, with light, smoke and embers. `x`, `y` is the foot of the fire. @param size 0 window .. 2 wreck */
    burn(lane: LaneId, x: number, y: number, size: number, dt: number, seed: number): void {
        const { world, puffs } = this;
        const { random, frame } = world;
        const bank = world.stage.lanes[lane].bank;
        const { bitmap } = this.flames[size > 0 ? size : SMALL_FLAMES[seed % 3]];
        const px = world.toScreen(x, lane) - (bitmap.width >> 1);
        frame.draw(bitmap, px, y - bitmap.height + 1, bank, (seed & 1) === 1, undefined, true);
        const flicker = 0.75 + 0.25 * Math.sin(world.time * 11 + seed) * Math.sin(world.time * 7.3 + seed * 2);
        this.lights.glow(lane, x, y - bitmap.height * 0.5, FIRE_LIGHT[size], (size === 0 ? 0.42 : 0.6) * flicker);
        const rate = FIRE_RATE[size] * world.detail;
        if (random.next() < rate * dt) {
            puffs.add(PuffKind.Soot, lane, x + random.range(-2, 2) * (size + 1), y - bitmap.height * 0.8, random.range(-3, 3), -random.range(13, 22), 1 + size, 2.6 + size * 2.6, random.range(1.6, 3));
        }
        if (random.next() < rate * 0.6 * dt) {
            this.particles.add(Grit.Ember, lane, x + random.range(-4, 4) * (size + 0.5), y - bitmap.height * 0.6, random.range(-6, 6), -random.range(8, 26), random.range(1, 2.4), y);
        }
    }
    /** Ragged electric line between two screen points. It looks different every time it is drawn. */
    arc(x0: number, y0: number, x1: number, y1: number, jitter: number, bank: Bank): void {
        const { random, frame } = this.world;
        const steps = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 7));
        let px = x0;
        let py = y0;
        for (let i = 1; i <= steps; i++) {
            const t = i / steps;
            const wobble = i === steps ? 0 : jitter;
            const nx = x0 + (x1 - x0) * t + random.range(-wobble, wobble);
            const ny = y0 + (y1 - y0) * t + random.range(-wobble, wobble);
            const parts = Math.max(1, Math.ceil(Math.max(Math.abs(nx - px), Math.abs(ny - py))));
            for (let j = 0; j < parts; j++) {
                const cx = Math.round(px + ((nx - px) * j) / parts);
                const cy = Math.round(py + ((ny - py) * j) / parts);
                frame.glow(cx, cy, SNOW + 4, bank);
                frame.glow(cx + 1, cy, BLUE + 5, bank);
                if (((i + j) & 3) === 0) {
                    frame.glow(cx, cy + 1, BLUE + 4, bank);
                }
            }
            px = nx;
            py = ny;
        }
    }
    clear(): void {
        this.particles.clear();
        this.puffs.clear();
        this.debris.clear();
        this.lights.clear();
    }
}
