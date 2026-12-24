import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon, List, ListRow, MapPhoto, Plate } from '@/gui/shell/parts';
import type { ReplayMeta } from '@/gui/replay/ReplayMeta';
import { MapThumb } from '@/gui/screen/mainMenu/mapSel/component/MapThumb';
import type { MapThumbs } from '@/gui/screen/mainMenu/mapSel/MapThumbs';
import { formatMoment } from '@/language/formats';
import { getMapTitle } from '@/gui/mapTitle';
import { formatTimeDuration } from '@/util/format';
import type { ReplayDetails } from '../readReplay';
import './replays.css';
export interface Words {
    get(key: string, ...args: unknown[]): string;
}
export interface ReplayListProps {
    strings: Words;
    /** `undefined` while the list is fetched. */
    replays?: readonly ReplayMeta[];
    chosen?: string;
    detailsOf(replay: ReplayMeta): ReplayDetails | null | undefined;
    thumbs: MapThumbs;
    onChoose(replay: ReplayMeta): void;
    /** Double click or Enter. */
    onPlay(replay: ReplayMeta): void;
}
/** All recordings, the newest first: map, players, length and day, and a star at those that are kept for good. */
export const ReplayList: React.FC<ReplayListProps> = ({ strings, replays, chosen, detailsOf, thumbs, onChoose, onPlay }) => {
    const box = useRef<HTMLDivElement>(null), kept = replays?.filter(({ keep }) => keep).length ?? 0;
    // The page gives it the focus when it opens.
    useLayoutEffect(() => box.current?.querySelector('[role=option][aria-selected=true]')?.setAttribute('data-autofocus', ''), [!replays]);
    return (<Plate className="shell-fill replays">
      <div ref={box} className="replays-list">
        <List label={strings.get('TS:HomeReplays')} empty={strings.get(replays ? 'TS:NoReplays' : 'GUI:LoadingEx')} foot={!!replays?.length && <><span>{strings.get('TS:ReplayCount', replays.length)}</span><span>{strings.get('TS:ReplayCounts', kept, replays.length - kept)}</span></>}>
          {replays?.map((replay) => {
            const { id, name, keep, timestamp } = replay, details = detailsOf(replay), opts = details?.opts, seconds = details?.seconds;
            const players = opts && [...opts.humanPlayers, ...opts.aiPlayers].filter(Boolean).length;
            return (<ListRow key={id} chosen={id === chosen} title={<>{keep && <Icon name="star"/>}{name}</>} hint={strings.get(keep ? 'TS:ReplayKept' : 'TS:ReplayTemp')}
                    picture={opts ? <MapThumb fileName={opts.mapName} label={getMapTitle(opts, strings)} thumbs={thumbs}/> : <MapPhoto small label={name}/>}
                    detail={details === null ? strings.get('TS:ReplayUnreadable') : [seconds !== undefined && formatTimeDuration(seconds, true), players && strings.get('TS:LanPlayers', players)].filter(Boolean).join(' · ')}
                    value={<time dateTime={new Date(timestamp).toISOString()}>{formatMoment(timestamp)}</time>}
                    onChoose={() => onChoose(replay)} onUse={() => onPlay(replay)}/>);
        })}
        </List>
        <StorageWarning strings={strings}/>
      </div>
    </Plate>);
};
/** Below that the next recording may not fit any more. */
const LEAST_BYTES = 1024 * 1024;
const megabytes = (bytes: number): number => Math.ceil(bytes / 1024 / 1024);
const StorageWarning: React.FC<{ strings: Words }> = ({ strings }) => {
    const [{ quota, usage }, setEstimate] = useState<StorageEstimate>({});
    useEffect(() => void navigator.storage?.estimate?.().then(setEstimate, (error) => console.warn('Nobody knows how full the storage is', error)), []);
    return quota && usage && quota - usage < LEAST_BYTES ? <p className="replays-warning">{strings.get('TS:storage_quota_warning', megabytes(usage), megabytes(quota))}</p> : null;
};
