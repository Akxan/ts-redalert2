import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test';
import { AudioSystem } from '@/engine/sound/AudioSystem';
import { ChannelType } from '@/engine/sound/ChannelType';
import { Mixer } from '@/engine/sound/Mixer';
import { GameAnimationLoop } from '@/engine/GameAnimationLoop';

class FakeNode {
    gain = {
        value: 1,
        setTargetAtTime(value: number) {
            this.value = value;
        },
    };
    pan = { value: 0 };
    playbackRate = { value: 1 };
    connect(node: FakeNode): FakeNode {
        return node;
    }
    addEventListener(): void { }
    start(): void { }
    stop(): void { }
}
const createNode = () => new FakeNode();
class FakeAudioContext extends EventTarget {
    state = 'running';
    currentTime = 0;
    destination = new FakeNode();
    createGain = createNode;
    createStereoPanner = createNode;
    createDynamicsCompressor = createNode;
    createBufferSource = createNode;
    async decodeAudioData(data: ArrayBuffer) {
        if (!data.byteLength) {
            throw new Error('broken file');
        }
        return { duration: 1 };
    }
    async resume(): Promise<void> {
        this.state = 'running';
    }
    addEventListener(): void { }
    removeEventListener(): void { }
}
const GOOD_FILE = { getData: () => new Uint8Array(8).buffer } as any;
const BROKEN_FILE = { getData: () => new ArrayBuffer(0) } as any;
const UNREADABLE_FILE = {
    getData: () => {
        throw new Error('unreadable file');
    },
} as any;
const settle = () => new Promise((resolve) => setTimeout(resolve, 1));

function createAudioSystem(mixer = new Mixer()) {
    const audioSystem = new AudioSystem(mixer as any);
    audioSystem.initialize();
    return { audioSystem, context: (audioSystem as any).audioContext as FakeAudioContext };
}

describe('audio system', () => {
    const { AudioContext, document, window } = globalThis as any;
    const errors = spyOn(console, 'error').mockImplementation(() => { });
    beforeAll(() => {
        Object.assign(globalThis, { AudioContext: FakeAudioContext, window: new EventTarget() });
    });
    afterAll(() => {
        Object.assign(globalThis, { AudioContext, document, window });
        errors.mockRestore();
    });

    test('a channel that is muted from the start stays silent until it is not', () => {
        const mixer = new Mixer();
        mixer.setMuted(ChannelType.Master, true);
        const { audioSystem } = createAudioSystem(mixer);
        const master = (audioSystem as any).getChannel(ChannelType.Master);
        expect(master.gain.value).toBe(0);
        mixer.setMuted(ChannelType.Master, false);
        expect(master.gain.value).toBe(1);
    });

    test('silence for a while leaves the switch of the player alone', () => {
        const mixer = new Mixer();
        const { audioSystem } = createAudioSystem(mixer);
        const { gain } = (audioSystem as any).getChannel(ChannelType.Master);
        audioSystem.setMuted(true, 'hidden');
        audioSystem.setMuted(true, 'catchUp');
        audioSystem.setMuted(false, 'hidden');
        expect([gain.value, mixer.isMuted(ChannelType.Master)]).toEqual([0, false]);
        audioSystem.setMuted(false, 'catchUp');
        expect(gain.value).toBe(1);
        mixer.setMuted(ChannelType.Master, true);
        audioSystem.setMuted(true, 'hidden');
        audioSystem.setMuted(false, 'hidden');
        expect([gain.value, mixer.isMuted(ChannelType.Master)]).toEqual([0, true]);
    });

    test('without a device for sound everything goes on in silence', () => {
        const warnings = spyOn(console, 'warn').mockImplementation(() => { });
        (globalThis as any).AudioContext = class {
            constructor() {
                throw new Error('No device');
            }
        };
        const audioSystem = new AudioSystem(new Mixer() as any);
        audioSystem.initialize();
        (globalThis as any).AudioContext = FakeAudioContext;
        const handles = [
            audioSystem.playWavFile(GOOD_FILE, ChannelType.Effect),
            audioSystem.playWavLoop([GOOD_FILE], ChannelType.Effect),
            audioSystem.playWavSequence([GOOD_FILE], ChannelType.Effect),
        ];
        handles.forEach((handle) => (handle.setVolume(0.5), handle.setPan(1), handle.stop()));
        audioSystem.setMuted(true, 'hidden');
        audioSystem.dispose();
        expect(handles.map((handle) => handle.isPlaying())).toEqual([false, false, false]);
        expect(warnings).toHaveBeenCalledTimes(1);
        warnings.mockRestore();
    });

    test.each([['broken', BROKEN_FILE], ['unreadable', UNREADABLE_FILE]])('a %s file does not count as playing', async (_kind, file) => {
        const { audioSystem } = createAudioSystem();
        const handles = [
            audioSystem.playWavFile(file, ChannelType.Effect),
            audioSystem.playWavLoop([GOOD_FILE, file], ChannelType.Effect),
            audioSystem.playWavSequence([GOOD_FILE, file], ChannelType.Effect),
        ];
        await settle();
        expect(handles.map((handle) => handle.isPlaying())).toEqual([false, false, false]);
    });

    test('good files play on, and their handles know loops', async () => {
        const { audioSystem } = createAudioSystem();
        const once = audioSystem.playWavFile(GOOD_FILE, ChannelType.Effect);
        const loop = audioSystem.playWavFile(GOOD_FILE, ChannelType.Effect, 1, 0, 0, 1, true);
        await settle();
        expect([once.isPlaying(), once.isLoop, loop.isPlaying(), loop.isLoop]).toEqual([true, false, true, true]);
    });

    test('the next sound wakes audio that the browser has stopped', async () => {
        const { audioSystem, context } = createAudioSystem();
        context.state = 'suspended';
        audioSystem.playWavFile(GOOD_FILE, ChannelType.Effect);
        await settle();
        expect(audioSystem.isSuspended()).toBe(false);
    });

    test('a match that ends in a hidden tab does not leave the game muted', () => {
        (globalThis as any).document = { hidden: true, addEventListener: () => { }, removeEventListener: () => { } };
        const mutes: boolean[] = [];
        const loop = new GameAnimationLoop(undefined as any, {} as any, { audioSystem: { setMuted: (muted: boolean) => mutes.push(muted) } } as any, {
            getTurnMillis: () => 1000, doGameTurn: () => true, setErrorState: () => { },
        });
        loop.start();
        loop.stop();
        expect(mutes).toEqual([true, false]);
    });

    test('no piece of music stays in the memory after the next one has begun', async () => {
        const element = { src: '', play: async () => { }, pause: () => { }, addEventListener: () => { }, removeEventListener: () => { } };
        (globalThis as any).document = { createElement: () => element };
        const { audioSystem, context } = createAudioSystem();
        (context as any).createMediaElementSource = (mediaElement: any) => Object.assign(new FakeNode(), { mediaElement });
        const kept = new Set<string>();
        const create = spyOn(URL, 'createObjectURL').mockImplementation((file: any) => {
            kept.add(`blob:${file}`);
            return `blob:${file}`;
        });
        const revoke = spyOn(URL, 'revokeObjectURL').mockImplementation((url: string) => void kept.delete(url));
        for (const name of ['first', 'second', 'third']) {
            await audioSystem.playMusicFile({ asFile: () => name } as any, false);
            expect([element.src, [...kept]]).toEqual([`blob:${name}`, [`blob:${name}`]]);
        }
        audioSystem.stopMusic();
        expect(kept.size).toBe(0);
        create.mockRestore();
        revoke.mockRestore();
    });
});
