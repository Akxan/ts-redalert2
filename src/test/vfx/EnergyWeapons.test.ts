import { afterAll, describe, expect, spyOn, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { DataStream } from '@/data/DataStream';
import { IniFile } from '@/data/IniFile';
import { MixFile } from '@/data/MixFile';
import { LaserFx } from '@/engine/renderable/fx/LaserFx';
import { LineTrailFx } from '@/engine/renderable/fx/LineTrailFx';
import { RadBeamFx } from '@/engine/renderable/fx/RadBeamFx';
import { SparkFx } from '@/engine/renderable/fx/SparkFx';
import { TeslaFx } from '@/engine/renderable/fx/TeslaFx';
import { ObjectType } from '@/engine/type/ObjectType';
import { ELECTRIC } from '@/engine/vfx/energy/beamColors';
import { createTravelFx, createWeaponFx } from '@/engine/vfx/energy/projectileFx';
import { SonicFx } from '@/engine/vfx/energy/SonicFx';
import {
    EnergyKind, getBeamEnds, getBoltColor, getElectricPower, getEnergyKind, getHitRise, getLaserColor, getLaserPower, getObjectShape, getTowerTip,
} from '@/engine/vfx/energy/weaponEnergy';
import { Art } from '@/game/art/Art';
import { Rules } from '@/game/rules/Rules';
import { WeaponType } from '@/game/WeaponType';

const log = spyOn(console, 'log').mockImplementation(() => { });
const warn = spyOn(console, 'warn').mockImplementation(() => { });
afterAll(() => {
    log.mockRestore();
    warn.mockRestore();
});

/** The rules the game ships with. */
function open(mix: string, file: string): IniFile {
    const bytes = readFileSync(path.join(import.meta.dir, '../../../public', mix));
    return new IniFile(new MixFile(new DataStream(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))).openFile(file));
}
const rulesIni = open('ini.mix', 'rules.ini').clone().mergeWith(open('res/ra2cd.mix', 'rulescd.ini'));
const rules = new Rules(rulesIni) as any;
const art = new Art(rules, open('ini.mix', 'art.ini').clone().mergeWith(open('res/ra2cd.mix', 'artcd.ini')), undefined, undefined);
const weaponNames: string[] = [...rulesIni.sections.values()]
    .filter((section: any) => section.has('Warhead') && rulesIni.getSection(section.getString('Projectile'))).map(({ name }: any) => name);
const getKind = (name: string) => {
    const weapon = rules.getWeapon(name);
    return getEnergyKind(weapon, rules.getWarhead(weapon.warhead));
};
const palette = { getColorAsHex: (index: number) => index * 0x010101 };
const player = { color: { asHex: () => 0x3060ff } };

/** What the match has when one thing fires at another. */
function fire(weaponName: string, shooter?: { type: ObjectType; name: string }, slot = WeaponType.Primary, extra: object = {}) {
    const weapon = rules.getWeapon(weaponName);
    const isOf = (type: ObjectType) => () => shooter?.type === type;
    const position = { worldPosition: new THREE.Vector3(1000, 100, 1000) };
    return {
        fromWeapon: { rules: weapon, type: slot, warhead: { rules: rules.getWarhead(weapon.warhead) } }, fromPlayer: player, position,
        fromObject: shooter && {
            name: shooter.name, position, art: art.getObject(shooter.name, shooter.type), isBuilding: isOf(ObjectType.Building),
            isInfantry: isOf(ObjectType.Infantry), isVehicle: isOf(ObjectType.Vehicle),
        },
        art: art.getProjectile(weapon.projectile), baseDamageMultiplier: 1,
        target: { obj: undefined, getWorldCoords: () => new THREE.Vector3(2000, 0, 1500) },
        ...extra,
    };
}
const TESLA = { type: ObjectType.Building, name: 'TESLA' };
const PRISM = { type: ObjectType.Building, name: 'ATESLA' };
const TROOPER = { type: ObjectType.Infantry, name: 'SHK' };
const TESLA_TANK = { type: ObjectType.Vehicle, name: 'TTNK' };
const PRISM_TANK = { type: ObjectType.Vehicle, name: 'SREF' };

