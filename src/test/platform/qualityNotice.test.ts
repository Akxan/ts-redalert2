import { expect, test } from 'bun:test';
import { QualityNotice } from '@/gui/recovery/QualityNotice';
import { QualityManager } from '@/performance/quality/QualityManager';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';

const { Auto, Minimal, Low, Medium, High, Ultra } = EffectsQuality;
const wait = (millis: number) => new Promise((resolve) => setTimeout(resolve, millis));

function begin(tier: QualityTier, wanted = Auto) {
    const quality = new QualityManager(tier), setting = new BoxedVar<EffectsQuality>(wanted), told: string[] = [];
    quality.bind(setting);
    const notice = new QualityNotice(quality, { get: (key: string, ...values: unknown[]) => [key, ...values].join(' ') }, (text) => told.push(text), 5);
    let now = 0;
    /** Draws for some seconds at a steady pace. */
    const draw = (seconds: number, interval: number, visualMs: number) => {
        for (const end = now + seconds * 1000; now < end;) {
            now += interval;
            quality.recordFrame({ timestamp: now, simulationMs: 1, visualMs }, true);
        }
    };
    return { quality, setting, told, notice, draw };
}

test('a slow machine loses several levels and hears it once', async () => {
    const { quality, told, draw } = begin(High);
    draw(60, 120, 110);
    expect(quality.profile.value.tier).toBe(Minimal);
    await wait(20);
    expect(told).toEqual(['TS:QualityLowered TS:GfxEffectsMinimal']);
});

test('a fast one hears nothing, also when the level rises', async () => {
    const { quality, told, draw } = begin(Low);
    draw(60, 16.7, 4);
    expect(quality.profile.value.tier).toBeGreaterThan(Low);
    await wait(20);
    expect(told).toEqual([]);
});

test('the choice of the player is no news', async () => {
    const { quality, setting, told, draw } = begin(Medium, Ultra);
    draw(60, 120, 110);
    expect(quality.profile.value.tier).toBe(Ultra);
    setting.value = Auto;
    expect(quality.profile.value.tier).toBe(Medium);
    await wait(20);
    expect(told).toEqual([]);
});

test('neither is one that was made in the meantime', async () => {
    const { setting, told, draw } = begin(High);
    draw(60, 120, 110);
    setting.value = Low;
    await wait(20);
    expect(told).toEqual([]);
});
