import { join } from 'node:path';
import type { ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import { parseModelPack, type PackIndex } from '@/engine/view3d/model/ModelPack';
import { readPack } from '../../../scripts/models/lib/container.mjs';
import { readList } from '../../../scripts/models/lib/list.mjs';

const FOLDER = join(import.meta.dir, '../../../public/res/models');
interface FinishedPack {
    name: string;
    /** The source it was built from. */
    family: string;
    models: string[];
}
/** The packs of the game as `build.mjs` has written them. */
export const FINISHED: FinishedPack[] = readList(FOLDER).map(({ name, from, models }: { name: string; from?: string; models: Record<string, string> }) => ({ name, family: from ?? name, models: Object.keys(models) }));
export const readIndex = (name: string): PackIndex => JSON.parse(readPack(FOLDER, name).json);
/** Puts all models of some sources into a library, without their colours. */
export function addFinished(library: ModelLibrary, ...families: string[]): void {
    for (const { name } of FINISHED.filter(({ family }) => families.includes(family))) {
        const { json, bin } = readPack(FOLDER, name);
        library.add(name, parseModelPack(name, json, Uint8Array.from(bin).buffer), { width: 2, height: 2, levels: [new Uint8Array(8)] });
    }
}