describe('weapons of the real rules', () => {
    test('get the effect that fits them', () => {
        const kinds: Record<string, string[]> = {};
        for (const name of weaponNames) {
            const kind = getKind(name);
            if (kind !== undefined) {
                (kinds[EnergyKind[kind]] ??= []).push(name);
            }
        }
        expect(weaponNames.length).toBeGreaterThan(150);
        expect(kinds.Electric).toEqual(expect.arrayContaining(['ElectricBolt', 'TankBolt', 'AssaultBolt', 'CoilBolt', 'OPCoilBolt', 'EiffelBolt', 'TeslaFragment']));
        expect(kinds.Laser).toEqual(expect.arrayContaining(['PrismShot', 'PrismSupport', 'Comet', 'CometFragment']));
        expect(kinds.Radiation).toEqual(expect.arrayContaining(['RadBeamWeapon', 'RadBeamWeaponE']));
        expect(kinds.Chrono!.sort()).toEqual(['CRNeutronRifle', 'NeutronRifle', 'NeutronRifleE']);
        expect(kinds.Sonic!.sort()).toEqual(['SonicZap', 'SonicZapE']);
        expect(kinds.Weld).toEqual(['RepairBullet']);
        // Guns, cannons and missiles belong to somebody else.
        for (const name of ['M60', '105mm', 'RedEye2', 'NukeCarrier', 'FlakTrackGun']) {
            expect({ name, kind: getKind(name) }).toEqual({ name, kind: undefined });
        }
    });

    test('all have an effect or none, and never throw', () => {
        const classes = { [EnergyKind.Laser]: LaserFx, [EnergyKind.Electric]: TeslaFx, [EnergyKind.Radiation]: RadBeamFx, [EnergyKind.Chrono]: RadBeamFx, [EnergyKind.Weld]: SparkFx };
        for (const name of weaponNames) {
            const kind = getKind(name);
            const projectile = fire(name, TROOPER);
            const fx = createWeaponFx(projectile, rules, palette, 2);
            const expected = kind === undefined || kind === EnergyKind.Sonic ? undefined : classes[kind];
            expect({ name, fx: fx?.constructor }).toEqual({ name, fx: expected });
            const travel = createTravelFx(projectile, () => undefined, 2);
            expect({ name, travel: travel?.constructor }).toEqual({
                name, travel: kind === EnergyKind.Sonic ? SonicFx : projectile.art.useLineTrail ? LineTrailFx : undefined,
            });
            fx?.dispose();
            travel?.dispose();
        }
    });

    test('missiles draw a line behind them, shells do not', () => {
        for (const name of ['RedEye2', 'Medusa', 'HoverMissile', 'Hellfire', 'Maverick']) {
            expect(createTravelFx(fire(name), () => undefined, 2)).toBeInstanceOf(LineTrailFx);
        }
        for (const name of ['105mm', 'CoilBolt', 'M60']) {
            expect(createTravelFx(fire(name), () => undefined, 2)).toBeUndefined();
        }
    });

    test('beams have the colour of their player or the usual one', () => {
        expect(getLaserColor(rules.getWeapon('PrismShot'), player)).toBe(0x3060ff);
        expect(getLaserColor(rules.getWeapon('PrismShot'), undefined)).toBe(0xff0000);
        expect(getLaserColor(rules.getWeapon('LaserFire'), player)).toBe(0xff0000);
        expect(getBoltColor(rules.getWeapon('CoilBolt'), palette)).toBe(0x0a0a0a);
        expect(getBoltColor(rules.getWeapon('OPCoilBolt'), palette)).toBe(0x050505);
        expect(getBoltColor(rules.getWeapon('CoilBolt'), undefined)).toBe(ELECTRIC.bright);
    });

    test('electricity grows from the trooper to the overpowered coil', () => {
        expect(getElectricPower(fire('ElectricBolt', TROOPER))).toBe(1);
        expect(getElectricPower(fire('TankBolt', TESLA_TANK))).toBe(2);
        expect(getElectricPower(fire('CoilBolt', TESLA))).toBe(3);
        expect(getElectricPower(fire('OPCoilBolt', TESLA, WeaponType.Secondary))).toBe(4);
        expect(getElectricPower(fire('TeslaFragment'))).toBe(1);
    });

    test('a prism beam grows with the towers that feed it, splinters are thin', () => {
        const feed = (count: number) => getLaserPower(fire('PrismShot', PRISM, WeaponType.Primary, { baseDamageMultiplier: 1 + count * 1.5 }));
        expect([feed(0), feed(1), feed(2), feed(3)]).toEqual([2, 3, 4, 4]);
        expect(getLaserPower(fire('CometFragment'))).toBe(1);
        expect(getLaserPower(fire('PrismSupport', PRISM, WeaponType.Secondary))).toBe(1);
    });
});

