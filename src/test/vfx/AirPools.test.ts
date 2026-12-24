import { afterEach, describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { airField } from '@/engine/vfx/air/AirField';
import { BodyType } from '@/engine/vfx/core/BodyPool';
import { ParticleType } from '@/engine/vfx/core/ParticlePool';
import { BatchMode } from '@/engine/vfx/core/SpriteBatch';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { createPools } from './fixture';
import { METER, STEP } from './airFixture';

afterEach(() => airField.clear());
/** Pools on a flat piece of land with the one field of the game above it. */
function createWorld() {
    const pools: any = createPools(24), wind = pools.wind ?? { x: 0, z: 0 }, weather: any = { kind: WeatherKind.Clear, intensity: 0, gale: 0 };
    const ctx: any = { wind, weather, ground: pools.ground, source: { theater: TheaterType.Temperate }, view: { centerX: 0, centerY: 300, halfWidth: 400, halfHeight: 300 } };
    airField.clear();
    const run = (seconds: number, tell?: () => void, look?: () => void) => {
        for (let time = 0; time < seconds - 1e-9; time += STEP) {
            tell?.();
            airField.update(STEP, ctx);
            pools.bodies.update(STEP);
            pools.particles?.update(STEP);
            look?.();
        }
    };
    return { ...pools, wind, weather, ctx, run };
}
const MIDDLE = { x: 3000, z: 3000 };
/** A helicopter that hovers four metres above the ground. */
const hover = (key: object, power = 1) => () => airField.wash(key, { ...MIDDLE, y: 200, floor: 0, radius: 420, power, speed: 14 * METER });
describe('loose pieces in moving air', () => {
    test('light ones fly off below a rotor, heavy ones stay, and all come to rest again', () => {
        const { bodies, decals, sprite, run } = createWorld();
        const paper = new BodyType({ sprite, palette: 0, radius: 6, weight: 0.05, drag: 1.6, rest: 60 }), limb = new BodyType({ sprite, palette: 0, radius: 13, weight: 0.8, friction: 0.55, rest: 60 });
        const engine = new BodyType({ sprite, palette: 0, radius: 60, weight: 3, friction: 0.6, rest: 60 });
        [paper, limb, engine].forEach((type, i) => bodies.spawn(type, MIDDLE.x + 420, 4, MIDDLE.z + i * 60, 0, 0, 0));
        run(1.5);
        const before = [0, 1, 2].map((i) => bodies.x[i]);
        run(4, hover({}));
        const way = [0, 1, 2].map((i) => Math.hypot(bodies.x[i] - before[i], bodies.z[i] - MIDDLE.z - i * 60));
        expect(way[0]).toBeGreaterThan(500);
        expect(way[1]).toBeGreaterThan(12);
        expect(way[1]).toBeLessThan(way[0]);
        expect(way[2]).toBeLessThan(5);
        run(8);
        const after = [0, 1, 2].map((i) => bodies.x[i]);
        run(0.5);
        expect([0, 1, 2].map((i) => Math.abs(bodies.x[i] - after[i]) < 0.5)).toEqual([true, true, true]);
        expect(decals).toBeDefined();
    });
    test('a storm rolls a helmet away that a breeze does not move', () => {
        const { bodies, sprite, run, wind } = createWorld();
        const helmet = new BodyType({ sprite, palette: 0, radius: 8, weight: 0.3, friction: 0.16, rest: 100 });
        bodies.spawn(helmet, 1500, 4, 1500, 0, 0, 0);
        run(2);
        const start = bodies.x[0];
        wind.x = 300;
        run(4);
        expect(Math.abs(bodies.x[0] - start)).toBeLessThan(2);
        wind.x = 1500;
        run(4);
        expect(bodies.x[0] - start).toBeGreaterThan(60);
    });
    test('an explosion pushes what flies past, and nothing moves from one frame to the next by a jump', () => {
        const { bodies, sprite, run } = createWorld();
        const sheet = new BodyType({ sprite, palette: 0, radius: 20, weight: 0.2, rest: 100 });
        bodies.spawn(sheet, 3300, 260, 3000, 0, 60, 0);
        airField.blast(3000, 100, 3000, 120);
        let last = 3300, most = 0;
        run(0.8, undefined, () => {
            most = Math.max(most, Math.abs(bodies.x[0] - last));
            last = bodies.x[0];
        });
        expect(bodies.x[0]).toBeGreaterThan(3304);
        expect(most).toBeLessThan(45);
    });
});
describe('particles in moving air', () => {
    const smoke = (sprite: any) => new ParticleType({ sprite, palettes: [0], life: [30, 30], wind: 0.8 });
    test('smoke follows a rotor down and out, and hangs still again afterwards', () => {
        const { particles, sprite, run } = createWorld();
        particles.spawn(smoke(sprite), 3100, 150, 3000);
        run(1.2, hover({}));
        expect(Math.hypot(particles.x[0] - 3000, particles.z[0] - 3000)).toBeGreaterThan(350);
        expect(particles.y[0]).toBeGreaterThanOrEqual(-1);
        run(4);
        const { x, y } = { x: particles.x[0], y: particles.y[0] };
        run(1);
        expect(Math.abs(particles.x[0] - x)).toBeLessThan(0.5);
        expect(Math.abs(particles.y[0] - y)).toBeLessThan(0.5);
    });
    test('what falls is pushed by a gale, light and flames of an engine are not', () => {
        const { particles, sprite, run, wind } = createWorld();
        wind.x = 900;
        const chip = new ParticleType({ sprite, palettes: [0], life: [9, 9], gravity: 300 }), light = new ParticleType({ sprite, palettes: [0], life: [9, 9], mode: BatchMode.Light });
        particles.spawn(chip, 2000, 800, 2000, 0, 200, 0);
        particles.spawn(light, 2000, 100, 2500);
        run(1);
        expect(particles.x[0] - 2000).toBeGreaterThan(80);
        expect(particles.x[0] - 2000).toBeLessThan(900);
        expect(particles.x[1]).toBe(2000);
    });
    test('fly as they always did where no air moves', () => {
        const { particles, sprite, run } = createWorld();
        const chip = new ParticleType({ sprite, palettes: [0], life: [9, 9], gravity: 300, drag: 0.5 });
        particles.spawn(chip, 2000, 800, 2000, 300, 0, 0);
        run(1);
        // The same as the way of a body that loses half of its speed per second.
        expect(particles.x[0]).toBeCloseTo(2000 + 300 * ((1 - Math.exp(-0.5)) / 0.5), -1);
        expect(particles.airX[0]).toBe(0);
    });
    test('soldiers of the smoke do not notice the fire that they come from', () => {
        const { particles, sprite, run } = createWorld();
        const rising = new ParticleType({ sprite, palettes: [0], life: [9, 9], gravity: -30, wind: 1 }), ash = new ParticleType({ sprite, palettes: [0], life: [9, 9], gravity: 10, wind: 1 });
        particles.spawn(rising, 3000, 150, 3000);
        particles.spawn(ash, 3000, 150, 3000);
        run(1, () => airField.heat(MIDDLE, 3000, 0, 3000, 120, 1));
        expect(particles.y[0]).toBeLessThan(180);
        expect(particles.y[1]).toBeGreaterThan(280);
    });
});
