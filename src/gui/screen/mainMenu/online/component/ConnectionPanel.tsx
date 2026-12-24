import React, { useEffect, useState } from 'react';
import { MAX_PASSWORD_LENGTH, type OnlineErrorCode } from '@/network/online/protocol';
import type { Strings } from './OnlineView';

/** A server on the other side of the world has answered by then. */
const PATIENCE_MILLIS = 6000;

/** As long as there is no line: that it is being opened, and after a while that something is wrong. */
export const ConnectingPanel: React.FC<{ strings: Strings; isBack: boolean }> = ({ strings, isBack }) => {
    const [isLong, setIsLong] = useState(false);
    useEffect(() => {
        const timer = setTimeout(() => setIsLong(true), PATIENCE_MILLIS);
        return () => clearTimeout(timer);
    }, []);
    return (
        <div className="lan-panel online-connection">
            <p>{strings.get(isLong ? 'TS:OnlineUnreachable' : isBack ? 'TS:OnlineReconnecting' : 'TS:OnlineConnecting')}</p>
            <div className="online-pulse"/>
        </div>
    );
};

interface RefusalPanelProps {
    strings: Strings;
    reason: OnlineErrorCode;
    /** A password was given and is not the right one. */
    isPasswordWrong: boolean;
    onConnect: (password?: string) => void;
    onReload: () => void;
}

/** The server did not let the player in: why, and what he can do. */
export const RefusalPanel: React.FC<RefusalPanelProps> = ({ strings, reason, isPasswordWrong, onConnect, onReload }) => {
    const [password, setPassword] = useState('');
    if (reason === 'password') {
        return (
            <form
                className="lan-panel online-connection"
                onSubmit={(event) => {
                    event.preventDefault();
                    onConnect(password);
                }}
            >
                <p>{strings.get('TS:OnlineServerAsksPassword')}</p>
                <div className="online-copy">
                    <input
                        type="password"
                        name="server-password"
                        autoComplete="current-password"
                        autoFocus={true}
                        maxLength={MAX_PASSWORD_LENGTH}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                    />
                    <button type="submit" className="dialog-button" disabled={password === ''}>{strings.get('TS:OnlineEnter')}</button>
                </div>
                {isPasswordWrong ? <p className="lan-error-text">{strings.get('TS:NetError:password')}</p> : null}
            </form>
        );
    }
    const isOutdated = reason === 'protocol';
    return (
        <div className="lan-panel online-connection">
            <p>{strings.get(`TS:NetError:${reason}`)}</p>
            <button type="button" className="dialog-button" onClick={() => isOutdated ? onReload() : onConnect()}>
                {strings.get(isOutdated ? 'TS:ReloadPage' : 'TS:OnlineTryAgain')}
            </button>
        </div>
    );
};
