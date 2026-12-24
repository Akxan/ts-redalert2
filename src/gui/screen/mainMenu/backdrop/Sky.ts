import type { Look } from "./Atmosphere";
import { Bitmap } from "./Bitmap";
import type { Noise } from "./Noise";
import { AMBER, BAYER8, CLEAR, SNOW } from "./Palette";
import type { Random } from "./Random";
export interface DiscPlace {
    readonly x: number;
    readonly y: number;
    readonly radius: number;
}
/** Dithered gradient with stars and the sun or moon. */
export function paintSky(out: Bitmap, look: Look, disc: DiscPlace, random: Random): void {
    const { width, height } = out;
    for (let y = 0; y < height; y++) {
        const at = y / (height - 1);
        let stop = 0;
        while (stop < look.sky.length - 2 && at > look.sky[stop + 1][0]) {
            stop++;
        }
        const [from, first] = look.sky[stop];
        const [to, second] = look.sky[stop + 1];
        const mix = Math.min(1, Math.max(0, (at - from) / (to - from))) * 64;
        for (let x = 0; x < width; x++) {
            out.data[y * width + x] = BAYER8[((y & 7) << 3) | (x & 7)] < mix ? second : first;
        }
    }
    if (look.stars) {
        paintStars(out, random);
    }
    if (look.disc === "sun") {
        paintSun(out, look, disc);
    }
    else if (look.disc === "moon") {
        paintMoon(out, disc);
    }
}
function paintStars(out: Bitmap, random: Random): void {
    const count = Math.round((out.width * out.height) / 420);
    for (let i = 0; i < count; i++) {
        const x = random.int(0, out.width - 1);
        const y = Math.floor(random.next() * random.next() * out.height * 0.9);
        const bright = random.next();
        out.set(x, y, bright > 0.9 ? SNOW + 3 : bright > 0.55 ? SNOW + 1 : SNOW);
        if (bright > 0.965) {
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                out.set(x + dx, y + dy, SNOW);
            }
        }
    }
}
/** Rings of dithered glow around a point: each ring is one step of `colors`, brightest first. */
function paintHalo(out: Bitmap, disc: DiscPlace, reach: number, colors: readonly number[]): void {
    for (let y = Math.floor(disc.y - reach); y <= disc.y + reach; y++) {
        for (let x = Math.floor(disc.x - reach); x <= disc.x + reach; x++) {
            const distance = Math.hypot(x - disc.x, y - disc.y);
            if (distance < disc.radius || distance > reach || out.get(x, y) === CLEAR) {
                continue;
            }
            const strength = 1 - (distance - disc.radius) / (reach - disc.radius);
            const step = strength * strength * colors.length;
            const index = colors.length - 1 - Math.floor(step);
            if (index >= 0 && index < colors.length && BAYER8[((y & 7) << 3) | (x & 7)] < (step % 1) * 40 + 4) {
                out.set(x, y, colors[index]);
            }
        }
    }
}
function paintSun(out: Bitmap, look: Look, disc: DiscPlace): void {
    const low = look.darkness > 0.3;
    const core = low ? AMBER + 5 : SNOW + 4;
    const edge = low ? AMBER + 4 : AMBER + 5;
    paintHalo(out, disc, disc.radius * 3.2, low ? [AMBER + 4, AMBER + 3, AMBER + 2] : [SNOW + 4, SNOW + 3]);
    out.disc(disc.x, disc.y, disc.radius, edge);
    out.disc(disc.x - 1, disc.y - 1, disc.radius - 2, core);
    if (low) {
        // Bands of haze cut through a low sun.
        for (let band = 0; band < 4; band++) {
            const y = Math.round(disc.y + disc.radius * (0.05 + band * 0.26));
            for (let row = 0; row <= band >> 1; row++) {
                for (let x = Math.ceil(disc.x - disc.radius); x <= disc.x + disc.radius; x++) {
                    if (Math.hypot(x - disc.x, y + row - disc.y) <= disc.radius) {
                        out.set(x, y + row, band < 2 ? AMBER + 3 : AMBER + 2);
                    }
                }
            }
        }
    }
}
function paintMoon(out: Bitmap, disc: DiscPlace): void {
    paintHalo(out, disc, disc.radius * 2.6, [SNOW + 1, SNOW, SNOW]);
    out.disc(disc.x, disc.y, disc.radius, SNOW + 3);
    const r = disc.radius;
    for (const [dx, dy, size, color] of [
        [-0.35, -0.25, 0.3, SNOW + 2], [0.3, 0.1, 0.36, SNOW + 2], [-0.1, 0.5, 0.24, SNOW + 2],
        [0.45, -0.45, 0.16, SNOW + 2], [0.3, 0.12, 0.16, SNOW + 1], [-0.35, -0.22, 0.12, SNOW + 1],
    ]) {
        const cx = disc.x + dx * r;
        const cy = disc.y + dy * r;
        for (let y = Math.floor(cy - size * r); y <= cy + size * r; y++) {
            for (let x = Math.floor(cx - size * r); x <= cx + size * r; x++) {
                if (Math.hypot(x - cx, y - cy) <= size * r && Math.hypot(x - disc.x, y - disc.y) < r - 0.5) {
                    out.set(x, y, color);
                }
            }
        }
    }
    // Lit from the upper left: the far edge falls into shade.
    for (let y = Math.floor(disc.y - r); y <= disc.y + r; y++) {
        for (let x = Math.floor(disc.x - r); x <= disc.x + r; x++) {
            const inside = Math.hypot(x - disc.x, y - disc.y);
            if (inside <= r + 0.3 && Math.hypot(x - disc.x + r * 0.3, y - disc.y + r * 0.22) > r * 1.02 &&
                BAYER8[((y & 7) << 3) | (x & 7)] < 44) {
                out.set(x, y, SNOW + 1);
            }
        }
    }
}
/**
 * Cloud bank that repeats after its own width. `lightX` -1..1 says from which side the sun or moon shines.
 * Runs in small steps so that a slow device can spread it over many frames.
 */
