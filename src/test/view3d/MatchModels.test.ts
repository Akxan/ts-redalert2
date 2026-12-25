import { describe, expect, test } from 'bun:test';
import { ObjectType } from '@/engine/type/ObjectType';
import { MatchModels } from '@/engine/view3d/MatchModels';
import { BridgeOverlayTypes } from '@/game/map/BridgeOverlayTypes';

const { Building, Vehicle, Infantry, Aircraft, Terrain, Overlay } = ObjectType;
interface Rule {
    name: string;
    type: ObjectType;
    owners: string[];
    techLevel: number;
    [more: string]: unknown;
}
/** @param owners Letters of the countries that can have it: A, S */
const rule = (type: ObjectType, name: string, owners: string, techLevel: number, more: object = {}): Rule => {
    const own = [...owners];
    return { name, type, owners: own, techLevel, hasOwner: (country: { name: string }) => own.includes(country.name), isAvailableTo: () => true, ...more } as Rule;
};
const RULES = [
    rule(Building, 'GACNST', 'A', 1, { undeploysInto: 'AMCV' }), rule(Building, 'GAPOWR', 'A', 1), rule(Building, 'GAREFN', 'A', 2, { freeUnit: 'CMIN' }),
    rule(Building, 'NACNST', 'S', 1, { undeploysInto: 'SMCV' }), rule(Building, 'NAWEAP', 'S', 3), rule(Building, 'NAWALL', 'S', 2), rule(Building, 'CAODD', '', -1),
    rule(Vehicle, 'AMCV', 'A', 4, { deploysInto: 'GACNST' }), rule(Vehicle, 'SMCV', 'S', 4, { deploysInto: 'NACNST' }), rule(Vehicle, 'CMIN', 'A', 2, { unloadingClass: 'CMON' }),
    rule(Vehicle, 'CMON', 'A', -1), rule(Vehicle, 'HTNK', 'S', 3, { allowedToStartInMultiplayer: true }), rule(Vehicle, 'APOC', 'S', 9, { allowedToStartInMultiplayer: true }),
    rule(Vehicle, 'CARRIER', 'A', 8, { spawns: 'HORNET', naval: true }), rule(Vehicle, 'V3', 'S', 5, { spawns: 'V3ROCKET', noSpawnAlt: true }), rule(Vehicle, 'OTHERS', 'X', 1),
    rule(Infantry, 'E1', 'A', 1, { allowedToStartInMultiplayer: true }), rule(Infantry, 'E2', 'S', 1, { allowedToStartInMultiplayer: true }), rule(Infantry, 'IVAN', 'S', 7),
    rule(Aircraft, 'HORNET', 'A', -1), rule(Aircraft, 'V3ROCKET', 'S', -1), rule(Aircraft, 'PDPLANE', '', -1),
    rule(Terrain, 'TREE05', '', 0), rule(Overlay, 'TIB01', '', 0), rule(Overlay, 'LOBRDG07', '', 0),
];
/** Picture where it has another name than the thing. */
const IMAGES: Record<string, string> = { E1: 'GI', E2: 'CONS', AMCV: 'MCV' };
const ORE = 102, BRIDGE = BridgeOverlayTypes.minLowBridgeWoodId;
const of = (type: ObjectType) => new Map(RULES.filter((one) => one.type === type).map((one) => [one.name, one]));

