import { describe, expect, test } from 'bun:test';
import type { WeatherState } from '@/engine/vfx/core/VfxSignals';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { MudClimate } from '@/engine/vfx/terrain/MudClimate';

const STORM = 600;
const weather = (kind: WeatherKind, changes: Partial<WeatherState> = {}): WeatherState =>
    ({ kind, intensity: 0, rain: 0, snowfall: 0, wetness: 0, snow: 0, ...changes });
const SUNNY = weather(WeatherKind.Clear);
const CLOUDY = weather(WeatherKind.Cloudy);
const POURING = weather(WeatherKind.Storm, { rain: 1 });

/** Lets time pass. `air` may change with the seconds that have gone by. */
function live(climate: MudClimate, seconds: number, air: WeatherState | ((time: number) => WeatherState), wind = 0, fps = 20): number {
    for (let i = 1; i <= Math.round(seconds * fps); i++) {
        climate.update(1 / fps, typeof air === 'function' ? air(i / fps) : air, wind);
    }
    return climate.mud;
}
/** A summer day before anything has happened. */
function createDry(): MudClimate {
    const climate = new MudClimate(false);
    live(climate, 1, SUNNY);
    return climate;
}
/** Snow of this thickness that lay there and melts within a minute of sunshine. */
function thaw(snow: number): MudClimate {
    const climate = createDry();
    live(climate, 60, (time) => weather(WeatherKind.Snow, { snowfall: 0.8, snow: (snow * time) / 60 }));
    live(climate, 120, (time) => weather(WeatherKind.Clear, { snow: Math.max(0, snow * (1 - time / 60)) }));
    return climate;
}

describe('rain', () => {
    test('needs half a minute until the ground gives way, two for real mud and four to soak it', () => {
        const climate = createDry();
        expect(live(climate, 30, POURING)).toBe(0);
        const mud = [120, 180, 240].map((until, i) => live(climate, until - [30, 120, 180][i], POURING));
        expect(mud[0]).toBeGreaterThan(0.35);
        expect(mud[0]).toBeLessThan(0.65);
        expect(mud[1]).toBeGreaterThan(mud[0]);
        expect(mud[2]).toBe(1);
        expect(climate.frozen).toBe(false);
    });

    test('that is light works slower and never soaks the ground completely', () => {
        const climate = createDry();
        const drizzle = weather(WeatherKind.Rain, { rain: 0.3 });
        expect(live(climate, 60, drizzle)).toBeLessThan(0.05);
        const most = live(climate, 1200, drizzle);
        expect(most).toBeGreaterThan(0.3);
        expect(most).toBeLessThan(0.65);
        // After a cloudburst it does not dry the ground either.
        climate.soak(1);
        expect(live(climate, 60, drizzle)).toBe(1);
    });

    test('at the start of a match has not softened anything yet, in winter neither', () => {
        for (const isWinter of [false, true]) {
            const climate = new MudClimate(isWinter);
            climate.update(0, POURING, 0);
            expect(climate.frozen).toBe(false);
            expect(climate.mud).toBe(0);
        }
    });
});

describe('drying', () => {
    const minutes = (air: WeatherState, wind = 0) => {
        const climate = createDry();
        climate.soak(1);
        let seconds = 0;
        while (climate.mud > 0 && seconds < 1000) {
            live(climate, 1, air, wind);
            seconds++;
        }
        return seconds / 60;
    };

    test('takes four to seven minutes, less with sun and wind and more below clouds', () => {
        const times = [minutes(SUNNY, STORM), minutes(SUNNY), minutes(CLOUDY), minutes(weather(WeatherKind.Fog))];
        times.slice(1).forEach((time, i) => expect(time).toBeGreaterThan(times[i]));
        expect(times[0]).toBeGreaterThanOrEqual(4);
        expect(times[3]).toBeLessThan(7.2);
    });

    test('takes less than two minutes in great heat', () => {
        expect(minutes(weather(WeatherKind.Heat, { heat: 1 }))).toBeWithin(1, 2);
    });

    test('waits while snow falls and while rain turns to ice', () => {
        for (const air of [weather(WeatherKind.Snow, { snowfall: 0.5, snow: 0.3 }), weather(WeatherKind.FreezingRain, { rain: 0.4, ice: 0.5 })]) {
            const climate = createDry();
            climate.soak(0.5);
            expect(live(climate, 60, air)).toBeCloseTo(0.5, 6);
        }
    });
});

