import { rng } from '../models/colors.mjs';
import { fbm3, hash, noise3 } from '../models/Model.mjs';
import { DEGREE, clamp, light, mix3, scale3, smooth } from '../render/math.mjs';

/**
 * Painted sky. Everything is placed as seen by the camera: `side` in degrees from the middle of the picture
 * (right is positive), `up` in degrees above the horizon.
 */
export class Sky {
    constructor(look, camera) {
        const { low, middle, top, ground = '#5a6248', ambient = 1, band = [7, 24] } = look;
        this.low = light(low);
        this.middle = light(middle);
        this.top = light(top);
        this.ground = light(ground, 0.6);
        this.band = band;
        this.ambient = ambient;
        this.brightness = look.brightness ?? 1;
        const a = camera.yaw * DEGREE;
        this.ahead = [-Math.cos(a), -Math.sin(a)];
        this.right = [-Math.sin(a), Math.cos(a)];
        this.sun = look.disc && { ...look.disc, tone: light(look.disc.color) };
        this.stars = look.stars ?? 0;
        this.ranges = (look.ranges ?? []).map((range) => ({ ...range, lit: light(range.lit), shade: light(range.shade), cap: range.cap && light(range.cap) }));
        this.clouds = look.clouds ? makeClouds(look.clouds) : [];
        this.swirl = look.swirl && { ...look.swirl, tone: light(look.swirl.color) };
        // Diffuse light of the upper and the lower half, a little brighter than the painted sky.
        this.upper = look.fill ? light(look.fill) : mix3(this.top, this.middle, 0.45);
        this.horizon = mix3(this.middle, this.low, 0.5);
    }

    /** Light that reaches a matt surface from this direction. */
    light(dx, dy, dz, out) {
        const k = this.ambient;
        if (dz < 0) {
            out[0] = this.ground[0] * k;
            out[1] = this.ground[1] * k;
            out[2] = this.ground[2] * k;
            return;
        }
        const h = Math.sqrt(dz);
        for (let c = 0; c < 3; c++) {
            out[c] = (this.horizon[c] + (this.upper[c] - this.horizon[c]) * h) * k;
        }
    }

    color(dx, dy, dz, out) {
        const ahead = dx * this.ahead[0] + dy * this.ahead[1], right = dx * this.right[0] + dy * this.right[1];
        const side = Math.atan2(right, ahead) / DEGREE, up = Math.asin(clamp(dz, -1, 1)) / DEGREE;
        const [first, second] = this.band;
        let tone = up < first ? mix3(this.low, this.middle, smooth(0, first, up)) : mix3(this.middle, this.top, smooth(first, second, up));
        if (this.stars && up > 0) {
            const i = Math.floor(side * 1.1), j = Math.floor(up * 1.1);
            const h = hash(i, j, 5);
            if (h < this.stars) {
                const d = Math.hypot(side * 1.1 - i - 0.3 - hash(i, j, 6) * 0.4, up * 1.1 - j - 0.3 - hash(i, j, 7) * 0.4);
                const k = clamp(1 - d / (0.1 + hash(i, j, 8) * 0.1)) * 1.6;
                tone = tone.map((v) => v + k);
            }
        }
        if (this.swirl) {
            tone = this.#swirl(tone, side, up);
        }
        if (this.sun) {
            tone = this.#disc(tone, side, up);
        }
        tone = this.#clouds(tone, side, up);
        for (const [i, range] of this.ranges.entries()) {
            tone = this.#range(tone, range, i, side, up);
        }
        const k = this.brightness;
        out[0] = tone[0] * k;
        out[1] = tone[1] * k;
        out[2] = tone[2] * k;
    }

