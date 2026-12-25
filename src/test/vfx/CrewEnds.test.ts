import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { TerrainType } from '@/engine/type/TerrainType';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { blownOn, Cause, END_OPTIONS } from '@/engine/vfx/gore/crew/ends/endOptions';
import type { Stage } from '@/engine/vfx/gore/crew/ends/Stage';
import { Wreck } from '@/engine/vfx/gore/crew/ends/Wreck';
import { Place } from '@/engine/vfx/gore/deathPlan';
import type { DeathScript } from '@/engine/vfx/gore/dying/moves';
import { FigureArt } from '@/engine/vfx/gore/dying/FigureArt';
import { Harm } from '@/engine/vfx/gore/dying/harm';
import { Victim } from '@/engine/vfx/gore/dying/Victim';
import { createGore, createLook } from './goreFixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    expect(errors).not.toHaveBeenCalled();
    errors.mockClear();
});
const MIDDLE = 2048;
const option = END_OPTIONS[Cause.Fuse].find(({ name }) => name === 'looksOutTooLate')!;

/** One man in the hatch of a tank in the middle of the map, whose ammunition burns. */
function createScene(terrainType = TerrainType.Clear) {
    const scene = createGore(16, () => ({ terrainType })), { ctx } = scene, { dying } = scene.module as any;
    const loss: any = { x: MIDDLE, y: 0, z: MIDDLE, headX: 1, headZ: 0, dirX: 1, dirZ: 0, size: 1, exits: [], hasDoors: false };
    const wreck = new Wreck(loss), exit = wreck.exits[0], rim = wreck.rim(exit)!;
    const stage = { ctx, wreck, exit, course: { x: 1, z: 0 }, situation: {}, isLast: true } as unknown as Stage;
    const victim = new Victim({
        x: rim.x, y: rim.y - 60, z: rim.z, dirX: 1, dirZ: 0, look: createLook(), facing: 2, height: 0, isMoving: false, isProne: false,
        circumstances: { cause: InfDeathType.Explode, way: DeathType.Normal, place: Place.Ground, human: true, machine: false, crashed: false },
    }, Harm.Blast, 1, new VfxRandom(7), new FigureArt(ctx.sprites, (scene.module as any).art));
    dying.start(victim, option.end(victim, dying.fx, stage));
    return { ...scene, stage, rim, victim, redirect: (death: DeathScript) => dying.redirect(victim, death) as boolean };
}

describe('who looks out of the hatch while the ammunition burns', () => {
    test('needs a hatch, not a door', () => {
        const at = (isDoor: boolean) => option.fits!({ exit: { isDoor } } as Stage);
        expect(option.weight).toBeGreaterThan(0);
        expect(at(false)).toBeGreaterThan(0);
        expect(at(true)).toBe(0);
    });
    test('stands in it for a moment, up to his belt', () => {
        const { rim, run, victim } = createScene();
        run(0.6);
        expect([victim.isHeld, victim.x, victim.z]).toEqual([true, rim.x, rim.z]);
        expect(victim.y).toBeLessThan(rim.y);
        expect(victim.y).toBeGreaterThan(rim.y - 60);
    });
    test('is thrown up when it goes off', () => {
        const { corpses, redirect, rim, run, victim } = createScene();
        run(0.6);
        expect(redirect(blownOn(1, 1, 0, true))).toBe(true);
        let highest = 0;
        run(6, () => { highest = Math.max(highest, victim.y); });
        expect(highest).toBeGreaterThan(rim.y + 60);
        expect(corpses).toHaveLength(1);
    });
    test('runs away when nothing goes off, and dies of his wound beside a trail of blood', () => {
        const scene = createScene();
        scene.run(12);
        const [corpse] = scene.corpses;
        expect(scene.count().dying).toBe(0);
        expect(Math.hypot(corpse.x - MIDDLE, corpse.z - MIDDLE)).toBeGreaterThan(300);
        expect(scene.blood()).toBeGreaterThan(0.5);
    });
    test('drowns when there is water beside the wreck', () => {
        const scene = createScene(TerrainType.Water);
        const { victim } = scene;
        scene.run(2);
        expect(Math.hypot(victim.x - MIDDLE, victim.z - MIDDLE)).toBeLessThan(300);
        scene.run(14);
        expect([scene.count().dying, scene.count().stains]).toEqual([0, 0]);
    });
});
