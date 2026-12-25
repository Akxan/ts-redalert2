import { formatRecent } from '@/language/formats';
import React, { useLayoutEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import type { LanRecentPlayRecord } from '@/gui/screen/mainMenu/lan/LanRecentPlay';
import type { MapPhotograph } from '@/gui/screen/mainMenu/room/MapPhotos';
import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
import { Field, List, ListRow, MapPhoto, PixelTitle, Plate, useScale, type Available } from '@/gui/shell/parts';
import type { WorldMap } from '@/gui/shell/world';
import { showRoomCode } from '@/network/lan/roomCode';
import { MAX_NAME_LENGTH } from '@/network/online/gameOptions';
export interface Door extends Available {
    id: string;
    label: string;
    /** One sentence about it: below the first one, for all others in the foot. */
    hint: string;
    onOpen(): void;
}
export interface LanDoorsProps {
    strings: Strings;
    /** The name that holds. */
    name: string;
    /** @returns The name that holds from now on: of an unfit one nothing may be left */
    onRename(name: string): string;
    doors: readonly Door[];
    world: WorldMap;
}
/** Own name, below it the two ways into a room as large entries on the bare map. A golden line leads from them to the mark on the map. */
export const LanDoors: React.FC<LanDoorsProps> = ({ strings, name, onRename, doors, world }) => {
    const [typed, setTyped] = useState(name), [chosen, setChosen] = useState(doors[0].id), words = useRef<HTMLElement>(null), { px } = useScale();
    useLayoutEffect(() => setTyped(name), [name]);
    useLayoutEffect(() => {
        const lead = (): void => {
            // The map belongs to the next page already while this one fades.
            if (words.current!.closest('.leaving')) {
                return;
            }
            const { x, y, width, height } = placeInFrame(words.current!);
            world.lead({ x: x + width + px * 9, y: y + height * 0.52 });
        };
        lead();
        // The large letters get another width when their font is there, and everything another place when the window changes.
        const observer = new ResizeObserver(lead);
        observer.observe(words.current!);
        observer.observe(words.current!.closest('.shell')!);
        return () => observer.disconnect();
    }, [chosen, px, world]);
    const commit = (): void => setTyped(onRename(typed));
    return (<div className="lan-doors">
      <Field caption label={strings.get('TS:LanPlayerName')} hint={strings.get('TS:LanPlayerNameHint')} icon="user" maxLength={MAX_NAME_LENGTH} value={typed} onChange={setTyped} onBlur={commit} onSubmit={commit}/>
      <nav className="shell-menu">
        {doors.map(({ id, label, hint, disabled, why, onOpen }, i) => (
            <button key={id} type="button" className={classNames({ first: !i, chosen: id === chosen })} data-autofocus={!i || undefined} data-part-sound="press" data-r-title={label} data-r-tooltip={(disabled && why) || hint} aria-disabled={disabled || undefined}
              onClick={() => !disabled && onOpen()} onFocus={() => setChosen(id)} onPointerEnter={(event) => event.pointerType === 'mouse' && setChosen(id)}>
              <span ref={id === chosen ? words : undefined}>{i ? label : <PixelTitle text={label} size={4.7}/>}</span>
              {!i && <small>{hint}</small>}
            </button>))}
      </nav>
    </div>);
};
/** Where an element comes to rest in the frame, also while it still slides in. */
function placeInFrame(element: HTMLElement): { x: number; y: number; width: number; height: number } {
    const { offsetWidth: width, offsetHeight: height } = element;
    let x = 0, y = 0;
    for (let at: HTMLElement | null = element; at && !at.classList.contains('shell'); at = at.offsetParent as HTMLElement | null) {
        x += at.offsetLeft;
        y += at.offsetTop;
    }
    return { x, y, width, height };
}
export interface RecentPlaysProps {
    strings: Strings;
    records: readonly LanRecentPlayRecord[];
    /** The match whose battlefield the map shows. */
    chosen?: string;
    photoOf(record: LanRecentPlayRecord): MapPhotograph | undefined;
    onChoose(gameId: string): void;
}
/** Matches of the last time, or how it works for whoever had none yet. */
export const RecentPlays: React.FC<RecentPlaysProps> = ({ strings, records, chosen, photoOf, onChoose }) => records.length
    ? (<Plate className="shell-pad lan-recent" title={strings.get('TS:LanRecent')}>
        <List label={strings.get('TS:LanRecent')}>
          {records.map((record) => (<ListRow key={record.gameId} title={record.mapTitle} hint={describeRecent(strings, record)} picture={<MapPhoto small label={record.mapTitle} picture={photoOf(record)?.picture}/>} value={formatRecent(record.timestamp)} chosen={record.gameId === chosen} onChoose={() => onChoose(record.gameId)}/>))}
        </List>
      </Plate>)
    : (<Plate className="shell-pad" title={strings.get('TS:LanNoRecent')}>
        <ol className="room-steps">{['TS:LanStepCreate', 'TS:LanStepTell', 'TS:LanStepJoin'].map((key) => <li key={key}><span>{strings.get(key)}</span></li>)}</ol>
      </Plate>);
/** Everything else about a match, for the foot. */
function describeRecent(strings: Strings, { modeLabel, role, roomId, mapOfficial, memberNames, memberCount }: LanRecentPlayRecord): string {
    return [modeLabel, strings.get(role === 'host' ? 'TS:LanHost' : 'TS:LanMember'), strings.get('TS:LanRoom', showRoomCode(roomId)), strings.get(mapOfficial ? 'TS:LanOfficialMap' : 'TS:LanCustomMap'),
        memberNames.join(strings.get('TS:ListSeparator')), strings.get('TS:LanPlayers', memberCount)].filter(Boolean).join(' · ');
}
