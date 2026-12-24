import React, { useState } from 'react';
import { MAX_TITLE_LENGTH } from '@/network/online/gameOptions';
import { MAX_PASSWORD_LENGTH } from '@/network/online/protocol';
import { LobbyDialog } from './LobbyDialog';
import type { Strings } from './OnlineView';

/** What the player has filled in so far; it survives the way to the map selection and back. */
export interface RoomDraft {
    title: string;
    password: string;
}

interface CreateRoomDialogProps {
    strings: Strings;
    initialDraft: RoomDraft;
    mapLabel: string;
    onChange: (draft: RoomDraft) => void;
    onChangeMap: () => void;
    onSubmit: () => void;
    onClose: () => void;
}

export const CreateRoomDialog: React.FC<CreateRoomDialogProps> = ({
    strings, initialDraft, mapLabel, onChange, onChangeMap, onSubmit, onClose,
}) => {
    // Kept here: a field that gets its text back only with the next picture garbles what an input method writes.
    const [draft, setDraft] = useState(initialDraft);
    const change = (part: Partial<RoomDraft>) => {
        const changed = { ...draft, ...part };
        setDraft(changed);
        onChange(changed);
    };
    return (
        <LobbyDialog strings={strings} title={strings.get('TS:LanCreate')} submitLabel={strings.get('TS:OnlineCreate')} onSubmit={onSubmit} onClose={onClose}>
            <label className="online-field">
                <span>{strings.get('TS:OnlineRoomName')}</span>
                <input
                    type="text"
                    name="room-title"
                    autoComplete="off"
                    autoFocus={true}
                    maxLength={MAX_TITLE_LENGTH}
                    value={draft.title}
                    onChange={(event) => change({ title: event.target.value })}
                />
            </label>
            <label className="online-field">
                <span>{strings.get('GUI:Password')}</span>
                <input
                    type="text"
                    name="room-password"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={MAX_PASSWORD_LENGTH}
                    placeholder={strings.get('TS:OnlinePasswordOptional')}
                    value={draft.password}
                    onChange={(event) => change({ password: event.target.value })}
                />
            </label>
            <div className="online-field">
                <span>{strings.get('GUI:Map')}</span>
                <strong>{mapLabel}</strong>
                <button type="button" className="dialog-button" onClick={onChangeMap}>{strings.get('TS:LanChangeMap')}</button>
            </div>
            <p className="lan-join-hint">{strings.get('TS:OnlineCreateHint')}</p>
        </LobbyDialog>
    );
};
