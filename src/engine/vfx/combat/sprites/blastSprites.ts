import { createNoise, ditherTone, lumpyOutline, type IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { TONES } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
export interface BlastSprites {
    /** White star of the first moment, 34 and 74 pixels. */
    burst: SpriteRef[];
    /** Small ball of fire, 26 pixels. The kit has a bigger one. */
    fire: SpriteRef;
    /** Low flame. */
    flicker: SpriteRef;
    /** Soil thrown up by a bullet, a grenade and a shell. Stands on its position. */
    fountain: SpriteRef[];
    /** The same with water. */
    column: SpriteRef[];
    /** Dust that a shock wave drives over the ground, seen from the game's angle. */
    ring: SpriteRef;
    /** Foam around a hit in water, seen from the game's angle. */
    foam: SpriteRef;
    /** Electric discharge. */
    arc: SpriteRef;
}
export function defineBlastSprites(bank: SpriteBank): BlastSprites {
    return {
        burst: [34, 74].map((size) => bank.define("combatBurst" + size, { width: size, height: size, frames: 3, variants: 3 }, drawBurst)),
        fire: bank.define("combatFire", { width: 26, height: 26, frames: 9, variants: 4 }, drawFire),
        flicker: bank.define("combatFlicker", { width: 9, height: 10, frames: 6, variants: 3, lift: 4 }, drawFlicker),
        fountain: [
            bank.define("combatSpurt", { width: 14, height: 20, frames: 6, variants: 4, lift: 3 },
                (canvas, frame, _variant, random) => drawFountain(canvas, (frame + 0.6) / 6, random, SPURT)),
            bank.define("combatFountainSmall", { width: 40, height: 40, frames: 9, variants: 3, lift: 15 },
                (canvas, frame, _variant, random) => drawFountain(canvas, frame / 9, random, SMALL_FOUNTAIN)),
            bank.define("combatFountain", { width: 88, height: 76, frames: 12, variants: 3, lift: 31 },
                (canvas, frame, _variant, random) => drawFountain(canvas, frame / 12, random, BIG_FOUNTAIN)),
        ],
        column: [
            bank.define("combatColumnSmall", { width: 26, height: 44, frames: 9, variants: 2, lift: 17 },
                (canvas, frame, _variant, random) => drawColumn(canvas, frame / 9, random, 7)),
            bank.define("combatColumn", { width: 58, height: 92, frames: 12, variants: 2, lift: 40 },
                (canvas, frame, _variant, random) => drawColumn(canvas, frame / 12, random, 14)),
        ],
        ring: bank.define("combatRing", { width: 116, height: 58, frames: 7, variants: 2 }, drawRing),
        foam: bank.define("combatFoam", { width: 92, height: 46, frames: 8, variants: 2 }, drawFoam),
        arc: bank.define("combatArc", { width: 44, height: 44, frames: 2, variants: 6 }, drawArc),
    };
}
function drawBurst(canvas: IndexedCanvas, frame: number, _variant: number, random: VfxRandom): void {
    const center = canvas.width / 2;
    const rays = Array.from({ length: 13 }, (_, i) => ({
        angle: ((i + random.spread(0.38)) / 13) * Math.PI * 2,
        length: center * random.range(0.42, 1),
        width: random.range(0.07, 0.13),
    }));
    const inner = [0.3, 0.44, 0.4][frame] * center;
    const reach = [0.62, 1, 1][frame];
    const outline = lumpyOutline(random, 0.12, 6);
    canvas.map((x, y) => {
        const px = x + 0.5 - center;
        const py = y + 0.5 - center;
        const distance = Math.sqrt(px * px + py * py);
        if (distance > center) {
            return 0;
        }
        const angle = Math.atan2(py, px);
        let heat = 0;
        if (distance < inner * outline(angle) && (frame < 2 || distance > inner * 0.72)) {
            heat = frame < 2 ? 10 - (distance / inner) * 2 : 6.4;
        }
        for (const ray of rays) {
            const along = distance / (ray.length * reach);
            if (along < 1 && getTurn(angle, ray.angle) * distance < ray.width * center * (1 - along) + 0.35 && (frame < 2 || along > 0.45)) {
                heat = Math.max(heat, (frame === 2 ? 7.4 : 9.6) - along * 3.4);
            }
        }
        return heat > 0 ? ditherTone(heat, TONES, x, y) : 0;
    });
}
/** Smallest difference between two angles. */
function getTurn(a: number, b: number): number {
    const turn = Math.abs(a - b) % (Math.PI * 2);
    return Math.min(turn, Math.PI * 2 - turn);
}
const FIRE_RADIUS = [0.42, 0.72, 0.9, 1, 1, 0.96, 0.9, 0.84, 0.74];
const FIRE_HEAT = [9.6, 9, 8, 6.9, 5.8, 4.7, 3.7, 2.8, 2];
const FIRE_HOLES = [0, 0, 0.04, 0.12, 0.24, 0.36, 0.47, 0.56, 0.66];
function drawFire(canvas: IndexedCanvas, frame: number, _variant: number, random: VfxRandom): void {
    const center = canvas.width / 2;
    const noise = createNoise(random);
    const heaps = Array.from({ length: 6 }, (_, i) => {
        const angle = (i / 6) * Math.PI * 2 + random.spread(0.5);
        const away = i ? random.range(0.38, 0.6) : 0;
        return { x: Math.cos(angle) * away, y: Math.sin(angle) * away, radius: i ? random.range(0.34, 0.52) : 0.6, heat: random.spread(1.3) };
    });
    const radius = (center - 0.5) * FIRE_RADIUS[frame];
    canvas.map((x, y) => {
        const px = (x + 0.5 - center) / radius;
        const py = (y + 0.5 - center) / radius;
        let front = -1;
        let heat = 0;
        for (const heap of heaps) {
            const nx = (px - heap.x) / heap.radius;
            const ny = (py - heap.y) / heap.radius;
            const nz = 1 - nx * nx - ny * ny;
            if (nz > 0 && nz * heap.radius > front) {
                front = nz * heap.radius;
                heat = heap.heat * Math.min(1, frame / 3) - Math.max(0, -ny * 0.8 + nz * 0.3) * Math.min(2.4, frame * 0.5);
            }
        }
        if (front < 0) {
            return 0;
        }
        const grain = noise(x * 0.4, y * 0.4 + frame * 0.35);
        const distance = Math.sqrt(px * px + py * py);
        return grain < FIRE_HOLES[frame] * (0.4 + 0.85 * distance) ? 0
            : ditherTone(FIRE_HEAT[frame] + heat - distance * (1 + frame * 0.25) + (grain - 0.5) * 2, TONES, x, y);
    });
}
function drawFlicker(canvas: IndexedCanvas, frame: number, _variant: number, random: VfxRandom): void {
    const phase = random.next() * Math.PI * 2;
    const turn = (frame / 6) * Math.PI * 2 + phase;
    const tall = 6.5 + Math.sin(turn) * 2.4;
    const second = 4.5 + Math.cos(turn * 2) * 1.8;
    canvas.map((x, y) => {
        const up = canvas.height - y - 0.5;
        const lean = Math.sin(turn + up * 0.5) * 0.12 * up;
        const main = 1 - Math.abs(x + 0.5 - 4 - lean) / Math.max(0.6, 2.6 * (1 - up / tall));
        const side = 1 - Math.abs(x + 0.5 - 6.5 - lean) / Math.max(0.6, 1.8 * (1 - up / second));
        const heat = Math.max(up < tall ? main : 0, up < second ? side * 0.8 : 0);
        return heat > 0 ? Math.round(3.4 + heat * 4.4 - (up / tall) * 1.6) : 0;
    });
}
interface FountainShape {
    /** Highest point of the soil in pixels. */
    rise: number;
    /** How far the outermost lumps fly to the side, in pixels. */
    spread: number;
    streams: number;
    heaps: number;
    /** Radius of a heap of soil in pixels. */
    heap: number;
}
const SPURT: FountainShape = { rise: 11, spread: 4.5, streams: 8, heaps: 4, heap: 1.9 };
const SMALL_FOUNTAIN: FountainShape = { rise: 30, spread: 17, streams: 26, heaps: 11, heap: 3.6 };
const BIG_FOUNTAIN: FountainShape = { rise: 63, spread: 38, streams: 74, heaps: 30, heap: 6.6 };
/** Follows thrown soil on its way up and down again, so that every frame continues the one before. */
function drawFountain(canvas: IndexedCanvas, time: number, random: VfxRandom, shape: FountainShape): void {
    const base = canvas.height - 7;
    const center = canvas.width / 2;
    const noise = createNoise(random);
    const { rise, spread } = shape;
    const lean = random.spread(0.3);
    // Everything leaves at time 0 and is back on the ground at about time 1.
    const thrown = (side: number, speed: number, t: number) => {
        const up = 4 * rise * speed * Math.max(0, t) * (1 - t);
        return { x: center + side * spread * Math.pow(Math.max(0, t), 0.72) + (up + rise * t * 0.4) * lean, y: base - up };
    };
    const drawStream = (side: number, speed: number, late: number, tone: number, thick: boolean) => {
        const now = time * late + 0.05;
        if (now > 1) {
            return;
        }
        // Long jets while it goes up, single crumbs while it comes down.
        const length = Math.max(2.5, rise * (0.42 - time * 0.7));
        const head = thrown(side, speed, now);
        for (let step = 0; step <= 24; step++) {
            const at = thrown(side, speed, now - step * 0.014);
            const back = Math.hypot(at.x - head.x, at.y - head.y) / length;
            if (back > 1) {
                return;
            }
            const width = thick && time < 0.6 && back < 0.6 ? 2 : 1;
            for (let i = 0; i < width * width; i++) {
                canvas.set(at.x + (i % width), Math.min(base + 1, at.y + Math.floor(i / width)),
                    Math.min(TONES, Math.max(1, Math.round(tone - back * 1.6 - (i ? 0.8 : 0)))));
            }
        }
    };
    // A few strong jets with crumbs around them, not an even fan.
    const jets = Array.from({ length: 5 }, () => random.spread(0.95));
    const streams = Array.from({ length: shape.streams }, () => {
        const side = Math.min(1, Math.max(-1, random.chance(0.6) ? random.pick(jets) + random.spread(0.13) : random.spread(1)));
        return {
            side, speed: random.range(0.62, 1.04) * (1 - Math.abs(side) * 0.42), late: random.range(0.86, 1.1),
            tone: 5.2 - side * 1.2 + random.spread(1), thick: random.chance(0.45),
        };
    });
    streams.slice(0, streams.length / 2).forEach((stream) => drawStream(stream.side, stream.speed, stream.late, stream.tone - 1.6, stream.thick));
    const heaps = Array.from({ length: shape.heaps }, (_, i) => {
        const side = random.spread(0.8);
        const speed = random.range(0.1, 0.74) * (1 - Math.abs(side) * 0.5);
        const at = thrown(side, speed, Math.min(0.6, time * 0.85 + 0.07));
        return { ...at, radius: shape.heap * random.range(0.6, 1.1) * (0.6 + Math.min(1, time * 2.2) * 0.6), depth: (i % 5) * 0.12 };
    });
    const holes = Math.max(0, time - 0.16) * 1.12;
    // The noise roughens the edge of a heap by up to a quarter of its radius.
    const left = Math.min(...heaps.map((heap) => heap.x - heap.radius * 1.25));
    const right = Math.max(...heaps.map((heap) => heap.x + heap.radius * 1.25));
    const top = Math.min(...heaps.map((heap) => heap.y - heap.radius * 1.25));
    canvas.paint((x, y) => {
        if (x + 0.5 < left || x + 0.5 > right || y + 0.5 < top || y > base + 2) {
            return 0;
        }
        const grain = noise(x * 0.34, y * 0.34 + time * 1.5) * 0.6 + noise(x * 0.85 + 50, y * 0.85) * 0.4;
        if (grain <= holes) {
            return 0;
        }
        let front = 0;
        let light = 0;
        for (const heap of heaps) {
            const nx = (x + 0.5 - heap.x) / heap.radius;
            const ny = (y + 0.5 - heap.y) / heap.radius;
            const rest = 1 - nx * nx - ny * ny + (grain - 0.5) * 1.1;
            if (rest > 0 && Math.sqrt(rest) + heap.depth > front) {
                front = Math.sqrt(rest) + heap.depth;
                light = -0.55 * nx - 0.7 * ny + 0.4 * Math.sqrt(rest);
            }
        }
        const low = Math.max(0, 1 - (base - y) / (rise * 0.3));
        return front ? ditherTone(3 + light * 2.7 + (grain - 0.5) * 3 - low, TONES, x, y) : 0;
    });
    streams.slice(streams.length / 2).forEach((stream) => drawStream(stream.side, stream.speed, stream.late, stream.tone, stream.thick));
}
function drawColumn(canvas: IndexedCanvas, time: number, random: VfxRandom, spread: number): void {
    const base = canvas.height - 6;
    const center = canvas.width / 2;
    const noise = createNoise(random);
    const rise = canvas.height - 14;
    const top = 4 * rise * (time * 0.92 + 0.08) * (1 - time * 0.92 - 0.08);
    const gaps = Math.max(0, time - 0.36) * 1.5;
    // Every strand of water reaches its own height, the ones in the middle fly highest.
    const heights = Array.from({ length: canvas.width }, (_, x) => {
        const strand = noise(x * 0.55 + 12, 4) * 0.55 + noise(x * 1.3 + 70, 9) * 0.25;
        const away = Math.abs(x + 0.5 - center) / (spread * 1.25);
        return Math.max(5, top * (1.12 - strand * 0.6 - away * away * 0.55));
    });
    canvas.map((x, y) => {
        const up = (base - y - 0.5) / heights[x];
        if (up < 0 || up > 1) {
            return 0;
        }
        const width = spread * (0.5 + time * 0.75) * (up < 0.16 ? 1.45 - up * 2.8 : 1 - (up - 0.16) * 0.42);
        const side = (x + 0.5 - center) / width;
        if (Math.abs(side) > 1.24) {
            return 0;
        }
        // Long streaks: the noise is stretched upwards.
        const grain = noise(x * 0.62, y * 0.1 + time * 5) * 0.7 + noise(x * 0.9 + 30, y * 0.55 + time * 8) * 0.3;
        if (Math.abs(side) > 0.62 + grain * 0.62 || grain < gaps * (0.5 + up * 0.7) + Math.max(0, up - 0.62) * 0.9) {
            return 0;
        }
        return Math.max(3, ditherTone(5.6 - side * 1.7 + (grain - 0.5) * 5 + up * 1.2, TONES, x, y));
    });
    const drops = Math.round(spread * 4.5);
    for (let i = 0; i < drops; i++) {
        const side = random.spread(1);
        const speed = random.range(0.5, 1.12) * (1 - Math.abs(side) * 0.3);
        const now = time * random.range(0.86, 1.08) + 0.05;
        const up = 4 * rise * speed * now * (1 - now);
        if (now < 1 && up > 0) {
            const x = center + side * (canvas.width / 2 - 2) * Math.pow(now, 0.85);
            canvas.set(x, base - up, random.chance(0.6) ? 8 : 6);
            if (i % 3 === 0) {
                canvas.set(x, base - up - 1, 7);
            }
        }
    }
    // Foam where the column stands in the water.
    const foam = spread * (0.9 + time * 1.1);
    canvas.paint((x, y) => {
        const dx = (x + 0.5 - center) / foam;
        const dy = (y + 0.5 - base) / Math.max(1.6, foam * 0.34);
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance > 1.15) {
            return 0;
        }
        const grain = noise(x * 0.5 + 80, y * 0.8);
        return distance < 0.8 + grain * 0.35 && grain > time * 0.75 ? (dy < -0.2 ? 6 : 8) : 0;
    });
}
function drawRing(canvas: IndexedCanvas, frame: number, _variant: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const radius = cx * [0.3, 0.52, 0.68, 0.8, 0.88, 0.94, 0.97][frame];
    const band = cx * [0.2, 0.22, 0.21, 0.19, 0.17, 0.14, 0.1][frame];
    canvas.map((x, y) => {
        const dx = x + 0.5 - cx;
        const dy = (y + 0.5 - cy) * 2;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance > radius * 1.06 || distance < radius * 0.94 - band) {
            return 0;
        }
        const grain = noise((dx / distance) * 5 + 20, (dy / distance) * 5 + 20) * 0.6 + noise(x * 0.55, y * 0.9) * 0.4;
        const depth = (radius * (0.94 + grain * 0.12) - distance) / band;
        if (depth < 0 || depth > 1 || grain < 0.12 + frame * 0.085 + depth * 0.5) {
            return 0;
        }
        return ditherTone(7.4 - depth * 4 - (dy > 0 ? 1.2 : 0) + (grain - 0.5) * 2, TONES, x, y);
    });
}
function drawFoam(canvas: IndexedCanvas, frame: number, _variant: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const grow = Math.sqrt((frame + 1) / 8);
    canvas.map((x, y) => {
        const dx = (x + 0.5 - cx) / cx;
        const dy = (y + 0.5 - cy) / cy;
        const distance = Math.sqrt(dx * dx + dy * dy) / grow;
        if (distance > 1.06) {
            return 0;
        }
        const grain = noise(x * 0.3, y * 0.6) * 0.6 + noise(x * 0.8 + 40, y * 1.3) * 0.4;
        const edge = Math.abs(distance - 0.9 - (grain - 0.5) * 0.12);
        if (edge < 0.1 && grain > 0.18 + frame * 0.055) {
            return dy < 0 ? 6 : 8;
        }
        return distance < 0.86 && grain > 0.5 + frame * 0.055 + distance * 0.06 ? ditherTone(5 + grain * 3.4, TONES, x, y) : 0;
    });
}
/** Forked bolt from the centre outwards. */
function drawArc(canvas: IndexedCanvas, frame: number, _variant: number, random: VfxRandom): void {
    const center = canvas.width / 2;
    const bolt = (x: number, y: number, angle: number, length: number, forks: number) => {
        for (let gone = 0; gone < length;) {
            const step = random.range(2.5, 5.5);
            const turn = angle + random.spread(0.95);
            const nx = x + Math.cos(turn) * step;
            const ny = y + Math.sin(turn) * step * 0.8;
            canvas.line(x, y, nx, ny, frame ? 5 : 8);
            if (!frame) {
                canvas.set(nx + 1, ny, 6);
            }
            if (forks && random.chance(0.3)) {
                bolt(nx, ny, angle + random.sign() * random.range(0.5, 1.1), (length - gone) * 0.5, forks - 1);
            }
            x = nx;
            y = ny;
            gone += step;
        }
    };
    const start = random.range(0, Math.PI * 2);
    for (let i = 0; i < 3; i++) {
        bolt(center, center, start + (i / 3) * Math.PI * 2 + random.spread(0.4), center * random.range(0.6, 1), 2);
    }
}
