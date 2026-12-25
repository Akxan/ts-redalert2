import { describe, expect, test } from 'bun:test';
import { ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import { Foliage, natureOf } from '@/engine/view3d/plants/plantNature';
import { crownOf } from '@/engine/vfx/flora/crowns';
import { addPainted, FINISHED, hasFinished } from '../view3d/finishedPacks';

/** Mean of all places, 0 to 255. */
const average = (colors: Uint32Array, shift: number): number => colors.reduce((sum, color) => sum + ((color >> shift) & 255), 0) / colors.length;

describe.skipIf(!hasFinished('nature'))('what falls off a tree', () => {
    const library = new ModelLibrary(''), packs = FINISHED.filter(({ family }) => family === 'nature');
    packs.forEach(({ name }) => addPainted(library, name));
    const trees = packs.flatMap(({ models }) => models).map((id) => library.get(id)!).filter((model) => natureOf(model));

    test('is known although only the graphics card has the picture of the tree', () => {
        // Exactly what happens when a match has drawn it once.
        new Set(trees.map(({ source }) => source.picture)).forEach((picture) => picture.onUpdate!(picture));
        expect(trees.length).toBeGreaterThan(10);
        const crowns = trees.map((model) => ({ foliage: natureOf(model)!.foliage, crown: crownOf(model) }));
        const leafy = crowns.filter(({ foliage, crown }) => foliage === Foliage.Needles && crown);
        expect(leafy.length).toBeGreaterThan(0);
        for (const { crown } of leafy) {
            // Needles are green, some of them blue, but not black and not of the colour of the trunk.
            expect(average(crown!.colors, 8)).toBeGreaterThan(55);
            expect(average(crown!.colors, 8)).toBeGreaterThan(1.4 * average(crown!.colors, 16));
        }
    });
});
