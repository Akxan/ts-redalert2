import { describe, expect, test } from 'bun:test';
import { classifyBlast, estimateDamage, getCraterDepth, getCraterRadius, getScorchRadius } from '@/engine/vfx/combat/blastClass';
import { isPainted } from '@/engine/vfx/combat/paintedAnims';
import { WeaponClass, classifyWeapon, isEnergyWeapon, isMelee, type ShooterData, type WeaponData } from '@/engine/vfx/combat/weaponClass';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { WeaponType } from '@/game/WeaponType';
import { createWeapon, loadRules } from './combatFixture';

const TILE = 256;
const rules = loadRules();
const soldier: ShooterData = { isInfantry: () => true, isAircraft: () => false };
const machine: ShooterData = { isInfantry: () => false, isAircraft: () => false };
const ship: ShooterData = { ...machine, rules: { naval: true } };
const occupiedHouse: ShooterData = { ...machine, garrisonTrait: {} };
const blastOf = (name: string) => {
    const { rules: { damage }, projectileRules, warhead } = createWeapon(rules, name);
    return classifyBlast(warhead.rules, damage, projectileRules?.flakScatter);
};
const craterOf = (name: string) => {
    const blast = blastOf(name);
    return blast ? getCraterRadius(blast.power, blast.kind) : 0;
};

describe('weapon classes with the rules of the game', () => {
    test.each<[string, ShooterData, WeaponClass]>([
        ['M60', soldier, WeaponClass.Rifle],
        ['M1Carbine', soldier, WeaponClass.Rifle],
        ['Para', soldier, WeaponClass.MachineGun],
        ['MP5', soldier, WeaponClass.MachineGun],
        ['AWP', soldier, WeaponClass.Sniper],
        ['SovietOccupyW', occupiedHouse, WeaponClass.Rifle],
        ['Vulcan', machine, WeaponClass.MachineGun],
        ['20mmRapid', machine, WeaponClass.MachineGun],
        ['FlakGuyGun', soldier, WeaponClass.Flak],
        ['FlakTrackAAGun', machine, WeaponClass.Flak],
        ['105mm', machine, WeaponClass.TankGun],
        ['120mmx', machine, WeaponClass.TankGun],
        ['SABOT', machine, WeaponClass.TankGun],
        ['MirageGun', machine, WeaponClass.TankGun],
        ['155mm', ship, WeaponClass.NavalGun],
        ['HowitzerGun', machine, WeaponClass.Artillery],
        ['GrandCannonWeapon', machine, WeaponClass.Artillery],
        ['HoverMissile', machine, WeaponClass.Rocket],
        ['MammothTusk', machine, WeaponClass.Rocket],
        ['Medusa', ship, WeaponClass.Rocket],
        ['Maverick', machine, WeaponClass.Rocket],
        ['SubTorpedo', ship, WeaponClass.Torpedo],
        ['BlimpBomb', machine, WeaponClass.Bomb],
    ])('%s', (name, shooter, expected) => {
        expect(classifyWeapon(createWeapon(rules, name), shooter)).toBe(expected);
    });

    test('leaves laser, tesla, radiation, sound and chrono weapons to the energy effects', () => {
        for (const name of ['PrismShot', 'Comet', 'ElectricBolt', 'CoilBolt', 'AssaultBolt', 'RadBeamWeapon', 'SonicZap', 'NeutronRifle', 'RepairBullet']) {
            const weapon = createWeapon(rules, name);
            expect({ name, energy: isEnergyWeapon(weapon), gun: classifyWeapon(weapon) }).toEqual({ name, energy: true, gun: undefined });
        }
    });

    test('knows what is no gun', () => {
        for (const name of ['BadTeeth', 'MindControl', 'PsiWave', 'IvanBomber', 'Sapper', 'DefuseKit', 'MakeupKit', 'V3Launcher', 'HornetLauncher',
            'NukeCarrier', 'TerrorBomb', 'Demobomb', 'DroneJump', 'SquidGrab']) {
            expect({ name, gun: classifyWeapon(createWeapon(rules, name)) }).toEqual({ name, gun: undefined });
        }
    });

    test('teeth and tentacles are no explosions, bombs at close quarters are', () => {
        for (const name of ['BadTeeth', 'BearBite', 'AlligatorBite', 'SquidPunch']) {
            expect({ name, melee: isMelee(createWeapon(rules, name)) }).toEqual({ name, melee: true });
        }
        for (const name of ['105mm', 'FlakGuyGun', 'TerrorBomb', 'Demobomb']) {
            expect({ name, melee: isMelee(createWeapon(rules, name)) }).toEqual({ name, melee: false });
        }
        expect(isMelee(createWeapon(rules, 'SquidPunch', WeaponType.DeathWeapon))).toBe(false);
    });

    test('whoever throws himself at the target does not fire', () => {
        const rulesOfGun = { damage: 50, range: 5, rof: 50 };
        expect(classifyWeapon({ rules: rulesOfGun })).toBe(WeaponClass.TankGun);
        for (const flag of ['limboLaunch', 'areaFire', 'suicide', 'spawner', 'neverUse']) {
            expect({ flag, gun: classifyWeapon({ rules: { ...rulesOfGun, [flag]: true } }) }).toEqual({ flag, gun: undefined });
        }
    });

    test('only soldiers have flame throwers', () => {
        const weapon: WeaponData = { rules: { damage: 40, range: 4, rof: 50 }, warhead: { rules: { infDeath: InfDeathType.Fire } } };
        expect(classifyWeapon(weapon, soldier)).toBe(WeaponClass.Flame);
        expect(classifyWeapon(weapon, machine)).toBe(WeaponClass.TankGun);
    });

    test('gets along with rules that lack almost everything', () => {
        const bare = { rules: {} } as WeaponData;
        expect(classifyWeapon(bare)).toBeUndefined();
        expect(isEnergyWeapon(bare)).toBe(false);
        expect(isMelee(bare)).toBe(false);
        expect(classifyWeapon({ rules: { damage: 20, range: 5, rof: 20 } })).toBe(WeaponClass.TankGun);
        expect(classifyBlast({}, Number.NaN)).toBeUndefined();
        expect(classifyBlast({}, 50)).toEqual({ power: expect.any(Number), kind: 'shell' });
        expect(estimateDamage({}, 'S_BANG16')).toBeGreaterThan(0);
    });
});

