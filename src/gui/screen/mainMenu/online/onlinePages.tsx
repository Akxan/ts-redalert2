import React, { useEffect, useRef } from 'react';
import type { MapPhotograph } from '@/gui/screen/mainMenu/room/MapPhotos';
import type { Strings } from '@/gui/screen/mainMenu/room/Strings';
import { describeWaves, HORDE_LEVELS } from '@/gui/hordeChoices';
import { getPingQuality, PingQuality } from '@/gui/component/pingQuality';
import type { MenuPage } from '@/gui/shell/MenuPage';
import { Button, Field, Icon, List, ListRow, MapPhoto, Plate, Words } from '@/gui/shell/parts';
import { mapViews, type Place } from '@/gui/shell/world';
import type { RoomSummary } from '@/network/online/protocol';
import './component/online.css';
import { findClosure, listRooms, type RoomFilter } from './onlineRooms';
const TONES = { [PingQuality.Good]: 'good', [PingQuality.Average]: 'warn', [PingQuality.Bad]: 'bad' };
/** A delay in the colour of how it feels in a match. */
const Delay: React.FC<{ strings: Strings; millis: number }> = ({ strings, millis }) => <i className={`online-ping ${TONES[getPingQuality(millis)]}`}>{strings.get('TS:OnlineDelayValue', Math.round(millis))}</i>;
const describeState = (strings: Strings, room: RoomSummary): string => strings.get(room.phase === 'match' ? 'TS:OnlineRoomMatch' : findClosure(room) ? 'TS:OnlineRoomFull' : 'TS:OnlineRoomOpen');
/** The page is there before the line is. As soon as something can be done the amber button has the focus, unless somebody is typing already. */
const StartButton: React.FC<{ isReady: boolean }> = ({ isReady }) => {
    const here = useRef<HTMLSpanElement>(null);
    useEffect(() => {
        if (!isReady) {
            return;
        }
        // The question that said so gives the focus back first.
        const frame = requestAnimationFrame(() => {
            if (!(document.activeElement instanceof HTMLInputElement)) {
                here.current!.closest('.shell-page')?.querySelector<HTMLElement>('.th-primary:not([aria-disabled="true"])')?.focus();
            }
        });
        return () => cancelAnimationFrame(frame);
    }, [isReady]);
    return <span ref={here} hidden/>;
};
export interface RoomsOptions {
    strings: Strings;
    title: string;
    isOnline: boolean;
    name: string;
    delayMillis?: number;
    rooms: readonly RoomSummary[];
    filter: RoomFilter;
    search: string;
    chosen?: string;
    /** Of a map that is on this computer. */
    photoOf(mapTitle: string, isSmall: boolean): MapPhotograph | undefined;
    placeOf(mapTitle: string): Place;
    /** Lies over the page. */
    question?: React.ReactNode;
    onSearch(text: string): void;
    onFilter(filter: RoomFilter): void;
    onChoose(roomId: string): void;
    onJoin(roomId: string): void;
    onName(): void;
    onEnterCode(): void;
    onQuick(): void;
    onCreate(): void;
    onBack(): void;
}
/** The rooms on the server, laid out like the choice of a map: list at the left, the chosen one at the right. */
export function createRoomsPage(options: RoomsOptions): MenuPage {
    const { strings, title, isOnline, name, delayMillis, rooms, filter, search, photoOf, placeOf, question, onSearch, onFilter, onChoose, onJoin, onName, onEnterCode, onQuick, onCreate, onBack } = options;
    const shown = listRooms(rooms, filter, search), chosen = shown.find(({ id }) => id === options.chosen), closure = chosen && findClosure(chosen);
    const offline = { disabled: !isOnline, why: strings.get('TS:OnlineConnecting') };
    return {
        title,
        work: (<Plate className="shell-fill shell-pad online-rooms">
          <div className="online-find">
            <Field label={strings.get('TS:OnlineFind')} placeholder={strings.get('TS:OnlineFind')} icon="search" value={search} onChange={onSearch}/>
            <Button icon="link" label={strings.get('TS:OnlineEnterCode')} hint={strings.get('STT:OnlineEnterCode')} {...offline} onClick={onEnterCode}/>
            <Button icon="following" label={strings.get('TS:OnlineQuick')} hint={strings.get('STT:OnlineQuick')} {...offline} onClick={onQuick}/>
          </div>
          <div className="online-line">
            <Words label={strings.get('TS:OnlineRooms')} value={filter} onChange={onFilter} tabs={[
                { id: 'all', label: strings.get('TS:OnlineAll') }, { id: 'open', label: strings.get('TS:OnlineJoinable') }, { id: 'unlocked', label: strings.get('TS:OnlineUnlocked') },
            ]}/>
            <Button icon="user" label={name} hint={strings.get('STT:OnlineName')} onClick={onName}/>
          </div>
          <List label={strings.get('TS:OnlineRooms')} empty={isOnline ? strings.get(rooms.length ? 'TS:OnlineNothingFound' : 'TS:OnlineNoRooms') : ''} foot={<>
              <span>{strings.get('TS:OnlineRoomCount', shown.length)}</span>
              {isOnline && <span>{strings.get('TS:OnlineConnected')}{delayMillis !== undefined && <> · <Delay strings={strings} millis={delayMillis}/></>}</span>}
            </>}>
            {shown.map((room) => (<ListRow key={room.id} className={findClosure(room) ? 'online-shut' : undefined} title={<><span>{room.title}</span>{room.locked && <Icon name="lock"/>}</>} picture={<MapPhoto small label={room.mapTitle} picture={photoOf(room.mapTitle, true)?.picture}/>}
                detail={[room.hostName, ...(room.zombies ? [strings.get('TS:ZombieMode')] : []), describeState(strings, room)].join(' · ')} value={`${room.players}/${room.seats}`} chosen={room.id === chosen?.id} onChoose={() => onChoose(room.id)} onUse={() => !findClosure(room) && onJoin(room.id)}/>))}
          </List>
          <StartButton isReady={isOnline}/>
          {question}
        </Plate>),
        side: chosen ? (<>
              <MapPhoto label={chosen.mapTitle} picture={photoOf(chosen.mapTitle, false)?.picture} corner={photoOf(chosen.mapTitle, false) ? undefined : chosen.mapTitle}/>
              <Plate className="shell-pad online-card">
                <b>{chosen.title}{chosen.locked && <Icon name="lock"/>}</b>
                <p>{strings.get('TS:LanHost')} {chosen.hostName} · {chosen.mapTitle}</p>
                {chosen.zombies && <p className="online-horde">{[strings.get('TS:ZombieMode'), strings.get(HORDE_LEVELS[chosen.zombies.level]), describeWaves(strings, chosen.zombies.waves)].join(' · ')}</p>}
                <p>{chosen.delayMillis !== undefined && <><Delay strings={strings} millis={chosen.delayMillis}/> · </>}{describeState(strings, chosen)}{chosen.locked && ` · ${strings.get('TS:OnlineLocked')}`}</p>
              </Plate>
            </>) : isOnline && !rooms.length ? <Plate className="shell-pad">{strings.get('TS:OnlineNoRoomsHint')}</Plate> : undefined,
        // With no room at all there is only one thing to do.
        primary: rooms.length || !isOnline ? { label: strings.get('TS:LanJoin'), disabled: !isOnline || !chosen || !!closure, why: strings.get(isOnline ? closure ?? 'TS:OnlineChooseRoom' : 'TS:OnlineConnecting'), onClick: () => chosen && onJoin(chosen.id) }
            : { label: strings.get('TS:LanCreate'), onClick: onCreate },
        second: rooms.length || !isOnline ? { label: strings.get('TS:LanCreate'), icon: 'plus', hint: strings.get('STT:OnlineCreate'), ...offline, onClick: onCreate } : undefined,
        view: chosen ? mapViews.battlefield(placeOf(chosen.mapTitle)) : mapViews.room(),
        mark: chosen ? placeOf(chosen.mapTitle) : null,
        keys: [{ key: '↑ ↓', label: strings.get('TS:ShellChoose') }, { key: 'Enter', label: strings.get(rooms.length || !isOnline ? 'TS:LanJoin' : 'TS:LanCreate') }, { key: 'Esc', label: strings.get('GUI:MainMenu') }],
        back: { label: strings.get('GUI:MainMenu'), onClick: onBack },
    };
}
