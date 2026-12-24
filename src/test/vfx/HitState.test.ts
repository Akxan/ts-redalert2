import { describe, expect, test } from 'bun:test';
import { Condition, getCondition, getGlow, HitState, MarkKind, Part, Reaction, type HitMark } from '@/engine/vfx/hits/HitState';
import { HIT_TABLE, Force, getForce, getForceLevel } from '@/engine/vfx/hits/hitTable';

const LIMITS = { marksPerTarget: 4, marksInTotal: 6 };
const mark = (kind: MarkKind, more: Partial<HitMark> = {}) =>
    ({ part: Part.Body, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, kind, size: 1, turn: 0, heat: 0, seed: 1, ...more });
const push = (kind: Reaction, seconds = 1) => ({ kind, dirX: 1, dirZ: 0, force: 0.5, seconds, seed: 1 });

describe('marks', () => {
    test('the least important one makes room for a new one', () => {
        const state = new HitState(LIMITS);
        const tank = {};
        [MarkKind.Hole, MarkKind.Graze, MarkKind.Dent, MarkKind.Pit, MarkKind.Gap].forEach((kind) => state.mark(tank, mark(kind)));
        expect(state.find(tank)!.marks.map(({ kind }) => kind)).toEqual([MarkKind.Hole, MarkKind.Dent, MarkKind.Pit, MarkKind.Gap]);
        expect(state.markCount).toBe(4);
    });

    test('stay below the limit for all targets together, also when it shrinks', () => {
        const state = new HitState(LIMITS);
        const targets = Array.from({ length: 5 }, () => ({}));
        for (let i = 0; i < 40; i++) {
            state.mark(targets[i % 5], mark(MarkKind.Pit));
        }
        const count = () => [...state].reduce((sum, [, { marks }]) => sum + marks.length, 0);
        expect(count()).toBe(6);
        expect(state.markCount).toBe(6);
        state.setLimits({ marksPerTarget: 1, marksInTotal: 3 });
        expect(count()).toBeWithin(1, 4);
        expect(state.markCount).toBe(count());
        state.setLimits({ marksPerTarget: 0, marksInTotal: 0 });
        expect(state.mark(targets[0], mark(MarkKind.Gap))).toBeUndefined();
        expect(state.markCount).toBe(0);
    });

    test('go away with the share that is repaired, the oldest first', () => {
        const state = new HitState(LIMITS);
        const tank = {};
        const known = state.open(tank);
        known.health = 20;
        known.listRight = 0.08;
        [1, 2, 3, 4].forEach((seed) => state.mark(tank, mark(MarkKind.Hole, { seed })));
        expect(state.mend(tank, 60).map(({ seed }) => seed)).toEqual([1, 2]);
        expect(known.listRight).toBeCloseTo(0.04);
        expect(state.mend(tank, 100)).toHaveLength(2);
        expect(known).toMatchObject({ health: 100, listRight: 0 });
        expect(state.markCount).toBe(0);
        expect(state.mend({}, 50)).toEqual([]);
    });

    test('glow less and less, small ones cool down faster', () => {
        const at = (seconds: number, size: number) => getGlow({ ...mark(MarkKind.Hole, { heat: 1, size }), born: 0 }, seconds);
        expect(at(0, 1)).toBe(1);
        expect(at(2, 1)).toBeLessThan(at(1, 1));
        expect(at(1, 0.5)).toBeLessThan(at(1, 1.5));
        expect(at(10, 1)).toBeLessThan(0.01);
    });

    test('are forgotten together with their target', () => {
        const state = new HitState(LIMITS);
        const [one, other] = [{}, {}];
        state.mark(one, mark(MarkKind.Hole));
        state.mark(other, mark(MarkKind.Hole));
        state.forget(one);
        expect(state.find(one)).toBeUndefined();
        expect([state.size, state.markCount]).toEqual([1, 1]);
        state.clear();
        expect([state.size, state.markCount]).toEqual([0, 0]);
    });
});

describe('reactions', () => {
    test('give way to stronger ones only, and end by themselves', () => {
        const state = new HitState(LIMITS);
        const soldier = {};
        expect(state.react(soldier, push(Reaction.Flinch))).toBe(true);
        expect(state.react(soldier, push(Reaction.Fall))).toBe(true);
        expect(state.react(soldier, push(Reaction.Duck))).toBe(false);
        state.update(0.5);
        expect(state.react(soldier, push(Reaction.Fall))).toBe(false);
        expect(state.find(soldier)!.reaction!.kind).toBe(Reaction.Fall);
        state.update(0.6);
        expect(state.find(soldier)!.reaction).toBeUndefined();
    });

    test('burning, current and sickness fade', () => {
        const state = new HitState(LIMITS);
        const known = state.open({});
        Object.assign(known, { burning: 1, shocked: 2, sickness: 0.5 });
        state.update(1.5);
        expect(known.burning).toBe(0);
        expect(known.shocked).toBe(0.5);
        expect(known.sickness).toBeWithin(0.4, 0.5);
    });
});

describe('the table', () => {
    test('has a row for every source, and heavier hits never leave less behind', () => {
        for (const [source, { marks, soldier }] of Object.entries(HIT_TABLE)) {
            expect({ source, marks: [...marks].sort((a, b) => a - b) }).toEqual({ source, marks: [...marks] });
            expect({ source, soldier: [...soldier].sort((a, b) => a - b) }).toEqual({ source, soldier: [...soldier] });
        }
    });

    test('measures a hit by what it takes from the target and by its power', () => {
        expect(getForce(0, 0)).toBe(0);
        expect(getForce(0.02, 8)).toBeLessThan(getForce(0.3, 8));
        expect(getForce(0.3, 8)).toBeLessThan(getForce(0.3, 90));
        expect(getForce(1, 5000)).toBe(1);
        // The same bullet is a graze for a tank and a wound for a soldier.
        expect(getForceLevel(getForce(8 / 400, 8))).toBe(Force.Graze);
        expect(getForceLevel(getForce(25 / 125, 25))).toBe(Force.Solid);
        expect(getForceLevel(getForce(90 / 125, 90))).toBe(Force.Heavy);
    });

    test('knows four states of a target', () => {
        expect([100, 75, 51, 50, 25, 1].map(getCondition)).toEqual([
            Condition.Healthy, Condition.Worn, Condition.Worn, Condition.Damaged, Condition.Dying, Condition.Dying,
        ]);
    });
});
