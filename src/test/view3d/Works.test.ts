import { describe, expect, test } from 'bun:test';
import { AnimationType } from '@/engine/renderable/entity/building/AnimationType';
import { Duty, findDuty, Works } from '@/engine/view3d/things/Works';
import { WorkClock } from '@/engine/view3d/things/WorkClock';
import { FactoryStatus } from '@/game/gameobject/trait/FactoryTrait';
import { HarvesterStatus } from '@/game/gameobject/trait/HarvesterTrait';
import { PowerLevel } from '@/game/player/trait/PowerTrait';
import { createDef, FRAME, look, Pose } from './moving';

function createWorks(rx = 3) {
    const unit = { tile: { rx, ry: 5 }, factoryTrait: { status: FactoryStatus.Idle }, dockTrait: { unitsByDockNumber: [undefined] as unknown[] } }, drawn = { currentAnimType: AnimationType.IDLE, lastSuperWeaponAlmostCharged: false };
    const works = new Works(unit, drawn);
    let time = 100;
    /** Seconds that an animation runs in some seconds of the match. */
    const run = (name: string, seconds: number, hasPower = true, dt = FRAME) => {
        const before = works.timeOf(name);
        for (let i = 0; i < Math.round(seconds / dt); i++) {
            works.run(time += dt, dt, hasPower);
        }
        return works.timeOf(name) - before;
    };
    return { unit, drawn, works, run };
}

