import React, { useState } from 'react';
import { MAX_NAME_LENGTH } from '@/network/online/gameOptions';
import { LobbyDialog } from './LobbyDialog';
import type { Strings } from './OnlineView';

interface NameDialogProps {
    strings: Strings;
    name: string;
    onSubmit: (name: string) => void;
    onClose: () => void;
}

export const NameDialog: React.FC<NameDialogProps> = ({ strings, name, onSubmit, onClose }) => {
    const [text, setText] = useState(name);
    return (
        <LobbyDialog
            strings={strings}
            title={strings.get('TS:OnlineYourName')}
            submitLabel={strings.get('GUI:Ok')}
            canSubmit={text.trim() !== ''}
            onSubmit={() => onSubmit(text)}
            onClose={onClose}
        >
            <label className="online-field">
                <span>{strings.get('TS:LanPlayerName')}</span>
                <input
                    type="text"
                    name="own-name"
                    autoComplete="off"
                    spellCheck={false}
                    autoFocus={true}
                    maxLength={MAX_NAME_LENGTH}
                    value={text}
                    onFocus={(event) => event.target.select()}
                    onChange={(event) => setText(event.target.value)}
                />
            </label>
            <p className="lan-join-hint">{strings.get('TS:LanPlayerNameHint')}</p>
        </LobbyDialog>
    );
};
