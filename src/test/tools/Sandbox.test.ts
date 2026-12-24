import { expect, test } from 'bun:test';
import { ObjectType } from '@/engine/type/ObjectType';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
import type { ExhibitGroup } from '@/tools/models/exhibits';
import { buildCatalog, groupModels, pickPreset } from '@/tools/sandbox/catalog';
const group = (title: string, ...ids: string[]): ExhibitGroup => ({ title, exhibits: ids.map((id) => ({ id, pieces: [{ id }] })) });
const GROUPS = groupModels([{ groups: [group('Allied', 'GTNK', 'DEST', 'GAPOWR'), group('Soviet', 'MTNK', 'HTNK', 'NAMISL')] }, { groups: [group('Again', 'GTNK')] }]);
/** Rules in which the grizzly has the name of the picture of the apocalypse, as in the files of the game. */
function createRules() {
    const things: Record<string, Record<string, object>> = {
        [ObjectType.Vehicle]: { APOC: {}, MTNK: {}, HTNK: {}, DEST: { naval: true }, GHOST: {} }, [ObjectType.Infantry]: { E1: {} }, [ObjectType.Aircraft]: {},
        [ObjectType.Building]: { GAPOWR: {}, NAMISL: { superWeapon: 'Nuke' }, GASPYSAT: { superWeapon: 'Reveal' }, BROKEN: { superWeapon: 'Nothing' }, HIDDEN: { invisibleInGame: true } },
    };
    const images: Record<string, string> = { MTNK: 'gtnk', APOC: 'mtnk' }, all = (type: ObjectType) => new Map(Object.entries(things[type]));
    const rules = {
        vehicleRules: all(ObjectType.Vehicle), infantryRules: all(ObjectType.Infantry), aircraftRules: all(ObjectType.Aircraft), buildingRules: all(ObjectType.Building),
        getObject: (name: string, type: ObjectType) => things[type][name],
        getSuperWeapon: (name: string) => {
            if (name === 'Nothing') {
                throw new Error('unknown');
            }
            return { type: name === 'Nuke' ? SuperWeaponType.MultiMissile : undefined };
        },
    };
    const art = { hasObject: (name: string) => name !== 'GHOST', getObject: (name: string) => ({ imageName: images[name] ?? name.toLowerCase() }) };
    return { rules, art };
}
const namesOf = (entries: readonly { name: string }[]) => entries.map(({ name }) => name);
test('the list follows the show room, and a thing belongs where its picture belongs', () => {
    const { vehicle } = buildCatalog(createRules(), (name) => name, GROUPS);
    // The grizzly borrows no name but has the code of another tank. What has no picture is left out.
    expect(namesOf(vehicle)).toEqual(['MTNK', 'APOC', 'HTNK']);
    expect(vehicle.map(({ group: { title } }) => title)).toEqual(['Allied', 'Soviet', 'Soviet']);
});
test('ships, hidden buildings and buildings with a big weapon are told apart', () => {
    const { naval, building, superweapon, aircraft } = buildCatalog(createRules(), (name) => name, GROUPS);
    expect(namesOf(naval)).toEqual(['DEST']);
    expect(namesOf(building)).toEqual(['GAPOWR', 'NAMISL', 'BROKEN', 'GASPYSAT']);
    expect(building.at(-1)!.group.title).toBe('TS:SandboxOthers');
    expect(namesOf(superweapon)).toEqual(['NAMISL']);
    expect(aircraft).toEqual([]);
});
test('names decide the order within a group', () => {
    const { vehicle } = buildCatalog(createRules(), (name) => ({ APOC: 'z', HTNK: 'a' })[name] ?? name, GROUPS);
    expect(namesOf(vehicle)).toEqual(['MTNK', 'HTNK', 'APOC']);
});
test('every kind that has something offers one of it', () => {
    const catalog = buildCatalog(createRules(), (name) => name, GROUPS);
    expect(pickPreset(catalog, 'vehicle')?.name).toBe('MTNK');
    expect(pickPreset(catalog, 'superweapon')?.name).toBe('NAMISL');
    expect(pickPreset(catalog, 'aircraft')).toBeUndefined();
});
