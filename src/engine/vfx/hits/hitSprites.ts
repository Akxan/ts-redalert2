import { createNoise, type IndexedCanvas } from "../core/IndexedCanvas";
import { createLobes, hitLobes } from "../core/kitSprites";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import { INK } from "../core/VfxPalette";
import type { VfxRandom } from "../core/VfxRandom";
const { steel, team, ink } = INK;
/** Reach of the rays of a star per picture, small and big. */
const RAYS = [[5, 4, 2, 1], [9, 7, 4, 2]];
/** Height of a flame in pixels per picture, and how far its tip leans. */
const LICK_HEIGHT = [8, 11, 12, 10];
const LICK_SWAY = [0, 1.2, 0, -1.4];
/** Radius of a cloud per picture, 1 = the size of its picture, and how much of it is torn open. */
const CLOUD = [[0.42, 0], [0.62, 0], [0.78, 0.08], [0.88, 0.28], [0.95, 0.48], [1, 0.66]];
/** Tones of clouds from the shadow to the light: smoke has depth, dust is pale. */
const SMOKE_TONES = [4, 5, 6, 7];
const DUST_TONES = [4, 6, 7, 8];
export interface HitSprites {
    /** Four-pointed stars, small and big, drawn in the tones 1 to 8. */
    star: readonly SpriteRef[];
    /** Flake of paint for `teamRow`. */
    flake: SpriteRef;
    /** Bullet on its way, two tones and a bright head. */
    streak: SpriteRef;
    /** Small flame on a wall, a hull or a uniform. */
    lick: SpriteRef;
    /** Clouds that swell and fall apart, small to big: smoke out of holes and engines, and dust of walls. */
    smoke: readonly SpriteRef[];
    dust: readonly SpriteRef[];
}
export function defineHitSprites(bank: SpriteBank): HitSprites {
    return {
        star: RAYS.map((reach, i) => bank.define("hits.star" + i, { width: reach[0] * 2 + 1, height: reach[0] * 2 + 1, frames: reach.length },
            (canvas, frame) => drawStar(canvas, reach[frame]))),
        flake: bank.define("hits.flake", { width: 5, height: 5, frames: 3, variants: 5 }, drawFlake),
        streak: bank.define("hits.streak", { width: 9, height: 1, frames: 3 }, (canvas, frame) => {
            for (let x = frame; x < canvas.width; x++) {
                canvas.set(x, 0, x === canvas.width - 1 ? 8 : x > 5 ? 7 : 5);
            }
        }),
        lick: bank.define("hits.lick", { width: 9, height: 13, frames: LICK_HEIGHT.length, variants: 3, lift: 6 }, drawLick),
        smoke: defineClouds(bank, "hits.smoke", [13, 25, 37], SMOKE_TONES),
        dust: defineClouds(bank, "hits.dust", [11, 21], DUST_TONES),
    };
}
function defineClouds(bank: SpriteBank, name: string, sizes: readonly number[], tones: readonly number[]): SpriteRef[] {
    return sizes.map((size, i) => bank.define(name + i, { width: size, height: size, frames: CLOUD.length, variants: 5 },
        (canvas, frame, _variant, random) => drawCloud(canvas, frame, random, tones)));
}
/** Rays with hollow sides, the core is the brightest. */
function drawStar(canvas: IndexedCanvas, reach: number): void {
    const middle = Math.floor(canvas.width / 2);
    canvas.map((x, y) => {
        const distance = (Math.sqrt(Math.abs(x - middle)) + Math.sqrt(Math.abs(y - middle))) / Math.sqrt(reach);
        return distance > 1 ? 0 : distance < 0.72 ? 8 : distance < 0.88 ? 7 : 6;
    });
}
function drawFlake(canvas: IndexedCanvas, frame: number, variant: number, random: VfxRandom): void {
    const isPainted = variant < 3;
    const [dark, light] = isPainted ? [team[1], team[3]] : [ink[4], steel[3]];
    const width = random.int(2, 4) - (frame === 2 ? 1 : 0);
    const height = frame === 1 ? 1 : random.int(1, 3);
    const x = Math.floor((canvas.width - width) / 2);
    const y = Math.floor((canvas.height - height) / 2);
    canvas.rect(x, y, width, height, isPainted ? team[2] : steel[1]);
    canvas.rect(x, y, width, 1, light);
    if (height > 1) {
        canvas.set(x + width - 1, y + height - 1, dark);
    }
}
function drawLick(canvas: IndexedCanvas, frame: number, variant: number, random: VfxRandom): void {
    const height = LICK_HEIGHT[frame] - variant * 2;
    const wide = random.range(2.6, 3.4);
    for (let y = 0; y < height; y++) {
        const up = y / height;
        const reach = wide * (up < 0.2 ? 0.7 + up * 1.5 : Math.pow((1 - up) / 0.8, 0.8));
        const middle = canvas.width / 2 + LICK_SWAY[frame] * up * up * 2;
        for (let x = Math.floor(middle - reach); x <= middle + reach; x++) {
            const side = Math.abs(x + 0.5 - middle) / Math.max(0.8, reach);
            if (side <= 1) {
                canvas.set(x, canvas.height - 1 - y, side > 0.72 || up > 0.75 ? 4 : side > 0.4 || up > 0.45 ? 6 : 8);
            }
        }
    }
}
/** Lumpy cloud in four clean tones, lit from the top left. It swells and is torn into rags. */
function drawCloud(canvas: IndexedCanvas, frame: number, random: VfxRandom, tones: readonly number[]): void {
    const [size, holes] = CLOUD[frame];
    const lobes = createLobes(random, 6);
    const noise = createNoise(random);
    const middle = canvas.width / 2;
    canvas.map((x, y) => {
        const right = (x + 0.5 - middle) / (middle * size);
        const down = (y + 0.5 - middle) / (middle * size);
        const hit = hitLobes(lobes, right, down);
        if (!hit || noise(x * 0.36, y * 0.36) < holes * (0.55 + 0.65 * Math.hypot(right, down))) {
            return 0;
        }
        const light = -0.5 * hit.nx - 0.7 * hit.ny - down * 0.8;
        return tones[light > 0.75 ? 3 : light > 0.1 ? 2 : light > -0.75 ? 1 : 0];
    });
}
