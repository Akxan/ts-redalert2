import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { ChannelType } from '@/engine/sound/ChannelType';
import { Button, Lamp, List, ListRow, Plate, Setting, Slider } from '@/gui/shell/parts';
import { formatValue } from '@/language/formats';
import { StorageKey } from '@/LocalPrefs';
import { pad } from '@/util/string';
import type { OptionsNeeds } from '../OptionsNeeds';
const CHANNELS: readonly (readonly [channel: ChannelType, label: string])[] = [
    [ChannelType.Master, 'GUI:MasterVolume'], [ChannelType.Music, 'GUI:MusicVolume'], [ChannelType.Effect, 'GUI:SFXVolume'], [ChannelType.Voice, 'GUI:VoiceVolume'],
    [ChannelType.Ambient, 'GUI:AmbientVolume'], [ChannelType.Ui, 'GUI:UIVolume'], [ChannelType.CreditTicks, 'GUI:CreditsVolume'],
];
/** `3:13` */
export const writeLength = (seconds: number): string => `${Math.floor(Math.round(seconds) / 60)}:${pad(Math.round(seconds) % 60, '00')}`;
/** How loud everything is, and all of the music to choose from. */
export const SoundSheet: React.FC<OptionsNeeds> = ({ strings, mixer, music, prefs }) => (<Plate className={music ? 'options-sheet' : 'options-sheet fit one'}>
    <div>
      <h2 className="th-heading">{strings.get('TS:VolumeOpts')}</h2>
      {CHANNELS.map(([channel, label]) => <Volume key={channel} label={strings.get(label)} mixer={mixer} channel={channel}/>)}
    </div>
    {music && <Jukebox strings={strings} music={music} onChange={() => prefs.setItem(StorageKey.MusicOpts, music.serializeOptions())}/>}
  </Plate>);
const Volume: React.FC<Pick<OptionsNeeds, 'mixer'> & { label: string; channel: ChannelType }> = ({ label, mixer, channel }) => {
    const volume = useSyncExternalStore(useCallback((listener) => {
        mixer.onVolumeChange.subscribe(listener);
        return () => mixer.onVolumeChange.unsubscribe(listener);
    }, [mixer]), () => mixer.getVolume(channel));
    return (<Setting label={label}>
      <Slider inline label={label} min={0} max={10} step={0.5} ticks={10} write={formatValue} value={Number((volume * 10).toFixed(1))} onChange={(value) => mixer.setVolume(channel, value / 10)}/>
    </Setting>);
};
interface JukeboxProps extends Pick<OptionsNeeds, 'strings'> {
    music: NonNullable<OptionsNeeds['music']>;
    onChange(): void;
}
const Jukebox: React.FC<JukeboxProps> = ({ strings, music, onChange }) => {
    const [chosen, setChosen] = useState(() => music.getCurrentPlaylistItem()?.name), [isShuffled, setShuffled] = useState(() => music.getShuffleMode()), [isRepeating, setRepeating] = useState(() => music.getRepeatMode());
    const [, setListed] = useState(false), items = music.getPlaylist(), item = items.find(({ name }) => name === chosen), get = (key: string): string => strings.get(key);
    useEffect(() => void music.untilListed().then(() => setListed(true)), [music]);
    const play = (wanted = item): void => {
        if (wanted) {
            void music.selectPlaylistItem(wanted);
            onChange();
        }
    };
    return (<div>
      <h2 className="th-heading">{get('TS:JukeboxOpts')}</h2>
      <List label={get('TS:JukeboxOpts')} empty={get('TS:JukeboxEmpty')}>
        {items.map((one, i) => (<ListRow key={one.name} small chosen={one.name === chosen} title={<><i>{pad(i + 1, '00')}</i>{one.label ?? strings.get(one.name)}</>} value={one.seconds ? writeLength(one.seconds) : undefined} onChoose={() => setChosen(one.name)} onUse={() => play(one)}/>))}
      </List>
      <div className="options-pair">
        <Button icon="play" label={get('GUI:Play')} disabled={!item} why={get('TS:JukeboxChoose')} onClick={() => play()}/>
        <Button icon="stop" label={get('GUI:Stop')} onClick={() => music.stopPlaying()}/>
      </div>
      <div className="options-pair lamps">
        <Lamp label={get('GUI:Shuffle')} on={isShuffled} onChange={(on) => {
            music.setShuffleMode(on);
            setShuffled(on);
            onChange();
        }}/>
        <Lamp label={get('GUI:Repeat')} on={isRepeating} onChange={(on) => {
            music.setRepeatMode(on);
            setRepeating(on);
            onChange();
        }}/>
      </div>
    </div>);
};
