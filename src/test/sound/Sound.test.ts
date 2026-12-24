import { describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { IniSection } from '@/data/IniSection';
import { IsoCoords } from '@/engine/IsoCoords';
import { TransientAnim } from '@/engine/renderable/entity/TransientAnim';
import { WorldScene } from '@/engine/renderable/WorldScene';
import { ChannelType } from '@/engine/sound/ChannelType';
import { SoundControl, SoundPriority, SoundType } from '@/engine/sound/SoundSpecs';
import { BoxedVar } from '@/util/BoxedVar';
import { createPalette, createShp } from '../rendering/worldFixture';
import { createPlayer, createSound, createWorldSound, FakeHandle, getGameData } from './fixture';

const PLACE = { x: 0, y: 0, z: 0 };

function createWorld() {
    const player = createPlayer('me');
    const { sound, audioSystem } = createSound();
    const view = { distance: 0 };
    const { worldSound, onFrame } = createWorldSound(sound, player, view);
    onFrame.dispatch(undefined, 1);
    return { sound, audioSystem, player, view, worldSound, frame: (time: number) => onFrame.dispatch(undefined, time) };
}

describe('sound', () => {
    test('never plays the same recording twice in a row', () => {
        const { sound, audioSystem } = createSound();
        for (let i = 0; i < 200; i++) {
            sound.play('GISelect', ChannelType.Effect);
            audioSystem.finish();
        }
        const files = audioSystem.handles.map((handle) => handle.files[0]);
        expect(new Set(files).size).toBe(6);
        expect(files.filter((file, i) => file === files[i - 1])).toEqual([]);
    });

    test('stays silent if a file is missing and says so once', () => {
        const warn = spyOn(console, 'warn').mockImplementation(() => { });
        const { sound, audioSystem } = createSound(['uselbuil.wav', 'awatloa.wav', 'awatlob.wav', 'awatloc.wav']);
        const handles = ['SellBuilding', 'SellBuilding', 'WaterfallLoop'].map((name) => sound.play(name, ChannelType.Effect));
        const warnings = warn.mock.calls.map(([text]) => text);
        warn.mockRestore();
        expect(handles).toEqual([undefined, undefined, undefined]);
        expect(audioSystem.handles).toEqual([]);
        expect(warnings.filter((text) => text.includes('uselbuil'))).toHaveLength(1);
    });
});

describe('sounds of the world', () => {
    test('bird song keeps the volume with which it began', () => {
        const { worldSound, audioSystem, player, frame } = createWorld();
        worldSound.playEffect('_Amb_BirdsMorning', PLACE, player);
        const [birds] = audioSystem.handles;
        const { volume } = birds;
        expect(volume).toBeGreaterThanOrEqual(0.35 * 0.9);
        expect(volume).toBeLessThanOrEqual(0.35);
        for (let time = 201; time < 5000; time += 200) {
            frame(time);
            expect(birds.volume).toBe(volume);
        }
    });

    test('everybody hears a nuclear missile, but it is loudest where it hits', () => {
        const { worldSound, audioSystem, player, view } = createWorld();
        for (const owner of [player, createPlayer('enemy'), undefined]) {
            const volumes = [0, 50, 5000].map((distance) => {
                view.distance = distance;
                const { volume } = worldSound.playEffect('NukeExplosion', PLACE, owner) as unknown as FakeHandle;
                audioSystem.finish();
                return volume;
            });
            expect(volumes).toEqual([0.8, expect.closeTo(0.629, 3), 0.5]);
        }
    });

    test('of too many the least important ones give way', () => {
        const { worldSound, audioSystem, player } = createWorld();
        const play = (name: string) => worldSound.playEffect(name, PLACE, player);
        const normal = getGameData().soundSpecs.getAll().filter(({ priority, type, control, limit }) => priority === SoundPriority.Normal &&
            type.includes(SoundType.Screen) && !control.has(SoundControl.Loop) && limit === 5).slice(0, 20);
        normal.forEach(({ name }) => Array.from({ length: 5 }, () => play(name)));
        const isPlaying = () => audioSystem.handles.map((handle) => handle.isPlaying());
        expect(isPlaying().filter(Boolean)).toHaveLength(96);
        expect(isPlaying().indexOf(true)).toBe(4);
        expect(play('ConscriptDie')!.isPlaying()).toBe(false);
        expect(play(normal[19].name)).toBeUndefined();
        expect(isPlaying().indexOf(true)).toBe(4);
        expect(play('PowerPlantDie')!.isPlaying()).toBe(true);
        expect(isPlaying().indexOf(true)).toBe(5);
    });

    test('an animation plays its sound once, at the volume of the list', () => {
        IsoCoords.init({ x: 0, y: 0 });
        const palette = createPalette();
        const { worldSound, audioSystem } = createWorld();
        for (const art of [{ report: 'Explosion05' }, { startSound: 'WaterfallLoop' }]) {
            const anim = new TransientAnim('ANIM', {
                ...art, translucent: false, translucency: 0, flat: false, art: new IniSection('ANIM'), getDrawOffset: () => ({ x: 0, y: 0 }),
            }, { x: 0, y: 0 }, { findByObjectArt: () => createShp(4, 4, 4, () => 16, 'anim.shp') }, { getPalette: () => palette },
            WorldScene.createCamera({ width: 800, height: 600 }), new BoxedVar(false), new BoxedVar(1), true, { remove: () => { } }, worldSound);
            anim.setPosition(new THREE.Vector3());
            anim.create3DObject();
            [0, 50, 100].forEach((time) => anim.update(time));
        }
        expect(audioSystem.handles.map(({ volume }) => volume)).toEqual([0.8, 0.15]);
    });
});
