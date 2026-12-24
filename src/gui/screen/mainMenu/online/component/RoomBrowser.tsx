import React, { useEffect, useState } from 'react';
import classNames from 'classnames';
import { isForInputMethod } from '@/gui/component/inputMethod';
import { List, ListHeader, ListItem } from '@/gui/component/List';
import { getPingQuality, PingQuality } from '@/gui/component/pingQuality';
import { MAX_NAME_LENGTH } from '@/network/online/gameOptions';
import type { RoomSummary } from '@/network/online/protocol';
import type { Strings } from './OnlineView';
import { getMapTitle } from '@/gui/mapTitle';

const delayTones = { [PingQuality.Good]: 'good', [PingQuality.Average]: 'warn', [PingQuality.Bad]: 'bad' };

interface RoomBrowserProps {
    strings: Strings;
    name: string;
    delayMillis?: number;
    rooms: readonly RoomSummary[];
    selectedRoomId?: string;
    /** Returns the name that holds from now on. */
    onRename: (name: string) => string;
    onSelect: (roomId: string) => void;
    onJoin: (roomId: string) => void;
}

export function isRoomOpen(room: RoomSummary): boolean {
    return room.phase === 'lobby' && room.players < room.seats;
}

/** The first page of online play: who the player is, and the rooms on the server. */
export const RoomBrowser: React.FC<RoomBrowserProps> = ({ strings, name, delayMillis, rooms, selectedRoomId, onRename, onSelect, onJoin }) => {
    const [typedName, setTypedName] = useState(name);
    useEffect(() => setTypedName(name), [name]);
    const commitName = () => setTypedName(onRename(typedName));
    const sorted = [...rooms].sort((one, other) => Number(isRoomOpen(other)) - Number(isRoomOpen(one)));
    return (
        <div className="lan-entry-layout">
            <div className="lan-panel lan-entry-panel">
                <div className="lan-panel-header"><h3>{strings.get('TS:LanProfile')}</h3></div>
                <div className="lan-entry-profile-grid">
                    <label className="online-field">
                        <span>{strings.get('TS:LanPlayerName')}</span>
                        <input
                            type="text"
                            name="player-name"
                            autoComplete="off"
                            spellCheck={false}
                            maxLength={MAX_NAME_LENGTH}
                            value={typedName}
                            onChange={(event) => setTypedName(event.target.value)}
                            onBlur={commitName}
                            onKeyDown={(event) => event.key === 'Enter' && !isForInputMethod(event.nativeEvent) && commitName()}
                        />
                    </label>
                    <div className="lan-entry-stat">
                        <span>{strings.get('TS:OnlineServer')}</span>
                        <strong className="tone-good">{strings.get('TS:OnlineConnected')}</strong>
                        {delayMillis === undefined ? null : <Delay strings={strings} millis={delayMillis}/>}
                    </div>
                </div>
            </div>
            <div className="lan-panel lan-entry-panel lan-entry-recent-panel">
                <div className="lan-panel-header"><h3>{strings.get('TS:OnlineRooms')}</h3></div>
                {rooms.length ? (
                    <List className="lan-entry-recent-list">
                        <ListHeader className="online-room">
                            <span/>
                            <span>{strings.get('TS:OnlineRoom')}</span>
                            <span>{strings.get('TS:LanHost')}</span>
                            <span>{strings.get('GUI:Map')}</span>
                            <span>{strings.get('TS:LanMembers')}</span>
                            <span>{strings.get('TS:OnlineDelay')}</span>
                            <span>{strings.get('TS:OnlineRoomState')}</span>
                        </ListHeader>
                        {sorted.map((room) => (
                            <RoomRow
                                key={room.id}
                                strings={strings}
                                room={room}
                                isSelected={room.id === selectedRoomId}
                                onSelect={() => onSelect(room.id)}
                                onJoin={() => isRoomOpen(room) && onJoin(room.id)}
                            />
                        ))}
                    </List>
                ) : (
                    <div className="lan-entry-empty-state">
                        <p>{strings.get('TS:OnlineNoRooms')}</p>
                        <p className="lan-join-hint">{strings.get('TS:OnlineNoRoomsHint')}</p>
                    </div>
                )}
            </div>
        </div>
    );
};

const RoomRow: React.FC<{
    strings: Strings; room: RoomSummary; isSelected: boolean; onSelect: () => void; onJoin: () => void;
}> = ({ strings, room, isSelected, onSelect, onJoin }) => (
    <ListItem className="online-room" selected={isSelected} disabled={!isRoomOpen(room)} onClick={onSelect} onDoubleClick={onJoin}>
        <span className={classNames('online-lock', { locked: room.locked })} data-r-tooltip={room.locked ? strings.get('TS:OnlineLocked') : undefined}/>
        <strong data-r-tooltip={room.title}>{room.title}</strong>
        <span data-r-tooltip={room.hostName}>{room.hostName}</span>
        <span data-r-tooltip={getMapTitle(room, strings)}>{getMapTitle(room, strings)}</span>
        <span>{room.players}/{room.seats}</span>
        <span>{room.delayMillis === undefined ? '' : <Delay strings={strings} millis={room.delayMillis}/>}</span>
        <span>{strings.get(room.phase === 'match' ? 'TS:OnlineRoomMatch' : isRoomOpen(room) ? 'TS:OnlineRoomOpen' : 'TS:OnlineRoomFull')}</span>
    </ListItem>
);

const Delay: React.FC<{ strings: Strings; millis: number }> = ({ strings, millis }) => (
    <span className={`online-delay tone-${delayTones[getPingQuality(millis)]}`}>
        {strings.get('TS:OnlineDelayValue', Math.round(millis))}
    </span>
);
