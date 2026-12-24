import React, { useState } from 'react';
import { MAX_PASSWORD_LENGTH } from '@/network/online/protocol';
import { readRoomId } from '../roomLink';
import { LobbyDialog } from './LobbyDialog';
import type { Strings } from './OnlineView';

interface EnterCodeDialogProps {
    strings: Strings;
    onSubmit: (roomId: string) => void;
    onClose: () => void;
}

export const EnterCodeDialog: React.FC<EnterCodeDialogProps> = ({ strings, onSubmit, onClose }) => {
    const [text, setText] = useState('');
    const roomId = readRoomId(text);
    return (
        <LobbyDialog
            strings={strings}
            title={strings.get('TS:OnlineEnterCode')}
            submitLabel={strings.get('TS:OnlineEnter')}
            canSubmit={roomId !== ''}
            onSubmit={() => onSubmit(roomId)}
            onClose={onClose}
        >
            <label className="online-field">
                <span>{strings.get('TS:LanRoomId')}</span>
                <input type="text" name="room-code" autoComplete="off" spellCheck={false} autoFocus={true} value={text} onChange={(event) => setText(event.target.value)}/>
            </label>
            <p className="lan-join-hint">{strings.get('TS:OnlineEnterCodeHint')}</p>
        </LobbyDialog>
    );
};

interface RoomPasswordDialogProps {
    strings: Strings;
    /** Name of the room, or its code when it came with a link. */
    roomName: string;
    isWrong: boolean;
    onSubmit: (password: string) => void;
    onClose: () => void;
}

export const RoomPasswordDialog: React.FC<RoomPasswordDialogProps> = ({ strings, roomName, isWrong, onSubmit, onClose }) => {
    const [password, setPassword] = useState('');
    return (
        <LobbyDialog
            strings={strings}
            title={strings.get('TS:LanJoin')}
            submitLabel={strings.get('TS:OnlineEnter')}
            canSubmit={password !== ''}
            onSubmit={() => onSubmit(password)}
            onClose={onClose}
        >
            <p className="online-question">{strings.get('TS:OnlineRoomAsksPassword', roomName)}</p>
            <label className="online-field">
                <span>{strings.get('GUI:Password')}</span>
                <input
                    type="text"
                    name="room-password"
                    autoComplete="off"
                    spellCheck={false}
                    autoFocus={true}
                    maxLength={MAX_PASSWORD_LENGTH}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                />
            </label>
            {isWrong ? <p className="lan-error-text">{strings.get('TS:NetError:room-password')}</p> : null}
        </LobbyDialog>
    );
};
