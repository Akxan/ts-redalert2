import { describe, expect, test } from 'bun:test';
import { ModelLibrary, type LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import { crownOf } from '@/engine/vfx/flora/crowns';
import { addPainted, FINISHED } from '../view3d/finishedPacks';

const TREES = FINISHED.filter(({ name }) => /^TREE\d+$/.test(name)).map(({ name }) => name);
/** As in a match: the picture has gone to the graphics card, nothing of it is left here. */
function load(name: string): LoadedModel {
    const library = new ModelLibrary();
    addPainted(library, name);
    const model = library.get(name)!, { picture } = model.source;
    picture.onUpdate!(picture);
    expect((picture.image as { data: unknown }).data).toBeNull();
    return model;
}
describe('What may fall from a tree', () => {
    test.skipIf(!TREES.length)('is found after the picture of the model has gone to the graphics card', () => {
        const crowns = TREES.map((name) => crownOf(load(name)));
        const leafy = crowns.filter((crown) => crown?.isLeafy);
        expect(leafy.length).toBeGreaterThan(TREES.length / 2);
        for (const crown of leafy) {
            // Leaves of several shades, none of them black.
            expect(new Set(crown!.colors).size).toBeGreaterThan(1);
            expect(Math.min(...crown!.colors)).toBeGreaterThan(0);
            expect(crown!.radius).toBeGreaterThan(10);
        }
    });
});
