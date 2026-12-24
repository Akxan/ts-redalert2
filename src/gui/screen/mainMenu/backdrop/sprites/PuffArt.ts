import { Bitmap } from "../Bitmap";
import { BAYER8, CLEAR, EARTH, FIRE, SMOKE, SNOW } from "../Palette";
import type { Noise } from "../Noise";
import type { Random } from "../Random";
const RADII = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18] as const;
const VARIANTS = 3;
const STAGES = 5;
export const MAX_PUFF_RADIUS = RADII[RADII.length - 1];
const slotOfRadius = Uint8Array.from({ length: MAX_PUFF_RADIUS + 1 }, (_, r) => {
    let slot = 0;
    RADII.forEach((radius, i) => {
        if (Math.abs(radius - r) < Math.abs(RADII[slot] - r)) {
            slot = i;
        }
    });
    return slot;
});
const tones = (...colors: number[]): Uint8Array => Uint8Array.from(colors);
/** What a puff is made of: colours of its four tones from young to old, and how long it glows by itself. */
export interface PuffLook {
    readonly steps: readonly Uint8Array[];
    /** Share of its life during which it is brighter than its surroundings. */
    readonly glow: number;
}
export enum PuffKind {
    Fire = 0,
    /** Oily smoke of burning wrecks. */
    Soot = 1,
    Smoke = 2,
    Dust = 3,
    Steam = 4,
    /** Snow blown up by feet, tracks and shells. */
    Powder = 5,
    Mist = 6
}
export const PUFF_LOOKS: readonly PuffLook[] = [
    {
        glow: 0.62,
        steps: [
            tones(FIRE + 6, FIRE + 6, FIRE + 5, FIRE + 4),
            tones(FIRE + 6, FIRE + 5, FIRE + 4, FIRE + 3),
            tones(FIRE + 5, FIRE + 4, FIRE + 3, FIRE + 2),
            tones(FIRE + 4, FIRE + 3, FIRE + 2, FIRE + 1),
            tones(FIRE + 3, FIRE + 2, FIRE + 1, SMOKE + 1),
            tones(FIRE + 1, SMOKE + 2, SMOKE + 1, SMOKE),
            tones(SMOKE + 3, SMOKE + 2, SMOKE + 1, SMOKE + 1),
            tones(SMOKE + 4, SMOKE + 3, SMOKE + 2, SMOKE + 1),
        ],
    },
    { glow: 0, steps: [tones(SMOKE + 3, SMOKE + 2, SMOKE + 1, SMOKE), tones(SMOKE + 4, SMOKE + 3, SMOKE + 2, SMOKE + 1), tones(SMOKE + 4, SMOKE + 3, SMOKE + 3, SMOKE + 2)] },
    { glow: 0, steps: [tones(SMOKE + 6, SMOKE + 5, SMOKE + 4, SMOKE + 3), tones(SMOKE + 6, SMOKE + 5, SMOKE + 5, SMOKE + 4)] },
    { glow: 0, steps: [tones(EARTH + 4, EARTH + 3, EARTH + 2, EARTH + 1), tones(EARTH + 5, EARTH + 4, EARTH + 3, EARTH + 2)] },
    { glow: 0, steps: [tones(SNOW + 4, SNOW + 3, SNOW + 2, SNOW + 1)] },
    { glow: 0, steps: [tones(SNOW + 4, SNOW + 4, SNOW + 3, SNOW + 2)] },
    { glow: 0, steps: [tones(SMOKE + 6, SNOW + 2, SNOW + 1, SNOW)] },
];
interface Lobe {
    readonly x: number;
    readonly y: number;
    readonly r: number;
}
/** Billowing blobs in tones 0 (bright) .. 3 (dark), ready in all sizes and stages of falling apart. */
export class PuffArt {
    private readonly balls: Bitmap[] = [];
    private readonly cores: Bitmap[] = [];
    constructor(private readonly random: Random, private readonly light: number) {
    }
    *build(): Generator<void> {
        for (const radius of RADII) {
            for (let variant = 0; variant < VARIANTS; variant++) {
                const lobes = this.shape(radius);
                for (let stage = 0; stage < STAGES; stage++) {
                    this.balls.push(this.paint(radius, lobes, stage, false));
                    this.cores.push(this.paint(radius, lobes, stage, true));
                }
            }
            yield;
        }
    }
    /** @param worn 0 dense .. 1 almost gone */
    get(radius: number, variant: number, worn: number, core: boolean): Bitmap {
        const slot = slotOfRadius[Math.min(MAX_PUFF_RADIUS, Math.max(0, Math.round(radius)))];
        const stage = Math.min(STAGES - 1, Math.max(0, Math.floor(worn * STAGES)));
        return (core ? this.cores : this.balls)[(slot * VARIANTS + (variant % VARIANTS)) * STAGES + stage];
    }
    private shape(radius: number): Lobe[] {
        const lobes: Lobe[] = [{ x: 0, y: 0, r: radius * 0.74 }];
        if (radius < 3) {
            return [{ x: 0, y: 0, r: radius }];
        }
        const count = radius < 6 ? 4 : 6;
        const turn = this.random.range(0, Math.PI * 2);
        for (let i = 0; i < count; i++) {
            const angle = turn + (i / count) * Math.PI * 2 + this.random.range(-0.3, 0.3);
            const r = radius * this.random.range(0.34, 0.5);
            lobes.push({ x: Math.cos(angle) * (radius - r), y: Math.sin(angle) * (radius - r) * 0.92, r });
        }
        return lobes;
    }
    private paint(radius: number, lobes: readonly Lobe[], stage: number, core: boolean): Bitmap {
        const size = radius * 2 + 1;
        const out = new Bitmap(size, size);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const px = x - radius;
                const py = y - radius;
                let height = -1;
                let shade = 0;
                for (const lobe of lobes) {
                    const nx = (px - lobe.x) / (lobe.r + 0.35);
                    const ny = (py - lobe.y) / (lobe.r + 0.35);
                    const flat = nx * nx + ny * ny;
                    if (flat < 1) {
                        const nz = Math.sqrt(1 - flat);
                        const top = nz * lobe.r + (lobe === lobes[0] ? 0 : radius * 0.12);
                        if (top > height) {
                            height = top;
                            shade = nx * this.light * 0.55 - ny * 0.72 + nz * 0.42;
                        }
                    }
                }
                if (height < 0) {
                    continue;
                }
                const dither = BAYER8[((y & 7) << 3) | (x & 7)] / 64;
                const distance = Math.hypot(px, py) / (radius + 0.5);
                const wear = stage / STAGES;
                if (stage > 0 && (1 - distance) * 0.75 + (dither - 0.5) * 0.55 + 0.14 < wear) {
                    continue;
                }
                const tone = core
                    ? distance * 3.6 + (dither - 0.5) * 0.9 - shade * 0.5
                    : 1.9 - shade * 2.1 + (dither - 0.5) * 0.7;
                out.data[y * size + x] = Math.min(3, Math.max(0, Math.floor(tone)));
            }
        }
        return out;
    }
}
/** A flame made of noise that streams upwards, so its tongues lick, tear off and never repeat. */
export class Flame {
    readonly bitmap: Bitmap;
    private rise = 0;
    constructor(width: number, height: number, private readonly noise: Noise, private readonly offset: number) {
        this.bitmap = new Bitmap(width, height);
        this.step(0);
    }
    /** @param lean pixels that the tip bends with the wind */
    step(lean: number): void {
        const { width, height, data } = this.bitmap;
        const { noise, offset } = this;
        this.rise += 0.62;
        const middle = (width - 1) / 2;
        const grain = 2.6 + width * 0.09;
        for (let y = 0; y < height; y++) {
            const up = 1 - (y + 1) / height;
            const bend = lean * up * up + (noise.at(offset + 7, up * 2 - this.rise * 0.23) - 0.5) * up * width * 0.5;
            for (let x = 0; x < width; x++) {
                const across = (x - middle - bend) / (middle + 0.6);
                const lick = noise.at(offset + (x - bend) / grain, (y + this.rise * 4.4) / (grain * 1.5));
                const heat = 1.12 - up * 1.05 - across * across * (0.75 + up * 0.9) + (lick - 0.5) * (0.55 + up * 1.35);
                data[y * width + x] = heat < 0.3 ? CLEAR : FIRE + 2 + Math.min(4, Math.floor((heat - 0.3) * 6.2));
            }
        }
    }
}
