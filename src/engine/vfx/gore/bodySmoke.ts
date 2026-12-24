import type { IndexedCanvas } from "../core/IndexedCanvas";
import { ParticleType } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
import type { VfxRandom } from "../core/VfxRandom";
interface Smokes {
    /** Thin smoke, steam or fumes around somebody, depending on the palette row. */
    readonly strand: ParticleType;
    /** What a falling body blows out from below itself. */
    readonly dust: ParticleType;
}
const STRAND_FRAMES = 9;
const DUST_FRAMES = 6;
const types = new WeakMap<VfxContext, Smokes>();
/** Curls upwards, comes off at the lower end and is torn to shreds. */
function drawStrand(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const { width, height } = canvas;
    const age = frame / (STRAND_FRAMES - 1);
    const swing = random.sign() * random.range(1.7, 2.8);
    const phase = random.next() * Math.PI * 2;
    const from = Math.max(0, age * 1.5 - 0.6);
    const to = Math.min(1, 0.35 + age * 1.4);
    canvas.map((x, y) => {
        const up = 1 - (y + 0.5) / height;
        const isTorn = Math.sin(up * 13 + phase * 3) < age * 2.2 - 1.2;
        if (up < from || up > to || isTorn) {
            return 0;
        }
        const middle = width / 2 + Math.sin(up * 6.5 + phase + age * 2.5) * swing * (0.25 + up * 0.75);
        const half = 1.35 * Math.sqrt(Math.sin((Math.PI * (up - from)) / (to - from))) * (1 - age * 0.35);
        const aside = x + 0.5 - middle;
        return Math.abs(aside) > half ? 0 : aside < 0 ? 6 : 4;
    });
}
/** A few flat heaps that drift apart and dry up. */
function drawDust(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const { width, height } = canvas;
    const age = frame / (DUST_FRAMES - 1);
    const size = width * (0.13 + 0.1 * Math.min(1, age * 2.5)) * (1 - Math.max(0, age - 0.4) * 1.2);
    const heaps = [-1, 0, 1].map((side) => ({
        x: width / 2 + side * width * (0.12 + 0.16 * age) + random.spread(0.6), y: height * 0.62 - (side ? 0 : 1) + random.spread(0.6),
        size: size * random.range(0.7, 1.1),
    }));
    canvas.map((x, y) => {
        let light = -Infinity;
        for (const heap of heaps) {
            const dx = (x + 0.5 - heap.x) / heap.size;
            const dy = (y + 0.5 - heap.y) / (heap.size * 0.75);
            if (dx * dx + dy * dy < 1) {
                light = Math.max(light, -dx - dy * 1.3);
            }
        }
        return light > 0.6 ? 6 : light > -0.4 ? 5 : light > -Infinity ? 4 : 0;
    });
}
export function getSmokes(ctx: VfxContext): Smokes {
    let smokes = types.get(ctx);
    if (!smokes) {
        const { palette, sprites } = ctx;
        const strand = sprites.define("gore-strand", { width: 11, height: 17, frames: STRAND_FRAMES, variants: 4, lift: 5 },
            (canvas, frame, _variant, random) => drawStrand(canvas, frame, random));
        const dust = sprites.define("gore-dust", { width: 13, height: 9, frames: DUST_FRAMES, variants: 3, lift: 2 },
            (canvas, frame, _variant, random) => drawDust(canvas, frame, random));
        const palettes = [palette.row("smoke")];
        smokes = {
            strand: new ParticleType({ sprite: strand, palettes, life: [0.6, 1.3], drag: 1.2, gravity: -40, wind: 0.7, jitter: 40, nearer: 6, priority: 0 }),
            dust: new ParticleType({ sprite: dust, palettes, life: [0.3, 0.6], drag: 4, wind: 0.4, nearer: 3, priority: 0 }),
        };
        types.set(ctx, smokes);
    }
    return smokes;
}
