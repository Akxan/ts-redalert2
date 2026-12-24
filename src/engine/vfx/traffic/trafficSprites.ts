import { bayer, createNoise, type IndexedCanvas } from "../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import type { VfxRandom } from "../core/VfxRandom";
/** Directions of marks that look the same from both ends, 22.5 degrees apart on the ground. */
export const ANGLES = 8;
/** Length of the flame of a jet in pixels of a ground axis. */
const FLAME = 8;
/** Share of a print that is missing, from a fresh one to the last crumbs. */
export const WEAR = [0.12, 0.34, 0.52, 0.68];
/** One of the heaps that a cloud is made of, in pixels. */
interface Lobe {
    x: number;
    y: number;
    radius: number;
}
/** Tone of a pixel that gets this much light, from 0 to 1. */
type Shade = (light: number, x: number, y: number) => number;
/** How a cloud is made: how thick it is, how round it looks in the light, its tones, and how much flatter it is below. */
interface CloudLook {
    density: number;
    relief: number;
    shade: Shade;
    flat?: number;
}
/** Tones 1 to 8 in pairs: every second pixel takes the other one of its pair. So a ramp can mix two hues of the same brightness. */
const mixed: Shade = (light, x, y) => Math.min(3, Math.max(0, Math.floor(light * 3.6 + bayer(x, y) * 0.6))) * 2 + 1 + ((x + y) & 1);
const pale: Shade = (light, x, y) => 5 + Math.min(2, Math.max(0, Math.floor(light * 2.6 + bayer(x, y) * 0.9)));
const black: Shade = (light, x, y) => 1 + Math.min(5, Math.max(0, Math.floor(light * 4.6 + bayer(x, y) * 0.9)));
/** Heaps side by side that creep over the ground: round on top and flatter below. */
function drawDust(canvas: IndexedCanvas, age: number, random: VfxRandom, from: number, to: number): void {
    const half = from + (to - from) * Math.sqrt(age);
    const base = canvas.height / 2 + half * 0.36;
    const lobes: Lobe[] = [];
    const count = 5;
    for (let i = 0; i < count; i++) {
        const side = ((i + 0.5) / count) * 2 - 1;
        lobes.push({
            x: canvas.width / 2 + (side + random.spread(0.16)) * half * 0.66,
            y: base - half * (0.12 + random.range(0, 0.46) * (1 - side * side)),
            radius: half * (0.62 - Math.abs(side) * 0.22) * random.range(0.82, 1.14),
        });
    }
    drawCloud(canvas, lobes, random, { density: 1.25 * (1 - age) ** 0.8 + 0.12, relief: 0.55, shade: mixed, flat: 1.5 });
}
/** Small round cloud in the air, thin and flat when it is pale. */
function drawFume(canvas: IndexedCanvas, age: number, random: VfxRandom, from: number, to: number, shade: Shade): void {
    const radius = from + (to - from) * Math.sqrt(age);
    const center = canvas.width / 2;
    const lobes: Lobe[] = [{ x: center, y: center, radius: radius * 0.7 }];
    const start = random.range(0, Math.PI * 2);
    for (let i = 0; i < 4; i++) {
        const angle = start + ((i + random.spread(0.25)) / 4) * Math.PI * 2;
        lobes.push({
            x: center + Math.cos(angle) * radius * 0.48, y: center + Math.sin(angle) * radius * 0.42,
            radius: radius * random.range(0.42, 0.66),
        });
    }
    const isPale = shade === pale;
    drawCloud(canvas, lobes, random, { density: (isPale ? 1.15 : 1.9) * (1 - age) ** 0.8 + 0.12, relief: isPale ? 0.45 : 1, shade });
}
/** Soft volumes in the light from the top left. Where they are thin or torn they fall apart into single pixels. */
function drawCloud(canvas: IndexedCanvas, lobes: Lobe[], random: VfxRandom, { density, relief, shade, flat = 1 }: CloudLook): void {
    const noise = createNoise(random);
    canvas.map((x, y) => {
        let depth = 0;
        let tiltX = 0;
        let tiltY = 0;
        for (const lobe of lobes) {
            const nx = (x + 0.5 - lobe.x) / lobe.radius;
            const ny = ((y + 0.5 - lobe.y) / lobe.radius) * (y + 0.5 > lobe.y ? flat : 1);
            const rest = Math.max(0, 1 - nx * nx - ny * ny);
            depth += rest;
            tiltX += nx * rest;
            tiltY += ny * rest;
        }
        const grain = noise(x * 0.34, y * 0.46) * 0.65 + noise(x * 0.9 + 40, y * 1.1) * 0.35;
        const light = 0.58 - (relief * (0.31 * tiltX + 0.45 * tiltY)) / Math.max(0.35, depth) + (grain - 0.5) * 0.35;
        return depth * density * (2.6 * grain - 0.55) < bayer(x, y) + 0.06 ? 0 : shade(light, x, y);
    });
}
/** Lump of earth or snow, lit from above: it has to stand out against the ground that it comes from. */
function drawClod(canvas: IndexedCanvas, random: VfxRandom): void {
    const radius = random.range(0.9, 1.9);
    const center = canvas.width / 2;
    canvas.ellipse(center + random.spread(0.3), center + random.spread(0.3), radius, radius * random.range(0.7, 1), 3);
    canvas.map((x, y, tone) => !tone ? 0 : !canvas.get(x, y - 1) ? 6 : !canvas.get(x, y + 1) ? 2 : 4);
}
/** What is left of a lump that fell down: flat, torn, with some crumbs around it. */
function drawBlot(canvas: IndexedCanvas, random: VfxRandom): void {
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    for (let i = random.int(1, 3); i > 0; i--) {
        canvas.set(cx + random.spread(cx), cy + random.spread(cy), 3);
    }
    const radius = random.range(1.2, 2.6);
    canvas.ellipse(cx + random.spread(0.6), cy + random.spread(0.4), radius, radius * random.range(0.5, 0.75), 3);
    canvas.map((x, y, tone) => !tone ? 0 : !canvas.get(x, y - 1) ? 5 : !canvas.get(x, y + 1) ? 2 : 4);
}
/** Small crown where a boot steps into water. */
function drawPlop(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const base = canvas.height - 2;
    const center = Math.floor(canvas.width / 2);
    const rise = [1, 3, 4, 2][frame];
    const spread = [1, 2, 3, 4][frame];
    for (const side of [-1, 0, 1]) {
        const top = Math.max(1, Math.round(rise * (side ? 0.7 : 1) * random.range(0.7, 1.2)));
        for (let step = frame < 2 ? 0 : top - 1; step <= top; step++) {
            canvas.set(center + Math.round(side * spread * (0.4 + (step / top) * 0.6)), base - step, step === top ? 8 : 6);
        }
    }
    for (let x = -spread; x <= spread; x++) {
        canvas.set(center + x, base + (Math.abs(x) === spread ? 0 : 1), Math.abs(x) === spread ? 7 : 5);
    }
}
/**
 * Ring on water seen from the game's angle.
 * @param from Radius at the start
 * @param torn Share that is missing from the start
 */
