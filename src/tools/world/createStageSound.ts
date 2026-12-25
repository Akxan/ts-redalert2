import { Engine } from '@/engine/Engine';
import { AudioSystem } from '@/engine/sound/AudioSystem';
import { ChannelType } from '@/engine/sound/ChannelType';
import { Mixer } from '@/engine/sound/Mixer';
import { OriginalSounds } from '@/engine/sound/OriginalSounds';
import { Sound } from '@/engine/sound/Sound';
import { SoundSpecs } from '@/engine/sound/SoundSpecs';
import { LocalPrefs, StorageKey } from '@/LocalPrefs';
import { TestToolSupport, type TestToolRuntimeContext } from '@/tools/TestToolSupport';
/** As loud as a match is before the player has moved a slider. */
const VOLUMES: readonly (readonly [ChannelType, number])[] = [
    [ChannelType.Master, 0.7], [ChannelType.CreditTicks, 0.2], [ChannelType.Music, 0.45], [ChannelType.Ambient, 0.45], [ChannelType.Effect, 0.5], [ChannelType.Voice, 0.8], [ChannelType.Ui, 0.5],
];
/** The sound of a match, as loud as the player likes it. It lasts as long as the page. */
export function createStageSound({ cdnResourceLoader }: TestToolRuntimeContext): Sound {
    const mixer = new Mixer(), volumes = new LocalPrefs(localStorage).getItem(StorageKey.Mixer), specs = new SoundSpecs(Engine.getIni('sound.ini')), files = Engine.getSounds();
    if (volumes) {
        mixer.unserialize(volumes);
    }
    else {
        VOLUMES.forEach(([channel, volume]) => mixer.setVolume(channel, volume));
    }
    const sound = new Sound(new AudioSystem(mixer as any), files, specs, { ini: { getString: (key) => Engine.getIni('rules.ini').getSection('AudioVisual')?.getString(key) } }, document);
    if (!cdnResourceLoader) {
        sound.originals = new OriginalSounds(files, specs);
    }
    sound.initialize();
    // The page does not wait for the recordings.
    TestToolSupport.ensureAudio(cdnResourceLoader).catch((error) => console.warn('The page has no recordings', error));
    return sound;
}
