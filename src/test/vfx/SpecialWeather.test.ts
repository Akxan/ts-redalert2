import { describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { describeAir, type Air } from '@/engine/vfx/weather/climate';
import { GroundWeather } from '@/engine/vfx/weather/GroundWeather';
import { GustFront } from '@/engine/vfx/weather/GustFront';
import { Mark, MarkMap } from '@/engine/vfx/weather/MarkMap';
import { toLook } from '@/engine/vfx/terrain/TileLooks';
import { TornadoTrack } from '@/engine/vfx/weather/TornadoTrack';
import { createNoiseTexture } from '@/engine/vfx/weather/weatherNoise';
import { createMap } from './fixture';

const TILE = 256;
const air = (kind: WeatherKind, strength = 1, theater = TheaterType.Temperate) => describeAir(kind, strength, theater);

describe('GroundWeather in special weather', () => {
    const run = (ground: GroundWeather, seconds: number, weather: Air) => {
        for (let time = 0; time < seconds; time += 0.1) {
            ground.update(0.1, weather, weather.wind);
        }
        return ground;
    };

    test('hail lies for about a minute and leaves wet spots', () => {
        const ground = run(new GroundWeather(TheaterType.Temperate), 45, air(WeatherKind.Hail));
        expect(ground.hailstones).toBe(1);
        ground.wetness = 0;
        run(ground, 30, air(WeatherKind.Cloudy));
        expect(ground.hailstones).toBeWithin(0.3, 0.8);
        expect(ground.wetness).toBeGreaterThan(0.2);
        expect(run(ground, 60, air(WeatherKind.Cloudy)).hailstones).toBe(0);
    });

    test('freezing rain builds ice that thaws over minutes, faster in the sun', () => {
        const freeze = () => run(new GroundWeather(TheaterType.Temperate), 200, air(WeatherKind.FreezingRain));
        expect(freeze().ice).toBe(1);
        const thaw = (kind: WeatherKind) => run(freeze(), 90, air(kind, 0)).ice;
        expect(thaw(WeatherKind.Fog)).toBeWithin(0.4, 0.95);
        expect(thaw(WeatherKind.Clear)).toBeLessThan(thaw(WeatherKind.Fog));
        expect(run(freeze(), 90, air(WeatherKind.Heat)).ice).toBe(0);
    });

    test('snow collects faster in a blizzard and lies in waves', () => {
        const [calm, wild] = [WeatherKind.Snow, WeatherKind.Blizzard].map((kind) => run(new GroundWeather(TheaterType.Snow), 70, { ...air(kind), snowfall: 1 }));
        expect(wild.snow).toBeGreaterThan(calm.snow * 1.3);
        expect(wild.drifts).toBeGreaterThan(0.5);
        expect(calm.drifts).toBeLessThan(0.3);
        expect(run(wild, 500, air(WeatherKind.Snow, 0)).drifts).toBe(0);
    });

    test('heat dries everything within about a minute, then the ground cracks in the course of some minutes until it rains', () => {
        const ground = new GroundWeather(TheaterType.Temperate);
        ground.wetness = 0.8;
        expect(run(ground, 60, air(WeatherKind.Heat)).wetness).toBeLessThan(0.1);
        expect(ground.parched).toBeLessThan(0.4);
        expect(run(ground, 200, air(WeatherKind.Heat)).parched).toBe(1);
        expect(run(ground, 60, air(WeatherKind.Rain)).parched).toBe(0);
    });
});

describe('GustFront', () => {
    const SIZE = 80;
    function createFront(direction: number) {
        const { map } = createMap(SIZE);
        return new GustFront(new GroundModel(map, TheaterType.Temperate), createNoiseTexture().image.data as Uint8Array, direction);
    }

    test('one place after the other feels a gust, along the way of the wind', () => {
        for (const direction of [0.4, 2, -2.6, -0.9]) {
            const front = createFront(direction);
            const [dx, dz] = [Math.cos(direction), Math.sin(direction)];
            const places = [-24, 0, 24].map((far) => ({ x: (SIZE / 2 + dx * far) * TILE, z: (SIZE / 2 + dz * far) * TILE }));
            const felt = [0, 0, 0];
            for (let time = 0; time < 60; time += 0.05) {
                front.update(0.05, time < 4 ? 1 : 0, 900);
                places.forEach(({ x, z }, i) => {
                    if (!felt[i] && front.at(x, z) > 0.3) {
                        felt[i] = time;
                    }
                });
            }
            expect(felt[0]).toBeGreaterThan(0);
            expect(felt[1]).toBeGreaterThan(felt[0] + 0.5);
            expect(felt[2]).toBeGreaterThan(felt[1] + 0.5);
            places.forEach(({ x, z }) => expect(front.at(x, z)).toBe(0));
        }
    });

    test('goes on without a jump for a whole match and stands still in a pause', () => {
        const front = createFront(1);
        const [x, z] = [40 * TILE, 40 * TILE];
        let last = 0;
        for (let time = 0; time < 900; time += 0.05) {
            front.update(0.05, 0.5 - 0.5 * Math.cos(time * 0.4), 1000);
            const now = front.at(x, z);
            expect(now).toBeWithin(0, 1.0001);
            expect(Math.abs(now - last)).toBeLessThan(0.05);
            last = now;
        }
        front.update(0, 1, 1000);
        expect(front.at(x, z)).toBe(last);
    });
});

describe('MarkMap', () => {
    function createMarks() {
        return new MarkMap(new GroundModel(createMap(32).map, TheaterType.Temperate));
    }

    test('ice breaks around a place and closes again', () => {
        const marks = createMarks();
        expect(marks.isUsed).toBe(false);
        marks.crack(16 * TILE, 16 * TILE, 2 * TILE, 1);
        expect(marks.at(Mark.Broken, 16 * TILE, 16 * TILE)).toBe(1);
        expect(marks.at(Mark.Broken, 17.6 * TILE, 16 * TILE)).toBeWithin(0.05, 0.9);
        expect(marks.at(Mark.Broken, 19 * TILE, 16 * TILE)).toBe(0);
        for (let time = 0; time < 40; time += 1 / 30) {
            marks.update(1 / 30, 1 / 30, 0);
        }
        expect(marks.at(Mark.Broken, 16 * TILE, 16 * TILE)).toBe(0);
        expect(marks.isUsed).toBe(false);
    });

    test('a tornado leaves a trail that knows its way', () => {
        const marks = createMarks();
        for (let x = 8; x < 24; x += 0.25) {
            marks.sweep(x * TILE, 16 * TILE, 1.5 * TILE, 1, 1, 0);
        }
        for (let x = 9; x < 23; x++) {
            expect(marks.at(Mark.Swept, x * TILE, 16 * TILE)).toBeGreaterThan(0.6);
        }
        expect(marks.at(Mark.Swept, 16 * TILE, 19 * TILE)).toBe(0);
        // One side is laid the other way than the other side.
        const [left, right] = [15, 17].map((z) => marks.at(Mark.TurnX, 16 * TILE, z * TILE) - 0.5);
        expect(Math.sign(left)).toBe(-Math.sign(right));
    });

    test('places outside of the map do no harm', () => {
        const marks = createMarks();
        marks.crack(-3 * TILE, 40 * TILE, 5 * TILE, 1);
        marks.sweep(31.9 * TILE, 0, 3 * TILE, 1, 0, 1);
        expect(marks.at(Mark.Broken, -TILE, 5 * TILE)).toBe(0);
        expect(marks.at(Mark.Swept, 31.5 * TILE, 0.5 * TILE)).toBeGreaterThan(0.5);
    });
});

describe('TornadoTrack', () => {
    const SIZE = 90 * TILE;
    const world = { center: { x: SIZE / 2, z: SIZE / 2 }, contains: (x: number, z: number) => x > 0 && z > 0 && x < SIZE && z < SIZE };
    function follow(seed: number, start: { x: number; z: number }, base?: { x: number; z: number }) {
        const random = new VfxRandom(seed);
        const track = new TornadoTrack(random, world, start, Math.atan2(SIZE / 2 - start.z, SIZE / 2 - start.x));
        const steps: { x: number; z: number; strength: number; reach: number }[] = [];
        while (!track.isOver && track.age < 400) {
            track.update(0.05, base);
            steps.push({ x: track.x, z: track.z, strength: track.strength, reach: track.reach });
        }
        return { track, steps };
    }

    test('lives two to three minutes, starts and ends as a thin rope and never jumps', () => {
        for (let seed = 0; seed < 40; seed++) {
            const { track, steps } = follow(seed, { x: 20 * TILE, z: 30 * TILE });
            expect(track.age).toBeWithin(120, 180);
            expect(steps[0].reach).toBeLessThan(0.01);
            expect(steps[steps.length - 1].reach).toBeLessThan(0.01);
            expect(Math.max(...steps.map(({ strength }) => strength))).toBeGreaterThan(0.9);
            steps.slice(1).forEach((step, i) => {
                expect(Math.abs(step.strength - steps[i].strength)).toBeLessThan(0.02);
                expect(Math.hypot(step.x - steps[i].x, step.z - steps[i].z)).toBeLessThan(20);
            });
        }
    });

    test('goes far, stays near the map and keeps away from the middle of the base', () => {
        const base = { x: 60 * TILE, z: 60 * TILE };
        let longestVisit = 0;
        for (let seed = 0; seed < 60; seed++) {
            const { steps } = follow(seed, { x: (15 + (seed % 7) * 10) * TILE, z: (12 + (seed % 5) * 6) * TILE }, base);
            const way = steps.slice(1).reduce((sum, { x, z }, i) => sum + Math.hypot(x - steps[i].x, z - steps[i].z), 0);
            expect(way).toBeGreaterThan(50 * TILE);
            for (const { x, z } of steps) {
                expect(world.contains(x + (SIZE / 2 - x) * 0.35, z + (SIZE / 2 - z) * 0.35)).toBe(true);
            }
            longestVisit = Math.max(longestVisit, steps.filter(({ x, z }) => Math.hypot(x - base.x, z - base.z) < 7 * TILE).length * 0.05);
        }
        expect(longestVisit).toBeLessThan(6);
    });

    test('gets thin and lifts when the weather changes', () => {
        const track = new TornadoTrack(new VfxRandom(3), world, { x: 5000, z: 5000 }, 1);
        for (let i = 0; i < 60 * 20; i++) {
            track.update(0.05, undefined);
        }
        track.release();
        const before = track.strength;
        track.update(0.05, undefined);
        expect(Math.abs(track.strength - before)).toBeLessThan(0.05);
        for (let i = 0; i < 29 * 20; i++) {
            track.update(0.05, undefined);
        }
        expect(track.isOver).toBe(true);
    });
});

describe('toLook', () => {
    const look = (hex: number, isSnowy = false) => toLook({ r: hex >> 16, g: (hex >> 8) & 255, b: hex & 255 } as Parameters<typeof toLook>[0], isSnowy);

    test('tells grounds apart by their colour', () => {
        expect(look(0x4a6428)).toBe(Surface.Grass);
        expect(look(0xc0a070)).toBe(Surface.Sand);
        expect(look(0x4a3420)).toBe(Surface.Soil);
        expect(look(0x606060)).toBe(Surface.Hard);
        expect(look(0xc8d4e4, true)).toBe(Surface.Snow);
        expect(look(0x5c4630, true)).toBe(Surface.Soil);
    });
});

describe('describeAir', () => {
    test('there is no weather of any kind on the moon', () => {
        for (let kind = WeatherKind.Clear; kind <= WeatherKind.Aurora; kind++) {
            expect(Object.values(describeAir(kind, 1, TheaterType.Lunar)).every((value) => value === 0)).toBe(true);
        }
    });
});
