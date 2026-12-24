import { bayer, createNoise, ditherTone, type IndexedCanvas } from "../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import { TONES } from "../core/VfxPalette";
import type { VfxRandom } from "../core/VfxRandom";
const GLINT_REACH = [0, 2, 5, 8, 6, 3, 1];
/** Star of light: a point that shoots out four rays and closes again. */
function drawGlint(canvas: IndexedCanvas, frame: number): void {
    const center = Math.floor(canvas.width / 2);
    const reach = GLINT_REACH[frame];
    for (let step = 1; step <= reach; step++) {
        const tone = Math.max(3, 8 - Math.floor((step * 5) / reach));
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            canvas.set(center + dx * step, center + dy * step, tone);
        }
    }
    if (frame === 2 || frame === 3 || frame === 4) {
        const heart = frame === 3 ? 2 : 1;
        for (let step = 1; step <= heart; step++) {
            for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
                canvas.set(center + dx * step, center + dy * step, 7 - step);
            }
        }
    }
    canvas.set(center, center, 8);
}
/** Blister that swells on the ground, opens and leaves three drops and a torn rim. */
function drawBubble(canvas: IndexedCanvas, frame: number): void {
    const cx = canvas.width / 2;
    const bottom = canvas.height - 2;
    if (frame < 4) {
        const radius = [1.2, 2.1, 3.1, 3.8][frame];
        const cy = bottom - radius * 0.8;
        canvas.paint((x, y) => {
            const dx = (x + 0.5 - cx) / radius;
            const dy = (y + 0.5 - cy) / radius;
            const distance = dx * dx + dy * dy;
            return distance > 1 || y > bottom ? 0 : distance > 0.55 || frame < 1 ? 5 : dx + dy < -0.35 ? 8 : frame < 2 ? 4 : 0;
        });
        return;
    }
    const isOpen = frame === 4;
    const spread = isOpen ? 4 : 5;
    const rise = isOpen ? 5 : 3;
    const center = Math.floor(cx);
    canvas.set(center - spread, bottom - rise, 7);
    canvas.set(center + spread, bottom - rise + 1, 6);
    canvas.set(center, bottom - rise - 2, isOpen ? 8 : 5);
    for (const [dx, dy] of isOpen ? [[-3, -1], [-3, -2], [3, -1], [-2, 0], [-1, 0], [1, 0], [2, 0]] : [[-4, -1], [4, -1], [-2, 0], [3, 0]]) {
        canvas.set(center + dx, bottom + dy, isOpen ? 5 : 4);
    }
}
const MOTE_REACH = [0, 1, 1, 2, 1, 1, 0];
/** Speck that glows up and goes out again. */
function drawMote(canvas: IndexedCanvas, frame: number): void {
    const center = Math.floor(canvas.width / 2);
    const reach = MOTE_REACH[frame];
    for (let step = 1; step <= reach; step++) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            canvas.set(center + dx * step, center + dy * step, step > 1 ? 4 : 6);
        }
    }
    if (reach > 1) {
        for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
            canvas.set(center + dx, center + dy, 5);
        }
    }
    canvas.set(center, center, 8);
}
const HAZE_FRAMES = 7;
/** Flat strands of vapour that creep over the ground and tear apart. */
function drawHaze(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const { width, height } = canvas;
    const noise = createNoise(random);
    const progress = frame / (HAZE_FRAMES - 1);
    const density = Math.sin(Math.PI * (0.12 + progress * 0.8));
    canvas.map((x, y) => {
        const dx = ((x + 0.5) / width) * 2 - 1;
        const dy = ((y + 0.5) / height) * 2 - 1;
        const wave = Math.sin(x * 0.35 + frame * 0.6) * 0.9;
        const strand = noise(x * 0.11 + frame * 0.22, (y + wave) * 0.62) * (1 - dx * dx) * (1 - dy * dy * 0.8) * density;
        return strand < 0.3 ? 0 : strand > 0.52 ? 6 : strand > 0.41 ? 5 : 4;
    });
}
const PLUME_FRAMES = 8;
/** Steam: strands that leave the ground narrow and dense, wind around each other and are torn apart from below. */
function drawPlume(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const { width, height } = canvas;
    const noise = createNoise(random);
    const strands = [0, 1, 2].map((i) => ({
        lean: random.spread(5), phase: i * 2.1 + random.range(0, 2), reach: random.range(0.7, 1.2),
    }));
    const progress = frame / (PLUME_FRAMES - 1);
    const top = 0.4 + 0.6 * Math.sqrt(progress);
    const foot = progress * progress * 0.55;
    canvas.map((x, y) => {
        const up = 1 - (y + 0.5) / height;
        const along = (up - foot) / (top - foot);
        if (along <= 0 || along >= 1) {
            return 0;
        }
        const swell = (1.6 + up * 4.4) * (0.8 + progress * 0.5) * Math.sqrt(Math.sin(Math.PI * (0.1 + along * 0.88)));
        const grain = (noise(x * 0.36, y * 0.3 + progress * 2.4) - 0.5) * 1.1 + (noise(x * 0.9 + 50, y * 0.9) - 0.5) * 0.5;
        let density = 0;
        let light = 0;
        for (const { lean, phase, reach } of strands) {
            const axis = width / 2 + Math.sin(up * 5 + phase + progress * 1.6) * (0.6 + up * 4.6) + lean * up;
            const side = (x + 0.5 - axis) / (swell * reach);
            const strand = (1 - side * side) * (1.15 - progress * 0.45);
            if (strand > density) {
                density = strand;
                light = -side;
            }
        }
        const mist = density + grain - progress * 0.3;
        return !density || mist <= bayer(x, y) * 0.95 ? 0 : ditherTone(3.4 + mist * 2.6 + light * 1.8, TONES, x, y);
    });
}
/** Bank of storm clouds seen from the side: heap upon heap with a torn lower edge. Frame 1 is lit by a flash inside. */
function drawCloud(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const { width, height } = canvas;
    const noise = createNoise(random);
    const base = height * 0.68;
    const heaps: { x: number; y: number; radius: number }[] = [];
    // Heaps drawn first stand in front of the later ones.
    for (const [count, spread, rise] of [[9, 0.42, 0], [8, 0.38, 0.13], [6, 0.3, 0.27], [3, 0.17, 0.4]]) {
        const lean = random.spread(rise * 0.5);
        for (let i = 0; i < count; i++) {
            const side = ((i + random.next()) / count) * 2 - 1;
            const radius = height * random.range(0.13, 0.24) * (1 - Math.abs(side) * 0.35);
            heaps.push({ x: width * (0.5 + (side + lean) * spread), y: base - height * rise + random.spread(height * 0.05), radius });
        }
    }
    const flashX = width * random.range(0.38, 0.62);
    const flashY = base - height * 0.02;
    canvas.map((x, y) => {
        for (const { x: heapX, y: heapY, radius } of heaps) {
            const dx = (x + 0.5 - heapX) / (radius * 1.35);
            const dy = (y + 0.5 - heapY) / radius;
            const rest = 1 - dx * dx - dy * dy;
            if (rest <= 0) {
                continue;
            }
            const low = (y - base) / (height - base);
            if (low > 0 && low > noise(x * 0.17 + 30, 5) * 1.3) {
                return 0;
            }
            const grain = (noise(x * 0.3, y * 0.45) - 0.5) * 1.6;
            const light = 3.6 - dx * 1.2 - dy * 2.2 + Math.sqrt(rest) * 0.8 - (heapY - base) / height * 2.4 - Math.max(0, low) * 1.6 + grain;
            if (!frame) {
                return ditherTone(light, TONES, x, y);
            }
            const toFlashX = (flashX - x) / (width * 0.42);
            const toFlashY = (flashY - y) / (height * 0.62);
            const distance = Math.hypot(toFlashX, toFlashY);
            const facing = (dx * toFlashX + dy * toFlashY) / (distance + 0.2);
            const glow = Math.max(0, 1 - distance);
            return ditherTone(0.5 + light * 0.4 + glow * (3.4 + facing * 3.4 + Math.sqrt(rest) * 2.4 + grain) + facing * 0.6, TONES, x, y);
        }
        return 0;
    });
}
const DOME_FRAMES = 7;
/** Shell of light over a place, a globe with its lines of longitude and latitude. It grows and falls apart. */
function drawDome(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const { width, height } = canvas;
    const noise = createNoise(random);
    const progress = frame / (DOME_FRAMES - 1);
    const radius = (width / 2 - 1) * (0.4 + 0.6 * Math.sqrt(progress));
    const ground = height - width / 4;
    canvas.map((x, y) => {
        const dx = (x + 0.5 - width / 2) / radius;
        const up = (ground - y - 0.5) / radius;
        const distance = up >= 0 ? Math.hypot(dx, up) : Math.hypot(dx, up * 2);
        if (distance >= 1) {
            return 0;
        }
        if (noise(x * 0.12, y * 0.12) < progress * 1.05 - 0.28) {
            return 0;
        }
        // Seen from above: the pole leans towards the viewer.
        const depth = Math.sqrt(1 - dx * dx - up * up);
        const rise = Math.min(1, up * 0.87 + depth * 0.5);
        const longitude = Math.atan2(dx, depth * 0.87 - up * 0.5) / Math.PI * 6 + progress * 1.3 + 24;
        const latitude = Math.asin(rise) / Math.PI * 8;
        const line = 1.2 / radius;
        const onLine = Math.abs(longitude % 1 - 0.5) < line * 1.9 / Math.max(0.2, Math.sqrt(1 - rise * rise)) ||
            Math.abs(latitude % 1 - 0.5) < line * 2.5;
        const light = Math.pow(distance, 9) * 1.2 + (onLine ? 0.55 : 0) + (up * 0.6 - dx * 0.5) * 0.25 - progress * 0.3;
        return light > bayer(x, y) * 0.75 + 0.12 ? Math.min(TONES, Math.max(2, Math.round(2.4 + light * 6))) : 0;
    });
}
export interface EnergySprites {
    glint: SpriteRef;
    bubble: SpriteRef;
    mote: SpriteRef;
    haze: SpriteRef;
    plume: SpriteRef;
    cloud: SpriteRef;
    dome: SpriteRef;
}
export function defineEnergySprites(bank: SpriteBank): EnergySprites {
    return {
        glint: bank.define("energy-glint", { width: 17, height: 17, frames: GLINT_REACH.length }, drawGlint),
        bubble: bank.define("energy-bubble", { width: 13, height: 12, frames: 6, lift: 5 }, drawBubble),
        mote: bank.define("energy-mote", { width: 5, height: 5, frames: MOTE_REACH.length }, drawMote),
        haze: bank.define("energy-haze", { width: 34, height: 12, frames: HAZE_FRAMES, variants: 4 },
            (canvas, frame, _variant, random) => drawHaze(canvas, frame, random)),
        plume: bank.define("energy-plume", { width: 28, height: 32, frames: PLUME_FRAMES, variants: 5, lift: 13 },
            (canvas, frame, _variant, random) => drawPlume(canvas, frame, random)),
        cloud: bank.define("energy-cloud", { width: 88, height: 40, frames: 2, variants: 6 },
            (canvas, frame, _variant, random) => drawCloud(canvas, frame, random)),
        dome: bank.define("energy-dome", { width: 180, height: 135, frames: DOME_FRAMES, lift: 22 },
            (canvas, frame, _variant, random) => drawDome(canvas, frame, random)),
    };
}
