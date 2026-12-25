import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { airField } from '@/engine/vfx/air/AirField';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { VfxKit } from '@/engine/vfx/core/VfxKit';
import { CALM } from '@/engine/vfx/core/WeatherPose';
import { Heeling } from '@/engine/vfx/exposure/machines/Heeling';
import { Hulls } from '@/engine/vfx/sea/Hulls';
import { SeaFlow } from '@/engine/vfx/sea/SeaFlow';
import { SeaSpray } from '@/engine/vfx/sea/SeaSpray';
import { waterAir } from '@/engine/vfx/terrain/water/WaterAir';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { METER, STEP } from './airFixture';
import { createPools } from './fixture';

const SHORE = 8 * 256, SEA = { x: 4200, z: 3000 }, BEACH = { x: 900, z: 3000 };
beforeEach(() => { viewFrame.isSolid = true; });
afterEach(() => {
    viewFrame.isSolid = false;
    airField.clear();
    waterAir.clear();
});
/** Land in the west, from its eighth cell on the open sea, and the one field of air of the game above both. */
function createSea() {
    const pools: any = createPools(24, (rx) => (rx >= 8 ? { terrainType: TerrainType.Water } : {}), 4000);
    const { ground, random, view, particles, palette, bank, light } = pools, wind = { x: 0, z: 0 }, weather: any = { kind: WeatherKind.Clear, intensity: 0, gale: 0 };
    Object.assign(view, { centerX: view.toScreenX(SEA.x, SEA.z), centerY: view.toScreenY(SEA.x, 0, SEA.z), halfWidth: 700, halfHeight: 500 });
    const ctx: any = {
        wind, weather, ground, random, view, particles, palette, light, air: airField, kit: new VfxKit(bank, palette, particles, random, { waterAt: () => 0, bloodAt: () => 0 }, { value: true }), water: { shore: { distanceAt: (x: number) => x - SHORE } },
        source: { theater: TheaterType.Temperate }, amount: (count: number) => random.round(count),
    };
    airField.clear();
    const spray = new SeaSpray(ctx, { bankAt: () => 0 } as any);
    const run = (seconds: number, tell?: () => void, look?: () => void) => {
        for (let time = 0; time < seconds - 1e-9; time += STEP) {
            tell?.();
            airField.update(STEP, ctx);
            waterAir.update(STEP, ctx);
            spray.update(STEP);
            particles.update(STEP);
            look?.();
        }
    };
    return { ctx, wind, ground, particles, run };
}
/** A helicopter that hangs so many world units above a place. */
const hover = ({ x, z }: { x: number; z: number }, height: number, key: object = {}) => () => airField.wash(key, { x, z, y: height, floor: 0, radius: 210, power: 1, speed: 13 * METER });

describe('water that flies', () => {
    test('stays where it is as long as the air is calm', () => {
        const { particles, run } = createSea();
        run(3);
        expect(particles.count).toBe(0);
    });
    test('is torn off below a rotor, the less the higher that hangs, and never off the land', () => {
        const above = (place: typeof SEA, height: number) => {
            const { particles, run } = createSea();
            run(2, hover(place, height));
            return particles.count;
        };
        const low = above(SEA, 150), high = above(SEA, 900);
        expect(low).toBeGreaterThan(150);
        expect(high).toBeLessThan(low * 0.6);
        expect(high).toBeGreaterThan(0);
        expect(above(SEA, 1500)).toBe(0);
        expect(above(BEACH, 150)).toBe(0);
    });
    test('has fallen back a few seconds after the rotor has gone', () => {
        const { particles, run } = createSea();
        run(3, hover(SEA, 150));
        expect(particles.count).toBeGreaterThan(150);
        run(7);
        expect(particles.count).toBe(0);
    });
    test('runs along with the front of an explosion, more of it for a great one, and once only', () => {
        const thrown = (radius: number) => {
            const { particles, run } = createSea();
            let most = 0;
            airField.blast(SEA.x, 0, SEA.z, radius);
            run(1, undefined, () => { most = Math.max(most, particles.count); });
            run(6);
            expect(particles.count).toBe(0);
            return most;
        };
        const small = thrown(50), great = thrown(200);
        expect(small).toBeGreaterThan(5);
        expect(great).toBeGreaterThan(small * 2);
    });
    test('is not more than a machine can draw below eight rotors', () => {
        const one = createSea(), keys = Array.from({ length: 8 }, () => ({}));
        one.run(2.5, hover(SEA, 150));
        const single = one.particles.count, many = createSea();
        many.run(2.5, () => keys.forEach((key, i) => hover({ x: SEA.x + (i % 4) * 420 - 630, z: SEA.z + (i >> 2) * 500 - 250 }, 150, key)()));
        expect(many.particles.count).toBeGreaterThan(single);
        expect(many.particles.count).toBeLessThan(single * 5);
    });
});
describe('what drifts on the sea', () => {
    test('runs away from a rotor and goes on with the current afterwards', () => {
        const { ctx, ground, run } = createSea(), flow = new SeaFlow(ctx, new Hulls(ground)), way = { x: 0, z: 0 };
        const read = (x: number) => {
            const blown = flow.carry(x, SEA.z, 0.014, way);
            return { x: way.x, blown };
        };
        const right = SEA.x + 420, left = SEA.x - 420, still = [read(right), read(left)];
        run(2, hover(SEA, 150));
        expect(read(right).x - still[0].x).toBeGreaterThan(15);
        expect(read(left).x - still[1].x).toBeLessThan(-15);
        expect(read(right).blown).toBeGreaterThan(0.2);
        run(6);
        expect(read(right)).toEqual(still[0]);
    });
});
describe('ships in moving air', () => {
    const sail = (half: number) => {
        const sea = createSea(), craft: any = { ...SEA, y: 0, mover: { dirX: 1, dirZ: 0 }, profile: { front: half, rear: half, top: 90 } }, pose = { ...CALM }, heeling = new Heeling(sea.ctx, craft);
        const lean: number[] = [];
        return { ...sea, pose, lean, step: () => { heeling.step({ dt: STEP } as any, craft, pose); lean.push(pose.leanZ); } };
    };
    test('lie upright in calm air', () => {
        const { run, step, pose } = sail(150);
        run(2, undefined, step);
        expect([pose.leanX, pose.leanZ, pose.wayX, pose.wayZ, pose.turn].every((value) => Math.abs(value) < 1e-9)).toBe(true);
    });
    test('heel to the lee, swing back past the middle and come to rest', () => {
        const { run, step, wind, pose, lean } = sail(100);
        wind.z = 1500;
        run(6, undefined, step);
        expect(pose.leanZ).toBeGreaterThan(0.03);
        // Slowly, not from one frame to the next.
        expect(Math.max(...lean.map((value, i) => (i ? Math.abs(value - lean[i - 1]) : 0)))).toBeLessThan(0.02);
        wind.z = 0;
        lean.length = 0;
        run(4, undefined, step);
        expect(Math.min(...lean)).toBeLessThan(0);
        run(20, undefined, step);
        expect(Math.abs(pose.leanZ) + Math.abs(pose.wayZ)).toBeLessThan(0.001);
    });
    test('heel the less the longer they are', () => {
        const heel = (half: number) => {
            const { run, step, wind, pose } = sail(half);
            wind.z = 1500;
            run(8, undefined, step);
            return pose.leanZ;
        };
        expect(heel(330)).toBeLessThan(heel(95) * 0.5);
        expect(heel(330)).toBeGreaterThan(0);
    });
});