describe('the clock of a machine', () => {
    test('has its first speed at once, then it gathers speed and runs down', () => {
        const clock = new WorkClock(0, 0.5, 2);
        clock.run(1, 1);
        expect([clock.speed, clock.time]).toEqual([1, 1]);
        clock.run(0, 2);
        expect(clock.speed).toBeCloseTo(Math.exp(-1), 5);
        clock.run(0, 60);
        expect(clock.speed).toBe(0);
        const { time } = clock;
        clock.run(0, 60);
        expect(clock.time).toBe(time);
    });
    test('loses nothing if nobody looks for a while', () => {
        const often = new WorkClock(), once = new WorkClock();
        [often, once].forEach((clock) => clock.run(0, 0));
        for (let i = 0; i < 90; i++) {
            often.run(1, FRAME);
        }
        once.run(1, 1.5);
        expect(often.time).toBeCloseTo(once.time, 6);
        expect(often.speed).toBeCloseTo(once.speed, 6);
    });
});
describe('buildings', () => {
    test('know what lets their parts move', () => {
        const duties: Record<string, Duty> = {
            cooler0: Duty.Powered, NARADR_A: Duty.Powered, 'GAPOWR_A': Duty.Powered, lamp0: Duty.Powered, NACNST_C: Duty.Powered, NAREFNL4: Duty.Powered, NAIRON_A: Duty.Powered, GAWETH_E: Duty.Powered, GAPRIS_B: Duty.Powered, NATSLA_A: Duty.Powered,
            cups: Duty.Free, vane: Duty.Free, clockSM: Duty.Free, GAYARD_C: Duty.Free, NAYARD_A: Duty.Free,
            NACNST_B: Duty.Delivering, 'GACNST_B.hook': Duty.Delivering, 'GAYARD_D.1': Duty.Delivering, NAYARD_D: Duty.Delivering,
            'GADEPT_A.2': Duty.Working, NADEPT_C: Duty.Working, NADEPT_C1: Duty.Working, NAYARD_S1: Duty.Working, GAYARD_S2: Duty.Working, GAREFNOR: Duty.Working, NATSLA_B: Duty.Working, GAPRIS_A: Duty.Working,
            NAIRON_FB: Duty.Charging, 'GACSPH_G.2': Duty.Charging, GAWETH_G: Duty.Charging,
        };
        for (const [name, duty] of Object.entries(duties)) {
            expect([name, findDuty(name)]).toEqual([name, duty]);
        }
    });
    test('radar dishes run down without power and go on from there', () => {
        const { works, run } = createWorks();
        expect(run('NARADR_A', 2)).toBeCloseTo(2, 5);
        const down = run('NARADR_A', 4, false);
        expect(down).toBeGreaterThan(1.5);
        expect(down).toBeLessThan(2.3);
        run('NARADR_A', 20, false);
        const stopped = works.timeOf('NARADR_A');
        expect(run('NARADR_A', 5, false)).toBe(0);
        expect(works.runs('lamp0')).toBe(false);
        expect(works.runs('cups')).toBe(true);
        works.run(0, FRAME, true);
        expect(works.timeOf('NARADR_A') - stopped).toBeLessThan(FRAME * 0.1);
        expect(run('NARADR_A', 5)).toBeGreaterThan(4);
    });
    test('a radar stops when the match switches it off, also in a building that needs no power itself', () => {
        const { unit, works, run } = createWorks(), powerTrait = { level: PowerLevel.Normal };
        Object.assign(unit, { rules: { radar: true }, owner: { powerTrait } });
        expect(run('GAAIRC_B', 2)).toBeCloseTo(2, 5);
        powerTrait.level = PowerLevel.Low;
        run('GAAIRC_B', 25);
        expect(run('GAAIRC_B', 5)).toBe(0);
        expect(works.runs('flag')).toBe(true);
        powerTrait.level = PowerLevel.Normal;
        expect(run('GAAIRC_B', 5)).toBeGreaterThan(4);
    });
    test('cranes and arms only move while there is something to do', () => {
        const { unit, drawn, run } = createWorks();
        expect(run('NACNST_B', 2) + run('GADEPT_A', 2) + run('GAREFNOR', 2) + run('NAIRON_F', 2)).toBe(0);
        unit.factoryTrait.status = FactoryStatus.Delivering;
        expect(run('NACNST_B', 2)).toBeGreaterThan(1);
        unit.factoryTrait.status = FactoryStatus.Idle;
        run('NACNST_B', 10);
        expect(run('NACNST_B', 2)).toBe(0);
        drawn.currentAnimType = AnimationType.SPECIAL_REPAIR_LOOP;
        expect(run('GADEPT_A', 2)).toBeGreaterThan(1.5);
        drawn.currentAnimType = AnimationType.IDLE;
        unit.dockTrait.unitsByDockNumber[0] = { harvesterTrait: { status: HarvesterStatus.Unloading } };
        expect(run('GAREFNOR', 2)).toBeGreaterThan(1.5);
        drawn.lastSuperWeaponAlmostCharged = true;
        expect(run('NAIRON_F', 2)).toBeGreaterThan(1);
        expect(run('NAIRON_F', 20, false) + run('NAIRON_F', 2, false)).toBeLessThan(1.5);
    });
    test('equal ones do not keep step, but all clocks show the same time', () => {
        const one = createWorks(3), other = createWorks(4);
        [one, other].forEach(({ run }) => run('cooler0', 1));
        expect(Math.abs(one.works.timeOf('cooler0') - other.works.timeOf('cooler0'))).toBeGreaterThan(0.1);
        expect(one.works.timeOf('clockSM')).toBe(other.works.timeOf('clockSM'));
    });
});
describe('the oil pump', () => {
    test('keeps its rod and its crank in step with the beam', () => {
        const { works, run } = createWorks();
        run('CAOILD_A', 3000, true, 5);
        const time = works.timeOf('CAOILD_A'), beam = Math.sin(time / 3.2 * Math.PI * 2);
        expect(0.5 - 0.5 * Math.cos(works.timeOf('CAOILD_A1') / 3.2 * Math.PI * 2)).toBeCloseTo(0.5 + 0.5 * beam, 4);
        const crank = works.timeOf('CAOILD_A2') * 0.313 - time / 3.2;
        expect(crank).toBeCloseTo(0.4 * 0.313, 4);
    });
});
describe('a pose', () => {
    const def = createDef([['body'], ['jib', 0], ['lamp', 0]], {
        rest: { kind: 'swing', part: 1, axis: [0, -1, 0], angle: 0.2, seconds: 4 }, work: { kind: 'swing', part: 1, axis: [0, -1, 0], angle: 0.8, seconds: 4 }, lamp: { kind: 'blink', part: 2, seconds: 1, on: 1 },
    });
    test('adds up what two animations do with one part', () => {
        const pose = new Pose(def);
        pose.animate({ time: 1, way: 0 });
        pose.compute();
        const [x, , z] = look(pose, 1, 1, 0, 0);
        expect(Math.atan2(z, x)).toBeCloseTo(1, 5);
    });
    test('leaves a crane where its own clock has stopped, a lamp goes out', () => {
        const pose = new Pose(def);
        pose.animate({ time: 9, way: 0, timeOf: (name) => name === 'work' ? 1 : 0 }, () => false);
        pose.compute();
        const [x, , z] = look(pose, 1, 1, 0, 0);
        expect(Math.atan2(z, x)).toBeCloseTo(0.8, 5);
        expect(pose.isShown(2)).toBe(false);
    });
    test('flattens a heap, but only until the next reset', () => {
        const pose = new Pose(def);
        pose.flatten(1, 0.25);
        pose.compute();
        expect(look(pose, 1, 1, 4, 2)).toEqual([1, 1, 2]);
        pose.reset();
        pose.compute();
        expect(look(pose, 1, 1, 4, 2)).toEqual([1, 4, 2]);
    });
});