function drawRing(canvas: IndexedCanvas, progress: number, random: VfxRandom, from: number, width: number, torn: number = 0): void {
    const noise = createNoise(random);
    const bright = progress < 0.2 && !torn ? 8 : fade(progress);
    const radius = from + (canvas.width / 2 - 1.5 - from) * Math.pow(progress, 0.7);
    canvas.map((x, y) => {
        const dx = x + 0.5 - canvas.width / 2;
        const dy = (y + 0.5 - canvas.height / 2) * 2;
        const offset = Math.hypot(dx, dy) - radius;
        const gap = noise(Math.atan2(dy, dx) * (2.6 + torn * 6) + 9, 4) < torn + progress * 0.6;
        const thick = Math.max(0.75, width * (1 - progress * 0.6));
        return Math.abs(offset) > thick || gap ? 0 : offset * dy > 0 ? 4 : bright;
    });
}
/** Tone of foam that sinks back into the colour of the water. */
function fade(age: number): number {
    return age < 0.45 ? 7 : age < 0.75 ? 6 : 5;
}
/** Water torn up white: patches that fall apart into dots. */
function drawFoam(canvas: IndexedCanvas, age: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const reach = 0.5 + 0.5 * Math.sqrt(age);
    const tone = fade(age);
    canvas.map((x, y) => {
        const distance = Math.hypot((x + 0.5 - cx) / (cx * reach), (y + 0.5 - cy) / (cy * reach));
        const grain = noise(x * 0.62, y * 1.1) * 0.65 + noise(x * 1.4 + 30, y * 1.9) * 0.35;
        const level = grain + 0.42 - distance * 0.55 - age * 0.6;
        return distance < 1 && level > 0.27 ? (level > 0.6 && age < 0.6 ? 8 : level > 0.42 ? tone : tone - 2) : 0;
    });
}
type GroundShape = (along: number, across: number) => number;
/**
 * Draws something that lies on the ground and points to one of the directions, already seen
 * from the game's angle. `shape` returns the tone at a place, in pixels of a ground axis.
 */
