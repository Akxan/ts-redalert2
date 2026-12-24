import type * as THREE from "three";
import { MASTER_COLORS } from "@/engine/view3d/model/MasterPalette";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
/** Colours of the master palette from which skin is painted, and those of the owner. */
export const SKIN = [160, 184] as const;
const TEAM = [16, 32] as const;
/** The picture of a pack, as numbers of the master palette. */
export interface ModelPicture {
    at(x: number, y: number): number;
    /** Middle of a spot of one of these colours, so that nothing of its neighbours shows from afar. */
    find(colors: readonly number[]): readonly [number, number] | undefined;
}
export function readPicture({ image }: THREE.DataTexture): ModelPicture | undefined {
    const { data, width, height } = (image ?? {}) as { data?: ArrayLike<number>; width: number; height: number };
    if (!data) {
        return undefined;
    }
    const at = (x: number, y: number) => data[(Math.min(height - 1, Math.floor(y)) * width + Math.min(width - 1, Math.floor(x))) * 2];
    return {
        at,
        find: (colors) => {
            for (let y = 1; y < height - 1; y += 2) {
                for (let x = 1; x < width - 1; x += 2) {
                    if (colors.includes(at(x, y)) && [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => colors.includes(at(x + dx, y + dy))))) {
                        return [x + 0.5, y + 0.5];
                    }
                }
            }
            return undefined;
        },
    };
}
/** The few colours that shreds of cloth and fur can have, so that not every model takes a row of the palette: 0xRRGGBB. */
const CLOTHS = [0x5b6a34, 0x7d6237, 0x4a4540, 0x211f1d, 0xc9ccc6, 0x33537d, 0x7a2f24, 0xa9875a];
/** Parts that are dressed, and the bodies of animals. */
const DRESSED = /^(hips|chest|arm[LR]|thigh[LR]|rear|front|back)$/;
/** Every so many corners of a model is enough to see its colour. */
const EVERY = 5;
const cloths = new WeakMap<object, number>();
/** What the uniform of somebody or the fur of an animal is made of, one of a few colours. */
export function findCloth({ def: { parts }, source, range }: LoadedModel): number {
    const known = cloths.get(parts);
    if (known !== undefined) {
        return known;
    }
    const { aPart, aTexel } = source.attributes, index = source.index.array, read = readPicture(source.picture), [first, count] = range("", "detail"), sum = [0, 0, 0];
    let seen = 0;
    for (let i = first; read && i < first + count; i += EVERY) {
        const vertex = index[i], number = read.at(aTexel.array[vertex * 2], aTexel.array[vertex * 2 + 1]);
        if (DRESSED.test(parts[aPart.array[vertex * 4]].name) && !isIn(number, SKIN) && !isIn(number, TEAM)) {
            const color = MASTER_COLORS[number];
            [16, 8, 0].forEach((shift, axis) => (sum[axis] += (color >> shift) & 255));
            seen++;
        }
    }
    const away = (cloth: number) => [16, 8, 0].reduce((all, shift, axis) => all + (((cloth >> shift) & 255) - sum[axis] / seen) ** 2, 0);
    const cloth = seen ? CLOTHS.reduce((best, one) => away(one) < away(best) ? one : best) : CLOTHS[0];
    cloths.set(parts, cloth);
    return cloth;
}
function isIn(number: number, [from, to]: readonly [number, number]): boolean {
    return number >= from && number < to;
}
