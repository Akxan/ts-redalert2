import { createNoise, type IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import type { VfxRandom } from "../../core/VfxRandom";
import { ANGLES, WEAR, drawOnGround } from "../trafficSprites";
/** Pictures of water, slush, blood and snow in the air and where they land. Tones 1 to 8, dark to light. */
export interface SplashSprites {
    /** Piece of a sheet of water that tears into strings. Points right, along its flight. */
    readonly veil: SpriteRef;
    /** Bright string that breaks into drops. Points right. */
    readonly strand: SpriteRef;
    readonly bead: SpriteRef;
    /** Both for something that lets no light through. */
    readonly thickStrand: SpriteRef;
    readonly thickBead: SpriteRef;
    /** Pieces of thin waves in shallow water, one per direction. */
    readonly wavelets: SpriteRef[];
    /** White water where something heavy cuts in. */
    readonly gush: SpriteRef;
    /** What a foot throws up in a puddle. */
    readonly crown: SpriteRef;
    /** Water around the legs of somebody who wades. */
    readonly collar: SpriteRef;
    /** Water that hits a unit. */
    readonly burst: SpriteRef;
    readonly dimple: SpriteRef;
    readonly bubble: SpriteRef;
    /** What is left of the foam where something went through a puddle. */
    readonly froth: SpriteRef;
    /** Wet place on dry ground that dries from its edge. */
    readonly spot: SpriteRef;
    /** Hole of a drop in snow. */
    readonly pit: SpriteRef;
    /** Fine water in the air behind something fast. */
    readonly haze: SpriteRef;
    /** Loose snow in the air, a lot and a little of it. */
    readonly powder: SpriteRef;
    readonly flurry: SpriteRef;
    /** Snow that is pushed along in front of a hull. */
    readonly roll: SpriteRef;
    /** Pressed snow from between the links of a track. */
    readonly slab: SpriteRef;
    readonly twinkle: SpriteRef;
    /** Deep prints in snow with the squeezed-up edge, variant = direction. */
    readonly deepBoot: SpriteRef;
    readonly deepPaw: SpriteRef;
    /** What wet and snowy soles, tracks and tyres print: variant = direction, the frames are worn off more and more. */
    readonly wet: Traces;
    readonly snowy: Traces;
}
export interface Traces {
    readonly sole: SpriteRef;
    readonly tread: SpriteRef;
    readonly tyre: SpriteRef;
}
/** Small pictures written down pixel by pixel. */
function paint(canvas: IndexedCanvas, picture: string[], shade: number = 0): void {
    picture.forEach((row, y) => [...row].forEach((tone, x) => canvas.set(x, y, tone === "." ? 0 : Number(tone) - shade)));
}
/** Smooth water with a bright front edge. It gets longer, tears along its flight into strings, and these into drops. */
function drawVeil(canvas: IndexedCanvas, age: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const cy = canvas.height / 2;
    const length = canvas.width * Math.min(1, 0.55 + age * 1.2);
    const start = (canvas.width - length) / 2;
    const width = cy * Math.min(1, 0.7 + age);
    canvas.map((x, y) => {
        const along = (x + 0.5 - start) / length;
        const across = (y + 0.5 - cy) / width;
        if (along <= 0 || along >= 1) {
            return 0;
        }
        const edge = Math.pow(Math.sin(Math.PI * Math.pow(along, 1.4)), 0.7) - Math.abs(across);
        // Each row is a string of its own.
        const thread = noise(y * 7.3 + 3, 5) * 0.75 + noise(x * 0.5 + age * 5, y * 2.1 + 40) * 0.25;
        if (edge < 0 || thread < age * 0.95 - 0.12) {
            return 0;
        }
        const glow = along * 0.75 + (thread - 0.5) * 0.35 - age * 0.1;
        return glow > 0.78 ? 8 : glow > 0.62 ? 7 : glow > 0.42 ? 6 : glow > 0.2 ? 5 : 4;
    });
}
/** @param shade Steps that it is darker */
function drawStrand(canvas: IndexedCanvas, frame: number, random: VfxRandom, shade: number): void {
    const y = canvas.height >> 1;
    const head = canvas.width - 1;
    const length = [4, 7, 8, 7, 5, 2][frame];
    for (let i = 0; i < length; i++) {
        if (frame < 3 || i < 2 || random.chance(0.6)) {
            canvas.set(head - i, y, (i < 2 ? 8 : i < 5 ? 7 : 6) - shade);
        }
    }
    if (frame < 5) {
        canvas.set(head - 1, y + 1, 6 - shade);
        canvas.set(head - 2, y + 1, frame < 4 ? 6 - shade : 0);
    }
}
function drawBead(canvas: IndexedCanvas, frame: number, shade: number): void {
    const pictures = [
        [".87", "765", "65."],
        ["87.", "65.", "..."],
        ["8..", "6..", "..."],
        ["7..", "...", "..."],
    ];
    paint(canvas, pictures[frame], shade);
}
/** Lumps of white water that boil up and sink again. */
function drawGush(canvas: IndexedCanvas, age: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const base = canvas.height - 1.5;
    const swell = Math.sin(Math.PI * Math.min(1, 0.22 + age * 0.85));
    const count = 4;
    const tops = Array.from({ length: count }, () => random.range(0.55, 1));
    canvas.map((x, y) => {
        const place = ((x + 0.5) / canvas.width) * count;
        const lump = Math.min(count - 1, Math.floor(place));
        const inside = 1 - Math.abs(place - lump - 0.5) * 1.5;
        const side = 1 - Math.abs((x + 0.5) / canvas.width - 0.5) * 1.5;
        const top = base - canvas.height * 0.86 * tops[lump] * swell * inside * side;
        const flat = y - base;
        if (y < top - 0.5 || flat > 1.2 * side || noise(x * 0.6, y * 0.9) < age * 0.75 - 0.12) {
            return 0;
        }
        const depth = y - top;
        return depth < 1 ? 8 : depth < 2.2 ? 7 : flat > 0.4 ? 5 : noise(x * 0.8 + 9, y * 0.8) > 0.55 ? 7 : 6;
    });
}
/** Jets that stand on a widening ring and fall back into it, each at its own height. */
function drawCrown(canvas: IndexedCanvas, frame: number, frames: number, random: VfxRandom): void {
    const cx = canvas.width / 2;
    const base = canvas.height - 3;
    const age = (frame + 0.7) / frames;
    const radius = 1.6 + age * 4.4;
    const jets = 7;
    const turn = random.next() * Math.PI;
    for (let i = 0; i < 26; i++) {
        const angle = (i / 26) * Math.PI * 2;
        const isFront = Math.sin(angle) > 0;
        if (age < 0.55 || random.chance(1.5 - age * 1.3)) {
            canvas.set(cx + Math.cos(angle) * radius, base + Math.sin(angle) * radius * 0.45, isFront ? (age < 0.7 ? 7 : 6) : 5);
        }
    }
    for (let i = 0; i < jets; i++) {
        const angle = turn + ((i + random.spread(0.25)) / jets) * Math.PI * 2;
        const reach = random.range(0.65, 1.1);
        const height = Math.max(0, 4 * age * (1 - age)) * canvas.height * 0.62 * reach;
        const x = cx + Math.cos(angle) * radius * (0.85 + 0.3 * age);
        const y = base + Math.sin(angle) * radius * 0.45;
        if (age < 0.45) {
            for (let h = 0; h < height; h++) {
                canvas.set(x, y - h, h > height * 0.5 ? 7 : 6);
            }
        }
        canvas.set(x, y - height, age < 0.6 ? 8 : 7);
    }
}
/** Ring of disturbed water with foam on the side of the viewer. */
function drawCollar(canvas: IndexedCanvas, age: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const radius = 2.6 + age * 3;
    canvas.map((x, y) => {
        const dx = x + 0.5 - canvas.width / 2;
        const dy = (y + 0.5 - canvas.height / 2) * 2;
        const offset = Math.abs(Math.hypot(dx, dy) - radius);
        const angle = Math.atan2(dy, dx);
        if (offset > 1.15 - age * 0.35 || noise(angle * 2.2 + 12, 3) < age * 0.6 - 0.05) {
            return 0;
        }
        return dy > 0 ? (age < 0.5 ? 8 : 7) : 5;
    });
}
/** Drops that fly off to both sides of the place that was hit, and run down it. */
function drawBurst(canvas: IndexedCanvas, frame: number, frames: number, random: VfxRandom): void {
    const cx = canvas.width / 2;
    const cy = canvas.height * 0.42;
    const t = (frame + 0.8) / frames;
    if (t < 0.4) {
        const radius = 1.5 + t * 4;
        canvas.ellipse(cx, cy, radius, radius * 0.8, 6);
        canvas.ellipse(cx - 0.5, cy - 0.5, radius * 0.65, radius * 0.5, 8);
    }
    for (let i = 0; i < 11; i++) {
        const angle = random.range(-0.25, 1.25) * Math.PI;
        const speed = random.range(0.45, 1) * cx;
        const x = cx + Math.cos(angle) * speed * t * 1.1;
        const y = cy - Math.sin(angle) * speed * t * 0.9 + canvas.height * 0.62 * t * t;
        const tone = t < 0.35 ? 8 : t < 0.7 ? 7 : 6;
        canvas.set(x, y, tone);
        if (t < 0.6) {
            canvas.set(x - Math.cos(angle), y + Math.sin(angle), tone - 1);
        }
    }
}
/** Ring that a drop makes in water. */
function drawDimple(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    if (!frame) {
        canvas.rect(Math.floor(cx) - 1, Math.floor(cy), 3, 1, 7);
        canvas.set(cx, cy - 1, 8);
        return;
    }
    const radius = 0.7 + frame;
    canvas.map((x, y) => {
        const dx = x + 0.5 - cx;
        const dy = (y + 0.5 - cy) * 2;
        const isGap = random.chance(frame * 0.13);
        return Math.abs(Math.hypot(dx, dy) - radius) > 0.75 || isGap ? 0 : dy > 0 ? (frame < 3 ? 7 : 6) : 5;
    });
}
function drawWavelet(canvas: IndexedCanvas, angle: number, age: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const length = 3.6 + 1.6 * age;
    const bow = random.range(0.03, 0.06);
    drawOnGround(canvas, angle, (along, across) => {
        const offset = across + bow * along * along;
        if (Math.abs(along) > length || offset < -1.1 || offset > 0.55 || noise(along * 0.9 + 20, 3) < age * 0.75) {
            return 0;
        }
        return offset > -0.4 ? (age < 0.3 ? 7 : age < 0.65 ? 6 : 5) : 4;
    });
}
function drawBubble(canvas: IndexedCanvas, frame: number): void {
    const pictures = [
        ["....", ".6..", "...."],
        [".7..", "65..", "...."],
        [".78.", "6..6", ".55."],
        [".78.", "6..6", ".55."],
        ["7..7", "....", "6..6"],
    ];
    paint(canvas, pictures[frame]);
}
/** Curved lines that drift apart, get shorter and break, seen from above. */
function drawFroth(canvas: IndexedCanvas, age: number, random: VfxRandom): void {
    for (let i = 0; i < 4; i++) {
        const place = random.next() * Math.PI * 2;
        const far = random.next() * (0.35 + 0.3 * age);
        const cx = canvas.width * (0.5 + 0.5 * far * Math.cos(place));
        const cy = canvas.height * (0.5 + 0.5 * far * Math.sin(place));
        const radius = random.range(1.6, 3.6) * (1 + 0.5 * age);
        const from = random.next() * Math.PI * 2;
        const length = random.range(1.6, 3.4) * (1 - 0.75 * age);
        const steps = Math.ceil(length * radius * 1.4);
        for (let k = 0; k <= steps; k++) {
            const angle = from + (k / steps) * length;
            if (random.chance(1.15 - age * 0.7)) {
                canvas.set(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius * 0.5, age < 0.25 ? 7 : age < 0.6 ? 6 : 5);
            }
        }
    }
}
/** @param dried Share that is gone, from the edge inwards */
function drawSpot(canvas: IndexedCanvas, dried: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const radius = random.range(1.6, canvas.width / 2 - 0.6);
    canvas.map((x, y) => {
        const dx = x + 0.5 - canvas.width / 2;
        const dy = (y + 0.5 - canvas.height / 2) * random.range(2, 2.2);
        const rest = 1 - Math.hypot(dx, dy) / radius - dried;
        return rest + (noise(x * 0.8, y * 1.1) - 0.5) * 0.7 > 0 ? (rest > 0.35 ? 2 : 3) : 0;
    });
}
/** @param filled 0 = fresh, 1 = the snow has closed it */
function drawPit(canvas: IndexedCanvas, filled: number, random: VfxRandom): void {
    const cx = canvas.width / 2 + random.spread(0.4);
    const cy = canvas.height / 2;
    const radius = random.range(0.9, 1.7);
    canvas.map((x, y) => {
        const dx = x + 0.5 - cx;
        const dy = (y + 0.5 - cy) * 1.7;
        const distance = Math.hypot(dx, dy);
        if (distance < radius) {
            return dx + dy < 0 ? 1 + Math.round(filled * 3) : 3 + Math.round(filled * 2);
        }
        return distance < radius + 1 && dx + dy > 0.4 && filled < 0.7 ? 8 : 0;
    });
}
/** Fine water in the air: low and dense at first, then wide and torn. The tones are the light that it adds. */
function drawHaze(canvas: IndexedCanvas, age: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const half = canvas.width * (0.26 + 0.24 * Math.sqrt(age));
    const height = canvas.height * (0.5 + 0.5 * Math.sqrt(age));
    const lean = random.spread(0.35);
    canvas.map((x, y) => {
        const up = (canvas.height - 0.5 - y) / height;
        const aside = (x + 0.5 - canvas.width / 2) / half - lean * up;
        const away = up < 0.25 ? 3 * (0.25 - up) : 0.9 * (up - 0.25);
        const dense = 1.1 - aside * aside - away + (noise(x * 0.24, y * 0.42 + age * 2) - 0.5) * 1.3 - age * 0.95;
        return dense < 0.12 ? 0 : dense < 0.34 ? 2 : dense < 0.56 ? 3 : dense < 0.8 ? 4 : dense < 1.05 ? 5 : 6;
    });
}
/** Loose snow in the air: few round lumps in clean tones, that lose their edge and then fall apart. */
function drawPowder(canvas: IndexedCanvas, age: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const half = canvas.width * (0.24 + 0.24 * Math.sqrt(age));
    const base = canvas.height * 0.5 + half * 0.3;
    const lobes = Array.from({ length: 4 }, (_, i) => {
        const side = (i + 0.5) / 2 - 1;
        return {
            x: canvas.width / 2 + (side + random.spread(0.2)) * half * 0.72,
            y: base - half * (0.1 + random.range(0, 0.4) * (1 - side * side)),
            radius: half * (0.52 - Math.abs(side) * 0.16) * random.range(0.85, 1.12),
        };
    });
    canvas.map((x, y) => {
        let light = -1;
        for (const lobe of lobes) {
            const nx = (x + 0.5 - lobe.x) / lobe.radius;
            const ny = ((y + 0.5 - lobe.y) / lobe.radius) * (y > lobe.y ? 1.5 : 1.1);
            const rest = 1 - nx * nx - ny * ny;
            light = rest > 0 ? Math.max(light, 0.42 * Math.sqrt(rest) - 0.45 * nx - 0.62 * ny) : light;
        }
        return light < -0.35 || light === -1 || noise(x * 0.42, y * 0.6) < Math.max(0, age - 0.25) * 1.1 ? 0
            : light > 0.45 ? 8 : light > 0.1 ? 7 : light > -0.12 ? 6 : 5;
    });
}
/** Heap that is pushed up, topples and falls apart. Light from the top left. */
function drawRoll(canvas: IndexedCanvas, age: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const base = canvas.height - 1;
    const lobes = Array.from({ length: 4 }, (_, i) => ({
        x: canvas.width * (0.2 + i * 0.2) + random.spread(1.2),
        radius: canvas.width * random.range(0.13, 0.2) * (0.75 + 0.6 * Math.sin(Math.PI * Math.min(1, 0.25 + age))),
    }));
    canvas.map((x, y) => {
        let light = -1;
        for (const lobe of lobes) {
            const nx = (x + 0.5 - lobe.x) / lobe.radius;
            const ny = (y + 0.5 - (base - lobe.radius * 0.55 * (1 - age * 0.5))) / (lobe.radius * 0.85);
            const rest = 1 - nx * nx - ny * ny;
            light = rest > 0 ? Math.max(light, 0.5 - 0.35 * nx - 0.55 * ny) : light;
        }
        return light < 0 || noise(x * 0.55, y * 0.75) < age * 0.85 - 0.25 ? 0 : light > 0.72 ? 8 : light > 0.42 ? 7 : light > 0.18 ? 6 : 4;
    });
}
function drawSlab(canvas: IndexedCanvas, variant: number): void {
    const pictures = [
        ["88877.", "766665", "4.4.44"],
        [".8877.", "776665", ".4.44."],
        ["887...", "77665.", ".4.44."],
        ["..88..", ".7766.", ".4.45."],
    ];
    paint(canvas, pictures[variant]);
}
/** Flake that turns in the light. */
function drawTwinkle(canvas: IndexedCanvas, frame: number): void {
    const center = canvas.width >> 1;
    const size = [0, 1, 0, -1, 0, -1][frame];
    if (size >= 0) {
        canvas.set(center, center, size ? 8 : 7);
    }
    for (let i = 1; i <= size; i++) {
        canvas.set(center - i, center, 6);
        canvas.set(center + i, center, 6);
        canvas.set(center, center - i, 6);
        canvas.set(center, center + i, 6);
    }
}
/** Hollow in snow. Its far edge lies in the shade, the snow that was squeezed out catches the light. */
function drawDeepPrint(canvas: IndexedCanvas, angle: number, length: number, width: number): void {
    const direction = (angle / ANGLES) * Math.PI;
    drawOnGround(canvas, angle, (along, across) => {
        const distance = Math.hypot(along / length, across / width);
        const x = along * Math.cos(direction) - across * Math.sin(direction);
        const z = along * Math.sin(direction) + across * Math.cos(direction);
        if (distance < 1) {
            return x + z > 0.7 ? 4 : 1;
        }
        return distance < 1.62 && x + z > 0.2 ? 8 : 0;
    });
}
/** @param dark Tone in the hollows, on the side of the light */
function defineTraces(bank: SpriteBank, name: string, bright: number, dark: number): Traces {
    const print = (part: string, width: number, height: number, draw: (canvas: IndexedCanvas, angle: number, wear: number, random: VfxRandom) => void) =>
        bank.define(`splash:${name}${part}`, { width, height, frames: WEAR.length, variants: ANGLES }, (canvas, stage, angle, random) => {
            draw(canvas, angle, WEAR[stage], random);
            canvas.map((x, y, tone) => !tone ? 0 : canvas.get(x, y - 1) ? tone : dark);
        });
    /** Crumbles away. */
    const track = (isInside: (along: number, across: number) => boolean) => (canvas: IndexedCanvas, angle: number, wear: number, random: VfxRandom) => {
        const noise = createNoise(random);
        drawOnGround(canvas, angle, (along, across) => isInside(along, across) ? bright : 0);
        canvas.map((x, y, tone) => noise(x * 0.55, y * 0.8) < wear ? 0 : tone);
    };
    return {
        // A sole is only a few pixels long, its print gets smaller.
        sole: print("Sole", 8, 6, (canvas, angle, wear) => drawOnGround(canvas, angle,
            (along, across) => Math.hypot(along / (2 - wear), across / (1.15 - 0.6 * wear)) < 1 ? bright : 0)),
        tread: print("Tread", 18, 12, track((along, across) => Math.abs(along) < 4 && Math.abs(across) < 2.2 && (along + 40) % 4 < 2.6)),
        tyre: print("Tyre", 18, 12, track((along, across) =>
            Math.abs(along) < 4 && Math.abs(across) < 1.4 && (along + across + 40) % 2.7 < 1.9)),
    };
}
export function defineSplashSprites(bank: SpriteBank): SplashSprites {
    const define = bank.define.bind(bank);
    return {
        veil: define("splash:veil", { width: 11, height: 6, frames: 8, variants: 6 },
            (canvas, frame, _variant, random) => drawVeil(canvas, frame / 8, random)),
        strand: define("splash:strand", { width: 9, height: 3, frames: 6, variants: 4 },
            (canvas, frame, _variant, random) => drawStrand(canvas, frame, random, 0)),
        bead: define("splash:bead", { width: 3, height: 3, frames: 4 }, (canvas, frame) => drawBead(canvas, frame, 0)),
        thickStrand: define("splash:thickStrand", { width: 9, height: 3, frames: 6, variants: 4 },
            (canvas, frame, _variant, random) => drawStrand(canvas, frame, random, 2)),
        thickBead: define("splash:thickBead", { width: 3, height: 3, frames: 4 }, (canvas, frame) => drawBead(canvas, frame, 2)),
        wavelets: Array.from({ length: ANGLES }, (_, angle) => define("splash:wavelet" + angle, { width: 15, height: 9, frames: 6, variants: 2 },
            (canvas, frame, _variant, random) => drawWavelet(canvas, angle, frame / 6, random))),
        gush: define("splash:gush", { width: 17, height: 9, frames: 6, variants: 4, lift: 3 },
            (canvas, frame, _variant, random) => drawGush(canvas, frame / 5, random)),
        crown: define("splash:crown", { width: 15, height: 13, frames: 7, variants: 5, lift: 4 },
            (canvas, frame, _variant, random) => drawCrown(canvas, frame, 7, random)),
        collar: define("splash:collar", { width: 15, height: 8, frames: 5, variants: 3 },
            (canvas, frame, _variant, random) => drawCollar(canvas, frame / 4, random)),
        burst: define("splash:burst", { width: 19, height: 15, frames: 6, variants: 4 },
            (canvas, frame, _variant, random) => drawBurst(canvas, frame, 6, random)),
        dimple: define("splash:dimple", { width: 11, height: 5, frames: 5, variants: 2 },
            (canvas, frame, _variant, random) => drawDimple(canvas, frame, random)),
        bubble: define("splash:bubble", { width: 4, height: 3, frames: 5 }, drawBubble),
        froth: define("splash:froth", { width: 19, height: 9, frames: 7, variants: 5 },
            (canvas, frame, _variant, random) => drawFroth(canvas, frame / 7, random)),
        spot: define("splash:spot", { width: 9, height: 5, frames: 6, variants: 8 },
            (canvas, frame, _variant, random) => drawSpot(canvas, frame * 0.13, random)),
        pit: define("splash:pit", { width: 6, height: 5, frames: 5, variants: 4 },
            (canvas, frame, _variant, random) => drawPit(canvas, frame / 4, random)),
        haze: define("splash:haze", { width: 30, height: 15, frames: 9, variants: 5, lift: 6 },
            (canvas, frame, _variant, random) => drawHaze(canvas, frame / 9, random)),
        powder: define("splash:powder", { width: 26, height: 18, frames: 9, variants: 5, lift: 4 },
            (canvas, frame, _variant, random) => drawPowder(canvas, frame / 8, random)),
        flurry: define("splash:flurry", { width: 13, height: 10, frames: 7, variants: 5, lift: 2 },
            (canvas, frame, _variant, random) => drawPowder(canvas, frame / 6, random)),
        roll: define("splash:roll", { width: 18, height: 10, frames: 6, variants: 5, lift: 3 },
            (canvas, frame, _variant, random) => drawRoll(canvas, frame / 5, random)),
        slab: define("splash:slab", { width: 6, height: 3, variants: 4 }, (canvas, _frame, variant) => drawSlab(canvas, variant)),
        twinkle: define("splash:twinkle", { width: 3, height: 3, frames: 6 }, drawTwinkle),
        deepBoot: define("splash:deepBoot", { width: 11, height: 8, variants: ANGLES },
            (canvas, _frame, angle) => drawDeepPrint(canvas, angle, 2.1, 1.25)),
        deepPaw: define("splash:deepPaw", { width: 8, height: 6, variants: ANGLES },
            (canvas, _frame, angle) => drawDeepPrint(canvas, angle, 1.3, 1)),
        wet: defineTraces(bank, "wet", 3, 2),
        snowy: defineTraces(bank, "snowy", 7, 5),
    };
}