export function drawOnGround(canvas: IndexedCanvas, angle: number, shape: GroundShape): void {
    const direction = (angle / ANGLES) * Math.PI;
    const cos = Math.cos(direction);
    const sin = Math.sin(direction);
    const votes = new Map<number, number>();
    const samples = 4;
    canvas.map((x, y) => {
        votes.clear();
        for (let i = 0; i < samples * samples; i++) {
            const px = x + ((i % samples) + 0.5) / samples - canvas.width / 2;
            const py = (y + (Math.floor(i / samples) + 0.5) / samples - canvas.height / 2) * 2;
            // Screen x = world x - z, screen y = (x + z) / 2.
            const wx = (px + py) / 2;
            const wz = (py - px) / 2;
            const tone = shape(wx * cos + wz * sin, wz * cos - wx * sin);
            votes.set(tone, (votes.get(tone) ?? 0) + 1);
        }
        const empty = votes.get(0) ?? 0;
        votes.delete(0);
        let best = 0;
        for (const [tone, count] of votes) {
            best = !best || count > votes.get(best)! ? tone : best;
        }
        return empty < samples * samples * 0.55 ? best : 0;
    });
}
/** Crest of a wave: white on top, blue behind it, a little bent. */
function drawCrest(canvas: IndexedCanvas, angle: number, age: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const length = 4.6 - age * 1.2;
    const thick = 1.25 - age * 0.55;
    drawOnGround(canvas, angle, (along, across) => {
        const bend = across - Math.sin(along * 0.6) * 0.35;
        const torn = noise(along * 0.8 + 20, 3) < age * 0.75;
        return Math.abs(along) > length || Math.abs(bend) > thick || torn ? 0 : Math.abs(bend) < thick * 0.55 ? (age < 0.3 ? 8 : fade(age)) : 5;
    });
}
/** Drop in the air, smaller and smaller. */
function drawDrop(canvas: IndexedCanvas, frame: number): void {
    canvas.set(1, 1, 7 - (frame >> 1));
    if (frame < 2) {
        canvas.set(1, 0, 8);
    }
    if (frame === 0) {
        canvas.set(0, 1, 6);
    }
}
/** Four-pointed star that lights up and goes out. */
function drawGlint(canvas: IndexedCanvas, frame: number): void {
    const center = Math.floor(canvas.width / 2);
    const arm = [0, 1, 3, 2, 0][frame];
    for (let i = 1; i <= arm; i++) {
        const tone = i === arm ? 5 : 7;
        canvas.set(center + i, center, tone);
        canvas.set(center - i, center, tone);
        canvas.set(center, center + i, tone);
        canvas.set(center, center - i, tone);
    }
    canvas.set(center, center, frame === 4 ? 6 : 8);
}
/** Fine drops that a wheel or a gust tears off wet ground, each on its own way. */
function drawSpray(canvas: IndexedCanvas, frame: number, frames: number, random: VfxRandom): void {
    const cx = canvas.width / 2;
    const base = canvas.height - 1;
    const now = (frame + 0.6) / frames;
    for (let i = 0; i < 11; i++) {
        const reach = random.spread(cx);
        const top = random.range(0.35, 1) * canvas.height;
        const life = random.range(0.55, 1.15);
        const start = random.spread(1.5);
        if (now < life) {
            const x = cx + start + reach * now;
            const y = base - top * 4 * (now / life) * (1 - now / life) * 0.95;
            canvas.set(x, y, now < 0.2 ? 8 : now < 0.55 ? 7 : 6);
            if (now < 0.4 && i % 3 === 0) {
                canvas.set(x - Math.sign(reach), y + 1, 5);
            }
        }
    }
}
/** Flame behind a jet that flies in one of the directions, twice as many as for marks. */
function drawBurner(canvas: IndexedCanvas, angle: number, frame: number, random: VfxRandom): void {
    const direction = (angle / ANGLES) * Math.PI;
    const x = Math.cos(direction) - Math.sin(direction);
    const y = (Math.cos(direction) + Math.sin(direction)) / 2;
    const stretch = Math.hypot(x, y);
    canvas.map((px, py) => {
        const dx = px + 0.5 - canvas.width / 2;
        const dy = py + 0.5 - canvas.height / 2;
        const along = -(dx * x + dy * y) / stretch;
        return along < 0 ? 0 : flameTone(along, (dy * x - dx * y) / stretch, FLAME * stretch, frame, random);
    });
}
/** Tone of a flame that flickers: white at the nozzle, dark red at the tip. `along` and `across` count in pixels. */
function flameTone(along: number, across: number, length: number, frame: number, random: VfxRandom): number {
    const share = along / (length - [1, 3, 0, 2][frame]);
    const side = Math.abs(across + random.spread(0.25)) / (1.7 * (1 - share) + 0.35);
    return share < 1 && side < 1 ? Math.max(3, Math.round(8.4 - share * 4.2 - side * 1.6)) : 0;
}
export interface TrafficSprites {
    dust: SpriteRef;
    dustCloud: SpriteRef;
    whiff: SpriteRef;
    /** Exhaust of a light and of a heavy engine, and a burst of the latter under full load. */
    fume: SpriteRef;
    soot: SpriteRef;
    belch: SpriteRef;
    clod: SpriteRef;
    blot: SpriteRef;
    drop: SpriteRef;
    spray: SpriteRef;
    plop: SpriteRef;
    ring: SpriteRef;
    bigRing: SpriteRef;
    /** Water below a rotor. */
    wash: SpriteRef;
    foam: SpriteRef;
    /** One per direction. */
    crest: SpriteRef[];
    glint: SpriteRef;
    vapour: SpriteRef;
    /** Points down. */
    jet: SpriteRef;
    /** Two times `ANGLES`, for all directions around. */
    burner: SpriteRef[];
    /** Hollow of a boot, variant = direction. Dark on the side of the light, bright opposite. */
    boot: SpriteRef;
    paw: SpriteRef;
    /** Flat colour in the shape of a sole, a piece of a track and of a tyre, variant = direction, the frames are worn off more and more. */
    stain: SpriteRef;
    tread: SpriteRef;
    tyre: SpriteRef;
}
export function defineTrafficSprites(bank: SpriteBank): TrafficSprites {
    const perAngle = Array.from({ length: ANGLES }, (_, angle) => angle);
    /** A small mark that is deeper than the ground: the edge next to the light is dark. */
    const hollow = (along: number, across: number, length: number, width: number, angle: number) => {
        if (Math.hypot(along / length, across / width) > 1) {
            return 0;
        }
        const direction = (angle / ANGLES) * Math.PI;
        const x = along * Math.cos(direction) - across * Math.sin(direction);
        const z = along * Math.sin(direction) + across * Math.cos(direction);
        return x + z > 0.45 ? 5 : 2;
    };
    const print = (name: string, width: number, height: number, shape: GroundShape) =>
        bank.define("traffic:" + name, { width, height, frames: WEAR.length, variants: ANGLES }, (canvas, stage, angle, random) => {
            const noise = createNoise(random);
            drawOnGround(canvas, angle, shape);
            canvas.map((x, y, tone) => noise(x * 0.7, y * 0.9) < WEAR[stage] ? 0 : tone);
        });
    return {
        dust: bank.define("traffic:dust", { width: 18, height: 14, frames: 8, variants: 5, lift: 3 },
            (canvas, frame, _variant, random) => drawDust(canvas, frame / 7, random, 2.6, 8.4)),
        dustCloud: bank.define("traffic:dustCloud", { width: 30, height: 22, frames: 9, variants: 4, lift: 5 },
            (canvas, frame, _variant, random) => drawDust(canvas, frame / 8, random, 3.6, 14)),
        whiff: bank.define("traffic:whiff", { width: 12, height: 9, frames: 7, variants: 6, lift: 2 },
            (canvas, frame, _variant, random) => drawDust(canvas, frame / 6, random, 1.7, 5.2)),
        fume: bank.define("traffic:fume", { width: 15, height: 15, frames: 8, variants: 5 },
            (canvas, frame, _variant, random) => drawFume(canvas, frame / 7, random, 1.4, 6.4, pale)),
        soot: bank.define("traffic:soot", { width: 15, height: 15, frames: 8, variants: 5 },
            (canvas, frame, _variant, random) => drawFume(canvas, frame / 7, random, 1.4, 6.4, black)),
        belch: bank.define("traffic:belch", { width: 25, height: 25, frames: 9, variants: 4 },
            (canvas, frame, _variant, random) => drawFume(canvas, frame / 8, random, 2.4, 11, black)),
        clod: bank.define("traffic:clod", { width: 5, height: 5, variants: 6 },
            (canvas, _frame, _variant, random) => drawClod(canvas, random)),
        blot: bank.define("traffic:blot", { width: 8, height: 5, variants: ANGLES },
            (canvas, _frame, _variant, random) => drawBlot(canvas, random)),
        drop: bank.define("traffic:drop", { width: 2, height: 2, frames: 4 }, drawDrop),
        spray: bank.define("traffic:spray", { width: 16, height: 9, frames: 6, variants: 5, lift: 3 },
            (canvas, frame, _variant, random) => drawSpray(canvas, frame, 6, random)),
        plop: bank.define("traffic:plop", { width: 10, height: 8, frames: 4, variants: 3, lift: 3 },
            (canvas, frame, _variant, random) => drawPlop(canvas, frame, random)),
        ring: bank.define("traffic:ring", { width: 18, height: 9, frames: 5, variants: 3 },
            (canvas, frame, _variant, random) => drawRing(canvas, frame / 4, random, 2, 0.9)),
        bigRing: bank.define("traffic:bigRing", { width: 76, height: 38, frames: 9, variants: 2 },
            (canvas, frame, _variant, random) => drawRing(canvas, frame / 8, random, 9, 1.8)),
        wash: bank.define("traffic:wash", { width: 88, height: 44, frames: 8, variants: 3 },
            (canvas, frame, _variant, random) => drawRing(canvas, frame / 7, random, 14, 1.2, 0.3)),
        foam: bank.define("traffic:foam", { width: 14, height: 8, frames: 8, variants: 4 },
            (canvas, frame, _variant, random) => drawFoam(canvas, frame / 7, random)),
        crest: perAngle.map((angle) => bank.define("traffic:crest" + angle, { width: 16, height: 10, frames: 7, variants: 2 },
            (canvas, frame, _variant, random) => drawCrest(canvas, angle, frame / 6, random))),
        glint: bank.define("traffic:glint", { width: 7, height: 7, frames: 5 }, drawGlint),
        vapour: bank.define("traffic:vapour", { width: 9, height: 3, frames: 4 }, (canvas, frame) => {
            canvas.rect(frame, 1, 9 - frame * 2, 1, frame < 2 ? 8 : 7);
            canvas.rect(2 + frame, frame % 2 ? 0 : 2, Math.max(0, 4 - frame), 1, 6);
        }),
        jet: bank.define("traffic:jet", { width: 5, height: 13, frames: 4, variants: 2 }, (canvas, frame, _variant, random) =>
            canvas.map((x, y) => flameTone(y + 0.5, x - 2, 13, frame, random))),
        burner: [...perAngle, ...perAngle.map((angle) => angle + ANGLES)].map((angle) =>
            bank.define("traffic:burner" + angle, { width: 25, height: 17, frames: 4 },
                (canvas, frame, _variant, random) => drawBurner(canvas, angle, frame, random))),
        boot: bank.define("traffic:boot", { width: 8, height: 6, variants: ANGLES },
            (canvas, _frame, angle) => drawOnGround(canvas, angle, (along, across) => hollow(along, across, 1.7, 1.05, angle))),
        paw: bank.define("traffic:paw", { width: 6, height: 4, variants: ANGLES },
            (canvas, _frame, angle) => drawOnGround(canvas, angle, (along, across) => hollow(along, across, 1, 0.8, angle))),
        stain: print("stain", 8, 6, (along, across) =>
            Math.hypot(along / 1.7, across / 0.95) < 1 ? (across > 0.35 ? 4 : 5) : 0),
        tread: print("tread", 18, 12, (along, across) =>
            Math.abs(along) < 4 && Math.abs(across) < 2.2 && (along + 40) % 4 < 2.4 ? 5 : 0),
        tyre: print("tyre", 18, 12, (along, across) =>
            Math.abs(along) < 4 && Math.abs(across) < 1.4 && (along + across + 40) % 2.7 < 1.7 ? 5 : 0),
    };
}
