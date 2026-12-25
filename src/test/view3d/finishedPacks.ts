import { join } from 'node:path';
import type { LoadedModel, ModelLibrary, Paint } from '@/engine/view3d/model/ModelLibrary';
import { parseModelPack, type PackIndex } from '@/engine/view3d/model/ModelPack';
import { createSizes, halve } from '@/engine/view3d/model/readPicture';
import { readPack } from '../../../scripts/models/lib/container.mjs';
import { readList } from '../../../scripts/models/lib/list.mjs';

/** A workspace whose packs are not built yet can be tested with those of another place. */
const FOLDER = process.env.RA2_MODELS ?? join(import.meta.dir, '../../../public/res/models');
interface FinishedPack {
    name: string;
    /** The source it was built from. */
    family: string;
    models: string[];
}
/** The packs of the game as `build.mjs` has written them. */
export const FINISHED: FinishedPack[] = readList(FOLDER).map(({ name, from, models }: { name: string; from?: string; models: Record<string, string> }) => ({ name, family: from ?? name, models: Object.keys(models) }));
/** Whether these sources have been built. Tests that need them are left out otherwise. */
export const hasFinished = (...families: string[]): boolean => families.every((name) => FINISHED.some(({ family }) => family === name));
export const readIndex = (name: string): PackIndex => JSON.parse(readPack(FOLDER, name).json);
/** Puts all models of some sources into a library, without their colours. */
export function addFinished(library: ModelLibrary, ...families: string[]): void {
    for (const { name } of FINISHED.filter(({ family }) => families.includes(family))) {
        const { json, bin } = readPack(FOLDER, name);
        library.add(name, parseModelPack(name, json, Uint8Array.from(bin).buffer), { width: 2, height: 2, levels: [new Uint8Array(8)] });
    }
}
/** Puts the models of one pack into a library, with their colours. */
export function addPainted(library: ModelLibrary, pack: string): PackIndex {
    const { json, bin, picture: { width, height, data } } = readPack(FOLDER, pack), index: PackIndex = JSON.parse(json), texels = new Uint8Array(width * height * 2);
    for (let i = 0; i < texels.length; i += 2) {
        texels[i] = data[i / 2 * 3];
        texels[i + 1] = data[i / 2 * 3 + 1];
    }
    library.add(pack, parseModelPack(pack, json, Uint8Array.from(bin).buffer), createSizes(texels, width, height, index.pictureLevels ?? 2));
    return index;
}
/** What is painted on a model of `addPainted`, as its file says. The picture itself has gone to the graphics card, as in a match. */
export function readPaint({ source: { picture, pack: { index: { atlas } } } }: LoadedModel, isHalf = false): Paint {
    const image = picture.image as { data: Uint8Array | null; width: number; height: number }, { data, width, height } = image;
    image.data = null;
    const paint = { data: data!, width, height, shrink: width / atlas[0] };
    return isHalf ? { data: halve(paint.data, width, height), width: width / 2, height: height / 2, shrink: paint.shrink / 2 } : paint;
}
