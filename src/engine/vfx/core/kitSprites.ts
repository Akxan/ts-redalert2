import { createNoise, ditherTone, type IndexedCanvas } from "./IndexedCanvas";
import type { SpriteBank, SpriteRef } from "./SpriteBank";
import { SHADOW_SPRITE } from "./SpriteBatch";
import { drawSplash } from "./splashSprite";
import { softTone, TONES } from "./VfxPalette";
import type { VfxRandom } from "./VfxRandom";
interface Lobe {
    x: number;
    y: number;
    depth: number;
    radius: number;
    heat: number;
}
/** Round heaps that together look like a cloud, sizes relative to the whole. */
export function createLobes(random: VfxRandom, count: number): Lobe[] {
    const lobes: Lobe[] = [{ x: 0, y: 0, depth: 0, radius: 0.62, heat: 0 }];
    const start = random.range(0, Math.PI * 2);
    for (let i = 0; i < count; i++) {
        const angle = start + (i / count) * Math.PI * 2 + random.spread(0.4);
        const distance = random.range(0.36, 0.56);
        lobes.push({
            x: Math.cos(angle) * distance, y: Math.sin(angle) * distance * 0.9,
            depth: random.spread(0.25), radius: random.range(0.3, 0.46), heat: random.spread(1.4),
        });
    }
    return lobes;
}
/** Front-most lobe at a point, both relative to the radius of the cloud. */
export function hitLobes(lobes: Lobe[], x: number, y: number): { lobe: Lobe; nx: number; ny: number; nz: number } | undefined {
    let best: { lobe: Lobe; nx: number; ny: number; nz: number } | undefined;
    let front = -Infinity;
    for (const lobe of lobes) {
        const nx = (x - lobe.x) / lobe.radius;
        const ny = (y - lobe.y) / lobe.radius;
        const rest = 1 - nx * nx - ny * ny;
        if (rest > 0) {
            const nz = Math.sqrt(rest);
            const depth = lobe.depth + nz * lobe.radius;
            if (depth > front) {
                front = depth;
                best = { lobe, nx, ny, nz };
            }
        }
    }
    return best;
}
function drawPuff(canvas: IndexedCanvas, age: number, random: VfxRandom, from: number, to: number): void {
    const lobes = createLobes(random, 6);
    const noise = createNoise(random);
    const radius = from + (to - from) * Math.sqrt(age);
    const center = canvas.width / 2;
    const holes = Math.max(0, age - 0.4) * 1.25;
    canvas.map((x, y) => {
        const px = (x + 0.5 - center) / radius;
        const py = (y + 0.5 - center) / radius;
        const hit = hitLobes(lobes, px, py);
        if (!hit || noise(x * 0.33, y * 0.33) * 0.75 + noise(x * 0.9 + 40, y * 0.9) * 0.25 < holes * (0.6 + 0.6 * Math.hypot(px, py))) {
            return 0;
        }
        const light = Math.max(0, -0.5 * hit.nx - 0.68 * hit.ny + 0.53 * hit.nz);
        return ditherTone(2.5 + light * 4.9 - py * 0.9, TONES, x, y);
    });
}
const BLAST_RADIUS = [0.34, 0.62, 0.82, 0.94, 1, 1, 0.98, 0.95, 0.9, 0.82];
const BLAST_HEAT = [9.4, 8.8, 8.1, 7.2, 6.2, 5.2, 4.2, 3.2, 2.3, 1.6];
const BLAST_HOLES = [0, 0, 0, 0.05, 0.14, 0.24, 0.34, 0.44, 0.54, 0.64];
function drawFireball(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const lobes = createLobes(random, 8);
    const noise = createNoise(random);
    const center = canvas.width / 2;
    const radius = (center - 1) * BLAST_RADIUS[frame];
    canvas.map((x, y) => {
        const px = (x + 0.5 - center) / radius;
        const py = (y + 0.5 - center) / radius;
        const hit = hitLobes(lobes, px, py);
        const grain = noise(x * 0.3, y * 0.3 + frame * 0.4) * 0.7 + noise(x * 0.85 + 60, y * 0.85) * 0.3;
        const distance = Math.hypot(px, py);
        if (!hit || grain < BLAST_HOLES[frame] * (0.35 + 0.9 * distance)) {
            return 0;
        }
        // Hot between and below the lobes, sooty on top of them.
        const crest = Math.max(0, -hit.ny * 0.75 + hit.nz * 0.35);
        const heat = BLAST_HEAT[frame] + hit.lobe.heat * Math.min(1, frame / 3) - distance * (1.2 + frame * 0.28) -
            crest * Math.min(2.6, frame * 0.55) + (grain - 0.5) * 2.4;
        return ditherTone(heat, TONES, x, y);
    });
}
function drawFlame(canvas: IndexedCanvas, frame: number, frames: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const { width, height } = canvas;
    const mix = frame / frames;
    const sample = (x: number, y: number, step: number) => noise(x * 0.42 + 9, y * 0.3 + step * 0.75);
    canvas.map((x, y) => {
        const up = (height - y - 0.5) / height;
        const grain = sample(x, y, frame) * (1 - mix) + sample(x, y, frame - frames) * mix;
        const sway = Math.sin((mix + up * 0.7) * Math.PI * 2) * 1.6 * up;
        const reach = (width / 2) * (up < 0.18 ? 0.62 + up * 2 : Math.pow(1 - up, 0.62) * 1.05);
        const side = Math.abs(x + 0.5 - width / 2 - sway) / Math.max(0.5, reach);
        const heat = 9.5 - side * 5.2 - up * 5.5 + (grain - 0.5) * 7;
        return side < 1 + (grain - 0.5) * 0.7 && heat > 2 ? ditherTone(heat, TONES, x, y) : 0;
    });
}
function drawChip(canvas: IndexedCanvas, view: number, random: VfxRandom): void {
    const center = canvas.width / 2;
    const size = random.range(1.6, 3.6);
    const corners = random.int(4, 6);
    const flat = [1, 0.72, 0.42][view];
    const points: [number, number][] = [];
    for (let i = 0; i < corners; i++) {
        const angle = (i / corners) * Math.PI * 2 + random.spread(0.35);
        const reach = size * random.range(0.7, 1.1);
        points.push([center + Math.cos(angle) * reach, center + Math.sin(angle) * reach * flat]);
    }
    canvas.polygon(points, 4);
    canvas.map((x, y, current) => !current ? 0
        : !canvas.get(x, y - 1) || !canvas.get(x - 1, y) ? 7
            : !canvas.get(x, y + 1) || !canvas.get(x + 1, y) ? 2 : 4 + ((x + y) & 1));
    if (!canvas.data.some((color) => color)) {
        canvas.set(center, center, 5);
    }
}
function drawGlow(canvas: IndexedCanvas): void {
    const rx = canvas.width / 2;
    const ry = canvas.height / 2;
    canvas.map((x, y) => {
        const distance = Math.hypot((x + 0.5 - rx) / rx, (y + 0.5 - ry) / ry);
        const strength = 1 - distance;
        const fading = Math.min(1, strength * 4);
        return strength > 0 ? softTone((0.5 + Math.pow(strength, 1.35) * 8.4) * fading) : 0;
    });
}
function drawRipple(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const center = canvas.width / 2;
    const radius = center * (0.18 + frame * 0.135);
    const thick = 0.7 + center * 0.015;
    canvas.map((x, y) => {
        const dx = x + 0.5 - center;
        const dy = y + 0.5 - center;
        const distance = Math.hypot(dx, dy);
        const gap = noise(Math.atan2(dy, dx) * 2.2 + 8, 3) - frame * 0.11;
        // A second, weaker wave follows the first one.
        const isOuter = Math.abs(distance - radius) < thick && gap >= 0;
        const isInner = Math.abs(distance - radius * 0.56) < thick * 0.75 && gap >= 0.12 && frame > 1;
        return isOuter || isInner ? Math.round((isOuter ? 6 : 5.2) + (1.9 * dy) / radius) : 0;
    });
}
export interface KitSprites {
    shadow: SpriteRef;
    puff: SpriteRef;
    wisp: SpriteRef;
    fireball: SpriteRef;
    flame: SpriteRef;
    spark: SpriteRef;
    dot: SpriteRef;
    chip: SpriteRef;
    splash: SpriteRef;
    wideSplash: SpriteRef;
    ripple: SpriteRef;
    wideRipple: SpriteRef;
    /** Round, 17, 33 and 65 pixels, for BatchMode.Glow. */
    glow: SpriteRef[];
    /** Seen from the game's angle, 64, 128 and 192 pixels wide, for BatchMode.Light. */
    pool: SpriteRef[];
}
function defineSplash(bank: SpriteBank, name: string, size: number): SpriteRef {
    return bank.define(name, { width: size, height: size, frames: 8, variants: 3, lift: size / 4 - 2 },
        (canvas, frame, _variant, random) => drawSplash(canvas, frame / 8, random));
}
function defineRipple(bank: SpriteBank, name: string, size: number): SpriteRef {
    return bank.define(name, { width: size, height: size, frames: 6, variants: 2 },
        (canvas, frame, _variant, random) => drawRipple(canvas, frame, random));
}
export function defineKitSprites(bank: SpriteBank): KitSprites {
    return {
        shadow: bank.define(SHADOW_SPRITE, { width: 26, height: 13, frames: 5 }, (canvas, frame) => {
            const width = [2, 4, 6.5, 9.5, 13][frame];
            canvas.ellipse(13, 6.5, width, width / 2, 1);
        }),
        puff: bank.define("puff", { width: 36, height: 36, frames: 8, variants: 4 },
            (canvas, frame, _variant, random) => drawPuff(canvas, frame / 7, random, 5.5, 16.5)),
        wisp: bank.define("wisp", { width: 16, height: 16, frames: 6, variants: 4 },
            (canvas, frame, _variant, random) => drawPuff(canvas, 0.1 + frame * 0.17, random, 2, 7)),
        fireball: bank.define("fireball", { width: 44, height: 44, frames: 10, variants: 3 },
            (canvas, frame, _variant, random) => drawFireball(canvas, frame, random)),
        flame: bank.define("flame", { width: 12, height: 18, frames: 8, variants: 2, lift: 8 },
            (canvas, frame, _variant, random) => drawFlame(canvas, frame, 8, random)),
        spark: bank.define("spark", { width: 7, height: 1, frames: 5 }, (canvas, frame) => {
            const length = [7, 6, 4, 3, 1][frame];
            const head = 3 + Math.floor(length / 2);
            for (let i = 0; i < length; i++) {
                canvas.set(head - i, 0, Math.max(2, 8 - frame - Math.floor((i * 5) / length)));
            }
        }),
        dot: bank.define("dot", { width: 3, height: 3, frames: 5 }, (canvas, frame) => {
            if (frame === 0) {
                canvas.rect(0, 1, 3, 1, 7);
                canvas.rect(1, 0, 1, 3, 7);
                canvas.set(1, 1, 8);
            }
            else if (frame === 1) {
                canvas.rect(0, 0, 2, 2, 7);
            }
            else if (frame === 2) {
                canvas.rect(0, 1, 2, 1, 6);
            }
            else {
                canvas.set(1, 1, frame === 3 ? 5 : 3);
            }
        }),
        chip: bank.define("chip", { width: 9, height: 9, frames: 3, variants: 10 },
            (canvas, frame, _variant, random) => drawChip(canvas, frame, random)),
        splash: defineSplash(bank, "splash", 24),
        wideSplash: defineSplash(bank, "wideSplash", 46),
        ripple: defineRipple(bank, "ripple", 34),
        wideRipple: defineRipple(bank, "wideRipple", 66),
        glow: [17, 33, 65].map((size) => bank.define("glow" + size, { width: size, height: size }, drawGlow)),
        pool: [64, 128, 192].map((size) => bank.define("pool" + size, { width: size, height: size / 2 }, drawGlow)),
    };
}
