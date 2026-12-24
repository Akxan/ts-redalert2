import { Noise } from '@/gui/screen/mainMenu/backdrop/Noise';
import { Random } from '@/gui/screen/mainMenu/backdrop/Random';
import { ramp } from '../colors';
import type { Layer } from '../Layer';
import { between, chance, limit } from './chance';
/** From white heat to the last red. */
export const FIRE = ramp('#fffdf0', '#fff3b8', '#ffdc74', '#ffb340', '#f97f28', '#d9491f', '#93262a');
export interface BlastOptions {
    /** Where the barrel points in the picture. */
    direction: readonly [number, number];
    size: number;
    /** Seconds until it is gone. */
    life?: number;
}
/** Fire from a barrel: a long tongue, a ball at the muzzle and two lobes from the brake. */
export class Blast {
    private readonly noise = new Noise(new Random(41));
    private readonly along: readonly [number, number];
    constructor(private readonly options: BlastOptions) {
        const [dx, dy] = options.direction, length = Math.hypot(dx, dy);
        this.along = [dx / length, dy / length];
    }
    /** @param age Seconds since the shot, `x` and `y` = the muzzle at this moment */
    draw(layer: Layer, x: number, y: number, age: number, shot = 0): void {
        const { size, life = 0.24 } = this.options, [ax, ay] = this.along, { noise } = this;
        if (age < 0 || age > life) {
            return;
        }
        const grown = Math.min(1, 0.4 + age / 0.05), old = limit((age - 0.06) / (life - 0.06)), length = size * grown, wide = size * 0.25 * grown * (1 + old * 0.6), seed = shot * 13 + Math.floor(age * 30) * 5.7;
        const reach = Math.ceil(size * 1.15), cx = x + ax * size * 0.4, cy = y + ay * size * 0.4;
        layer.touch(cx - reach, cy - reach, cx + reach, cy + reach);
        for (let py = Math.floor(cy - reach); py <= cy + reach; py++) {
            for (let px = Math.floor(cx - reach); px <= cx + reach; px++) {
                const dx = px + 0.5 - x, dy = py + 0.5 - y, u = dx * ax + dy * ay, v = dy * ax - dx * ay;
                const rough = noise.at(u * 0.16 + seed, v * 0.22 + 40, 64) - 0.5;
                let heat = 0;
                if (u > -2 && u < length) {
                    const t = Math.max(0, u / length), w = wide * 2 * t ** 0.5 * (1 - t) ** 0.62 * (1 + rough * 0.9);
                    heat = Math.max(heat, (1 - Math.abs(v) / Math.max(0.5, w)) * (1.15 - t * 0.55));
                }
                const ball = size * (0.18 + old * 0.1) * grown;
                heat = Math.max(heat, 1.25 * (1 - Math.hypot(u - ball * 0.4, v) / (ball * (1 + rough * 0.5))));
                for (const s of [-1, 1]) {
                    // The brake throws a part of the fire to both sides and a little back.
                    const p = u * -0.34 + v * s * 0.94, q = u * 0.94 + v * s * 0.34, far = size * 0.4 * grown;
                    if (p > 0 && p < far) {
                        const t = p / far;
                        heat = Math.max(heat, (1 - Math.abs(q) / Math.max(0.5, size * 0.17 * t ** 0.5 * (1 - t) ** 0.7 * (1 + rough))) * (0.95 - t * 0.4));
                    }
                }
                if (heat <= 0 || noise.fbm(px * 0.21 + shot * 7, py * 0.21 - age * 14, 2) < old * 0.92 - heat * 0.22) {
                    continue;
                }
                layer.set(px, py, FIRE[limit(Math.floor((1 - Math.min(1, heat * 1.25)) * 4.2 + old * 3.4), 0, FIRE.length - 1)]);
            }
        }
    }
    /** Burning grains that fly ahead and fall. */
    sparks(layer: Layer, x: number, y: number, age: number, shot = 0, count = 34): void {
        const { size } = this.options, [ax, ay] = this.along;
        for (let i = 0; i < count; i++) {
            const life = between(0.35, 1.15, chance(i, shot, 1)), t = age / life;
            if (age < 0.03 || t >= 1) {
                continue;
            }
            const turn = (chance(i, shot, 2) - 0.5) * 1.1, speed = size * between(1.2, 4.6, chance(i, shot, 3) ** 1.6), way = (speed * (1 - Math.exp(-age * 2.6))) / 2.6;
            const dx = ax * Math.cos(turn) - ay * Math.sin(turn), dy = ax * Math.sin(turn) + ay * Math.cos(turn);
            const px = Math.round(x + dx * way), py = Math.round(y + dy * way + 34 * age * age), tone = FIRE[Math.min(FIRE.length - 1, Math.floor(1 + t * 6))];
            layer.touch(px - 1, py - 1, px + 1, py + 1);
            layer.set(px, py, tone);
            if (t < 0.4) {
                layer.set(px - Math.sign(dx), py - Math.round(dy), FIRE[Math.min(FIRE.length - 1, Math.floor(3 + t * 6))]);
            }
        }
    }
}
