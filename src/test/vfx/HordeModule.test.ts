import { describe, expect, test } from 'bun:test';
import { HordeEvent, HordeNews } from '@/game/event/HordeEvent';
import { HordeSignal, HordeSignalEvent } from '@/game/horde/hordeSignals';
import { ALL_KINDS, BOSS, BRUTE, BURSTER } from '@/game/horde/kinds';
import { Fluid } from '@/engine/vfx/core/Terrain';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { Place } from '@/engine/vfx/gore/deathPlan';
import { findOptions } from '@/engine/vfx/gore/dying/deathOptions';
import { burstsOpen } from '@/engine/vfx/gore/dying/deaths/rotten';
import { hurledAway } from '@/engine/vfx/gore/dying/deaths/blown';
import { knockedBack } from '@/engine/vfx/gore/dying/deaths/shot';
import { Harm } from '@/engine/vfx/gore/dying/harm';
import { HordeModule } from '@/engine/vfx/horde/HordeModule';
import { restless } from '@/engine/vfx/horde/restless';
import { createGore, createSoldier } from './goreFixture';

/** A match against the dead in which nothing happens by itself. */
function setup() {
    const gore = createGore(12), { ctx, events, shown, system } = gore, horde = new HordeModule(), listeners: [unknown, (event: any) => void][] = [];
    const world = {
        on: (type: unknown, listener: (event: any) => void) => listeners.push([type, listener]), isRevealed: () => true,
        renderableManager: { getRenderableByGameObject: (object: object) => shown.get(object) },
    };
    horde.init(ctx);
    horde.connect(world as any);
    const dispatch = (event: any) => listeners.forEach(([type, listen]) => type === event.type && listen(event));
    let time = 0;
    const play = (seconds: number) => {
        for (let i = Math.round(seconds * 60); i > 0; i--) {
            horde.update({ dt: 1 / 60, time: time += 1 / 60 } as any);
        }
    };
    /** One of the dead, and what is drawn of him. */
    const enter = (name: string, rx = 5, ry = 5) => {
        const unit = createSoldier(rx, ry, { name, isMoving: false }), drawn = { movement: undefined as any, getPosition: () => unit.position.worldPosition };
        shown.set(unit, drawn);
        return { unit, drawn };
    };
    return { ...gore, events, system, horde, dispatch, play, enter };
}
const CIRCUMSTANCES = { cause: InfDeathType.Gunfire, way: DeathType.Normal, place: Place.Ground, human: true, machine: false, crashed: false };
const choose = (risen: string, harm: Harm, more: object = {}) => findOptions({ harm, look: { risen, ...more }, casualty: { circumstances: CIRCUMSTANCES } } as any);

