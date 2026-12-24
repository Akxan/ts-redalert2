// Paints the sky of a picture: a gradient in brushed bands, the sun and layers of clouds that are lit by it.
import { cpus, setPriority } from 'node:os';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { billow, clamp, fbm, hash, labOfHex, lerp, mix3, noise2, ramp, rng, smooth } from './math.mjs';

/**
 * spec.gradient = colours from the horizon (0) to the top (1); spec.bands = number of tones;
 * spec.sun = { x, y, r, color, shade, spots = colour of the seas of a moon, glow: [[distance in pixels, colour, strength], …] };
 * spec.stars = { share of the pixels, to = lowest row, tones };
 * spec.clouds = layers from back to front, kinds `heap` (towering, ray marched), `streak` (long bands) and `veil` (thin, high).
 * Clouds with a `plane` can also be painted alone, so that they drift in front of the rest of the sky.
 */
class SkyPainter {
    constructor(size, spec) {
        Object.assign(this, size, { spec });
        this.gradient = ramp(spec.gradient);
        this.side = spec.side && ramp(spec.side);
        this.stars = spec.stars?.tones.map(labOfHex);
        this.sun = spec.sun && { ...spec.sun, lab: labOfHex(spec.sun.color), glow: (spec.sun.glow ?? []).map(([d, c, k]) => [d, labOfHex(c), k]) };
        this.layers = (spec.clouds ?? []).map((c) => ({ ...c, tones: c.tones && ramp(c.tones.map((hex, i, all) => [i / (all.length - 1), hex])), blobs: c.kind === 'heap' ? heaps(c) : null }));
    }

    /** Colour of the sky at a pixel, and whether clouds cover it. `plane` = only the clouds of this plane, '' = only those without one. */
    at(x, y, plane) {
        const { spec, horizon } = this;
        let up = clamp((horizon - y) / horizon, 0, 1);
        // Brush strokes: the borders between two tones run in long level wisps.
        const brush = fbm(x / 120, y / 7, 3.1, 3) * 0.5 + fbm(x / 34, y / 3, 9.7, 2) * 0.22;
        up += brush * (spec.brush ?? 0.05);
        if (spec.lean) {
            up += spec.lean * Math.abs(x - (this.sun?.x ?? this.width / 2)) / this.width;
        }
        const n = spec.bands ?? 18;
        let lab = this.gradient(clamp(Math.floor(up * n) / (n - 1)));
        const { sun } = this, { stars } = spec;
        if (stars && y < stars.to && hash(x, y, 77) < stars.share * (1 - (y / stars.to) ** 2)) {
            lab = mix3(lab, this.stars[Math.floor(hash(x, y, 78) * this.stars.length)], 0.35 + 0.65 * hash(x, y, 79));
        }
        if (sun) {
            const wobble = 1 + brush * 0.16, d = Math.hypot(x - sun.x, (y - sun.y) * (sun.flat ?? 1)) * wobble;
            for (const [reach, color, strength] of sun.glow) {
                const steps = 7, k = clamp(1 - d / reach);
                lab = mix3(lab, color, (Math.ceil(k * k * steps) / steps) * strength);
            }
            const r = Math.hypot(x - sun.x, y - sun.y);
            if (r < sun.r) {
                lab = sun.shade ? mix3(sun.lab, labOfHex(sun.shade), clamp(Math.floor(((y - sun.y) / sun.r + 0.35) * 5) / 5)) : sun.lab;
                if (sun.spots) {
                    const u = (x - sun.x) / sun.r, v = (y - sun.y) / sun.r, seas = fbm(u * 1.5 + 4.2, v * 1.5 + 1.7, 6.3, 4, 0.55) + 0.25 * noise2(u * 6, v * 6, 3) * (r / sun.r);
                    lab = mix3(lab, labOfHex(sun.spots), clamp(Math.ceil((seas - 0.02) * 9) / 3) * 0.8);
                }
            }
        }
        let cover = 0;
        for (const layer of this.layers) {
            if (y < (layer.from ?? -1e9) || y > (layer.to ?? 1e9) || (plane !== undefined && (layer.plane ?? '') !== plane)) {
                continue;
            }
            const cloud = this[layer.kind](layer, x, y, lab);
            if (cloud) {
                lab = cloud;
                cover = 1;
            }
        }
        return [lab, cover];
    }

