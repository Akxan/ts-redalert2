import { afterEach, describe, expect, test } from 'bun:test';
import { ShadowQuality } from '@/engine/renderable/entity/unit/ShadowQuality';
import { GeneralOptions } from '@/gui/screen/options/GeneralOptions';
import type { DeviceFacts } from '@/performance/quality/DeviceProbe';
import { QualityManager } from '@/performance/quality/QualityManager';
import { LEARNED_QUALITY_KEY, setupVisualQuality } from '@/performance/quality/setupVisualQuality';
import { EffectsQuality } from '@/performance/quality/VisualQuality';

const { Auto, Minimal, Low, Medium, High } = EffectsQuality;
const geforce = { gpu: 'NVIDIA GeForce GTX 970', webgl2: true, performanceCaveat: false, coarsePointer: false, cores: 8 };

function start(facts: DeviceFacts = geforce, saved: Record<string, string> = {}, options = new GeneralOptions(), hasSavedOptions = false) {
    const quality = new QualityManager(), dataset: Record<string, string> = {};
    const stop = setupVisualQuality({
        rootElement: { dataset } as unknown as HTMLElement,
        graphics: options.graphics,
        storage: { getItem: (key) => saved[key], setItem: (key, value) => (saved[key] = value) },
        hasSavedOptions, quality, facts,
    });
    const play = (seconds: number, interval: number, from = 0) => {
        for (let time = from; time < from + seconds * 1000; time += interval) {
            quality.recordFrame({ timestamp: time, simulationMs: 1, visualMs: interval > 20 ? interval : 3 }, true);
        }
    };
    const struggleDownTo = (tier: EffectsQuality) => {
        for (let time = 0; quality.profile.value.tier > tier; time += 500) {
            play(0.5, 70, time);
        }
    };
    return { quality, dataset, options, saved, stop, play, struggleDownTo };
}

describe('setupVisualQuality', () => {
    const originalWindow = globalThis.window;
    afterEach(() => {
        globalThis.window = originalWindow;
    });

    test('starts with the level of the device and shows it to the style sheets', () => {
        const strong = start();
        expect(strong.dataset).toEqual({ qualityTier: 'high', uiMotion: 'on' });
        expect(strong.options.graphics.shadows.value).toBe(ShadowQuality.High);
        const software = start({ ...geforce, gpu: 'Google SwiftShader' });
        expect(software.dataset).toEqual({ qualityTier: 'minimal', uiMotion: 'off' });
        expect(software.options.graphics.shadows.value).toBe(ShadowQuality.Off);
    });

    test('never overrides options the player has saved', () => {
        const options = new GeneralOptions();
        options.graphics.effects.value = High;
        const { quality, dataset } = start({ ...geforce, gpu: 'Google SwiftShader' }, {}, options, true);
        expect(quality.profile.value.tier).toBe(High);
        expect(dataset.qualityTier).toBe('high');
        expect(options.graphics.shadows.value).toBe(ShadowQuality.High);
    });

    test('remembers what a match taught it, for this graphics chip only', () => {
        const first = start();
        first.struggleDownTo(Low);
        expect(first.dataset.qualityTier).toBe('low');
        expect(first.saved[LEARNED_QUALITY_KEY]).toBe('2|1|NVIDIA GeForce GTX 970');

        const second = start(geforce, first.saved);
        expect(second.quality.profile.value.tier).toBe(Low);
        expect(second.quality.failedTries).toBe(1);
        // It failed once before, so the next try needs a minute of smooth frames instead of 15 seconds.
        second.play(50, 16.67);
        expect(second.quality.profile.value.tier).toBe(Low);
        second.play(20, 16.67, 50_000);
        expect(second.quality.profile.value.tier).toBe(Medium);

        expect(start({ ...geforce, gpu: 'NVIDIA GeForce RTX 3060' }, first.saved).quality.profile.value.tier).toBe(High);
    });

    test('ignores damaged notes', () => {
        for (const note of ['', '|', '9|0|NVIDIA GeForce GTX 970', 'x|y|NVIDIA GeForce GTX 970', '2|0', '0|0|NVIDIA GeForce GTX 970']) {
            expect(start(geforce, { [LEARNED_QUALITY_KEY]: note }).quality.profile.value.tier).toBe(High);
        }
        expect(start(geforce, { [LEARNED_QUALITY_KEY]: '3|x|NVIDIA GeForce GTX 970' }).quality.failedTries).toBe(0);
    });

    test('does not store a level the player pinned, and returns to the learned one', () => {
        const session = start();
        session.struggleDownTo(Low);
        const note = session.saved[LEARNED_QUALITY_KEY];
        session.options.graphics.effects.value = Minimal;
        expect(session.dataset).toEqual({ qualityTier: 'minimal', uiMotion: 'off' });
        expect(session.saved[LEARNED_QUALITY_KEY]).toBe(note);
        session.options.graphics.effects.value = Auto;
        expect(session.dataset.qualityTier).toBe('low');
        session.stop();
        session.options.graphics.effects.value = High;
        expect(session.dataset.qualityTier).toBe('low');
    });

    test('a card that has given up gets one level less, which is not remembered, and climbs no higher', () => {
        const session = start(), { quality } = session;
        quality.beCareful();
        expect(session.dataset.qualityTier).toBe('medium');
        expect(quality.profile.value).toMatchObject({ isCareful: true, maxShadowMapSize: 2048 });
        expect(session.options.graphics.effects.value).toBe(Auto);
        session.play(300, 16.67);
        expect(quality.profile.value.tier).toBe(Medium);
        session.struggleDownTo(Low);
        expect(quality.profile.value.isCareful).toBe(true);
        expect(session.saved[LEARNED_QUALITY_KEY]).toBeUndefined();
        quality.beCareful();
        quality.beCareful();
        expect(quality.profile.value).toMatchObject({ tier: Minimal, isCareful: true, maxShadowMapSize: 0 });
        // The player may ask for everything again.
        session.options.graphics.effects.value = High;
        expect(quality.profile.value).toMatchObject({ tier: High, maxShadowMapSize: 4096 });
        expect(quality.profile.value.isCareful).toBeUndefined();
        expect(quality.isCareful).toBe(false);
    });

    test('lowers a pinned level where the player sees it', () => {
        const options = new GeneralOptions();
        options.graphics.effects.value = High;
        const { quality } = start(geforce, {}, options, true);
        quality.beCareful();
        expect(options.graphics.effects.value).toBe(Medium);
        expect(quality.profile.value).toMatchObject({ tier: Medium, isCareful: true });
        options.graphics.effects.value = High;
        expect(quality.isCareful).toBe(false);
        quality.beCareful();
        options.graphics.effects.value = Auto;
        expect(quality.profile.value.tier).toBe(High);
        expect(quality.isCareful).toBe(false);
    });

    test('respects the wish for less motion, also when it changes later', () => {
        const query = { matches: true, listeners: new Set<() => void>(), addEventListener(_: string, listener: () => void) { this.listeners.add(listener); }, removeEventListener(_: string, listener: () => void) { this.listeners.delete(listener); } };
        globalThis.window = { matchMedia: () => query } as unknown as Window & typeof globalThis;
        const { dataset, stop } = start();
        expect(dataset.uiMotion).toBe('off');
        query.matches = false;
        query.listeners.forEach((listener) => listener());
        expect(dataset.uiMotion).toBe('on');
        stop();
        expect(query.listeners.size).toBe(0);
    });
});
