import React, { useRef, useState } from 'react';
import { copyText } from '@/platform/copyText';
import { LobbyDialog } from './LobbyDialog';
import type { Strings } from './OnlineView';

interface InviteDialogProps {
    strings: Strings;
    roomId: string;
    link: string;
    isLocked: boolean;
    onClose: () => void;
}

export const InviteDialog: React.FC<InviteDialogProps> = ({ strings, roomId, link, isLocked, onClose }) => (
    <LobbyDialog strings={strings} title={strings.get('TS:LanInvite')} onClose={onClose}>
        <p className="online-question">{strings.get('TS:OnlineInviteLink')}</p>
        <CopyField strings={strings} name="room-link" value={link}/>
        <p className="online-question">{strings.get('TS:OnlineInviteCode')}</p>
        <CopyField strings={strings} name="room-code" value={roomId}/>
        {isLocked ? <p className="lan-join-hint">{strings.get('TS:OnlineInviteLocked')}</p> : null}
    </LobbyDialog>
);

const CopyField: React.FC<{ strings: Strings; name: string; value: string }> = ({ strings, name, value }) => {
    const field = useRef<HTMLInputElement>(null);
    const [result, setResult] = useState<string>();
    const copy = async () => {
        field.current!.select();
        try {
            await copyText(value);
            setResult('TS:LanCopied');
        }
        catch {
            setResult('TS:LanCopyFailed');
        }
    };
    return (
        <div className="online-copy">
            <input ref={field} type="text" name={name} readOnly={true} value={value} onFocus={(event) => event.target.select()}/>
            <button type="button" className="dialog-button" onClick={copy}>{strings.get('TS:OnlineCopy')}</button>
            <span className="lan-hint">{result ? strings.get(result) : ''}</span>
        </div>
    );
};
