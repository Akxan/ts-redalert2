import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { countStaff } from '@/engine/vfx/gore/crew/HouseCrews';
import { describeFootprint } from '@/engine/vfx/wreck/match/describe';
import { createGore } from './goreFixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    expect(errors).not.toHaveBeenCalled();
    errors.mockClear();
});
const SHELL = { rules: { damage: 90 }, warhead: { rules: { infDeath: InfDeathType.ExplodeAlt } } };

function createHouse(size: number, changes: object = {}): any {
    return {
        name: 'GAPOWR', isSpawned: true, deathType: DeathType.Normal, rules: { strength: 750, techLevel: 1 },
        position: { worldPosition: { x: 5 * 256, y: 0, z: 5 * 256 } }, art: { foundation: { width: size, height: size }, height: 3 },
        owner: { color: { asHex: () => 0x2f6fd8 }, country: { side: 0 } },
        isInfantry: () => false, isTechno: () => true, isBuilding: () => true, isAircraft: () => false, isVehicle: () => false, isOverlay: () => false,
        isTerrain: () => false, ...changes,
    };
}
/** A building falls to a gun on its left. */
function fall(house: any, prepare?: (scene: ReturnType<typeof createGore>) => void) {
    const scene = createGore(10), most = { bodies: 0, corpses: 0 };
    prepare?.(scene);
    scene.kill(house, { obj: { position: { worldPosition: { x: 0, y: 0, z: 5 * 256 } } }, weapon: SHELL });
    scene.run(5, () => {
        most.bodies = Math.max(most.bodies, scene.count().bodies);
        most.corpses = Math.max(most.corpses, scene.count().corpses);
    });
    expect(scene.hasFailed()).toBe(false);
    return { ...most, blood: scene.blood(), scene };
}

describe('the people in a building', () => {
    test('are more in a big one and none in walls, gates and guns that fire on their own', () => {
        expect(countStaff(createHouse(1))).toBe(1);
        expect(countStaff(createHouse(2))).toBe(2);
        expect(countStaff(createHouse(4))).toBe(6);
        expect(countStaff(createHouse(1, { name: 'NASAM', rules: { isBaseDefense: true } }))).toBe(0);
        expect(countStaff(createHouse(1, { name: 'GAPILL', rules: { isBaseDefense: true, techLevel: 2 } }))).toBe(1);
        expect(countStaff(createHouse(3, { rules: { gate: true } }))).toBe(0);
        // The soldiers in it are people of the match, they die on their own.
        expect(countStaff(createHouse(3, { garrisonTrait: { units: [{}] } }))).toBe(0);
    });

    test('are in the houses of a town and not in its monuments', () => {
        const count = (name: string, rules: object = {}) => countStaff(createHouse(3, { name, rules: { strength: 1000, techLevel: -1, ...rules } }));
        expect(count('CAHSE01', { canBeOccupied: true })).toBe(4);
        expect(count('CAHOSP', { capturable: true })).toBe(4);
        expect(count('CAWASH01')).toBe(4);
        // A statue, a fountain and the crates beside a road.
        expect(['CANEWY04', 'CAWASH18', 'AMMOCRAT'].map((name) => count(name))).toEqual([0, 0, 0]);
    });

    test('are thrown out of it, in one piece or not, and leave blood around it', () => {
        const { bodies, corpses, blood, scene } = fall(createHouse(4));
        expect(bodies).toBeGreaterThan(5);
        expect(corpses).toBeGreaterThan(0);
        expect(blood).toBeGreaterThan(0.5);
        // Outside its walls, where one sees them.
        const { x, z, width, depth } = describeFootprint(createHouse(4));
        const isOutside = (spill: { x: number; z: number }) => Math.max(Math.abs(spill.x - x - width / 2) - width / 2, Math.abs(spill.z - z - depth / 2) - depth / 2) > 0;
        expect(scene.spills.filter(isOutside).length / scene.spills.length).toBeGreaterThan(0.8);
    });

    test.each([
        ['one that was erased', createHouse(3, { deathType: DeathType.Temporal }), undefined],
        ['a tesla coil', createHouse(1, { name: 'TESLA', rules: { isBaseDefense: true, strength: 600 } }), undefined],
        ['one below the shroud', createHouse(3), (scene: ReturnType<typeof createGore>) => { scene.shroud.isHidden = true; }],
        ['one in a game without blood', createHouse(3), (scene: ReturnType<typeof createGore>) => { scene.settings.gore.value = false; }],
    ])('are not seen in %s', (_, house, prepare) => {
        expect(fall(house, prepare)).toMatchObject({ bodies: 0, corpses: 0, blood: 0 });
    });
});
