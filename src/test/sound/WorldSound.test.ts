import { describe, expect, test } from 'bun:test';
import { ChannelType } from '@/engine/sound/ChannelType';
import { SoundControl } from '@/engine/sound/SoundSpecs';
import { WorldSound } from '@/engine/sound/WorldSound';

const channels: ChannelType[] = [];

function createWorldSound(volume: number) {
    const handle = { isPlaying: () => true, stop() {}, setVolume() {}, setPan() {} };
    const sound = {
        getSoundSpec: (name: string) => ({ name, volume, minVolume: 0, type: [], control: new Set([SoundControl.Loop]), limit: 0, range: 10 }),
        playWithOptions: (_: unknown, channel: ChannelType) => {
            channels.push(channel);
            return handle;
        },
    };
    const unused = {} as any;
    return new WorldSound(sound, unused, unused, unused, unused, unused, unused, unused);
}
const place = { x: 0, y: 0, z: 0 };

describe('ambient recordings of the map', () => {
    test('are noticed while one of them can be heard', () => {
        const worldSound = createWorldSound(35);
        expect(worldSound.hasAmbience).toBe(false);
        worldSound.playEffect('ConscriptAttack', place, {});
        expect(worldSound.hasAmbience).toBe(false);
        worldSound.playEffect('_Amb_River', place, {});
        expect(worldSound.hasAmbience).toBe(true);
        expect(channels).toEqual([ChannelType.Effect, ChannelType.Ambient]);
    });

    test('do not count when they belong to a building, like the waves of a shipyard', () => {
        const worldSound = createWorldSound(35);
        worldSound.playEffect('_Amb_WavesLake', { position: { worldPosition: place } } as any, {});
        expect(worldSound.hasAmbience).toBe(false);
    });

    test('do not count while they are out of earshot', () => {
        const worldSound = createWorldSound(0);
        worldSound.playEffect('_Amb_River', place, {});
        expect(worldSound.hasAmbience).toBe(false);
    });
});
