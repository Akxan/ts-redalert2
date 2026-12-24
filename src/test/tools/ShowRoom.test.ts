import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { Surface } from '@/engine/vfx/core/GroundModel';
import type { ModelDef, PackIndex } from '@/engine/view3d/model/ModelPack';
import { findExhibit, gatherGroup, listExhibits } from '@/tools/models/exhibits';
import { collectLabels } from '@/tools/models/gameLabels';
import { findName, nameOf } from '@/tools/models/modelNames';
import { CLIP_GROUPS, STATES, listActions, listClips, listStates } from '@/tools/models/movements';
import { foldText } from '@/tools/models/ShowList';
import { FINISHED, readIndex } from '../view3d/finishedPacks';

const ROOT = join(import.meta.dir, '../../..');
const ALL = FINISHED.flatMap(({ models }) => models);
const families = [...new Set(FINISHED.map(({ family }) => family))].map((name) => ({ name, models: FINISHED.filter(({ family }) => family === name).flatMap(({ models }) => models) }));
const library = { has: (id: string) => ALL.includes(id), list: () => families } as unknown as Parameters<typeof listExhibits>[0];
const tabs = listExhibits(library);
const exhibits = tabs.flatMap(({ groups }) => groups.flatMap((group) => group.exhibits));
const CHINESE = /[\u3400-\u9fff]/;

const indexes: PackIndex[] = FINISHED.map(({ name }) => readIndex(name));
const defs = new Map<string, ModelDef>(FINISHED.flatMap(({ models }, i) => models.map((id) => [id, indexes[i].models[id]] as const)));
/** As much of a loaded model as the lists of its movements need. */
function load(id: string) {
    const def = defs.get(id)!, rig = def.rig && indexes.find(({ models }) => models[id])?.rigs?.[def.rig];
    return { def, clip: (name: string) => def.clips?.[name] ?? (rig ? rig.clips[name] : undefined) };
}

/** A fresh copy of the sources has no models until `build.mjs` has written them. */
const describePacks = describe.skipIf(!FINISHED.length);

/** Only shows the same thing again, or is a part of the scenery that is of no interest by itself. */
const NOT_ON_SHOW = [
    // Turned the other way, or one of many alike.
    /^(BRIDGE|BRIDGB|RAILBRDG)_Y$/, /^LOBRD[GB]\d\d$/, /^(CRATER|CR|BURN|BURNT)\d+$/, /^(GAWALL|NAWALL|GASAND|CAFNCB|CAFNCW|CAFNCP|CAKRMW)_\d+$/, /^TRACKS\d+$/, /^FENCE\d+$/,
    // Of the effects of the match: pools of blood and the canopy above a soldier.
    /^BLOOD/, /^PARACHUTE$/,
];

describe('names of the models', () => {
    test.each([['zh', true], ['en', false]] as const)('every model has one (%s)', (language, isChinese) => {
        const ids = [...ALL, ...exhibits.map(({ id }) => id)];
        const bad = ids.filter((id) => {
            const name = findName(id, language);
            // The GI has no longer name in English.
            return !name || name === id && id !== 'GI' || CHINESE.test(name) !== isChinese;
        });
        expect(bad).toEqual([]);
    });

    test('no two exhibits of a tab share a name', () => {
        for (const language of ['zh', 'en'] as const) {
            for (const { groups } of tabs) {
                const names = groups.flatMap((group) => group.exhibits.map(({ id }) => nameOf(id, language)));
                expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
            }
        }
    });

    test('an unknown model keeps its code', () => {
        expect(findName('NOBODY', 'zh')).toBeUndefined();
        expect(nameOf('NOBODY', 'zh')).toBe('NOBODY');
    });
});

describePacks('exhibits', () => {
    test('everything the packs hold is on show', () => {
        const shown = new Set(exhibits.flatMap(({ pieces }) => pieces.map(({ id }) => id)));
        expect(ALL.filter((id) => !shown.has(id) && !NOT_ON_SHOW.some((pattern) => pattern.test(id)))).toEqual([]);
    });

    test('nothing is on show twice', () => {
        const ids = exhibits.map(({ id }) => id);
        expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    });

    test('whoever stands beside them exists', () => {
        const people = tabs.flatMap(({ groups }) => groups.flatMap(({ companion }) => companion ?? []));
        expect(people.filter((id) => !ALL.includes(id))).toEqual([]);
    });

    test('states of single pieces exist', () => {
        const missing = exhibits.flatMap(({ pieces }) => pieces.flatMap(({ id, state, damaged }) =>
            [state, damaged].filter((name) => name && !defs.get(id)!.states?.[name]).map((name) => `${id} ${name}`)));
        expect(missing).toEqual([]);
    });

    test('are found by their name or by one of their pieces', () => {
        expect(findExhibit(tabs, 'GTNK')?.tab.id).toBe('vehicles');
        expect(findExhibit(tabs, 'CAWA2C')?.exhibit.id).toBe('CAWA2');
        expect(findExhibit(tabs, 'NOBODY')).toBeUndefined();
    });

    test('ships float, camels stand in the sand', () => {
        const groundOf = (id: string) => findExhibit(tabs, id)?.exhibit.ground;
        expect(groundOf('DEST')).toBe(Surface.Water);
        expect(groundOf('CAML')).toBe(Surface.Sand);
        expect(groundOf('GTNK')).toBeUndefined();
    });

    test('a group shows one piece of what is built from many', () => {
        const { group } = findExhibit(tabs, 'GAWALL')!;
        expect(gatherGroup(group).pieces.length).toBeLessThan(group.exhibits.length + 3);
    });
});


