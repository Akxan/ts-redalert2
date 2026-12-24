import { describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { getOutlook, getPhaseSeconds, type Air } from '@/engine/vfx/weather/climate';
import { WeatherDirector } from '@/engine/vfx/weather/WeatherDirector';
import { GroundWeather } from '@/game/weather/GroundWeather';
import { MudClimate } from '@/game/weather/MudClimate';
import { createSky, WeatherPlan } from '@/game/weather/WeatherPlan';
import { WeatherMode } from '@/performance/quality/VisualQuality';

const { Clear, Cloudy, Rain, Storm, Fog, Snow, Sand, Gale, Hail, Blizzard, FreezingRain, Heat, SunShower, Tornado, Aurora } = WeatherKind;

/** Follows the weather for a while and cuts it into steady and changing parts. */
function watch(director: WeatherDirector, hours: number, step = 1) {
    const parts: { changing: boolean; seconds: number; kind: WeatherKind; intensity: number }[] = [];
    let largestStep = 0;
    let before: Air = { ...director.air };
    for (let time = 0; time < hours * 3600; time += step) {
        director.update(step);
        const { air, kind, intensity } = director;
        const difference = Math.max(...(Object.keys(air) as (keyof Air)[])
            .map((key) => (key === 'wind' || key === 'lightning' ? 0 : Math.abs(air[key] - before[key]))));
        largestStep = Math.max(largestStep, difference);
        before = { ...air };
        const changing = difference > 0;
        if (parts[parts.length - 1]?.changing !== changing) {
            parts.push({ changing, seconds: 0, kind, intensity });
        }
        const part = parts[parts.length - 1];
        Object.assign(part, { seconds: part.seconds + step, kind, intensity });
    }
    return { steady: parts.filter(({ changing }) => !changing), changes: parts.filter(({ changing }) => changing), largestStep };
}
function create(theater: TheaterType, mode = WeatherMode.Random, seed = 7) {
    return new WeatherDirector(new VfxRandom(seed), theater, mode);
}

describe('WeatherDirector', () => {
    test('every kind lasts half a minute to five minutes and goes over smoothly in the better part of a minute', () => {
        const { steady, changes, largestStep } = watch(create(TheaterType.Temperate), 6, 0.1);
        expect(steady.length).toBeGreaterThan(80);
        for (const { seconds } of steady.slice(0, -1)) {
            expect(seconds).toBeGreaterThan(34);
            expect(seconds).toBeLessThan(301);
        }
        for (const { seconds } of changes.slice(0, -1)) {
            expect(seconds).toBeGreaterThan(26);
            expect(seconds).toBeLessThan(50.5);
        }
        expect(Math.max(...steady.map(({ seconds }) => seconds)) - Math.min(...steady.slice(0, -1).map(({ seconds }) => seconds))).toBeGreaterThan(100);
        expect(largestStep).toBeLessThan(0.03);
    });

    test('a theater only gets weather that fits', () => {
        const kindsOf = (theater: TheaterType) => new Set(watch(create(theater), 16).steady.map(({ kind }) => kind));
        const mild = new Set([Clear, Cloudy, Rain, Storm, Fog, Snow, Gale, Hail, FreezingRain, Heat, SunShower]);
        // One tornado at most in a match, however long it is.
        const isAnyOf = (kinds: Set<WeatherKind>, allowed: Set<WeatherKind>) => expect([...kinds].filter((kind) => !allowed.has(kind))).toEqual([]);
        isAnyOf(kindsOf(TheaterType.Temperate), new Set([...mild, Tornado]));
        isAnyOf(kindsOf(TheaterType.NewUrban), new Set([...mild, Tornado]));
        isAnyOf(kindsOf(TheaterType.Snow), new Set([Clear, Cloudy, Snow, Fog, Gale, Blizzard, FreezingRain, Hail, Aurora]));
        isAnyOf(kindsOf(TheaterType.Desert), new Set([Clear, Sand, Rain, Heat, Gale, Tornado, SunShower]));
        expect(kindsOf(TheaterType.Temperate).size).toBeGreaterThan(9);
        expect(kindsOf(TheaterType.Snow).size).toBeGreaterThan(6);
        expect(kindsOf(TheaterType.Lunar)).toEqual(new Set([Clear]));
    });

    test('snow stays light and rare outside the winter, rain is rare in the desert', () => {
        const mild = watch(create(TheaterType.Temperate), 24).steady;
        const snow = mild.filter(({ kind }) => kind === Snow);
        expect(snow.length / mild.length).toBeLessThan(0.08);
        expect(Math.max(...snow.map(({ intensity }) => intensity))).toBeLessThanOrEqual(0.35);
        const desert = watch(create(TheaterType.Desert), 24).steady;
        expect(desert.filter(({ kind }) => kind === Rain).length / desert.length).toBeLessThan(0.1);
    });

    test('is different in every match and never repeats a kind', () => {
        const starts = Array.from({ length: 300 }, (_, seed) => create(TheaterType.Temperate, WeatherMode.Random, seed));
        // Hail, showers in the sun and tornadoes only come out of other weather.
        expect(new Set(starts.map(({ kind }) => kind))).toEqual(new Set([Clear, Cloudy, Rain, Storm, Fog, Snow, Gale, FreezingRain, Heat]));
        expect(new Set(starts.map(({ intensity }) => intensity)).size).toBeGreaterThan(60);
        const { steady } = watch(starts[0], 12);
        steady.forEach(({ kind }, i) => expect(kind).not.toBe(steady[i + 1]?.kind));
    });

    test('special weather stays special and comes out of weather that leads to it', () => {
        const before = new Map<WeatherKind, Set<WeatherKind>>();
        for (const theater of [TheaterType.Temperate, TheaterType.Snow, TheaterType.Desert]) {
            for (let seed = 0; seed < 60; seed++) {
                const kinds = watch(create(theater, WeatherMode.Random, seed), 1.5).steady.map(({ kind }) => kind);
                expect([Hail, SunShower, Tornado]).not.toContain(kinds[0]);
                expect(kinds.filter((kind) => kind === Tornado).length).toBeLessThanOrEqual(1);
                kinds.slice(1).forEach((kind, i) => before.set(kind, (before.get(kind) ?? new Set()).add(kinds[i])));
            }
        }
        expect([Clear, Fog, Snow, SunShower].filter((kind) => before.get(Tornado)!.has(kind))).toEqual([]);
        expect([Snow, Blizzard, FreezingRain].filter((kind) => before.get(Heat)!.has(kind))).toEqual([]);
        expect([Storm, Heat].filter((kind) => before.get(FreezingRain)!.has(kind))).toEqual([]);
        expect([Fog, SunShower, Blizzard].filter((kind) => before.get(Hail)!.has(kind))).toEqual([]);
    });

    test('hail falls out of a storm, the sun follows a shower and drifts a blizzard', () => {
        const share = (theater: TheaterType, after: WeatherKind, kind: WeatherKind) => {
            const outlook = getOutlook(theater, [after]);
            return outlook.find(([other]) => other === kind)![1] / outlook.reduce((sum, [, weight]) => sum + weight, 0);
        };
        expect(share(TheaterType.Temperate, Storm, Hail)).toBeGreaterThan(share(TheaterType.Temperate, Clear, Hail) * 8);
        expect(share(TheaterType.Temperate, SunShower, Clear)).toBeGreaterThan(0.6);
        expect(share(TheaterType.Snow, Blizzard, Gale)).toBeGreaterThan(share(TheaterType.Snow, Snow, Gale) * 2);
        expect(share(TheaterType.Snow, FreezingRain, Fog) + share(TheaterType.Snow, FreezingRain, Cloudy)).toBeGreaterThan(0.4);
    });

    test('a pinned kind stays, only its strength changes', () => {
        for (const [mode, kind] of [
            [WeatherMode.Rain, Rain], [WeatherMode.Storm, Storm], [WeatherMode.Fog, Fog], [WeatherMode.Snow, Snow], [WeatherMode.Sand, Sand],
            [WeatherMode.Gale, Gale], [WeatherMode.Hail, Hail], [WeatherMode.Blizzard, Blizzard], [WeatherMode.FreezingRain, FreezingRain],
            [WeatherMode.Heat, Heat], [WeatherMode.SunShower, SunShower], [WeatherMode.Tornado, Tornado], [WeatherMode.Aurora, Aurora],
        ] as const) {
            const director = create(TheaterType.Temperate, mode);
            expect(director.kind).toBe(kind);
            const { steady } = watch(director, 2);
            expect(new Set(steady.map((part) => part.kind))).toEqual(new Set([kind]));
            expect(new Set(steady.map(({ intensity }) => intensity)).size).toBeGreaterThan(5);
            expect(Math.min(...steady.map(({ intensity }) => intensity))).toBeGreaterThan(0.5);
        }
    });

    test('there is no air on the moon, whatever the player picks', () => {
        const director = create(TheaterType.Lunar, WeatherMode.Storm);
        const { steady } = watch(director, 1);
        expect(new Set(steady.map(({ kind }) => kind))).toEqual(new Set([Clear]));
        expect(Object.values(director.air).every((value) => value === 0)).toBe(true);
    });

    test('follows the setting during a match', () => {
        const director = create(TheaterType.Temperate, WeatherMode.Fog);
        const run = (seconds: number) => {
            for (let time = 0; time < seconds; time += 0.1) {
                director.update(0.1);
            }
        };
        director.setMode(WeatherMode.Rain);
        expect(director.air.rain).toBe(0);
        run(8.1);
        expect(director.kind).toBe(Rain);
        expect(director.air.rain).toBeGreaterThan(0.3);
        director.setMode(WeatherMode.Off);
        run(5);
        expect(director).toMatchObject({ isOn: false, kind: Clear, intensity: 0 });
        expect(director.air).toMatchObject({ rain: 0, fog: 0, snowfall: 0, sand: 0, clouds: 0, lightning: 0 });
        run(600);
        expect(director.air).toMatchObject({ rain: 0, fog: 0, snowfall: 0, sand: 0, clouds: 0, lightning: 0 });
        director.setMode(WeatherMode.Random);
        expect(director.isOn).toBe(true);
    });

    test('stands still while the match is paused', () => {
        const director = create(TheaterType.Temperate);
        director.change(Storm, 1, 10);
        director.update(3);
        const before = JSON.stringify([director.air, director.kind, director.intensity, director.sunBreak]);
        for (let i = 0; i < 1000; i++) {
            director.update(0);
        }
        expect(JSON.stringify([director.air, director.kind, director.intensity, director.sunBreak])).toBe(before);
    });

    test('the sun breaks through after rain and only then', () => {
        const director = create(TheaterType.Temperate);
        const change = (kind: WeatherKind) => {
            director.change(kind, 0.8, 1);
            director.update(1);
            return director.sunBreak;
        };
        change(Fog);
        expect(change(Cloudy)).toBe(0);
        change(Rain);
        expect(change(Fog)).toBe(0);
        change(Storm);
        expect(change(Clear)).toBe(1);
        for (let i = 0; i < 40; i++) {
            director.update(1);
        }
        expect(director.sunBreak).toBe(0);
        change(Rain);
        expect(change(Clear)).toBe(1);
        director.setMode(WeatherMode.Off);
        expect(director.sunBreak).toBe(0);
    });

    test('shows what a match has planned, at every pace of the display', () => {
        const plan = new WeatherPlan(77, TheaterType.Temperate, WeatherMode.Random);
        const match = { plan, tick: 0 };
        const fast = new WeatherDirector(new VfxRandom(1), TheaterType.Temperate, WeatherMode.Snow, match);
        const slow = new WeatherDirector(new VfxRandom(2), TheaterType.Temperate, WeatherMode.Off, match);
        const grounds = [0, 1].map(() => ({ ground: new GroundWeather(TheaterType.Temperate), soil: new MudClimate(false) }));
        for (let tick = 1; tick <= 30 * 60 * 20; tick++) {
            plan.advance(tick);
            match.tick = tick;
            fast.update(1 / 90);
            if (tick % 500 === 0) {
                slow.update(3);
                const { air, kind, intensity, sunBreak } = plan.skyAt(tick, createSky());
                for (const director of [fast, slow]) {
                    expect(director).toMatchObject({ kind, intensity, sunBreak, isOn: true, isShared: true });
                    expect(director.air).toEqual(air);
                }
                expect(fast.readGround(grounds[0].ground, grounds[0].soil)).toBe(true);
                slow.readGround(grounds[1].ground, grounds[1].soil);
                expect(grounds[1]).toEqual(grounds[0]);
                expect(grounds[0].ground.wetness).toBeCloseTo(plan.ground.wetness, 1);
            }
        }
    });

    test('the setting of one player does not change the weather of a match', () => {
        const plan = new WeatherPlan(3, TheaterType.Temperate, WeatherMode.Storm);
        const director = new WeatherDirector(new VfxRandom(), TheaterType.Temperate, WeatherMode.Storm, { plan, tick: 6000 });
        const hash = plan.getHash();
        director.setMode(WeatherMode.Off);
        director.update(10);
        expect(director).toMatchObject({ kind: Storm, isOn: true });
        expect(plan.mode).toBe(WeatherMode.Storm);
        expect(plan.getHash()).toBe(hash);
    });

    test('the lab can choose another weather, which stays and leaves the match alone', () => {
        const plan = new WeatherPlan(3, TheaterType.Temperate, WeatherMode.Storm);
        const match = { plan, tick: 6000 };
        const director = new WeatherDirector(new VfxRandom(), TheaterType.Temperate, WeatherMode.Storm, match);
        const hash = plan.getHash();
        director.change(Clear, 0, 0.001);
        director.sunBreak = 0;
        director.update(0.1);
        expect(director).toMatchObject({ kind: Clear, sunBreak: 0, isShared: false });
        expect(director.air.rain).toBe(0);
        expect(director.readGround(new GroundWeather(TheaterType.Temperate), new MudClimate(false))).toBe(false);
        director.update(4000);
        expect(director.kind).toBe(Clear);
        director.change(Snow, 1, 10);
        director.update(10);
        expect(director.air.snowfall).toBe(1);
        expect(plan.getHash()).toBe(hash);
        expect(plan.phaseAt(6000).kind).toBe(Storm);
    });
});
