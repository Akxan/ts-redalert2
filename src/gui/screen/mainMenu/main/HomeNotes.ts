import type { Strings } from '@/data/Strings';
import type { MapManifest } from '@/engine/MapManifest';
import { ChannelType } from '@/engine/sound/ChannelType';
import type { MapLabel } from '@/gui/shell/world';
import { StorageKey, type LocalPrefs } from '@/LocalPrefs';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
interface HomeNotesSources {
    strings: Strings;
    prefs: Pick<LocalPrefs, 'getItem' | 'getBool'>;
    maps(): readonly MapManifest[];
    replays?: { loadList(): Promise<readonly { name: string; timestamp: number }[]> };
    effects?: { readonly value: EffectsQuality };
    mixer?: { getVolume(channel: ChannelType): number };
}
const QUALITY_NAMES: Record<EffectsQuality, string> = {
    [EffectsQuality.Auto]: 'TS:GfxEffectsAuto',
    [EffectsQuality.Minimal]: 'TS:GfxEffectsMinimal',
    [EffectsQuality.Low]: 'TS:GfxQualityLow',
    [EffectsQuality.Medium]: 'TS:GfxQualityMed',
    [EffectsQuality.High]: 'TS:GfxQualityHigh',
    [EffectsQuality.Ultra]: 'TS:GfxEffectsUltra',
};
/** What stands beside the places of the main menu on the map: how things are there now. */
export class HomeNotes {
    private lastReplay?: { name: string; timestamp: number };
    constructor(private readonly sources: HomeNotesSources) { }
    /** What has to be fetched first. */
    async load(): Promise<void> {
        const list = await this.sources.replays?.loadList() ?? [];
        this.lastReplay = [...list].sort((a, b) => b.timestamp - a.timestamp)[0];
    }
    skirmish(): MapLabel {
        const { strings, prefs, maps } = this.sources, all = maps(), fileName = prefs.getItem(StorageKey.LastMap), map = all.find((entry) => entry.fileName === fileName);
        if (!map) {
            return { title: strings.get('TS:HomeMaps', all.length) };
        }
        const mode = map.gameModes.find(({ id }) => String(id) === prefs.getItem(StorageKey.LastMode)) ?? map.gameModes[0];
        return { title: map.getFullMapTitle(strings), text: strings.get('TS:HomeLastMap', mode ? strings.get(mode.label) : '', map.maxSlots) };
    }
    lan(): MapLabel {
        const { strings, prefs } = this.sources, name = prefs.getItem(StorageKey.LanPlayerName)?.trim();
        return { title: strings.get('TS:HomeLanReady'), text: name && strings.get('TS:HomeYourName', name) };
    }
    replays(): MapLabel {
        const { strings } = this.sources, { lastReplay } = this;
        return lastReplay
            ? { title: lastReplay.name, text: strings.get('TS:HomeLastReplay', new Date(lastReplay.timestamp).toLocaleDateString()) }
            : { title: strings.get('TS:HomeNoReplay') };
    }
    options(): MapLabel {
        const { strings, prefs, effects, mixer } = this.sources, texts = [];
        if (mixer) {
            texts.push(strings.get('TS:HomeVolume', Math.round(mixer.getVolume(ChannelType.Master) * 10)));
        }
        if (prefs.getBool(StorageKey.StartFullScreen, true)) {
            texts.push(strings.get('TS:ShellStartFull'));
        }
        return { title: `${strings.get('TS:GfxEffects')} ${strings.get(QUALITY_NAMES[effects?.value ?? EffectsQuality.Auto])}`, text: texts.join(' · ') };
    }
}
