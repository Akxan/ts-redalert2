import { describe, expect, test } from 'bun:test';
import { HousePlans } from '@/engine/vfx/garrison/HousePlans';
import { planHouse, type HousePlan } from '@/engine/view3d/garrison/plan';
import { ModelLibrary, type LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import { addPainted, FINISHED, readPaint } from './finishedPacks';

const HOUSES = ['CAHSE01', 'CAFARM01', 'CAEUR1', 'CABUNK01'], findPack = (house: string) => FINISHED.find(({ models }) => models.includes(house))?.name;

function plan(model: LoadedModel, isHalf = false): HousePlan {
    const steps = planHouse(model, true, readPaint(model, isHalf));
    for (;;) {
        const { done, value } = steps.next();
        if (done) {
            return value as HousePlan;
        }
    }
}

describe('A house that soldiers hold', () => {
    for (const name of HOUSES) {
        test.skipIf(!findPack(name))(`${name} has windows to fire from and a way in, and shares the picture of its pack`, () => {
            const library = new ModelLibrary();
            addPainted(library, findPack(name)!);
            const model = library.get(name)!, { windows, posts, entrances, panes, model: shell } = plan(model);
            expect(windows.length).toBeGreaterThan(1);
            expect(posts.length).toBeGreaterThan(1);
            expect(entrances.length).toBeGreaterThan(0);
            expect(shell.name).toBe(name);
            expect(shell.whole).toBe(model);
            expect(shell.source.picture).toBe(model.source.picture);
            expect(shell.source.twin).toBe(model.source);
            panes.forEach((pane, i) => expect(pane >= 0).toBe(windows[i].door < 0));
        });
        test.skipIf(!findPack(name))(`${name} is understood from the smaller pictures of a weak device too`, () => {
            const library = new ModelLibrary();
            addPainted(library, findPack(name)!);
            const { windows, posts, entrances } = plan(library.get(name)!, true);
            expect(Math.min(windows.length, posts.length)).toBeGreaterThan(1);
            expect(entrances.length).toBeGreaterThan(0);
        });
    }
    test.skipIf(!findPack(HOUSES[2]))('is planned in the middle of a match, long after its picture has gone to the graphics card', async () => {
        const library = new ModelLibrary(), plans = new HousePlans();
        addPainted(library, findPack(HOUSES[2])!);
        const model = library.get(HOUSES[2])!, paint = readPaint(model);
        let reads = 0;
        model.source.readPaint = async () => (reads++, paint);
        for (let i = 0; i < 500 && !plans.find(model, true); i++) {
            plans.update();
            await Promise.resolve();
        }
        expect(plans.find(model, true)!.windows.length).toBeGreaterThan(1);
        expect(reads).toBe(1);
    });
});