function setup(countries = ['A', 'S'], without: string[] = [], gameOpts: object = {}) {
    const find = (name: string, type: ObjectType) => RULES.find((one) => one.name === name && one.type === type);
    const queues = new Map(countries.map((name) => [name, [] as Rule[]]));
    const game = {
        gameOpts,
        rules: {
            buildingRules: of(Building), infantryRules: of(Infantry), vehicleRules: of(Vehicle), aircraftRules: of(Aircraft),
            hasObject: (name: string, type: ObjectType) => !!find(name, type), getObject: find, getOverlayName: (id: number) => (id === ORE ? 'TIB01' : 'LOBRDG07'),
            general: { baseUnit: ['AMCV', 'SMCV'], paradrop: { paradropPlane: 'PDPLANE', getParadropSquads: (side: string) => [{ inf: side === 'A' ? 'E1' : 'E2' }] } },
            mpDialogSettings: { techLevel: 5 },
        },
        art: { hasObject: () => true, getObject: (name: string) => ({ imageName: IMAGES[name] ?? name, foundation: { width: 3, height: 2 } }) },
        map: {
            getInitialMapObjects: () => ({
                technos: [{ name: 'CAODD', type: Building }], terrains: [{ name: 'TREE05' }, { name: 'TREE05' }, { name: 'NOTHING' }], overlays: [{ id: ORE }, { id: ORE }, { id: BRIDGE }],
            }),
        },
        getCombatants: () => countries.map((name) => ({
            country: { name, side: name }, production: { getAllQueues: () => [{ getFirst: () => queues.get(name)![0] && { rules: queues.get(name)![0] } }, { getFirst: () => undefined }] },
        })),
    };
    const plan = new MatchModels(game, { has: (name) => !without.includes(name) });
    /** Somebody orders something in the match. */
    const build = (country: string, name?: string) => queues.get(country)!.splice(0, 1, ...RULES.filter((one) => one.name === name));
    return { plan, build };
}

describe('the plan of the models of a match', () => {
    test('begins with what stands on the map, what the players start with and what comes out of it', () => {
        const start = setup().plan.listStart();
        expect([...start]).toContainValues(['CAODD', 'TREE05', 'TIB01', 'LOBRDG07', 'LOBRDG01', 'BRIDGE_X', 'GI', 'CONS', 'MCV', 'SMCV', 'GACNST', 'NACNST', 'HTNK', 'CROW', 'PARACH']);
        // Only later, or never in this match.
        for (const name of ['GAPOWR', 'APOC', 'IVAN', 'CARRIER', 'OTHERS', 'NOTHING']) {
            expect(start.has(name)).toBe(false);
        }
    });

    test('has the dead only where they walk', () => {
        expect(setup().plan.listStart().has('ZBRUTE')).toBe(false);
        expect([...setup(undefined, undefined, { zombies: {} }).plan.listStart()]).toContainValues(['ZCIVA', 'ZDOG', 'ZBOSS']);
    });

    test('has the shape of every wall in it, and houses for buildings without a model', () => {
        const { plan } = setup(['S'], ['CAODD']), start = plan.listStart();
        expect([1, 2, 3].map((number) => start.has(`HOUSE_3x2_${number}`))).toEqual([true, true, true]);
        expect(plan.listLater().has('NAWALL_0')).toBe(true);
        expect([...setup(['S']).plan.listStart()].some((name) => name.startsWith('HOUSE'))).toBe(false);
    });

    test('goes on with what the players can build, the early things first', () => {
        const later = [...setup().plan.listLater()], place = (name: string) => later.indexOf(name);
        expect(later).toContainValues(['GAPOWR', 'NAWEAP', 'APOC', 'IVAN', 'HORNET', 'V3WO', 'V3ROCKET', 'CMIN', 'CMON', 'PDPLANE']);
        expect(place('GAPOWR')).toBeLessThan(place('NAWEAP'));
        expect(place('NAWEAP')).toBeLessThan(place('IVAN'));
        expect(place('IVAN')).toBeLessThan(place('APOC'));
        expect([place('OTHERS'), place('CAODD')]).toEqual([-1, -1]);
        // Nobody can build or call what belongs to a side that does not play.
        const alone = setup(['S']).plan.listLater();
        expect(['GAPOWR', 'GI', 'CARRIER', 'HORNET'].filter((name) => alone.has(name))).toEqual([]);
    });

    test('says once what somebody has begun to build', () => {
        const { plan, build } = setup();
        expect(plan.listBegun().size).toBe(0);
        build('S', 'V3');
        expect([...plan.listBegun()]).toContainValues(['V3', 'V3WO', 'V3ROCKET']);
        expect(plan.listBegun().size).toBe(0);
        build('A', 'GAREFN');
        build('S');
        expect([...plan.listBegun()]).toContainValues(['GAREFN', 'CMIN', 'CMON']);
        build('S', 'V3');
        expect(plan.listBegun().size).toBe(0);
    });
});