    /** Long level bands. Their lower edge glows where the sun stands below them. */
    streak(c, x, y, under) {
        const seed = c.seed ?? 1, wide = c.wide ?? 150, high = c.high ?? 11, density = (dx, dy) => {
            const px = x + dx, py = y + dy, bend = noise2(px / 260, py / 60, seed + 5) * 14;
            return fbm(px / wide, (py + bend) / high, seed, 4, 0.52) + noise2(px / (wide * 2.4), py / 46, seed + 9) * 0.55;
        };
        const middle = ((c.from ?? 0) + (c.to ?? this.horizon)) / 2, half = ((c.to ?? this.horizon) - (c.from ?? 0)) / 2, inside = 1 - Math.abs(y - middle) / half;
        const d = density(0, 0) - (c.gap ?? 0.12) - (1 - smooth(0, 0.35, inside)) * 0.5;
        if (d <= 0) {
            return null;
        }
        const sx = Math.sign(this.sunX - x) * 3, sy = this.sunY > y ? 3 : -3;
        const lit = d - (density(sx, sy) - (c.gap ?? 0.12)), near = this.#near(x, y, c.reach ?? 420);
        const tone = clamp((c.base ?? 0.32) + lit * (c.relief ?? 1.6) + near * (c.warm ?? 0.45) - d * 0.5), n = c.steps ?? 5;
        const color = c.tones(Math.round(tone * n) / n);
        return d < (c.thin ?? 0.06) ? mix3(under, color, 0.5) : color;
    }

    /** Thin high clouds: combed strands. */
    veil(c, x, y, under) {
        const seed = c.seed ?? 1, slant = c.slant ?? 0.18, px = x + y * slant * 3, py = y - x * slant;
        const d = fbm(px / (c.wide ?? 210), py / (c.high ?? 13), seed, 5, 0.56) + noise2(x / 330, y / 120, seed + 3) * 0.5 - (c.gap ?? 0.16);
        const middle = ((c.from ?? 0) + (c.to ?? this.horizon)) / 2, half = ((c.to ?? this.horizon) - (c.from ?? 0)) / 2, k = d - (1 - smooth(0, 0.6, 1 - Math.abs(y - middle) / half)) * 0.5;
        if (k <= 0) {
            return null;
        }
        const near = this.#near(x, y, c.reach ?? 700), n = c.steps ?? 4;
        return mix3(under, c.tones(Math.round(near * n) / n), Math.min(c.solid ?? 0.75, (Math.ceil(k * 14) / 4) * (c.solid ?? 0.75)));
    }