export function* paintClouds(out: Bitmap, look: Look, noise: Noise, lightX: number): Generator<void> {
    const closed = look.cover > 0.7;
    const { width, height } = out;
    // The shapes are soft, so every second pixel is enough and the rest is filled in between.
    const fieldWidth = width >> 1;
    const fieldHeight = (height >> 1) + 2;
    const field = new Float32Array(fieldWidth * fieldHeight);
    for (let row = 0; row < fieldHeight; row++) {
        const y = row * 2;
        const v = y / height;
        for (let column = 0; column < fieldWidth; column++) {
            field[row * fieldWidth + column] = closed
                ? ceilingDensity(noise, column / fieldWidth, y, v)
                : heapDensity(noise, column / fieldWidth, y, v, look.cover);
        }
        if (row % 4 === 3) {
            yield;
        }
    }
    const sample = (x: number, y: number): number => {
        const column = x >> 1;
        const row = Math.min(fieldHeight - 2, y >> 1);
        const next = column + 1 === fieldWidth ? 0 : column + 1;
        const at = row * fieldWidth;
        const left = y & 1 ? (field[at + column] + field[at + fieldWidth + column]) / 2 : field[at + column];
        if ((x & 1) === 0) {
            return left;
        }
        const right = y & 1 ? (field[at + next] + field[at + fieldWidth + next]) / 2 : field[at + next];
        return (left + right) / 2;
    };
    for (let y = 0; y < height; y++) {
        const v = y / height;
        const fade = closed && v > 0.82 ? (v - 0.82) / 0.18 : 0;
        for (let x = 0; x < width; x++) {
            const at = y * width + x;
            const here = sample(x, y);
            const dither = BAYER8[((y & 7) << 3) | (x & 7)] / 64;
            let tone: number;
            if (closed) {
                if (fade > dither) {
                    out.data[at] = CLEAR;
                    continue;
                }
                const below = sample((x - Math.round(lightX * 3) + width) % width, Math.min(height - 1, y + 3));
                tone = 1.25 + Math.max(0, 0.42 - here) * 5.5 - (here - 0.45) * 4.2 + (below - here) * 7 + v * 0.7 + (dither - 0.5) * 0.95;
            }
            else {
                if (here < 0.012 * dither) {
                    out.data[at] = CLEAR;
                    continue;
                }
                const towards = sample((x + Math.round(lightX * 5) + width) % width, Math.max(0, y - 6));
                const lit = (here - towards) * 7 + 0.42 - Math.min(0.62, here * 2.2);
                tone = lit * 3 + 0.75 + (dither - 0.5) * 0.9;
            }
            out.data[at] = look.cloud[Math.min(3, Math.max(0, Math.floor(tone)))];
        }
        if (y % 8 === 7) {
            yield;
        }
    }
}
/** Separate heaps: flat bands near the horizon, big ones higher up. `u` runs 0..1 over the whole width. */
function heapDensity(noise: Noise, u: number, y: number, v: number, cover: number): number {
    const stretch = 1 + v * 2.2;
    const amount = cover * (0.75 + 0.5 * Math.sin(Math.min(1, v * 1.15) * Math.PI)) - 0.12 * v;
    const warp = noise.at(u * 16 + 11, y * 0.05 + 3, 16) - 0.5;
    const base = noise.fbm(u * 8, y * 0.026 * stretch + warp * 0.6, 4, 8);
    const billow = 1 - Math.abs(noise.at(u * 24 + 5, y * 0.075 * stretch + 7, 24) * 2 - 1);
    return base * 0.88 + billow * 0.12 - (0.76 - amount * 0.62);
}
/** Heavy rolls seen from below that get flatter towards the horizon. */
function ceilingDensity(noise: Noise, u: number, y: number, v: number): number {
    const depth = 1 / (1.12 - v * 0.82);
    const warpX = (noise.fbm(u * 8, y * 0.02 * depth + 2, 2, 8) - 0.5) * 1.1;
    const warpY = (noise.fbm(u * 8, y * 0.02 * depth + 23, 2, 8) - 0.5) * 1.4;
    const mass = noise.fbm(u * 4 + warpX * 0.35, y * 0.016 * depth + warpY * 0.6, 4, 4);
    const roll = Math.abs(noise.at(u * 8 + warpX, y * 0.03 * depth + warpY + 5, 8) * 2 - 1);
    return mass * 0.72 + (1 - roll) * 0.28;
}
