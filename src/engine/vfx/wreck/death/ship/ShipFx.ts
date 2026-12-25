import * as THREE from "three";
import { getQuenching } from "../../../core/quench";
import type { WreckTools } from "../../WreckTools";
import type { Hulk } from "./Hulk";
/** A place on a ship that burns, in the space of the ship. */
export interface DeckFire {
    x: number;
    y: number;
    z: number;
    /** 1 = a burning tank. */
    size: number;
    /** Seconds until it goes out by itself. */
    left: number;
}
/** Water that boils above something that sank. */
interface Boil {
    x: number;
    y: number;
    z: number;
    size: number;
    age: number;
    seconds: number;
}
const MAX_BOILS = 16;
/** World units around the water line in which a hull stirs it up. */
const LINE = 16;
/** World units of the water line that a slice of a destroyer has. */
const USUAL_SLICE = 34;
/** Fires this close to the water go out. */
const SPLASH_HEIGHT = 10;
const at = new THREE.Vector3();
/** Fire, froth, steam and air around a ship that goes down. */
export class ShipFx {
    private boils: Boil[] = [];
    constructor(private tools: WreckTools) { }
    update(dt: number): void {
        for (const boil of this.boils) {
            boil.age += dt;
            this.boil(boil, dt);
        }
        this.boils = this.boils.filter(({ age, seconds }) => age < seconds);
    }
    clear(): void {
        this.boils.length = 0;
    }
    /** From now on air comes up here. `size` 1 = from a ship as large as a tank. */
    startBoil(x: number, y: number, z: number, size: number, seconds: number): void {
        if (this.boils.length >= MAX_BOILS) {
            this.boils.shift();
        }
        this.boils.push({ x, y, z, size, seconds, age: 0 });
        this.tools.ctx.water.well(x, z, 40 + 30 * size, seconds);
    }
    /** Froth and waves where the water meets the hull, more the faster it moves through it. */
    stir(hulk: Hulk, dt: number): void {
        const { ctx, debris } = this.tools;
        const { random, particles, view, signals } = ctx;
        const { motion, level } = hulk;
        if (!view.contains(hulk.x, level, hulk.z, 60)) {
            return;
        }
        const speed = Math.min(1, Math.abs(motion.heaveSpeed) / 60 + Math.abs(motion.rollSpeed) * 0.9 + Math.abs(motion.pitchSpeed) * 1.4);
        const seconds = (dt * (hulk.front - hulk.rear)) / hulk.slices.length / USUAL_SLICE;
        for (const { x, half } of hulk.slices) {
            for (const side of [-1, 1]) {
                hulk.toWorld(x, 0, side * half, at);
                const isAtLine = Math.abs(at.y - level) < LINE || (at.y < level && hulk.toWorld(x, half * 0.9, side * half * 0.5).y > level);
                if (!isAtLine) {
                    continue;
                }
                if (random.chance(ctx.amount(1) * seconds * (0.2 + 2 * speed))) {
                    particles.spawn(debris.fizz, at.x + random.spread(18), level + 2, at.z + random.spread(18), 0, 0, 0);
                }
                if (random.chance(ctx.amount(1) * seconds * 0.24 * speed)) {
                    particles.spawn(debris.foam, at.x + random.spread(24), level + 2, at.z + random.spread(24), 0, 0, 0);
                }
                if (random.chance(seconds * (0.3 + 3 * speed))) {
                    particles.spawn(debris.bubble, at.x + random.spread(30), level + 3, at.z + random.spread(30), 0, 0, 0);
                }
                if (random.chance(seconds * (0.025 + 0.06 * speed))) {
                    signals.ripple.emit({ x: at.x, z: at.z, radius: half + 20, height: 13 + 16 * speed });
                }
            }
        }
    }
    /** Returns false when it is out. */
    burn(hulk: Hulk, fire: DeckFire, dt: number): boolean {
        const { ctx } = this.tools;
        const { kit, particles, random, wind, weather } = ctx;
        fire.left -= dt * getQuenching(weather);
        const { size } = fire;
        const { x, y, z } = hulk.toWorld(fire.x, fire.y, fire.z, at);
        if (y < hulk.level + SPLASH_HEIGHT) {
            this.quench(x, hulk.level, z, size);
            return false;
        }
        if (fire.left <= 0) {
            return false;
        }
        if (!ctx.view.contains(x, y, z, 80)) {
            return true;
        }
        const strength = Math.min(1, 0.35 + fire.left / 4);
        const reach = 26 * size;
        for (let n = ctx.amount(13 * size * strength * dt); n > 0; n--) {
            particles.spawn(kit.flame, x + random.spread(reach), y + 6, z + random.spread(reach), wind.x * 0.14, 34, wind.z * 0.14, 1, -1, 0.45 + 0.4 * strength);
        }
        for (let n = ctx.amount(6 * size * strength * dt); n > 0; n--) {
            particles.spawn(kit.blackSmoke, x + random.spread(reach), y + 60, z + random.spread(reach), 0, 170, 0, 1, -1, 1 + 0.8 * strength);
        }
        for (let n = ctx.amount(4 * strength * dt); n > 0; n--) {
            particles.spawn(kit.ember, x, y + 30, z, random.spread(60), random.range(90, 280), random.spread(60));
        }
        return true;
    }
    /** Something hot goes under. */
    quench(x: number, y: number, z: number, size: number): void {
        const { ctx, debris } = this.tools;
        const { kit } = ctx;
        if (ctx.view.contains(x, y, z, 60)) {
            debris.hiss(x, y, z, 1.4 * size);
            kit.burst(kit.steam, ctx.amount(5 * size), x, y + 12, z, 110, 330, 1);
        }
    }
    private boil({ x, y, z, size, age, seconds }: Boil, dt: number): void {
        const { ctx, debris } = this.tools;
        const { random, particles, view, kit, signals } = ctx;
        if (!view.contains(x, y, z, 60)) {
            return;
        }
        const strength = Math.pow(1 - age / seconds, 1.4);
        // The air comes in gushes.
        const gush = 0.55 + 0.45 * Math.sin(age * 2.3) * Math.sin(age * 0.9 + 1);
        const wide = (34 + 26 * size) * (0.5 + 0.5 * strength);
        const spot = () => random.spread(wide) * Math.sqrt(random.next());
        for (let n = ctx.amount(16 * size * strength * gush * dt); n > 0; n--) {
            particles.spawn(debris.bubble, x + spot(), y + 3, z + spot(), 0, 0, 0);
        }
        for (let n = ctx.amount(9 * size * strength * gush * dt); n > 0; n--) {
            particles.spawn(debris.fizz, x + spot(), y + 2, z + spot(), 0, 0, 0);
        }
        for (let n = ctx.amount(0.9 * size * strength * gush * dt); n > 0; n--) {
            particles.spawn(debris.foam, x + spot() * 0.6, y + 2, z + spot() * 0.6, 0, 0, 0);
        }
        for (let n = ctx.amount(6 * size * strength * gush * dt); n > 0; n--) {
            particles.spawn(kit.droplet, x + spot(), y + 4, z + spot(), random.spread(30), random.range(90, 230), random.spread(30));
        }
        if (random.chance(ctx.amount(1) * 0.5 * strength * dt)) {
            particles.spawn(size > 1.2 ? kit.wideRipple : kit.ripple, x + spot(), y, z + spot());
        }
        if (random.chance(1.1 * strength * gush * dt)) {
            signals.ripple.emit({ x: x + spot(), z: z + spot(), radius: 24 + 14 * size, height: 10 + 10 * size * strength });
        }
    }
}
