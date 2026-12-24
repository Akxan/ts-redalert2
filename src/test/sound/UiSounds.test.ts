import { describe, expect, spyOn, test } from 'bun:test';
import { ChannelType } from '@/engine/sound/ChannelType';
import type { OriginalSounds } from '@/engine/sound/OriginalSounds';
import { Sound } from '@/engine/sound/Sound';
import { SoundKey } from '@/engine/sound/SoundKey';
import { UiSounds } from '@/engine/sound/UiSounds';
import { UI_SOUNDS } from '@/engine/sound/uiRecordings';
import { SoundBank } from '@/engine/vfx/sound/SoundBank';
import { FakeContext } from '../vfx/fakeAudio';

const flush = () => new Promise((resolve) => setTimeout(resolve, 1));

async function createUiSounds() {
    const context = new FakeContext();
    const channel = context.createGain();
    const bank = new SoundBank(async (file) => new TextEncoder().encode(file).buffer as ArrayBuffer);
    const uiSounds = new UiSounds(() => channel as unknown as AudioNode, bank);
    uiSounds.prepare();
    await flush();
    const heard = () => context.sources.map(({ offset }) => Object.entries(UI_SOUNDS).find(([, takes]) => takes.some(([, start]) => start === offset))![0]);
    return { context, uiSounds, heard };
}
/** @param originals Names of the original sounds the player has */
function createSound(rules: Record<string, string>, originals?: string[]) {
    const played: string[] = [];
    const specs = new Map(Object.values(rules).map((name) => [name, { name, control: new Set(), sounds: [`${name.toLowerCase()}1`], volume: 80, limit: 0 }]));
    const sound = new Sound({ playWavFile: (file: string) => {
        played.push(file);
        return { isPlaying: () => false, stop: () => { } };
    } } as any, { get: (name: string) => name, has: () => true }, { getSpec: (name: string) => specs.get(name) } as any,
        { ini: { getString: (key: string) => rules[key] } }, {} as Document);
    sound.originals = originals && { has: (name: string) => originals.includes(name) } as OriginalSounds;
    return { sound, played };
}
const RULES = { GUIMainButtonSound: 'MenuClick', GUICheckboxSound: 'MenuTab' };

describe('the sounds of the menus', () => {
    test('are the original ones when the player has them', async () => {
        const { uiSounds, heard } = await createUiSounds();
        const { sound, played } = createSound(RULES, ['MenuClick', 'MenuTab']);
        sound.uiSounds = uiSounds;
        sound.play(SoundKey.GUIMainButtonSound, ChannelType.Ui);
        sound.play(SoundKey.GUICheckboxSound, ChannelType.Ui);
        expect(played).toEqual(['menuclick1.wav', 'menutab1.wav']);
        expect(heard()).toEqual([]);
    });

    test('are ours where one is missing', async () => {
        const { uiSounds, heard } = await createUiSounds();
        const { sound, played } = createSound(RULES, ['MenuClick']);
        const warnings = spyOn(console, 'warn').mockImplementation(() => { });
        sound.uiSounds = uiSounds;
        sound.play(SoundKey.GUIMainButtonSound, ChannelType.Ui);
        sound.play(SoundKey.GUICheckboxSound, ChannelType.Ui);
        sound.play(SoundKey.GUIMoveInSound, ChannelType.Ui);
        warnings.mockRestore();
        expect(played).toEqual(['menuclick1.wav']);
        expect(heard()).toEqual(['switch', 'slideIn']);
    });

    test('are ours too when the files only came with the site, as soon as ours are loaded', async () => {
        const { uiSounds, heard } = await createUiSounds();
        const { sound, played } = createSound(RULES);
        sound.play(SoundKey.GUIMainButtonSound, ChannelType.Ui);
        sound.uiSounds = uiSounds;
        sound.play(SoundKey.GUIMainButtonSound, ChannelType.Ui);
        expect(played).toEqual(['menuclick1.wav']);
        expect(heard()).toEqual(['press']);
    });

    test('do not pile up before the first click', async () => {
        const { context, uiSounds, heard } = await createUiSounds();
        context.state = 'suspended';
        uiSounds.play('press');
        uiSounds.play('hover');
        context.state = 'running';
        expect(heard()).toEqual([]);
    });

    test('do not rattle, and take another recording every time', async () => {
        const { context, uiSounds } = await createUiSounds();
        const offsets: number[] = [];
        for (let i = 0; i < 40; i++) {
            uiSounds.play('hover');
            uiSounds.play('hover');
            context.advance(0.2);
            offsets.push(context.sources[context.sources.length - 1].offset);
        }
        expect(context.sources).toHaveLength(40);
        expect(offsets.some((offset, i) => offset === offsets[i - 1])).toBe(false);
    });
});
