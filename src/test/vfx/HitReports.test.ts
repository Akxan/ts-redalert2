import { describe, expect, test } from 'bun:test';
import { EventType } from '@/game/event/EventType';
import { GameEventBus } from '@/game/GameEventBus';
import { DeathType } from '@/game/gameobject/common/DeathType';
import type { VfxWorld } from '@/engine/vfx/core/VfxContext';
import { getHitSource, HitSource } from '@/engine/vfx/hits/HitSource';
import { HitSurfaces } from '@/engine/vfx/hits/HitSurfaces';
import type { HitTarget } from '@/engine/vfx/hits/matchTypes';
import { MatchBlows, type Arrival, type Blow } from '@/engine/vfx/hits/MatchBlows';
import { WeaponType } from '@/game/WeaponType';
import { createObject, createWeapon, loadRules } from './combatFixture';

const rules = loadRules();
const weapon = (name: string) => createWeapon(rules, name, WeaponType.Primary);
const unit = (kind: 'infantry' | 'vehicle' | 'building', x: number, z: number, more: Record<string, unknown> = {}) =>
    createObject(kind, [x, 0, z], { healthTrait: { health: 80 }, ...more } as any) as unknown as HitTarget;

function listen(radiation = 0) {
    const events = new GameEventBus();
    const strikes: Blow[] = [];
    const arrivals: Arrival[] = [];
    const smeared: HitTarget[] = [];
    const world = {
        game: { currentTick: 5, events, mapRadiationTrait: { getRadLevel: () => radiation } },
        on: (type: any, handler: (event: any) => void) => void events.subscribe(type, handler),
    } as unknown as VfxWorld;
    const surfaces = new HitSurfaces();
    const blows = new MatchBlows(world, { mapY: () => 0 }, surfaces, {
        strike: (blow) => void strikes.push(blow), arrive: (arrival) => void arrivals.push(arrival), smear: (vehicle) => void smeared.push(vehicle),
    });
    const dispatch = (type: EventType, event: object) => events.dispatch({ type, ...event } as any);
    const hurt = (target: HitTarget, before: number, health: number, damage: number, attacker?: object) =>
        dispatch(EventType.InflictDamage, { target, attacker, damageHitPoints: damage, currentHealth: health, prevHealth: before });
    const shoot = (name: string, shooter: HitTarget, obj: HitTarget | undefined, x: number, z: number) => {
        const used = weapon(name);
        const projectile = createObject('projectile', [x, 40, z], { fromWeapon: used, fromObject: shooter as any, target: { obj, getWorldCoords: () => ({ x, y: 40, z }) } as any });
        return {
            used, projectile,
            land: (inBetween?: () => void) => {
                dispatch(EventType.ObjectDestroy, { target: projectile });
                inBetween?.();
                dispatch(EventType.WarheadDetonate, { target: used.warhead, position: { x, y: 40, z } });
            },
        };
    };
    return { blows, surfaces, strikes, arrivals, smeared, hurt, shoot, dispatch };
}

describe('what hits', () => {
    test('is read from weapon and warhead', () => {
        const soldier = createObject('infantry', [0, 0, 0]);
        const tank = createObject('vehicle', [0, 0, 0]);
        const of = (name: string, shooter = tank) => HitSource[getHitSource(weapon(name), weapon(name).warhead.rules, shooter as any)];
        expect(of('M60', soldier)).toBe('Rifle');
        expect(of('105mm')).toBe('Shell');
        expect(of('155mm')).toBe('Artillery');
        expect(of('RedEye2', soldier)).toBe('Rocket');
        expect(of('CoilBolt')).toBe('Tesla');
        expect(of('Comet')).toBe('Beam');
        expect(of('GoodTeeth', soldier)).toBe('Bite');
        expect(of('DroneJump')).toBe('Saw');
        expect(of('AWP', soldier)).toBe('Sniper');
        expect(of('SonicZap')).toBe('Sound');
        expect(HitSource[getHitSource(undefined, { radiation: true })]).toBe('Radiation');
        expect(HitSource[getHitSource(undefined, {})]).toBe('Blast');
    });
});