describe('ends of a beam', () => {
    const prism = rules.general.prism.type;

    test('a tower feeds another one from crystal to crystal', () => {
        const target = { obj: undefined, getWorldCoords: () => new THREE.Vector3(2000, 100, 1500) };
        const { source, target: end, isFeeding } = getBeamEnds(fire('PrismSupport', PRISM, WeaponType.Secondary, { target }), prism);
        expect(isFeeding).toBe(true);
        // Both crystals are at the same height over towers that stand on the same ground.
        expect(end.y).toBeCloseTo(source.y, 5);
        expect(end.x - source.x).toBeCloseTo(1000, 5);
        expect(end.z - source.z).toBeCloseTo(500, 5);
        const tip = getTowerTip(fire('PrismShot', PRISM).fromObject, true);
        expect(source.y).toBeCloseTo(tip.y, 5);
    });

    test('a bolt leaves the ball of the coil, a splinter the body it broke on', () => {
        const coil = getBeamEnds(fire('CoilBolt', TESLA), prism);
        const tank = getBeamEnds(fire('TankBolt', TESLA_TANK), prism);
        const splinter = getBeamEnds(fire('TeslaFragment'), prism);
        expect(coil.source.y).toBeGreaterThan(tank.source.y + 60);
        expect(tank.source).toEqual({ x: 1000, y: 100, z: 1000 });
        expect(splinter.source.y).toBeGreaterThan(100);
        expect(getBeamEnds(fire('Comet', PRISM_TANK), prism).source.y).toBeGreaterThanOrEqual(100);
        expect([coil, tank, splinter].some(({ isFeeding }) => isFeeding)).toBe(false);
    });

    test('are on the models of the towers if there are any, also where one of them is fed', () => {
        const obj = { isUnit: () => false, isBuilding: () => true, position: { worldPosition: new THREE.Vector3(2000, 100, 1500) } };
        const target = { obj, getWorldCoords: () => obj.position.worldPosition };
        const locateMuzzle = (shooter: object, muzzle: { y: number }) => {
            muzzle.y = shooter === obj ? 333 : 222;
            return true;
        };
        const world = { renderableManager: { getRenderableByGameObject: () => undefined, locateMuzzle } };
        expect(createWeaponFx(fire('PrismSupport', PRISM, WeaponType.Secondary, { target }), rules, palette, 2, world)).toMatchObject({ sourcePos: { y: 222 }, targetPos: { y: 333 } });
        const shot = fire('PrismShot', PRISM, WeaponType.Primary, { target });
        expect(createWeaponFx(shot, rules, palette, 2, world)).toMatchObject({ sourcePos: { y: 222 }, targetPos: getBeamEnds(shot, prism).target });
    });

    test('are where the screen shows the units: one in a crater, the other on level ground', () => {
        const poseObj = new THREE.Object3D();
        poseObj.position.set(40, 0, 40);
        poseObj.updateMatrix();
        const place = new THREE.Vector3(1000, 100, 1000);
        const projectile = fire('Comet', PRISM_TANK);
        const drawnUnits = new Map<any, any>([[projectile.fromObject, { getPosition: () => place, poseObj }]]);
        const world = { renderableManager: { getRenderableByGameObject: (object: any) => drawnUnits.get(object) } };
        const { sourcePos, targetPos } = createWeaponFx(projectile, rules, palette, 2, world) as any;
        const { source, target } = getBeamEnds(projectile, prism);
        expect(sourcePos).toEqual({ x: source.x + 40, y: source.y, z: source.z + 40 });
        expect(targetPos).toEqual(target);
        const obj = { isUnit: () => true, isBuilding: () => false, position: { worldPosition: new THREE.Vector3(2000, 0, 1500) } };
        drawnUnits.set(obj, { getPosition: () => new THREE.Vector3(1990, 0, 1500), poseObj });
        const hit: any = createWeaponFx({ ...projectile, target: { ...projectile.target, obj } }, rules, palette, 2, world);
        expect(hit.targetPos).toMatchObject({ x: 2030, z: 1540 });
    });

    test('are at the bottom of a crater if they are splinters or go to the ground there, but never on a building', () => {
        const locateGround = ({ x, y, z }: THREE.Vector3Like) => ({ x: x + 40, y: y - 3, z: z + 40 });
        const world = { renderableManager: { getRenderableByGameObject: () => undefined, locateGround } };
        const splinter = fire('CometFragment');
        const { source, target } = getBeamEnds(splinter, prism);
        expect(createWeaponFx(splinter, rules, palette, 2, world)).toMatchObject({ sourcePos: locateGround(source), targetPos: locateGround(target) });
        expect(createWeaponFx(splinter, rules, palette, 2)).toMatchObject({ sourcePos: source, targetPos: target });
        const obj = { isUnit: () => false, isBuilding: () => true, position: { worldPosition: new THREE.Vector3(2000, 0, 1500) } };
        const atHouse = { ...splinter, target: { ...splinter.target, obj } };
        expect(createWeaponFx(atHouse, rules, palette, 2, world)).toMatchObject({ targetPos: getBeamEnds(atHouse, prism).target });
    });

    test('hits the body and not the feet', () => {
        const position = { worldPosition: new THREE.Vector3() };
        const soldier = { position, isInfantry: () => true };
        const tank = { position, rules: { strength: 400 } };
        const obj = { ...soldier };
        const { target } = getBeamEnds(fire('ElectricBolt', TROOPER, WeaponType.Primary, { target: { obj, getWorldCoords: () => new THREE.Vector3(5, 6, 7) } }), prism);
        expect(target).toMatchObject({ x: 5, z: 7 });
        expect(target.y).toBeCloseTo(6 + getHitRise(soldier), 5);
        expect(getHitRise(soldier)).toBeGreaterThan(0);
        expect(getHitRise(tank)).toBeGreaterThan(0);
        expect(getHitRise(undefined)).toBe(0);
    });
});

describe('unknown things', () => {
    test('a weapon or unit without the usual fields does not throw', () => {
        expect(getEnergyKind(undefined)).toBeUndefined();
        expect(getEnergyKind({})).toBeUndefined();
        expect(getEnergyKind({ isRadBeam: true })).toBe(EnergyKind.Radiation);
        for (const thing of [{}, { rules: {} }, { isBuilding: () => true }, { isInfantry: () => true }]) {
            const { width, height } = getObjectShape(thing);
            expect(width).toBeGreaterThan(5);
            expect(width).toBeLessThan(120);
            expect(height).toBeGreaterThan(5);
            expect(height).toBeLessThan(120);
        }
        const tower = { position: { worldPosition: new THREE.Vector3(1, 2, 3) }, art: {} };
        expect(getTowerTip(tower, true)).toEqual({ x: 1, y: 2, z: 3 });
    });
});