describe('explosions with the rules of the game', () => {
    test('every kind of warhead has its look', () => {
        const kinds = {
            FlakGuyGun: 'shell', '105mm': 'shell', GrandCannonWeapon: 'shell', BlimpBomb: 'shell', MirageGun: 'fire', OilExplosion: 'fire',
            CoilBolt: 'electric', RadBeamWeapon: 'toxic', TerrorBomb: 'nuke', Demobomb: 'nuke', NukePayload: 'nuke',
        };
        expect(Object.fromEntries(Object.keys(kinds).map((name) => [name, blastOf(name)?.kind]))).toEqual(kinds as any);
    });

    test('bullets, bites and tricks do not explode', () => {
        for (const name of ['M60', 'AWP', 'Vulcan', 'BadTeeth', 'DroneJump', 'MindControl', 'PsiWave', 'SonicZap', 'NeutronRifle', 'AssaultBolt', 'RepairBullet']) {
            expect({ name, blast: blastOf(name) }).toEqual({ name, blast: undefined });
        }
    });

    test('power goes from flak over tank shells and bombs to the nuclear missile', () => {
        const powers = ['FlakGuyGun', 'HoverMissile', '105mm', '120mm', 'GrandCannonWeapon', 'BlimpBomb', 'OilExplosion', 'Demobomb', 'NukePayload']
            .map((name) => blastOf(name)!.power);
        expect(powers).toEqual([...powers].sort((a, b) => a - b));
        expect(powers[0]).toBeGreaterThan(0.1);
        expect(powers[2]).toBeLessThan(0.6);
        expect(powers[powers.length - 1]).toBe(12);
    });

    test('craters fit what made them', () => {
        expect(craterOf('M60')).toBe(0);
        expect(craterOf('FlakGuyGun')).toBe(0);
        expect(craterOf('OilExplosion')).toBe(0);
        expect(craterOf('MirageGun')).toBe(0);
        const grenade = getCraterRadius(0.3, 'shell');
        expect(grenade).toBeGreaterThan(40);
        expect(grenade).toBeLessThan(TILE * 0.3);
        expect(getCraterDepth(grenade)).toBeLessThan(grenade * 0.21);
        const shell = craterOf('GrandCannonWeapon') * 2;
        expect(shell).toBeGreaterThan(TILE * 0.9);
        expect(shell).toBeLessThan(TILE * 1.3);
        const nuke = craterOf('NukePayload') * 2;
        expect(nuke).toBeGreaterThan(TILE * 4);
        expect(nuke).toBeLessThan(TILE * 7);
        expect(getCraterRadius(1000, 'building')).toBeLessThan(TILE * 1.1);
    });

    test('fire burns the ground without a hole, poison leaves nothing', () => {
        expect(getCraterRadius(2, 'fire')).toBe(0);
        expect(getScorchRadius(2, 'fire')).toBeGreaterThan(getScorchRadius(2, 'shell'));
        expect(getCraterRadius(2, 'electric')).toBe(0);
        expect(getScorchRadius(2, 'toxic')).toBe(0);
    });

    test('guesses the damage from the animation when the weapon is unknown', () => {
        const animList = ['A', 'B', 'C', 'D'];
        const [small, large] = ['A', 'D'].map((anim) => estimateDamage({ animList }, anim));
        expect(large).toBeGreaterThan(small);
        expect(estimateDamage({ animList: ['A'] }, 'A')).toBeGreaterThan(large);
    });

    test('no flat picture of an explosion lies on what an electric weapon hits in the 3D view', () => {
        const names = ['CoilBolt', 'ElectricBolt', 'TankBolt'].map((name) => createWeapon(rules, name).warhead.rules.animList).flat().concat(rules.audioVisual['weatherConBoltExplosion']);
        const { isSolid } = viewFrame;
        try {
            viewFrame.isSolid = true;
            expect(names.length).toBeGreaterThan(0);
            expect(names.filter((name) => !isPainted(name))).toEqual([]);
            viewFrame.isSolid = false;
            expect(names.some(isPainted)).toBe(false);
        }
        finally {
            viewFrame.isSolid = isSolid;
        }
    });
});
