import { createNoise, type IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
export interface ObjectSprites {
    /** Cartridge of a rifle, in the tones of a ramp. */
    brass: SpriteRef;
    /** Cartridge of a tank gun. */
    shell: SpriteRef;
    /** Empty magazine, in the colours of the master palette. */
    magazine: SpriteRef;
    /** Lump of soil, snow or concrete. */
    clod: SpriteRef;
    splinter: SpriteRef;
    leaf: SpriteRef;
    /** Hole of a bullet, seen from the game's angle. */
    mark: SpriteRef;
    /** Lump of mud that burst on the ground, seen from the game's angle. */
    splat: SpriteRef;
    /** Reflection of the sun on metal. */
    glint: SpriteRef;
    /** Points to the right. */
    tracer: SpriteRef;
    /** Fire of a rocket engine, points to the right with the hot end. */
    exhaust: SpriteRef;
    /** Smallest puff, for thin lines of smoke. */
    thread: SpriteRef;
}
export function defineObjectSprites(bank: SpriteBank): ObjectSprites {
    return {
        brass: bank.define("combatBrass", { width: 4, height: 2, frames: 3 }, (canvas, frame) => {
            const length = [4, 3, 2][frame];
            const start = frame === 0 ? 0 : 1;
            canvas.rect(start, 0, length, 1, 7);
            canvas.rect(start, 1, length, 1, 4);
            canvas.set(start, 0, 5);
            canvas.set(start, 1, 2);
        }),
        shell: bank.define("combatShell", { width: 7, height: 3, frames: 3 }, drawShell),
        magazine: bank.define("combatMagazine", { width: 6, height: 7, frames: 3 }, drawMagazine),
        clod: bank.define("combatClod", { width: 11, height: 9, frames: 3, variants: 8 }, drawClod),
        splinter: bank.define("combatSplinter", { width: 9, height: 3, frames: 3, variants: 5 }, (canvas, frame, _variant, random) => {
            const length = random.int(5, 9) - frame * 2;
            const start = Math.floor((9 - length) / 2);
            canvas.rect(start, 1, length, 1, 6);
            canvas.rect(start + 1, 2, Math.max(1, length - random.int(1, 3)), 1, 3);
            canvas.set(start + random.int(0, 2), 0, frame ? 0 : 7);
        }),
        leaf: bank.define("combatLeaf", { width: 4, height: 3, frames: 3, variants: 3 }, (canvas, frame, variant) => {
            const [light, dark] = [[INK.olive[4], INK.olive[2]], [INK.olive[3], INK.olive[1]], [INK.olive[5], INK.olive[3]]][variant];
            canvas.rect(0, 1, [4, 3, 2][frame], 1, light);
            canvas.rect(1, frame === 1 ? 0 : 2, 2, 1, dark);
        }),
        mark: bank.define("combatMark", { width: 7, height: 4, variants: 6 }, (canvas, _frame, _variant, random) => {
            const wide = random.int(1, 3);
            canvas.rect(2, 1, wide + 1, 2, 2);
            canvas.rect(2 + random.int(0, 1), 1, Math.max(1, wide - 1), 1, 1);
            canvas.rect(2, 3, wide, 1, 7);
            canvas.set(random.chance(0.5) ? 0 : 5, random.int(0, 3), 6);
            canvas.set(1, random.int(0, 2), 5);
        }),
        splat: bank.define("combatSplat", { width: 15, height: 8, variants: 6 }, (canvas, _frame, _variant, random) => drawSplat(canvas, random)),
        glint: bank.define("combatGlint", { width: 9, height: 9, frames: 5 }, (canvas, frame) => {
            const reach = [1, 3, 4, 2, 0][frame];
            canvas.rect(4 - reach, 4, reach * 2 + 1, 1, 7);
            canvas.rect(4, 4 - reach, 1, reach * 2 + 1, 7);
            if (frame > 0 && frame < 4) {
                canvas.rect(3, 3, 3, 3, 7);
                canvas.set(4, 4, 8);
            }
        }),
        tracer: bank.define("combatTracer", { width: 15, height: 1 }, (canvas) => {
            [3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 7, 8, 8, 8, 8].forEach((tone, x) => canvas.set(x, 0, tone));
        }),
        exhaust: bank.define("combatExhaust", { width: 13, height: 5, frames: 3, variants: 2 }, (canvas, frame, _variant, random) => {
            const length = 12 - frame * 2 - random.int(0, 2);
            for (let x = 0; x < length; x++) {
                const near = 1 - x / length;
                const half = near > 0.75 ? 2 : near > 0.4 ? 1 : 0;
                for (let y = -half; y <= half; y++) {
                    canvas.set(12 - x, 2 + y, Math.max(3, Math.round(8.5 - (1 - near) * 5 - Math.abs(y) * 1.2)));
                }
            }
        }),
        thread: bank.define("combatThread", { width: 8, height: 8, frames: 5, variants: 4 }, drawThread),
    };
}
/** A flat star with drops at the end of its rays. */
function drawSplat(canvas: IndexedCanvas, random: VfxRandom): void {
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const core = random.range(2, 3.2);
    const rays = random.int(5, 8);
    canvas.ellipse(cx, cy, core, core * 0.55, 4);
    for (let i = 0; i < rays; i++) {
        const angle = ((i + random.next() * 0.7) / rays) * Math.PI * 2;
        const reach = random.range(core + 0.5, cx);
        for (let way = core - 0.5; way <= reach; way += 0.5) {
            if (way < reach - 2 || way > reach - 1) {
                canvas.set(cx + Math.cos(angle) * way, cy + Math.sin(angle) * way * 0.5, 4);
            }
        }
    }
    canvas.map((x, y, tone) => !tone ? 0 : !canvas.get(x, y - 1) ? 6 : !canvas.get(x, y + 1) ? 2 : 4);
}
function drawThread(canvas: IndexedCanvas, frame: number, _variant: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const radius = [1.4, 2.1, 2.8, 3.3, 3.7][frame];
    const holes = [0, 0, 0.22, 0.42, 0.58][frame];
    canvas.map((x, y) => {
        const dx = (x + 0.5 - 4) / radius;
        const dy = (y + 0.5 - 4) / radius;
        const grain = noise(x * 0.9, y * 0.9 + frame);
        return Math.hypot(dx, dy) > 0.8 + grain * 0.4 || grain < holes ? 0 : Math.round(4.8 - dx * 1.5 - dy * 2.2);
    });
}
function drawShell(canvas: IndexedCanvas, frame: number): void {
    const length = [7, 5, 3][frame];
    const start = Math.floor((7 - length) / 2);
    [7, 5, 3].forEach((tone, y) => canvas.rect(start, y, length, 1, tone));
    // Rim at the bottom, black opening at the other end.
    [5, 3, 2].forEach((tone, y) => canvas.set(start, y, tone));
    canvas.set(start + (frame === 2 ? 1 : length - 1), 1, 1);
}
function drawMagazine(canvas: IndexedCanvas, frame: number): void {
    const width = [4, 3, 2][frame];
    for (let y = 0; y < 7; y++) {
        const bend = y > 4 ? 1 : 0;
        canvas.rect(bend, y, width, 1, INK.steel[y === 0 ? 2 : 0]);
        canvas.set(bend, y, INK.steel[2]);
        canvas.set(bend + width - 1, y, INK.ink[2]);
    }
    canvas.rect(1, 6, width, 1, INK.ink[1]);
}
function drawClod(canvas: IndexedCanvas, frame: number, _variant: number, random: VfxRandom): void {
    const size = random.range(2.2, 4.4);
    const lumps = Array.from({ length: 3 }, () => ({ x: random.spread(size * 0.55), y: random.spread(size * 0.35), radius: size * random.range(0.5, 0.8) }));
    const flat = [1, 0.8, 0.6][frame];
    canvas.map((x, y) => {
        let tone = 0;
        let front = 0;
        for (const lump of lumps) {
            const nx = (x + 0.5 - 5.5 - lump.x) / lump.radius;
            const ny = (y + 0.5 - 4.5 - lump.y * flat) / (lump.radius * flat);
            const nz = 1 - nx * nx - ny * ny;
            if (nz > front) {
                front = nz;
                tone = 4.4 - nx * 1.6 - ny * 2.3 + nz * 0.6;
            }
        }
        return front > 0 ? Math.min(7, Math.max(1, Math.round(tone))) : 0;
    });
}