describe('melting snow', () => {
    test('makes as much mud as there was snow', () => {
        const [thin, thick] = [thaw(0.35), thaw(1)].map(({ mud }) => mud);
        expect(thin).toBeGreaterThan(0);
        expect(thin).toBeLessThan(0.3);
        expect(thick).toBeGreaterThan(0.8);
    });

    test('sinks in slowly: first there is slush, then mud', () => {
        const climate = createDry();
        const snowy = weather(WeatherKind.Snow, { snowfall: 0.8, snow: 0.5 });
        live(climate, 5, snowy);
        // All of it melts at once.
        const early = live(climate, 5, SUNNY);
        const late = live(climate, 40, SUNNY);
        expect(early).toBe(0);
        expect(late).toBeGreaterThan(0.3);
    });
});

describe('frost', () => {
    test('below a thick cover of snow keeps the ground as it is', () => {
        const climate = createDry();
        const covered = weather(WeatherKind.Clear, { snow: 0.9 });
        live(climate, 5, covered);
        expect(climate.frozen).toBe(true);
        expect(live(climate, 120, { ...covered, rain: 1 })).toBe(0);
        climate.soak(0.6);
        expect(live(climate, 600, covered, STORM)).toBeCloseTo(0.6, 6);
        climate.update(0.1, weather(WeatherKind.Clear, { snow: 0.5 }), 0);
        expect(climate.frozen).toBe(false);
    });

    test('on winter maps goes in a minute of sunshine, sooner in rain, and comes back with the next snow', () => {
        const thawing = (air: WeatherState) => {
            const climate = new MudClimate(true);
            climate.update(0, SUNNY, 0);
            let seconds = 0;
            for (; climate.frozen && seconds < 1000; seconds++) {
                expect(climate.mud).toBe(0);
                live(climate, 1, air);
            }
            return { climate, seconds };
        };
        const sunny = thawing(SUNNY);
        const rainy = thawing(POURING);
        expect(sunny.seconds).toBeGreaterThan(40);
        expect(sunny.seconds).toBeLessThan(80);
        expect(rainy.seconds).toBeLessThan(30);
        expect(thawing(CLOUDY).seconds).toBeGreaterThan(sunny.seconds * 2);
        const { climate } = sunny;
        expect(live(climate, 60, SUNNY)).toBeLessThan(0.4);
        expect(live(climate, 120, SUNNY)).toBeGreaterThan(0.8);
        live(climate, 40, weather(WeatherKind.Snow, { snowfall: 0.6, snow: 0.3 }));
        expect(climate.frozen).toBe(true);
    });

    test('stays on winter maps while it is dark or snows', () => {
        for (const air of [weather(WeatherKind.Fog), weather(WeatherKind.Snow, { snowfall: 0.4 })]) {
            const climate = new MudClimate(true);
            expect(live(climate, 900, air)).toBe(0);
            expect(climate.frozen).toBe(true);
        }
    });

    test('does not flicker when sun and snow take turns', () => {
        const climate = new MudClimate(true);
        let changes = 0;
        let before = climate.frozen;
        live(climate, 600, (time) => {
            changes += climate.frozen === before ? 0 : 1;
            before = climate.frozen;
            return Math.floor(time / 5) % 3 === 2 ? weather(WeatherKind.Snow, { snowfall: 0.3 }) : SUNNY;
        });
        expect(changes).toBeLessThanOrEqual(12);
    });
});

describe('time', () => {
    test('that stands still changes nothing', () => {
        const climate = createDry();
        climate.soak(0.5);
        for (let i = 0; i < 500; i++) {
            climate.update(0, i % 2 ? POURING : SUNNY, STORM);
        }
        expect(climate.mud).toBeCloseTo(0.5, 6);
        const winter = new MudClimate(true);
        for (let i = 0; i < 500; i++) {
            winter.update(0, SUNNY, 0);
        }
        expect(winter.frozen).toBe(true);
    });

    test('gives the same at every frame rate', () => {
        const run = (isWinter: boolean, fps: number) => {
            const climate = new MudClimate(isWinter);
            const air = (time: number) => time < 100 ? POURING : time < 160 ? weather(WeatherKind.Snow, { snowfall: 0.7, snow: (time - 100) / 60 })
                : weather(WeatherKind.Clear, { snow: Math.max(0, 1 - (time - 160) / 80) });
            live(climate, 1 / fps, CLOUDY, 0, fps);
            return [170, 60, 100].map((seconds, i) => live(climate, seconds, (time) => air(time + [0, 170, 230][i]), 200, fps));
        };
        for (const isWinter of [false, true]) {
            const exact = run(isWinter, 240);
            expect(Math.max(...exact)).toBeGreaterThan(0.5);
            for (const fps of [10, 30, 60]) {
                run(isWinter, fps).forEach((mud, i) => expect(Math.abs(mud - exact[i])).toBeLessThan(0.02));
            }
        }
    });
});
