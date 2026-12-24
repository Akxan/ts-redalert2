import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { findHold } from '@/engine/vfx/breach/findHold';
import type { Casualty } from '@/engine/vfx/gore/Casualty';
import { Place } from '@/engine/vfx/gore/deathPlan';
import { RockDeaths } from '@/engine/vfx/gore/RockDeaths';
import type { FelledTree } from '@/engine/vfx/wreck/match/FelledTrees';
import { FelledTrees } from '@/engine/vfx/wreck/match/FelledTrees';
import { BreachCause } from '@/game/breach/groundTypes';
import { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import { EventType } from '@/game/event/EventType';
import { GameEventBus } from '@/game/GameEventBus';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { createObject, createWreckScene, expectNoErrors, restoreQuality } from './wreckFixture';
const TILE = 256, LEVEL = 104.5, flat = (z: number) => ({ z, rampType: 0, terrainType: 0 });
/** The edge at 5, 5 sinks by four levels, and at its foot 5, 6 rubble rises by one. */
const event = new TerrainBreachEvent(BreachCause.Collapse, [{ tile: { rx: 5, ry: 5 }, before: flat(4), after: flat(0) }, { tile: { rx: 5, ry: 6 }, before: flat(0), after: flat(1) }] as any,
    { rx: 5, ry: 5 } as any, { x: 0, y: -1 }, undefined, 1000, 1);
const soldier = (ry: number, way = DeathType.Crush) => ({ x: 5.5 * TILE, y: 0, z: (ry + 0.5) * TILE, dirX: 0, dirZ: 0, height: 0, circumstances: { way, cause: InfDeathType.None, place: Place.Ground, human: true } }) as unknown as Casualty;
beforeEach(() => { expectNoErrors(); });
afterAll(restoreQuality);
describe('whoever a cliff takes along', () => {
    test('loses the ground below him', () => {
        expect(findHold(event, { x: 5.5 * TILE, z: 5.5 * TILE })).toEqual({ y: 4 * LEVEL, sunk: 4 * LEVEL, outX: -0, outZ: 1 });
        expect(findHold(event, { x: 5.5 * TILE, z: 6.5 * TILE })!.sunk).toBe(-LEVEL);
        expect(findHold(event, { x: 8.5 * TILE, z: 5.5 * TILE })).toBeUndefined();
    });
    test('falls from the edge, or is hit once the blocks are down', () => {
        const events = new GameEventBus(), rocks = new RockDeaths({ on: (type: EventType, listen: any) => events.subscribe(type, listen) } as any), dead: Casualty[] = [];
        events.dispatch(event);
        const edge = soldier(5), below = soldier(6), far = soldier(9), shot = soldier(5, DeathType.Normal);
        expect([edge, below, far, shot].map((one) => rocks.take(one, () => true))).toEqual([false, true, false, false]);
        expect(edge).toMatchObject({ y: 4 * LEVEL, dirZ: 1, isRockFall: true, circumstances: { way: DeathType.Normal, place: Place.Air } });
        expect(far.isRockFall).toBeUndefined();
        const update = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) rocks.update(1 / 60, (casualty) => dead.push(casualty)); };
        update(0.5);
        expect(dead).toEqual([]);
        update(0.8);
        expect(dead).toEqual([below]);
        expect(below.circumstances.way).toBe(DeathType.Crush);
        // Somebody whom a tank runs over later has nothing to do with it.
        expect(rocks.take(soldier(5), () => true)).toBe(false);
    });
    test('trees go over the edge from the height at which they stood', () => {
        const { ctx, events } = createWreckScene(), heard: FelledTree[] = [];
        const felled = new FelledTrees({ on: (type: EventType, listen: any) => events.subscribe(type, listen), game: { rules: {} } } as any, ctx, (tree) => heard.push(tree));
        const tree = createObject('Terrain', 5, 5, { name: 'TREE01' }), other = createObject('Terrain', 12, 12, { name: 'TREE01' });
        for (const target of [tree, other]) events.dispatch({ type: EventType.ObjectDestroy, target } as any);
        events.dispatch(event);
        felled.update();
        expect(heard).toHaveLength(2);
        expect(heard[0].tornAt).toBe(4 * LEVEL);
        expect(heard[0].push.dirZ).toBeGreaterThan(0.8);
        expect(heard[1].tornAt).toBeUndefined();
    });
});