describe('the dead who walk again', () => {
    test('dig themselves out, or get up from where they were bitten', () => {
        const { dispatch, play, enter, ctx } = setup(), dug = enter('ZCIVA'), bitten = enter('ZSOLA', 7, 7), woken: object[] = [];
        ctx.signals.wake.on((place) => woken.push(place));
        dispatch(new HordeEvent(HordeNews.Risen, 0, [], dug.unit, false));
        dispatch(new HordeEvent(HordeNews.Risen, 0, [], bitten.unit, true));
        expect(woken).toEqual([{ x: 7 * 256, z: 7 * 256, isRisen: false }]);
        play(1);
        expect(dug.drawn.movement.clip).toBe('Rise');
        expect(bitten.drawn.movement.clip).toBe('Wake');
        const share = dug.drawn.movement.share;
        play(1);
        expect(dug.drawn.movement.share).toBeGreaterThan(share);
        // At the end the match has him.
        play(4);
        dug.drawn.movement = undefined;
        play(1);
        expect(dug.drawn.movement).toBeUndefined();
    });

    test('get up a second time where they fell', () => {
        const { dispatch, play, enter, ctx } = setup(), fallen = enter('ZSOLB'), again = enter('ZSOLB'), woken: object[] = [];
        ctx.signals.wake.on((place) => woken.push(place));
        dispatch(new HordeSignalEvent(HordeSignal.Slump, fallen.unit, { rx: 5, ry: 5 } as any, { ticks: 60 }));
        expect(restless.has(fallen.unit)).toBe(true);
        play(4);
        dispatch(new HordeEvent(HordeNews.Risen, 0, [], again.unit, false));
        play(0.1);
        expect(woken).toHaveLength(1);
        expect(again.drawn.movement.clip).toBe('Wake');
    });

    test('show all their abilities and come to rest', () => {
        const { dispatch, play, enter, horde, ctx } = setup(), one = enter(BOSS), other = enter('E1', 7, 5);
        for (const signal of Object.values(HordeSignal).filter((value) => typeof value === 'number') as HordeSignal[]) {
            dispatch(new HordeSignalEvent(signal, one.unit, { rx: 5, ry: 5 } as any, { target: other.unit, to: { rx: 7, ry: 5 } as any, tiles: [{ rx: 6, ry: 6 } as any], radius: 2, ticks: 20, strength: 1 }));
            play(0.5);
        }
        expect(ctx.particles.count).toBeGreaterThan(0);
        play(12);
        const parts = horde as any;
        expect([parts.gestures.size, parts.runs.size, parts.tumbles.size, parts.rings.length, parts.stirs.length, parts.beds.length]).toEqual([0, 0, 0, 0, 0, 0]);
    });

    test('bleed old blood', () => {
        const { kill, run, ctx } = setup(), spilt = new Set<Fluid>(), spill = ctx.terrain.spill.bind(ctx.terrain);
        ctx.terrain.spill = (fluid: Fluid, ...rest: any[]) => {
            spilt.add(fluid);
            return (spill as any)(fluid, ...rest);
        };
        kill(createSoldier(5, 5));
        run(6);
        expect(spilt).toEqual(new Set([Fluid.Blood]));
        kill(createSoldier(3, 3, { name: 'ZCIVC' }));
        run(6);
        expect(spilt).toEqual(new Set([Fluid.Blood, Fluid.Oil]));
    });

    test('leave no body behind when they get up from it', () => {
        const gore = setup(), { kill, run, ctx } = gore, fallen = createSoldier(5, 5, { name: 'ZSOLA' });
        restless.add(fallen);
        kill(fallen);
        run(6);
        expect(gore.corpses).toHaveLength(1);
        ctx.signals.wake.emit({ x: 9 * 256, z: 9 * 256, isRisen: true });
        expect(gore.corpses).toHaveLength(1);
        ctx.signals.wake.emit({ x: 5 * 256, z: 5 * 256, isRisen: true });
        expect(gore.corpses).toHaveLength(0);
    });
});

describe('how the dead die for good', () => {
    test('the bloated one bursts, whatever hits him', () => {
        for (const harm of [Harm.Bullet, Harm.Blast, Harm.Fire, Harm.Electricity]) {
            expect([...choose(BURSTER, harm)].sort((a, b) => b.weight - a.weight)[0].death).toBe(burstsOpen);
        }
    });

    test('nothing throws the big ones', () => {
        for (const harm of [Harm.Bullet, Harm.Blast, Harm.Volley]) {
            const deaths = choose(BRUTE, harm, { heft: 3 }).map(({ death }) => death);
            expect(deaths).not.toContain(hurledAway);
            expect(deaths).not.toContain(knockedBack);
        }
    });

    test('whoever will get up again stays whole', () => {
        const options = findOptions({ harm: Harm.Blast, look: { risen: 'ZSOLA' }, casualty: { circumstances: CIRCUMSTANCES, isRestless: () => true } } as any);
        expect(options.some(({ needsBlood }) => needsBlood)).toBe(false);
    });

    test('the fist of a brute comes down as far as it reaches, not in the middle of a house', () => {
        const { dispatch, enter, ctx } = setup(), brute = enter('ZBRUTE', 5, 5), places: number[] = [];
        ctx.signals.tremor.on(({ x }) => places.push(x));
        const { x, y, z } = brute.unit.position.worldPosition, hit = (target: object) => dispatch(new HordeSignalEvent(HordeSignal.Smash, brute.unit, { rx: 5, ry: 5 } as any, { target, strength: 1 }));
        hit({ position: { worldPosition: { x: x + 500, y, z } } });
        hit({ position: { worldPosition: { x: x + 300, y, z } }, isInfantry: () => true });
        expect(places.map((at) => Math.round(at - x))).toEqual([130, 300]);
    });
    test('everybody has a death for every harm, also without blood', () => {
        for (const name of ALL_KINDS) {
            for (const harm of Object.values(Harm).filter((value) => typeof value === 'number') as Harm[]) {
                expect(choose(name, harm).some(({ needsBlood }) => !needsBlood), `${name} ${Harm[harm]}`).toBe(true);
            }
        }
    });
});
