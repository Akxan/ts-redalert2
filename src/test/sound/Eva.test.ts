import { describe, expect, test } from 'bun:test';
import { Eva } from '@/engine/sound/Eva';
import { EvaPriority } from '@/engine/sound/EvaSpecs';
import { EventDispatcher } from '@/util/event';
import { FakeAudioSystem } from './fixture';

const SPECS: Record<string, { sound: string; priority: EvaPriority; queue: boolean }> = {
    unitReady: { sound: 'unitReady', priority: EvaPriority.Low, queue: false },
    newOptions: { sound: 'newOptions', priority: EvaPriority.Low, queue: true },
    baseAttacked: { sound: 'baseAttacked', priority: EvaPriority.Normal, queue: false },
    unitLost: { sound: 'unitLost', priority: EvaPriority.Important, queue: false },
    withoutFile: { sound: 'missing', priority: EvaPriority.Critical, queue: false },
    victory: { sound: 'victory', priority: EvaPriority.Normal, queue: false },
};

function createEva() {
    const audioSystem = new FakeAudioSystem();
    const onFrame = new EventDispatcher<unknown, number>();
    const eva = new Eva({ getSpec: (name) => SPECS[name] }, {
        audioSystem: audioSystem as any,
        getWavFile: (name) => (name === 'missing' ? undefined : name),
    }, { onFrame: onFrame.asEvent() as any });
    eva.init();
    return {
        eva, audioSystem,
        frame: (time: number) => onFrame.dispatch(undefined, time),
        getSpoken: () => audioSystem.handles.flatMap((handle) => handle.files),
    };
}

describe('announcer', () => {
    test('says one message after the other, the most important one first', () => {
        const { eva, audioSystem, frame, getSpoken } = createEva();
        ['unitReady', 'baseAttacked', 'unitLost', 'newOptions'].forEach((name) => eva.play(name));
        frame(0);
        frame(500);
        expect(getSpoken()).toEqual(['unitLost']);
        for (const time of [1000, 1500, 1900]) {
            audioSystem.finish();
            frame(time);
        }
        expect(getSpoken()).toEqual(['unitLost', 'baseAttacked', 'unitReady', 'newOptions']);
    });

    test('does not repeat a message while it waits or is being said', () => {
        const { eva, audioSystem, frame, getSpoken } = createEva();
        eva.play('unitReady');
        eva.play('unitReady');
        frame(0);
        eva.play('unitReady');
        audioSystem.finish();
        frame(1000);
        expect(getSpoken()).toEqual(['unitReady']);
    });

    test('repeats important messages after five seconds, low ones whenever they are true', () => {
        const { eva, audioSystem, frame, getSpoken } = createEva();
        for (const time of [0, 3000, 6000]) {
            frame(time);
            eva.play('unitLost');
            eva.play('unitReady');
            frame(time + 1);
            audioSystem.finish();
            frame(time + 1000);
            audioSystem.finish();
        }
        expect(getSpoken().filter((name) => name === 'unitLost')).toHaveLength(2);
        expect(getSpoken().filter((name) => name === 'unitReady')).toHaveLength(3);
    });

    test('gives up messages that waited too long, those that queue up later', () => {
        const { eva, audioSystem, frame, getSpoken } = createEva();
        frame(0);
        eva.play('unitLost');
        frame(1);
        eva.play('unitReady');
        eva.play('newOptions');
        frame(2);
        audioSystem.finish();
        frame(4000);
        expect(getSpoken()).toEqual(['unitLost', 'newOptions']);
    });

    test('forgets what happened while the tab was hidden', () => {
        const { eva, frame, getSpoken } = createEva();
        frame(0);
        eva.play('newOptions');
        frame(60000);
        expect(getSpoken()).toEqual([]);
    });

    test('goes on with the next message if a file is missing', () => {
        const { eva, frame, getSpoken } = createEva();
        eva.play('withoutFile');
        eva.play('unitReady');
        frame(0);
        expect(getSpoken()).toEqual(['unitReady']);
    });

    test('speaks the last words at once, no frame follows the end of a match', () => {
        const { eva, audioSystem, frame, getSpoken } = createEva();
        eva.play('unitLost');
        frame(0);
        eva.play('baseAttacked');
        eva.playFinal('victory');
        expect(getSpoken()).toEqual(['unitLost', 'victory']);
        expect(audioSystem.handles.map((handle) => handle.isPlaying())).toEqual([false, true]);
    });
});