describe('reports of the match', () => {
    test('a direct hit comes along the way of the shot, whoever stands close is hit from the explosion', () => {
        const { strikes, arrivals, hurt, shoot } = listen();
        const [shooter, target, neighbour] = [unit('vehicle', 0, 2000), unit('vehicle', 0, 1000), unit('infantry', 100, 1000)];
        const shot = shoot('105mm', shooter, target, 0, 1040);
        shot.land(() => {
            hurt(target, 80, 60, 90, { weapon: shot.used, obj: shooter });
            hurt(neighbour, 100, 40, 90, { weapon: shot.used, obj: shooter });
        });
        expect(strikes).toHaveLength(2);
        expect(strikes[0]).toMatchObject({ target, source: HitSource.Shell, health: 60, before: 80, isSplash: false, isBlocked: false, fromAbove: false });
        expect(strikes[0].dz).toBeCloseTo(-1);
        expect(strikes[1]).toMatchObject({ target: neighbour, isSplash: true });
        expect(strikes[1].dx).toBeGreaterThan(0.9);
        expect(strikes[1].force).toBeGreaterThan(strikes[0].force);
        expect(arrivals).toHaveLength(1);
        expect([...arrivals[0].hurt]).toEqual([target, neighbour]);
    });

    test('know the shot, so that its marks are where it is seen to hit: beams end in the middle of the picture', () => {
        const { surfaces, strikes, hurt, shoot } = listen();
        const [shooter, target] = [unit('vehicle', 0, 2000), unit('building', 0, 1000)];
        const { land, projectile, used } = shoot('CoilBolt', shooter, target, 0, 1000);
        land(() => hurt(target, 80, 60, 90, { weapon: used, obj: shooter }));
        expect(strikes[0].shot).toBe(projectile);
        const place = surfaces.getPlace(projectile)!;
        expect(place).toMatchObject({ x: 0, z: 1000 });
        expect(place.y).toBeGreaterThan(60);
    });

    test('a shot that can do nothing to its target is blocked, one that went past it is not', () => {
        const { strikes, arrivals, shoot } = listen();
        const [shooter, target] = [unit('infantry', 0, 2000), unit('vehicle', 0, 1000)];
        shoot('M60', shooter, target, 0, 1000).land();
        expect(strikes).toHaveLength(1);
        expect(strikes[0]).toMatchObject({ target, isBlocked: true, health: 80, before: 80 });
        shoot('M60', shooter, target, 900, 1000).land();
        expect(strikes).toHaveLength(1);
        expect(arrivals).toHaveLength(2);
    });

    test('damage without a detonation is told in the next frame', () => {
        const { blows, strikes, hurt } = listen(200);
        const soldier = unit('infantry', 0, 0, { tile: {} });
        const drone = unit('vehicle', -300, 0);
        hurt(soldier, 50, 45, 5);
        hurt(soldier, 45, 30, 20, { weapon: weapon('DroneJump'), obj: drone });
        expect(strikes).toHaveLength(0);
        blows.update();
        expect(strikes.map(({ source }) => HitSource[source])).toEqual(['Radiation', 'Saw']);
        expect(strikes[0]).toMatchObject({ dx: 0, dz: 0 });
        expect(strikes[1].dx).toBeCloseTo(1);
        blows.update();
        expect(strikes).toHaveLength(2);
    });

    test('whoever drives over a fence is hit from the front, a soldier leaves his blood', () => {
        const { strikes, smeared, dispatch } = listen();
        const tank = unit('vehicle', 0, 0, { direction: 90 });
        const crush = (target: HitTarget, by?: HitTarget) =>
            dispatch(EventType.ObjectDestroy, { target: Object.assign(target, { deathType: DeathType.Crush }), attackerInfo: by && { obj: by } });
        crush(unit('infantry', 0, 0), tank);
        crush(unit('building', 0, 0));
        dispatch(EventType.ObjectDestroy, { target: unit('building', 0, 0), attackerInfo: { obj: tank } });
        expect(strikes).toHaveLength(0);
        expect(smeared).toEqual([tank]);
        crush(unit('building', 0, 0), tank);
        expect(strikes).toHaveLength(1);
        expect(strikes[0]).toMatchObject({ target: tank, source: HitSource.Contact, health: 80, before: 80, isBlocked: false });
        expect(strikes[0].dx).toBeCloseTo(1);
    });

    test('nothing is told about healing, and a flood of reports is cut off', () => {
        const { blows, strikes, hurt } = listen();
        const soldier = unit('infantry', 0, 0);
        hurt(soldier, 50, 50, 0);
        blows.update();
        expect(strikes).toHaveLength(0);
        for (let i = 0; i < 500; i++) {
            hurt(soldier, 50, 49, 1);
        }
        blows.update();
        expect(strikes.length).toBeWithin(1, 100);
    });
});
