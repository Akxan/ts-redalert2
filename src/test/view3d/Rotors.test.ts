import { describe, expect, test } from 'bun:test';
import type { Figure } from '@/engine/view3d/model/Figure';
import type { BladesDef } from '@/engine/view3d/model/ModelPack';
import { RotorDrive, type Rotors } from '@/engine/view3d/things/Rotors';
import { createDef, FRAME, look, Pose } from './moving';

const COUNT = 4;
const TURNS = 4.3;
const blades = (part: number): BladesDef => ({ part, count: COUNT, from: [1, 0, 0], radius: 170, width: 12, root: 0.1, tip: 0.9 });
const DEF = createDef([['body'], ['rotor', 0], ['rotorBlades', 1], ['tail', 0], ['tailBlades', 3]], {
    rotor: { kind: 'spin', part: 1, axis: [0, -1, 0], turnsPerSecond: TURNS, blades: blades(2) },
    tail: { kind: 'spin', part: 3, axis: [0, 0, -1], turnsPerSecond: 14, blades: blades(4) },
});
/** Runs a drive for some seconds and tells after every frame where the rotor stands, how fast it is and whether its blades are there. */
function run(drive: RotorDrive, goal: number, seconds: number, dt = FRAME) {
    const pose = new Pose(drive.def), frames: { angle: number; turns: number; isSolid: boolean }[] = [];
    for (let i = 0; i < Math.round(seconds / dt); i++) {
        drive.run(goal, dt);
        pose.reset();
        drive.turn(pose);
        pose.compute();
        let turns = 0;
        drive.show({} as Figure, { add: (_: Figure, spin: { part: number }, __: BladesDef, fast: number) => turns = spin.part === 1 ? fast : turns } as unknown as Rotors, () => 0);
        const [x, , z] = look(pose, 1, 1, 0, 0);
        frames.push({ angle: Math.atan2(-z, x), turns, isSolid: pose.isShown(2) });
    }
    return frames;
}
/** Share of the way to the next blade between two pictures, with the way it turns. */
const steps = (frames: { angle: number }[]) => frames.slice(1).map(({ angle }, i) => {
    const way = (angle - frames[i].angle) / (Math.PI * 2);
    return (way - Math.round(way)) * COUNT;
});

describe('rotors', () => {
    test('stand still on the ground and carry nothing', () => {
        const drive = new RotorDrive(DEF), frames = run(drive, 0, 0.5);
        expect(drive.lift).toBe(0);
        expect(frames.every(({ isSolid }) => isSolid)).toBe(true);
        expect(steps(frames).every((step) => Math.abs(step) < 1e-6)).toBe(true);
    });
    test('gather speed before anything leaves the ground, blades turn into a disc and never jump', () => {
        const drive = new RotorDrive(DEF);
        run(drive, 0, 0.1);
        const early = run(drive, 1, 0.3);
        expect(drive.lift).toBe(0);
        const late = run(drive, 1, 1.5);
        expect(drive.lift).toBe(1);
        expect(early[0].isSolid).toBe(true);
        const { isSolid, turns } = late[late.length - 1];
        expect(isSolid).toBe(false);
        expect(turns).toBeCloseTo(TURNS, 0);
        // One step after the other is a little longer, clockwise from above like the axis says.
        const speeds = early.map(({ turns }) => turns);
        expect(speeds.every((speed, i) => i === 0 || speed >= speeds[i - 1])).toBe(true);
        expect(steps([...early, ...late]).every((step) => step <= 1e-6)).toBe(true);
    });
    test('hover at full speed for ever', () => {
        const drive = new RotorDrive(DEF);
        run(drive, 1, 0.1);
        expect(run(drive, 1, 5).every(({ turns, isSolid }) => turns === TURNS && !isSolid)).toBe(true);
    });
    test('are at full speed at once in a machine that comes in flying', () => {
        const drive = new RotorDrive(DEF);
        expect(run(drive, 1, FRAME)[0].turns).toBe(TURNS);
        expect(drive.lift).toBe(1);
    });
    test('run down for some seconds after the landing and stop where they are', () => {
        const drive = new RotorDrive(DEF);
        run(drive, 1, 1);
        const down = run(drive, 0, 14), slow = down.findIndex(({ isSolid }) => isSolid), last = steps(down);
        expect(slow * FRAME).toBeGreaterThan(1.5);
        expect(down[60].turns).toBeGreaterThan(TURNS * 0.5);
        expect(last[last.length - 1]).toBeCloseTo(0, 6);
        // From the first single blade on every step is shorter than the one before.
        const single = last.slice(slow + 1);
        expect(single.every((step, i) => i === 0 || Math.abs(step) <= Math.abs(single[i - 1]) + 1e-5)).toBe(true);
    });
    test('never seem to stand or to turn backwards, however few pictures there are', () => {
        for (const rate of [144, 60, 30, 20, 8]) {
            const drive = new RotorDrive(DEF), frames = steps(run(drive, 1, 2, 1 / rate));
            expect(Math.max(...frames)).toBeLessThan(-0.05);
            expect(Math.min(...frames)).toBeGreaterThan(-0.34);
        }
    });
    test('without rotors everything is carried', () => {
        const drive = new RotorDrive(createDef([['body']]));
        drive.run(0, 1);
        expect(drive.lift).toBe(1);
    });
});
