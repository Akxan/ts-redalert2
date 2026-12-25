import { beforeEach, describe, expect, test } from 'bun:test';
import { MeadowEddies } from '@/engine/view3d/ground/MeadowEddies';
import { airField } from '@/engine/vfx/air/AirField';
import { blowMuzzle } from '@/engine/vfx/air/guns';
import { MOST_EDDIES } from '@/engine/vfx/terrain/paint/landBreeze';
import { createAir, STEP } from './airFixture';

const smooth = (from: number, to: number, value: number) => {
    const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return share * share * (3 - 2 * share);
};
/** How far fires and what passes along a line bend the grass at a place, as `eddyAt` of the shader works it out. 1 = it lies flat. */
function bendAt({ uniforms: { uEddies: { value }, uEddyCount: { value: count } } }: MeadowEddies, x: number, z: number): [number, number] {
    let windX = 0, windZ = 0;
    for (let i = 0; i < count; i++) {
        const way = value[i * 3], blow = value[i * 3 + 1], toX = x - way.x, toZ = z - way.y;
        if (blow.w < 0) {
            const far = Math.hypot(toX, toZ), at = Math.max(far / way.z, 0.05), inwards = far < way.w ? blow.y * Math.min(at, 1 / at) * (1 - far / way.w) : 0;
            windX -= toX * inwards / Math.max(far, 1);
            windZ -= toZ * inwards / Math.max(far, 1);
            continue;
        }
        const reach = Math.max(Math.hypot(way.z - way.x, way.w - way.y), 1), axisX = (way.z - way.x) / reach, axisZ = (way.w - way.y) / reach;
        const along = (toX * axisX + toZ * axisZ) / reach, aside = toZ * axisX - toX * axisZ, t = Math.min(1, Math.max(0, along)), wide = blow.z + (blow.w - blow.z) * t;
        const wind = blow.x / (1 + t * (blow.x / blow.y - 1)) * Math.exp(-aside * aside / (wide * wide)) * smooth(-0.12, 0.04, along) * (1 - smooth(0.75, 1.08, along));
        windX += axisX * wind;
        windZ += axisZ * wind;
    }
    const share = 0.95 / Math.sqrt(windX ** 2 + windZ ** 2 + 810000);
    return [windX * share, windZ * share];
}
/** Burning cars around the middle of the view, tanks that drive past them and guns that shoot over them. */
function createBattle({ fires, tanks = 0, guns = 0 }: { fires: number; tanks?: number; guns?: number }) {
    const { ctx, ground } = createAir(), eddies = new MeadowEddies(ground);
    const burning = Array.from({ length: fires }, (_, i) => ({ x: Math.cos(i * 2.4) * (200 + 160 * i), z: Math.sin(i * 2.4) * (200 + 160 * i) }));
    const driving = Array.from({ length: tanks }, (_, i) => ({ x: -1200, z: -500 + i * 330, speed: 230 + 20 * i }));
    let frame = 0;
    const step = () => {
        burning.forEach((fire) => airField.heat(fire, fire.x, 0, fire.z, 56, 0.15));
        for (const tank of driving) {
            tank.x += tank.speed * STEP;
            airField.pass(tank, tank.x, 20, tank.z, tank.speed, 0, 0, 40);
        }
        if (guns && frame++ % Math.round(75 / guns) === 0) {
            const turn = frame * 1.3;
            blowMuzzle(airField, { x: 500 * Math.cos(turn), y: 60, z: 500 * Math.sin(turn), dx: Math.cos(turn + 1), dy: 0, dz: Math.sin(turn + 1) }, 0.6);
        }
        airField.update(STEP, ctx);
        eddies.update({ x: 0, z: 0 }, STEP);
    };
    return { eddies, burning, step };
}
beforeEach(() => airField.clear());

describe('the grass beside a fire', () => {
    test('never jumps when shots and tanks take the few places of the shader', () => {
        const { eddies, burning, step } = createBattle({ fires: 7, tanks: 6, guns: 3 }), spots = burning.map(({ x, z }) => [x + 60, z + 20] as const);
        let before = spots.map(([x, z]) => bendAt(eddies, x, z)), worst = 0;
        for (let i = 0; i < 14 * 60; i++) {
            step();
            const now = spots.map(([x, z]) => bendAt(eddies, x, z));
            // Two seconds until everything burns and drives.
            worst = Math.max(worst, ...i < 120 ? [] : now.map(([x, z], k) => Math.hypot(x - before[k][0], z - before[k][1])));
            before = now;
        }
        // It jumped by 0.15, 67 times, and nearly always back within half a second.
        expect(worst).toBeLessThan(0.03);
    });
    test('is drawn towards the flames all the time when there is room for all of them', () => {
        const { eddies, burning, step } = createBattle({ fires: 4 });
        for (let i = 0; i < 120; i++) {
            step();
        }
        const [{ x, z }] = burning, [bendX] = bendAt(eddies, x + 60, z);
        expect(eddies.uniforms.uEddyCount.value).toBe(4);
        expect(bendX).toBeLessThan(-0.08);
    });
    test('feels a single shot at once, and nothing in it is not a number', () => {
        const { eddies, step } = createBattle({ fires: 0, guns: 1 });
        let most = 0;
        for (let i = 0; i < 6; i++) {
            step();
            most = Math.max(most, eddies.uniforms.uEddies.value[1].x);
        }
        expect(most).toBeGreaterThan(300);
        const crowd = createBattle({ fires: 9, tanks: 9, guns: 9 });
        for (let i = 0; i < 300; i++) {
            crowd.step();
            const { uEddies, uEddyCount } = crowd.eddies.uniforms;
            expect(uEddyCount.value).toBeLessThanOrEqual(MOST_EDDIES);
            for (let k = 0; k < uEddyCount.value; k++) {
                const [, blow, roll] = uEddies.value.slice(k * 3, k * 3 + 3);
                // The shader divides one end by the other.
                expect(blow.w < 0 || roll.x > 0 || Number.isFinite(blow.x / blow.y)).toBe(true);
            }
        }
    });
});
