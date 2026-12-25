import { expect, test } from 'bun:test';
import { Drive } from '@/engine/vfx/traffic/UnitProfile';
import { countCalls } from './countCalls';
import { TestUnit, createProfile, createTraffic, type Press } from './trafficFixture';

// These tests count work and do not measure time: what stands still has to cost next to nothing, and has to be there again at once.
function park(count: number, drive = Drive.Tracks) {
    const traffic = createTraffic();
    const units = Array.from({ length: count }, (_, id) => new TestUnit(id + 1, createProfile(drive)));
    units.forEach((unit, i) => {
        unit.position.x += (i % 10) * 200;
        unit.position.z += Math.floor(i / 10) * 200;
        traffic.traffic.follow(unit);
    });
    return { ...traffic, units };
}
test('asks nothing about the ground below vehicles that have stood for a while', () => {
    const { ctx, run } = park(60);
    run(3);
    const looks = countCalls(ctx.ground, ['floorY', 'mapY', 'bankY'], () => run(1)) +
        countCalls(ctx.terrain, ['reliefAt', 'waterAt', 'snowAt', 'bloodAt'], () => run(1));
    expect(looks).toBeLessThan(60);
});

test('is there with the first world unit when one of them drives off', () => {
    const [rested, awake] = [4, 0.8].map((seconds) => {
        const traffic = createTraffic(), unit = new TestUnit(1, createProfile(Drive.Tracks));
        traffic.traffic.follow(unit);
        traffic.run(seconds);
        traffic.run(1, (dt) => { unit.position.x += 500 * dt; });
        return traffic.presses;
    });
    const places = (presses: Press[]) => presses.map(({ x, z, strength }) => [x, z, strength].map((value) => value.toFixed(3)).join());
    expect(rested.length).toBeGreaterThan(20);
    expect(places(rested)).toEqual(places(awake));
});

test('a small crowd leaves as many foot prints as it always did and asks less about the ground', () => {
    const [near, far] = [3, 1].map((zoom) => {
        const { ctx, run, kit, units, ground } = park(100, Drive.Boots);
        (ctx.view as any).source.camera.zoom = zoom;
        const walk = (dt: number) => units.forEach(({ position }) => { position.x += 160 * dt; });
        ground.snow = () => 1;
        run(0.5, walk);
        const looks = countCalls(ctx.ground, ['floorY', 'mapY', 'bankY'], () => run(2, walk));
        return { looks, prints: countCalls(kit.prints, ['add'], () => run(2, walk)) };
    });
    expect(near.prints).toBeGreaterThan(100);
    expect(Math.abs(far.prints - near.prints)).toBeLessThan(near.prints * 0.08);
    expect(far.looks).toBeLessThan(near.looks * 0.75);
});