    #disc(tone, side, up) {
        const { sun } = this;
        const d = Math.hypot(side - sun.side, up - sun.up);
        const halo = sun.halo ? Math.exp(-d / sun.halo) * (sun.strength ?? 0.8) : 0;
        let result = tone.map((v, c) => v + sun.tone[c] * halo);
        if (d < sun.size) {
            const crater = sun.moon ? 0.72 + 0.36 * smooth(0.42, 0.56, noise3(side * 1.6 / sun.size * 2, up * 1.6 / sun.size * 2, 3)) : 1.6;
            result = mix3(result, scale3(sun.tone, crater * 1.3), smooth(sun.size, sun.size * 0.94, d));
        }
        return result;
    }

    #swirl(tone, side, up) {
        const { swirl } = this;
        const x = side - swirl.side, y = (up - swirl.up) * 1.25;
        const d = Math.hypot(x, y), turn = Math.atan2(y, x);
        const wave = Math.sin(turn * swirl.arms + d * swirl.twist) * 0.5 + 0.5;
        const k = (smooth(0.35, 0.75, wave) * 0.7 + 0.12) * smooth(swirl.size, swirl.size * 0.15, d);
        return mix3(tone, swirl.tone, k);
    }

    #clouds(tone, side, up) {
        let result = tone;
        for (const cloud of this.clouds) {
            if (up < cloud.base - 0.3 || up > cloud.top || side < cloud.from || side > cloud.to) {
                continue;
            }
            const wobble = (noise3(side * 0.9, up * 0.9, cloud.seed) - 0.5) * 0.5;
            if (up < cloud.base + wobble * 0.7) {
                continue;
            }
            let puff, best = 0;
            for (const p of cloud.puffs) {
                const nx = (side - p.x) / p.r, ny = (up - p.y) / p.r;
                const d = 1 - nx * nx - ny * ny;
                // The nearest ball covers the others.
                if (d > 0 && Math.sqrt(d) * p.r + p.z > best) {
                    best = Math.sqrt(d) * p.r + p.z;
                    puff = [nx, ny];
                }
            }
            if (!puff) {
                continue;
            }
            const lit = puff[0] * cloud.sun[0] + puff[1] * cloud.sun[1] + wobble * 0.6 + ((up - cloud.base) / (cloud.top - cloud.base)) * 0.7 - 0.3;
            const { tones } = cloud;
            const step = lit < -0.25 ? 0 : lit < 0.12 ? 1 : lit < 0.5 ? 2 : 3;
            result = mix3(result, tones[Math.min(step, tones.length - 1)], cloud.solid * smooth(cloud.base - 0.3, cloud.base + 1.2, up + wobble));
        }
        return result;
    }

    #range(tone, range, index, side, up) {
        const a = side * range.scale + index * 37.7;
        let height;
        if (range.kind === 'city') {
            const i = Math.floor(a), h = hash(i, index, 9);
            height = range.height * (0.35 + h * 0.65);
            const u = a - i;
            if (h > 0.72 && u > 0.4 && u < 0.6) {
                height += range.height * 0.22;
            }
            if (u < 0.05 || up > height) {
                return up > height ? tone : range.shade;
            }
            const window = Math.floor(u * 7) & 1 && Math.floor(up * 5.5) & 1 && hash(i * 9 + Math.floor(u * 7), Math.floor(up * 5.5), 4) < (range.windows ?? 0.3);
            return window && range.cap ? range.cap : u > 0.62 ? range.shade : range.lit;
        }
        if (range.kind === 'trees') {
            const i = Math.floor(a), u = a - i - 0.5, h = 0.6 + hash(i, index, 9) * 0.4;
            const next = Math.max(...[-1, 0, 1].map((k) => (0.6 + hash(i + k, index, 9) * 0.4) * Math.max(0, 1 - Math.abs(u - k) * 1.15)));
            height = range.height * Math.max(h * (1 - Math.abs(u) * 1.7), next, 0.35);
            if (up > height) {
                return tone;
            }
            return noise3(side * 3, up * 3, index) + u * 0.5 > 0.62 ? range.shade : range.lit;
        }
        if (range.kind === 'peaks') {
            return this.#peaks(tone, range, index, a, up);
        }
        if (range.kind === 'mesa') {
            const i = Math.floor(a), u = Math.abs(a - i - 0.5) * 2, wide = 0.45 + hash(i, index, 5) * 0.4;
            height = u < wide ? range.height * (0.45 + hash(i, index, 6) * 0.55) : range.height * Math.max(0.12, 0.42 - (u - wide) * 1.6);
            if (up > height) {
                return tone;
            }
            return a - i - 0.5 > wide * 0.16 || noise3(side * 2, up * 0.5, index) > 0.66 ? range.shade : range.lit;
        }
        height = range.height * (0.35 + fbm3(a, index * 5.3, 1.7, 3) * 0.9);
        if (up > height) {
            return tone;
        }
        // Woods in the hollows, meadows on the crests.
        return noise3(side * 1.3, up * 2.6, index) + (1 - up / height) * 0.35 > 0.68 ? range.shade : range.lit;
    }

    /** Mountains: every peak has a side in the light and one in the shade. */
    #peaks(tone, range, index, a, up) {
        let best = 0, side = 0;
        for (let i = Math.floor(a) - 2; i <= Math.floor(a) + 2; i++) {
            const x = i + hash(i, index, 2), high = range.height * (0.5 + hash(i, index, 3) * 0.5);
            const jag = (noise3(a * 5, i, index) - 0.5) * range.height * 0.16;
            const height = high - Math.abs(a - x) * range.height * 0.62 + jag;
            if (height > best) {
                best = height;
                side = a - x + (noise3(up * 1.4, i, index + 4) - 0.5) * 0.5;
            }
        }
        if (up > best) {
            return tone;
        }
        const base = side < 0 ? range.lit : range.shade;
        if (range.cap && up > range.height * (0.42 + noise3(a * 6, up * 0.4, index) * 0.2)) {
            return side < 0 ? range.cap : mix3(range.cap, range.shade, 0.55);
        }
        return base;
    }
}

/** Heaps of balls with a level base. */
function makeClouds({ seed = 1, count = 5, from = -30, to = 30, low = 3, high = 16, size = 5, tones, sun = [-0.22, 0.9], solid = 1 }) {
    const random = rng(seed);
    const colors = tones.map((color) => light(color));
    return Array.from({ length: count }, (_, i) => {
        const x = from + ((to - from) * (i + 0.2 + random() * 0.6)) / count, base = low + random() * (high - low);
        // Far clouds stand close to the horizon and are smaller.
        const s = size * (0.45 + (0.8 * (base - low)) / Math.max(1, high - low)) * (0.75 + random() * 0.6);
        const puffs = [];
        for (let k = 0; k < 13; k++) {
            const u = random() * 2 - 1, r = s * (0.24 + random() * 0.2) * (1.15 - Math.abs(u) * 0.55);
            puffs.push({ x: x + u * s * 1.25, y: base + r * 0.35 + random() * s * 0.55 * (1 - Math.abs(u)), r, z: random() * s * 0.25 });
        }
        return {
            puffs, base, seed: seed + i, sun, solid, tones: colors,
            top: Math.max(...puffs.map((p) => p.y + p.r)), from: Math.min(...puffs.map((p) => p.x - p.r)), to: Math.max(...puffs.map((p) => p.x + p.r)),
        };
    });
}
