import { expect, test } from 'bun:test';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { CALM } from '@/engine/vfx/core/WeatherPose';
import { countCalls } from './countCalls';
import { createSoldier, createTank, getLean, startMotion, tilt } from './motionFixture';

// These tests count work and do not measure time: what stands still has to cost next to nothing, and has to be there again at once.
const FRAMES = 60;

test('looks at the ground below units that stand only now and then', () => {
    const units = Array.from({ length: 40 }, (_, i) => (i % 2 ? createSoldier({}, 4 + (i % 8), 8 + (i >> 3)) : createTank({}, 4 + (i % 8), 8 + (i >> 3))));
    const { ctx, run } = startMotion(units);
    run(3);
    // 15 places below a tank and one below a soldier, four times a second.
    const resting = (20 * 15 + 20 * 2) * 5;
    expect(countCalls(ctx.terrain, ['reliefAt'], () => run(1))).toBeLessThan(resting);
    const { worldPosition } = units[0].raw.position;
    const looks = countCalls(ctx.terrain, ['reliefAt'], () => run(1, FRAMES, () => { worldPosition.x += 3; }));
    // The one that drives is looked at in every frame.
    expect(looks).toBeGreaterThan(15 * FRAMES * 0.9);
    expect(looks).toBeLessThan(15 * FRAMES * 1.1 + resting);
});

test('goes on resting while somebody says over and over again how it stands', () => {
    const tank = createTank(), soldier = createSoldier({}, 14);
    const { ctx, motion, run } = startMotion([tank, soldier]);
    run(3);
    const poses = [tank, soldier].map(({ drawn }) => countCalls(drawn.poseObj, ['updateMatrix'], () => run(1, FRAMES, () => {
        motion.list(tank.unit, 0.02, 0.01, 0);
        motion.stand(soldier.unit, 0, 0, 0);
    })));
    // One pose a frame would be 60 of them.
    expect(Math.max(...poses)).toBeLessThan(20);
    expect(countCalls(ctx.terrain, ['reliefAt'], () => run(1, FRAMES, () => motion.list(tank.unit, 0.02, 0.01, 0)))).toBeLessThan(17 * 5);
    motion.list(tank.unit, 0.05, 0, 0);
    run(1);
    expect(getLean(tank.drawn).angle).toBeGreaterThan(0.04);
});

test('lets a vehicle that rests tip into a crater that is new below it', () => {
    const tank = createTank();
    const { run, dig } = startMotion([tank]);
    run(3);
    expect(getLean(tank.drawn).angle).toBeCloseTo(0, 5);
    const { x } = tank.raw.position.worldPosition;
    dig((atX) => (atX > x ? -60 : 0));
    run(1);
    expect(getLean(tank.drawn).angle).toBeGreaterThan(0.1);
});

test('follows the wind, the match and the view in the same frame', () => {
    const solid = viewFrame.isSolid;
    viewFrame.isSolid = true;
    const tank = createTank();
    const { ctx, run } = startMotion([tank]);
    const pose = { ...CALM };
    ctx.weatherPoses.set(tank.raw.id, pose);
    run(3);
    const frame = () => run(1 / FRAMES);
    const before = getLean(tank.drawn).angle;
    pose.leanX = 0.03;
    frame();
    expect(Math.abs(getLean(tank.drawn).angle - before)).toBeGreaterThan(0.02);
    run(2);
    tank.raw.position.worldPosition.x += 5;
    const looks = countCalls(ctx.terrain, ['reliefAt'], frame);
    expect(looks).toBeGreaterThan(10);
    run(2);
    // The match tilts it at once, on ground that is level.
    tilt(tank, 1);
    frame();
    expect(getLean(tank.drawn).angle).toBeLessThan(0.05);
    viewFrame.isSolid = solid;
});
