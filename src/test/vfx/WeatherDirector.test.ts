import { describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { getOutlook, getPhaseSeconds, type Air } from '@/engine/vfx/weather/climate';
import { WeatherDirector } from '@/engine/vfx/weather/WeatherDirector';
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
    test('every kind has its time and goes over smoothly in about half a minute', () => {
        const { steady, changes, largestStep } = watch(create(TheaterType.Temperate), 6, 0.1);
        expect(steady.length).toBeGreaterThan(80);
        for (const { kind, seconds } of steady.slice(0, -1)) {
            const [shortest, longest] = getPhaseSeconds(kind);
            expect(shortest).toBeGreaterThan(30);
            expect(longest).toBeLessThan(301);
            expect(seconds).toBeWithin(shortest - 1, longest + 1);
        }
        for (const { seconds } of changes.slice(0, -1)) {
            expect(seconds).toBeGreaterThan(27.5);
            expect(seconds).toBeLessThan(50.5);
        }
        expect(Math.max(...steady.map(({ seconds }) => seconds)) - Math.min(...steady.slice(0, -1).map(({ seconds }) => seconds))).toBeGreaterThan(100);
        expect(largestStep).toBeLessThan(0.03);
    });

    test('a theater only gets weather that fits', () => {
        const kindsOf = (theater: TheaterType) => new Set(watch(create(theater), 40).steady.map(({ kind }) => kind));
        expect(kindsOf(TheaterType.Temperate)).toEqual(new Set([Clear, Cloudy, Rain, Storm, Fog, Snow, Gale, Hail, FreezingRain, Heat, SunShower, Tornado]));
        expect(kindsOf(TheaterType.NewUrban)).toEqual(new Set([Clear, Cloudy, Rain, Storm, Fog, Snow, Gale, Hail, FreezingRain, Heat, SunShower, Tornado]));
        expect(kindsOf(TheaterType.Snow)).toEqual(new Set([Clear, Cloudy, Snow, Fog, Gale, Blizzard, FreezingRain, Hail, Aurora]));
        expect(kindsOf(TheaterType.Desert)).toEqual(new Set([Clear, Sand, Rain, Heat, Gale, Tornado, SunShower]));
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
        expect(new Set(starts.map(({ kind }) => kind)).size).toBe(9);
        expect(new Set(starts.map(({ intensity }) => intensity)).size).toBeGreaterThan(290);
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
        run(5);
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
});
