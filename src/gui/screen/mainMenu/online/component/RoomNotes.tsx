import React from 'react';
import type { RoomNote } from '../roomNotes';
import type { Strings } from './OnlineView';

interface RoomNotesProps {
    strings: Strings;
    roomId: string;
    isLocked: boolean;
    notes: RoomNote[];
}

/** The strip between the rules of the room and its chat. */
export const RoomNotes: React.FC<RoomNotesProps> = ({ strings, roomId, isLocked, notes }) => (
    <div className="lan-room-status-strip">
        <div className="lan-status-chip">
            {strings.get('TS:LanRoomId')} <strong>{roomId}</strong>
            {isLocked ? <span className="online-lock locked" data-r-tooltip={strings.get('TS:OnlineLocked')}/> : null}
        </div>
        {notes.map(({ tone, text }) => tone
            ? <div key={text} className={`lan-status-chip tone-${tone}`}>{text}</div>
            : <p key={text} className="online-advice">{text}</p>)}
    </div>
);
