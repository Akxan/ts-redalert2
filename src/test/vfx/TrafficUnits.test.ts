import { describe, expect, test } from 'bun:test';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { HarvesterStatus } from '@/game/gameobject/trait/HarvesterTrait';
import { LocomotorType } from '@/game/type/LocomotorType';
import { SpeedType } from '@/game/type/SpeedType';
import type { VfxWorld } from '@/engine/vfx/core/VfxContext';
import { MatchUnit, Work } from '@/engine/vfx/traffic/TrafficUnit';
import { Drive, UnitProfiles, createProfile, type UnitType } from '@/engine/vfx/traffic/UnitProfile';

const VOXEL = (256 / 30) * Math.SQRT1_2;
function createType(rules: UnitType['rules'], infantry = false, art: UnitType['art'] = { imageName: 'X', isVoxel: true }): UnitType {
    return { name: 'X', rules, art, isInfantry: () => infantry };
}
function createModel(...bounds: [front: number, rear: number, side: number, bottom: number, top: number][]) {
    return {
        get: (name: string) => (name !== 'x.vxl' ? undefined : {
            sections: bounds.map(([front, rear, side, bottom, top]) => ({
                minBounds: { x: -rear, y: -side, z: bottom }, maxBounds: { x: front, y: side, z: top },
            })),
        }),
    };
}

describe('UnitProfile', () => {
    test('knows what carries a unit', () => {
        const { Vehicle, Infantry, Hover, Ship, Jumpjet, Aircraft, Missile, Statue } = LocomotorType;
        const sprite = { imageName: 'X', isVoxel: false };
        const cases: [string, UnitType, Drive][] = [
            ['tank', createType({ locomotor: Vehicle, speedType: SpeedType.Track }), Drive.Tracks],
            ['truck', createType({ locomotor: Vehicle, speedType: SpeedType.Wheel }), Drive.Wheels],
            ['walking machine', createType({ locomotor: Vehicle, speedType: SpeedType.Track }, false, sprite), Drive.Legs],
            ['soldier', createType({ locomotor: Infantry, isHuman: true }, true, sprite), Drive.Boots],
            ['dog', createType({ locomotor: Infantry, isHuman: false }, true, sprite), Drive.Paws],
            ['hovercraft', createType({ locomotor: Hover }), Drive.Hover],
            ['destroyer', createType({ locomotor: Ship }), Drive.Ship],
            ['dolphin', createType({ locomotor: Ship, organic: true }, false, sprite), Drive.Fins],
            ['helicopter', createType({ locomotor: Jumpjet }), Drive.Rotor],
            ['airship', createType({ locomotor: Jumpjet, balloonHover: true }), Drive.None],
            ['rocketeer', createType({ locomotor: Jumpjet }, true, sprite), Drive.Jetpack],
            ['jet', createType({ locomotor: Aircraft, fighter: true }), Drive.Jet],
            ['cargo plane', createType({ locomotor: Aircraft }), Drive.Wings],
            ['missile', createType({ locomotor: Missile }), Drive.None],
            ['target dummy', createType({ locomotor: Statue }), Drive.None],
        ];
        for (const [name, type, drive] of cases) {
            expect([name, createProfile(type).drive]).toEqual([name, drive]);
        }
    });

    test('takes the size from the model', () => {
        const model = createModel([20, 24, 14, 0, 12], [30, 4, 5, 10, 18]);
        const profile = createProfile(createType({}), model);
        expect(profile.front).toBeCloseTo(30 * VOXEL, 4);
        expect(profile.rear).toBeCloseTo(24 * VOXEL, 4);
        expect(profile.side).toBeCloseTo(14 * VOXEL, 4);
        expect(profile.top).toBeCloseTo(18 * VOXEL, 4);
        expect(profile.middle).toBeCloseTo(9 * VOXEL, 4);
    });

    test('has usual numbers for types with missing or broken data', () => {
        const broken = { weight: NaN, strength: undefined };
        const types = [createType({}), createType(broken), createType({}, true, undefined), createType({}, false, { isVoxel: true })];
        for (const type of types) {
            for (const voxels of [undefined, createModel(), createModel([9000, 9000, 9000, 0, 9]), createModel([0, 0, 0, 0, 0])]) {
                const { front, rear, side, top, middle, heft } = createProfile(type, voxels);
                for (const value of [front, rear, side, top, middle, heft]) {
                    expect(value).toBeGreaterThan(0);
                    expect(value).toBeLessThan(700);
                }
            }
        }
    });

    test('works out every type once and keeps the list small', () => {
        const profiles = new UnitProfiles();
        const tank = createType({ speedType: SpeedType.Track });
        expect(profiles.get(tank)).toBe(profiles.get({ ...tank }));
        for (let i = 0; i < 1000; i++) {
            profiles.get({ ...tank, name: 'T' + i });
        }
        expect((profiles as any).profiles.size).toBeLessThanOrEqual(256);
    });
});

describe('MatchUnit', () => {
    const look = (parts: object) => new MatchUnit({ id: 1, isSpawned: true, position: {}, ...parts }, createProfile(createType({})), {} as VfxWorld);

    test('sees what a unit does', () => {
        expect(look({ stance: StanceType.Paradrop }).parachuting).toBe(true);
        expect(look({ stance: StanceType.Prone, art: { crawls: true } }).crawling).toBe(true);
        expect(look({ stance: StanceType.Prone, art: { crawls: false } }).crawling).toBe(false);
        expect(look({ harvesterTrait: { status: HarvesterStatus.Harvesting } }).work).toBe(Work.Harvesting);
        const full = look({ harvesterTrait: { status: HarvesterStatus.Unloading, ore: 2, gems: 5 } });
        expect([full.work, full.gems]).toEqual([Work.Unloading, true]);
    });

    test('is silent when the player must not notice it', () => {
        expect(look({}).silent).toBe(false);
        const hidden = [
            { isSpawned: false }, { isDestroyed: true }, { isCrashing: true }, { cloakableTrait: { isCloaked: () => true } },
            { submergibleTrait: { isSubmerged: () => true } }, { warpedOutTrait: { isActive: () => true } },
        ];
        hidden.forEach((parts) => expect(look(parts).silent).toBe(true));
    });

    test('stands missing parts', () => {
        const { direction, silent, parachuting, crawling, work, gems } = look({});
        expect([direction, silent, parachuting, crawling, work, gems]).toEqual([0, false, false, false, Work.None, false]);
    });
});
