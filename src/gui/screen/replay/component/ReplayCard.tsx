import React, { useRef } from 'react';
import { formatPlace } from '@/gui/shell/formatPlace';
import { Button, ColourChip, MapPhoto, NationFlag, Plate, type StartFlag } from '@/gui/shell/parts';
import { placeOf, type ListedMap, type WorldMap } from '@/gui/shell/world';
import { useWorld } from '@/gui/screen/mainMenu/lobby/component/Battlefield';
import type { MapPicture } from '@/gui/screen/mainMenu/mapSel/mapPhotos';
import type { ReplayMeta } from '@/gui/replay/ReplayMeta';
import { formatBrief } from '@/language/formats';
import { getMapTitle } from '@/gui/mapTitle';
import { formatTimeDuration } from '@/util/format';
import type { ReplayDetails, ReplayPlayer } from '../readReplay';
import type { Words } from './ReplayList';
import './replays.css';
export interface ReplayCardProps {
    strings: Words;
    replay: ReplayMeta;
    /** `null`: it cannot be read. */
    details?: ReplayDetails | null;
    map: ListedMap;
    photo?: MapPicture | null;
    players: readonly ReplayPlayer[];
    /** Who began at which place. */
    starts: readonly (ReplayPlayer | undefined)[];
    /** Name of the kind of match. */
    mode?: string;
    /** Made by another version of the game. */
    isForeign: boolean;
    world: WorldMap;
    onKeep(): void;
    onExport(): void;
    onDelete(): void;
}
/** What is known about the chosen recording: the battlefield with everybody's flag, when, how long, who, and what can be done with it. */
export const ReplayCard: React.FC<ReplayCardProps> = ({ strings, replay, details, map, photo, players, starts, mode, isForeign, world, onKeep, onExport, onDelete }) => {
    const box = useRef<HTMLDivElement>(null), place = placeOf(map), get = (key: string): string => strings.get(key), title = details?.opts ? getMapTitle(details.opts, strings) : replay.name;
    useWorld(world, box, place);
    const flags = photo?.starts.map(({ x, y }, i): StartFlag => ({ x, y, colour: starts[i]?.colour, hint: starts[i]?.name }));
    const facts: [label: string, value: React.ReactNode, isWrong?: boolean][] = details ? [
        ['GUI:ReplayTime', details.playedAt && formatBrief(details.playedAt)], ['GUI:Duration', details.seconds !== undefined && formatTimeDuration(details.seconds, true)],
        ['GUI:GameVersion', details.engineVersion, isForeign], ['GUI:GameID', details.gameId !== '0' && details.gameId],
    ] : [];
    return (<>
      <div ref={box} className="lobby-field"><MapPhoto label={title} picture={photo?.picture} starts={flags} corner={details === null ? get('TS:ReplayUnreadable') : photo === null ? get('TS:ReplayNoMap') : details && !photo ? get('GUI:LoadingEx') : undefined}/></div>
      <Plate className="replay-card">
        <div className="replay-name"><b>{title}</b><span>{mode && `${mode} · `}{formatPlace(place)}</span></div>
        <dl>{facts.map(([label, value, isWrong]) => !!value && <div key={label}><dt>{get(label)}</dt><dd className={isWrong ? 'wrong' : undefined}>{value}</dd></div>)}</dl>
        <ul className={players.length > 4 ? 'many' : undefined} aria-label={get('GUI:Players')}>
          {players.map(({ name, colour, nation, nationName }, i) => <li key={i} data-r-title={name} data-r-tooltip={nationName && get(nationName)}><NationFlag nation={nation} size={players.length > 4 ? 1.7 : 2.2}/><ColourChip colour={colour}/><span>{name}</span></li>)}
        </ul>
        <div className="replay-acts">
          <Button icon={replay.keep ? 'edit' : 'star'} label={get(replay.keep ? 'GUI:RenameReplay' : 'GUI:KeepReplay')} hint={replay.keep ? undefined : get('STT:KeepReplay')} onClick={onKeep}/>
          <Button icon="save" label={get('GUI:ExportReplay')} hint={get('STT:ExportReplay')} onClick={onExport}/>
          <Button icon="trash" label={get('GUI:DeleteReplay')} onClick={onDelete}/>
        </div>
      </Plate>
    </>);
};
