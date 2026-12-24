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
        audioSystem.setMuted(false);
        expect(master.gain.value).toBe(1);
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
});