    /** Towering clouds: marches through a lump of noise and collects the light of the sun on the way. */
    heap(c, x, y, under) {
        let any = false;
        for (const b of c.blobs) {
            if (Math.abs(x - b.x) < b.r * 1.5 && Math.abs(y - b.y) < b.r * 1.4) {
                any = true;
                break;
            }
        }
        if (!any) {
            return null;
        }
        const { size = 60, seed = 1, depth = 70 } = c, steps = c.march ?? 34, dz = (depth * 2) / steps;
        const density = (px, py, pz) => {
            let shape = -1;
            for (const b of c.blobs) {
                const dx = px - b.x, dy = (py - b.y) * (py > b.y ? 1.7 : 1), ez = pz - b.z, d = 1 - Math.sqrt(dx * dx + dy * dy + ez * ez) / b.r;
                if (d > shape) {
                    shape = d;
                }
            }
            if (shape < -0.42) {
                return -1;
            }
            const lumps = billow(px / size, py / size, pz / size + seed * 3.7, 4, 0.5);
            const flat = c.floor !== undefined ? smooth(c.floor + 3 + noise2(px / 40, 0.5, seed) * 6, c.floor - 9, py) : 1;
            return (shape + (lumps - 0.42) * (c.rough ?? 1.15)) * flat - (1 - flat) * 0.3;
        };
        const lx = this.sunX - x, ly = this.sunY - y, ld = Math.hypot(lx, ly, c.sunBehind ?? 260), L = [lx / ld, ly / ld, (c.sunBehind ?? 260) / ld * (c.back ?? 0.35)];
        let clear = 1, glow = 0, first = null;
        for (let i = 0; i < steps && clear > 0.04; i++) {
            const z = -depth + (i + 0.5) * dz, d = density(x, y, z);
            if (d <= 0) {
                continue;
            }
            first ??= z;
            let thick = 0;
            for (let k = 1; k <= 6; k++) {
                const s = k * k * (c.shade ?? 2.2);
                thick += Math.max(0, density(x + L[0] * s, y + L[1] * s, z + L[2] * s)) * k;
            }
            const here = Math.min(1, d * (c.dense ?? 0.42) * dz * 0.22), sunlit = Math.exp(-thick * (c.dark ?? 0.75));
            glow += clear * here * sunlit;
            clear *= 1 - here;
        }
        const solid = 1 - clear;
        if (solid < 0.42) {
            return null;
        }
        const n = c.steps ?? 7, near = this.#near(x, y, c.reach ?? 520), top = c.floor !== undefined ? clamp((c.floor - y) / (c.tall ?? 160)) : 0.5;
        // Light passes through the thin border. Mixing it with the sky would make mud where both have opposite colours.
        const tone = clamp((glow / solid) * (0.62 + near * (c.warm ?? 0.5)) + top * (c.lift ?? 0.14) + (solid < 0.7 ? c.thin ?? 0.15 : 0));
        const color = c.tones(Math.round(tone * n) / n), far = c.haze ? c.haze * clamp(1 - top * 1.4) : 0;
        return mix3(color, under, Math.round(far * 6) / 6);
    }

    #near(x, y, reach) {
        return clamp(1 - Math.hypot(x - this.sunX, (y - this.sunY) * 1.2) / reach);
    }

    get sunX() {
        return this.sun?.x ?? this.spec.lightFrom?.[0] ?? this.width / 2;
    }

    get sunY() {
        return this.sun?.y ?? this.spec.lightFrom?.[1] ?? this.horizon;
    }
}

/** Balls that make up the rough shape of a heap: given as [x, y, r] or spread by numbers. */
function heaps({ blobs, seed = 1, count = 0, x0 = 0, x1 = 0, floor = 0, r = [20, 50], tall = 90 }) {
    const random = rng(seed * 31 + 7), list = (blobs ?? []).map(([x, y, size, z = 0]) => ({ x, y, r: size, z }));
    for (let i = 0; i < count; i++) {
        const u = random(), x = lerp(x0, x1, (i + random()) / count), size = lerp(r[0], r[1], random()) * (0.6 + Math.sin(u * Math.PI) * 0.5);
        list.push({ x, y: floor - size * 0.35 - random() * tall * (0.3 + Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * 0.7), r: size, z: (random() - 0.5) * size });
    }
    return list;
}

/** The sky as OKLab numbers, down to a few rows below the horizon. `x0` = first column, for clouds that reach beyond the picture. */
export async function paintSky(size, spec, { plane, x0 = 0, width = size.width, jobs = Math.max(2, Math.floor(cpus().length / 3)) } = {}) {
    const rows = Math.min(size.height, Math.ceil(size.horizon) + 24);
    const lab = new Float32Array(new SharedArrayBuffer(width * rows * 12)), cover = new Uint8Array(new SharedArrayBuffer(width * rows)), next = new Int32Array(new SharedArrayBuffer(4));
    await Promise.all(Array.from({ length: jobs }, () => new Promise((finish, fail) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: { sky: { size, spec, plane, x0, width, rows, lab, cover, next } } });
        worker.on('error', fail);
        worker.on('exit', finish);
    })));
    return { width, rows, lab, cover, x0 };
}
if (!isMainThread && workerData?.sky) {
    const { size, spec, plane, x0, width, rows, lab, cover, next } = workerData.sky, painter = new SkyPainter(size, spec);
    setPriority(15);
    for (let y; (y = Atomics.add(next, 0, 1)) < rows;) {
        for (let x = 0; x < width; x++) {
            const [color, layer] = painter.at(x0 + x, Math.min(y, size.horizon), plane);
            lab.set(color, (y * width + x) * 3);
            cover[y * width + x] = layer;
        }
    }
}
