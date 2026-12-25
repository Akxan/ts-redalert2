import type { Strings } from '@/data/Strings';
import type { MapManifest } from '@/engine/MapManifest';
import { ChannelType } from '@/engine/sound/ChannelType';
import { GameModeType } from '@/game/ini/GameModeType';
import { placeOf, type MapLabel, type Place } from '@/gui/shell/world';
import { formatDate } from '@/language/formats';
import { StorageKey, type LocalPrefs } from '@/LocalPrefs';
import { describeWaves, HORDE_LEVELS } from '@/gui/hordeChoices';
import { PreferredHostOpts } from '../lobby/PreferredHostOpts';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
interface HomeNotesSources {
    strings: Strings;
    prefs: Pick<LocalPrefs, 'getItem' | 'getBool'>;
    maps(): readonly MapManifest[];
    replays?: { loadList(): Promise<readonly { name: string; timestamp: number }[]> };
    effects?: { readonly value: EffectsQuality };
    mixer?: { getVolume(channel: ChannelType): number };
    /** The mod this game runs with. */
    activeMod?(): string | undefined;
}
const QUALITY_NAMES: Record<EffectsQuality, string> = {
    [EffectsQuality.Auto]: 'TS:GfxEffectsAuto',
    [EffectsQuality.Minimal]: 'TS:GfxEffectsMinimal',
    [EffectsQuality.Low]: 'TS:GfxQualityLow',
    [EffectsQuality.Medium]: 'TS:GfxQualityMed',
    [EffectsQuality.High]: 'TS:GfxQualityHigh',
    [EffectsQuality.Ultra]: 'TS:GfxEffectsUltra',
};
/** Where the first match waits as long as there has been none: in Lapland, north of the polar circle. */
const FIRST_FIELD: Place = { lon: 26.6, lat: 66.6 };
/** What stands beside the places of the main menu on the map: how things are there now. */
export class HomeNotes {
    private lastReplay?: { name: string; timestamp: number };
    constructor(private readonly sources: HomeNotesSources) { }
    /** What has to be fetched first. */
    async load(): Promise<void> {
        const list = await this.sources.replays?.loadList() ?? [];
        this.lastReplay = [...list].sort((a, b) => b.timestamp - a.timestamp)[0];
    }
    /** Where the last match was. */
    battlefield(): Place {
        const map = this.lastMap;
        return map ? placeOf(map) : FIRST_FIELD;
    }
    skirmish(): MapLabel {
        const { strings, prefs, maps } = this.sources, map = this.lastMap;
        if (!map) {
            // Those that are made only for playing together against the computer cannot be chosen.
            return { title: strings.get('TS:HomeMaps', maps().filter(({ gameModes }) => gameModes.some(({ type }) => type !== GameModeType.Cooperative)).length) };
        }
        const mode = map.gameModes.find(({ id }) => String(id) === prefs.getItem(StorageKey.LastMode)) ?? map.gameModes[0];
        return { title: map.getFullMapTitle(strings), text: strings.get('TS:HomeLastMap', mode ? strings.get(mode.label) : '', map.maxSlots) };
    }
    private get lastMap(): MapManifest | undefined {
        const { prefs, maps } = this.sources, fileName = prefs.getItem(StorageKey.LastMap);
        return maps().find((entry) => entry.fileName === fileName);
    }
    /** How the last match against the dead was set up. */
    zombies(): MapLabel {
        const { strings, prefs } = this.sources, { zombies: { level, waves } } = new PreferredHostOpts().unserialize(prefs.getItem(StorageKey.PreferredGameOpts) ?? '');
        return { title: strings.get(HORDE_LEVELS[level]), text: describeWaves(strings, waves) };
    }
    lan(): MapLabel {
        const { strings, prefs } = this.sources, name = prefs.getItem(StorageKey.LanPlayerName)?.trim();
        return { title: strings.get('TS:HomeLanReady'), text: name && strings.get('TS:HomeYourName', name) };
    }
    replays(): MapLabel {
        const { strings } = this.sources, { lastReplay } = this;
        return lastReplay
            ? { title: lastReplay.name, text: strings.get('TS:HomeLastReplay', formatDate(lastReplay.timestamp)) }
            : { title: strings.get('TS:HomeNoReplay') };
    }
    mod(): string {
        const { strings, activeMod } = this.sources, name = activeMod?.();
        return name ? strings.get('TS:HomeModLoaded', name) : strings.get('TS:HomeNoMod');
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