describePacks('what one can do with a model', () => {
    const clipsOf = (id: string) => listClips([load(id)]).flatMap(({ clips }) => clips);

    test('a tank drives, aims and fires, in every condition', () => {
        expect(listActions([load('GTNK')])).toEqual(['drives', 'aims', 'fires']);
        expect(listStates([load('GTNK')])).toEqual(['', 'damaged', 'wreck']);
        expect(clipsOf('GTNK')).toEqual([]);
    });

    test('what walks on legs has movements in place of a way ahead', () => {
        expect(clipsOf('DRON')).toEqual(expect.arrayContaining(['Walk', 'Jump']));
        expect(listActions([load('DRON')])).not.toContain('drives');
        expect(clipsOf('GI')).toEqual(expect.arrayContaining(['Ready', 'Walk', 'FireUp', 'Die1']));
    });

    test('buildings rise, war factories open their gates', () => {
        expect(listActions([load('GAWEAP')])).toEqual(expect.arrayContaining(['opens', 'builds']));
        expect(listStates([load('GAPOWR')])).toEqual(['', 'damaged']);
        expect(listStates([load('CANEWY06')])).toEqual(['', 'occupied', 'damaged', 'ruin']);
    });

    test('every state and every movement of the packs is on offer', () => {
        const offered = new Set(CLIP_GROUPS.flatMap(({ clips }) => clips)), missing = new Set<string>();
        for (const { rigs, models } of indexes) {
            Object.values(rigs ?? {}).forEach(({ clips }) => Object.keys(clips).forEach((name) => offered.has(name) || missing.add(name)));
            Object.values(models).forEach(({ clips }) => Object.keys(clips ?? {}).forEach((name) => offered.has(name) || missing.add(name)));
        }
        expect([...missing]).toEqual([]);
    });
});

describe('texts', () => {
    const composed = [...CLIP_GROUPS.flatMap(({ clips }) => clips.map((name) => `Clip${name}`)), ...STATES.map((name) => `State${name ? name[0].toUpperCase() + name.slice(1) : 'Normal'}`)];

    test.each(['zh-CN', 'en-US'])('are all there (%s)', (language) => {
        const texts: Record<string, string> = JSON.parse(readFileSync(join(ROOT, `public/res/locale/${language}.json`), 'utf8'));
        const folder = join(ROOT, 'src/tools/models');
        const code = [...readdirSync(folder).map((file) => join(folder, file)), join(ROOT, 'src/tools/ShowRoomTester.ts')].map((path) => readFileSync(path, 'utf8')).join('\n');
        const keys = [...code.matchAll(/'(TS:Show\w+)'/g)].map(([, key]) => key).concat(composed.map((name) => `TS:Show${name}`));
        expect(keys.length).toBeGreaterThan(100);
        expect([...new Set(keys)].filter((key) => !texts[key.toLowerCase()])).toEqual([]);
    });
});

describe('names of the match', () => {
    const strings = { 'Name:GTNK': '灰熊战车', 'Name:E1': 'GI', 'Name:CAWASH01': '建筑' } as Record<string, string>;
    const names = { has: (key: string) => key in strings, get: (key: string) => strings[key] };

    test('go before those of the table, in the language of the player only', () => {
        const objects = [{ name: 'GTNK', uiName: 'Name:GTNK', model: 'GTNK' }, { name: 'E1', uiName: 'Name:E1', model: 'GI' }];
        expect(collectLabels(objects, names, 'zh').get('GTNK')?.name).toBe('灰熊战车');
        expect(collectLabels(objects, names, 'en').get('GTNK')?.name).toBeUndefined();
        expect(collectLabels(objects, names, 'en').get('GTNK')?.others).toContain('灰熊战车');
    });

    test('never call a landmark a building, nor a model by the name of somebody who borrows it', () => {
        const labels = collectLabels([{ name: 'CAWASH01', uiName: 'Name:CAWASH01', model: 'CAWASH01' }, { name: 'E1', uiName: 'Name:E1', model: 'GI' }], names, 'zh');
        expect(labels.get('CAWASH01')?.name).toBeUndefined();
        expect(labels.get('GI')).toEqual({ others: ['E1', 'GI'] });
    });

    test('give way where the match calls two models the same', () => {
        const same = { has: () => true, get: () => '武装采矿车' };
        const labels = collectLabels([{ name: 'HARV', uiName: 'Name:HARV', model: 'HARV' }, { name: 'HORV', uiName: 'Name:HORV', model: 'HORV' }], same, 'zh');
        expect(labels.get('HARV')).toEqual({ others: ['HARV', '武装采矿车'] });
        expect(labels.get('HORV')).toEqual({ others: ['HORV', '武装采矿车'] });
    });

    test('are found without accents and capital letters', () => {
        expect(foldText('Champs-Élysées')).toBe('champs-elysees');
    });
});
