import { describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import type { Air } from '@/game/weather/climate';
import { createWeatherSeed } from '@/game/weather/WeatherDice';
import { WeatherKind } from '@/game/weather/WeatherKind';
import { WeatherMode } from '@/game/weather/WeatherMode';
import { createSky, getWeatherTicks, WeatherPlan, type WeatherPhase } from '@/game/weather/WeatherPlan';

const SECOND = 30;
const MINUTE = 60 * SECOND;

function run(plan: WeatherPlan, from: number, to: number): number[] {
    const wetness: number[] = [];
    for (let tick = from; tick < to; tick++) {
        plan.advance(tick);
        if (tick % SECOND === 0) {
            wetness.push(plan.wetness);
        }
    }
    return wetness;
}
function phasesOf(plan: WeatherPlan, ticks: number): WeatherPhase[] {
    const phases: WeatherPhase[] = [];
    for (let phase = plan.phaseAt(0); phase.startTick < ticks; phase = plan.phaseAt(phase.endTick)) {
        phases.push(phase);
    }
    return phases;
}

describe('WeatherPlan', () => {
    test('is the same on every computer and another one in every match', () => {
        const create = (id: string, timestamp: number) => new WeatherPlan(createWeatherSeed(id, timestamp), TheaterType.Temperate, WeatherMode.Random);
        const one = create('a5-7', 1700000000000), other = create('a5-7', 1700000000000);
        expect(phasesOf(one, 60 * MINUTE)).toEqual(phasesOf(other, 60 * MINUTE));
        expect(run(one, 0, 20 * MINUTE)).toEqual(run(other, 0, 20 * MINUTE));
        expect(one.getHash()).toBe(other.getHash());
        const starts = Array.from({ length: 200 }, (_, n) => JSON.stringify(phasesOf(create('0', 1700000000000 + n), 10 * MINUTE)));
        expect(new Set(starts).size).toBe(200);
    });

    test('does not care who has looked into the future, whatever is picked later', () => {
        const blind = new WeatherPlan(42, TheaterType.Temperate, WeatherMode.Random);
        const curious = new WeatherPlan(42, TheaterType.Temperate, WeatherMode.Random);
        for (const [tick, mode] of [[3 * MINUTE, WeatherMode.Storm], [5 * MINUTE + 7, WeatherMode.Off], [6 * MINUTE, WeatherMode.Random]] as const) {
            curious.phaseAt(tick + 40 * MINUTE);
            blind.pick(mode, tick);
            curious.pick(mode, tick);
        }
        expect(phasesOf(curious, 60 * MINUTE)).toEqual(phasesOf(blind, 60 * MINUTE));
    });

    test('phases follow each other without a gap and without a jump in the air', () => {
        for (const theater of [TheaterType.Temperate, TheaterType.Snow, TheaterType.Desert]) {
            const plan = new WeatherPlan(9, theater, WeatherMode.Random);
            const phases = phasesOf(plan, 120 * MINUTE);
            phases.slice(1).forEach(({ startTick, kind }, i) => {
                expect(startTick).toBe(phases[i].endTick);
                expect(kind).not.toBe(phases[i].kind);
            });
            for (const { strength, startTick, changeTicks, endTick } of phases) {
                expect([strength, startTick, changeTicks, endTick].every(Number.isInteger)).toBe(true);
                expect(strength).toBeGreaterThan(0);
                expect(strength).toBeLessThanOrEqual(100);
            }
            const before = createSky(), now = createSky();
            for (let tick = SECOND; tick < 30 * MINUTE; tick += SECOND) {
                plan.skyAt(tick - SECOND, before);
                plan.skyAt(tick, now);
                for (const key of ['clouds', 'gloom', 'rain', 'snowfall', 'fog', 'sand', 'hail', 'heat'] as (keyof Air)[]) {
                    expect(Math.abs(now.air[key] - before.air[key])).toBeLessThan(0.08);
                }
            }
        }
    });

    test('a picked weather is there after eight seconds and stays, Off lets it end', () => {
        const plan = new WeatherPlan(3, TheaterType.Temperate, WeatherMode.Fog);
        const sky = createSky();
        plan.pick(WeatherMode.Rain, 100);
        expect(plan.skyAt(100, sky)).toMatchObject({ kind: WeatherKind.Fog, air: { rain: 0 } });
        expect(plan.skyAt(100 + 8 * SECOND, sky).kind).toBe(WeatherKind.Rain);
        expect(sky.air.rain).toBeGreaterThan(0.45);
        expect(new Set(phasesOf(plan, 90 * MINUTE).slice(1).map(({ kind }) => kind))).toEqual(new Set([WeatherKind.Rain]));
        plan.pick(WeatherMode.Off, 10 * MINUTE);
        expect(plan.skyAt(10 * MINUTE + 1, sky)).toMatchObject({ kind: WeatherKind.Clear, intensity: 0, sunBreak: 0 });
        expect(plan.skyAt(10 * MINUTE + 4 * SECOND, sky).air).toMatchObject({ rain: 0, fog: 0, lightning: 0 });
        expect(plan.skyAt(500 * MINUTE, sky)).toMatchObject({ kind: WeatherKind.Clear, air: { rain: 0 } });
        plan.pick(WeatherMode.Storm, 20 * MINUTE);
        expect(plan.skyAt(20 * MINUTE + 8 * SECOND, sky).kind).toBe(WeatherKind.Storm);
    });

    test('who changes his mind within a tick has only picked once', () => {
        const hasty = new WeatherPlan(3, TheaterType.Temperate, WeatherMode.Fog), calm = new WeatherPlan(3, TheaterType.Temperate, WeatherMode.Fog);
        [WeatherMode.Snow, WeatherMode.Off, WeatherMode.Storm].forEach((mode) => hasty.pick(mode, 200));
        calm.pick(WeatherMode.Storm, 200);
        expect(phasesOf(hasty, 30 * MINUTE)).toEqual(phasesOf(calm, 30 * MINUTE));
    });

    test('strong rain fills puddles within a minute and soaks the ground in four, the sun dries it again', () => {
        const plan = new WeatherPlan(5, TheaterType.Temperate, WeatherMode.Storm);
        const wetness = run(plan, 0, 5 * MINUTE);
        expect(wetness[0]).toBe(0);
        expect(wetness.every((value, i) => Number.isInteger(value) && value >= (wetness[i - 1] ?? 0))).toBe(true);
        expect(wetness.findIndex((value) => value >= 40)).toBeLessThan(60);
        expect(wetness.findIndex((value) => value === 100)).toBeGreaterThan(120);
        expect(wetness[4 * 60 + 30]).toBe(100);
        plan.pick(WeatherMode.Off, 5 * MINUTE);
        const drying = run(plan, 5 * MINUTE, 12 * MINUTE);
        expect(drying.findIndex((value) => value < 40)).toBeGreaterThan(60);
        expect(drying.every((value, i) => value <= (drying[i - 1] ?? 100))).toBe(true);
        expect(drying[drying.length - 1]).toBe(0);
    });

    test('dry kinds leave the ground dry, melting snow does not', () => {
        for (const mode of [WeatherMode.Off, WeatherMode.Heat, WeatherMode.Fog, WeatherMode.Sand, WeatherMode.Gale]) {
            expect(Math.max(...run(new WeatherPlan(8, TheaterType.Temperate, mode), 0, 10 * MINUTE))).toBe(0);
        }
        const plan = new WeatherPlan(8, TheaterType.Temperate, WeatherMode.Snow);
        expect(Math.max(...run(plan, 0, 8 * MINUTE))).toBe(0);
        expect(plan.ground.snow).toBeGreaterThan(0.9);
        plan.pick(WeatherMode.Rain, 8 * MINUTE);
        expect(Math.max(...run(plan, 8 * MINUTE, 12 * MINUTE))).toBeGreaterThan(80);
    });

    test('the snow of a winter map can thaw as long as it likes, only rain puts water on it', () => {
        for (const mode of [WeatherMode.Off, WeatherMode.Heat]) {
            const sunny = new WeatherPlan(4711, TheaterType.Snow, mode);
            expect(Math.max(...run(sunny, 0, 30 * MINUTE))).toBe(0);
            expect(sunny.soil.mud).toBeGreaterThan(0.9);
        }
        const plan = new WeatherPlan(4711, TheaterType.Snow, WeatherMode.Storm);
        expect(Math.max(...run(plan, 0, 6 * MINUTE))).toBeGreaterThan(90);
        plan.pick(WeatherMode.Off, 6 * MINUTE);
        const drying = run(plan, 6 * MINUTE, 30 * MINUTE);
        expect(drying.findIndex((wetness) => wetness < 40)).toBeGreaterThan(60);
        expect(drying.findIndex((wetness) => wetness < 40)).toBeLessThan(180);
        expect(Math.max(...drying.slice(10 * 60))).toBe(0);
    });

    test('there is no weather on the moon, whatever the host picks', () => {
        const plan = new WeatherPlan(8, TheaterType.Lunar, WeatherMode.Storm);
        expect(Math.max(...run(plan, 0, 5 * MINUTE))).toBe(0);
        expect(Object.values(plan.skyAt(4 * MINUTE, createSky()).air).every((value) => value === 0)).toBe(true);
    });

    test('a fast match has more ticks in a second of its weather', () => {
        expect([0, 1, 2, 3, 4, 5, 6].map(getWeatherTicks)).toEqual([19, 21, 23, 26, 30, 35, 40]);
        const slow = new WeatherPlan(5, TheaterType.Temperate, WeatherMode.Random, getWeatherTicks(4)), fast = new WeatherPlan(5, TheaterType.Temperate, WeatherMode.Random, getWeatherTicks(6));
        expect(fast.phaseAt(0).endTick / 40).toBe(slow.phaseAt(0).endTick / 30);
    });

    test('the lab can soak the ground', () => {
        const plan = new WeatherPlan(5, TheaterType.Snow, WeatherMode.Off);
        for (const wetness of [40, 100, 7, 0]) {
            plan.soak(wetness);
            expect(plan.wetness).toBeGreaterThanOrEqual(wetness);
            expect(plan.wetness).toBeLessThanOrEqual(wetness + 1);
        }
    });
});
