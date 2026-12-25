import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { AudioSystem } from '@/engine/sound/AudioSystem';
import { ChannelType } from '@/engine/sound/ChannelType';
import { Mixer } from '@/engine/sound/Mixer';
import { FakeContext } from '../vfx/fakeAudio';

/** Sleeps like in a browser that waits for a gesture, and needs a moment to wake. */
class SleepingContext extends FakeContext {
    readonly destination = this.createGain();
    private events = new EventTarget();
    private isAllowed = false;
    constructor() {
        super();
        this.state = 'suspended';
    }
    addEventListener = this.events.addEventListener.bind(this.events);
    removeEventListener = this.events.removeEventListener.bind(this.events);
    createMediaElementSource = (mediaElement: unknown) => Object.assign(this.createGain(), { mediaElement, addEventListener: () => { } });
    async resume(): Promise<void> {
        this.isAllowed = true;
    }
    start(): void {
        this.state = this.isAllowed ? 'running' : 'suspended';
        this.events.dispatchEvent(new Event('statechange'));
    }
}
const createFile = (name: string) => ({ getData: () => new TextEncoder().encode(name).buffer }) as any;
const settle = () => new Promise((resolve) => setTimeout(resolve, 1));

describe('the audio system in the course of time', () => {
    const { AudioContext, document, window } = globalThis as any;
    let audio: AudioSystem;
    let mixer: Mixer;
    let context: SleepingContext;
    const play = (name: string) => audio.playWavFile(createFile(name), ChannelType.Effect);
    const make = (gesture: string) => (globalThis as any).window.dispatchEvent(new Event(gesture));
    /** Names of what is still to be heard. */
    const getWaiting = () => context.sources.filter(({ endTime }) => endTime > context.currentTime).map(({ buffer }) => buffer.file);
    beforeAll(() => {
        const element = { play: async () => { }, pause: () => { } };
        Object.assign(globalThis, { AudioContext: SleepingContext, window: new EventTarget(), document: { createElement: () => element } });
    });
    afterAll(() => {
        Object.assign(globalThis, { AudioContext, document, window });
    });
    const start = () => {
        mixer = new Mixer();
        audio = new AudioSystem(mixer as any);
        audio.initialize();
        context = (audio as any).audioContext;
    };

    test('sounds pass unheard while it sleeps, and the first one to be heard is that of the gesture', async () => {
        start();
        const early = [play('slide'), play('click')];
        await settle();
        expect(early.map((handle) => handle.isPlaying())).toEqual([false, true]);
        make('pointerdown');
        const own = play('button');
        await settle();
        context.start();
        expect(audio.isAwake.value).toBe(true);
        expect(early[1].isPlaying()).toBe(false);
        expect(own.isPlaying()).toBe(true);
        expect(getWaiting()).toEqual(['button']);
    });

    test('loops go on while it sleeps and are heard when it wakes, whatever else is asked for', async () => {
        start();
        const engine = audio.playWavFile(createFile('engine'), ChannelType.Effect, 1, 0, 0, 1, true);
        const fire = audio.playWavLoop([createFile('fire')], ChannelType.Effect);
        play('shot');
        audio.playWavSequence([createFile('attack'), createFile('decay')], ChannelType.Effect);
        await settle();
        make('keydown');
        context.start();
        expect([engine.isPlaying(), fire.isPlaying()]).toEqual([true, true]);
        expect(new Set(getWaiting())).toEqual(new Set(['engine', 'fire']));
    });

    test('a sound that was still playing when the system took the audio away does not come back late', async () => {
        start();
        make('pointerup');
        context.start();
        const voice = play('voice');
        await settle();
        context.state = 'suspended';
        play('shot');
        expect(voice.isPlaying()).toBe(false);
    });

    test('a channel glides to a new volume in a moment, and so it does when it falls silent', () => {
        start();
        const { gain } = audio.getInput(ChannelType.Music) as GainNode;
        const follow = () => {
            const values = Array.from({ length: 20 }, () => {
                context.currentTime += 0.005;
                return gain.value;
            });
            return { first: values[0], last: values[19] };
        };
        mixer.setVolume(ChannelType.Music, 0.5);
        const softer = follow();
        expect(softer.first).toBeGreaterThan(0.8);
        expect(softer.last).toBeCloseTo(0.5, 2);
        mixer.setMuted(ChannelType.Music, true);
        const silent = follow();
        expect(silent.first).toBeGreaterThan(0.3);
        expect(silent.last).toBeCloseTo(0, 2);
    });
});
