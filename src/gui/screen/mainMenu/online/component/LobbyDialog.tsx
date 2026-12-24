import React, { useEffect } from 'react';
import { isForInputMethod } from '@/gui/component/inputMethod';
import type { Strings } from './OnlineView';

interface LobbyDialogProps {
    strings: Strings;
    title: string;
    /** Without one there is nothing to send, only something to read. */
    submitLabel?: string;
    canSubmit?: boolean;
    onSubmit?: () => void;
    onClose: () => void;
    children: React.ReactNode;
}

/** A window over the page of the room: title, form and buttons. */
export const LobbyDialog: React.FC<LobbyDialogProps> = ({ strings, title, submitLabel, canSubmit = true, onSubmit, onClose, children }) => {
    useEffect(() => {
        const closeOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && !isForInputMethod(event) && onClose();
        document.addEventListener('keydown', closeOnEscape);
        return () => document.removeEventListener('keydown', closeOnEscape);
    }, [onClose]);
    return (
        <div className="lan-dialog-overlay online-overlay">
            <form
                className="lan-dialog online-dialog"
                role="dialog"
                aria-label={title}
                onSubmit={(event) => {
                    event.preventDefault();
                    if (canSubmit) {
                        onSubmit?.();
                    }
                }}
            >
                <div className="lan-dialog-header">
                    <h3>{title}</h3>
                    <button type="button" className="lan-dialog-close" aria-label={strings.get('TS:Close')} onClick={onClose}/>
                </div>
                <div className="lan-dialog-body">
                    {children}
                    {submitLabel ? (
                        <div className="online-dialog-buttons">
                            <button type="submit" className="dialog-button" disabled={!canSubmit}>{submitLabel}</button>
                            <button type="button" className="dialog-button" onClick={onClose}>{strings.get('GUI:Cancel')}</button>
                        </div>
                    ) : null}
                </div>
            </form>
        </div>
    );
};
