import React, { useEffect, useRef, useState } from 'react';
import { BotRegistry } from '@/game/ai/thirdpartbot/BotRegistry';

interface BotUploadDialogProps {
    strings: {
        get(key: string, ...args: any[]): string;
    };
    onClose: () => void;
    onBotsChange: () => void;
}

interface UploadMessage {
    text: string;
    type: 'success' | 'error';
}

export const BotUploadDialog: React.FC<BotUploadDialogProps> = ({ strings, onClose, onBotsChange }) => {
    const [uploading, setUploading] = useState(false);
    const [message, setMessage] = useState<UploadMessage | undefined>();
    const [bots, setBots] = useState(() => BotRegistry.getInstance().getUploadedBots());
    const fileInput = useRef<HTMLInputElement>(null);
    const pickButton = useRef<HTMLButtonElement>(null);

    useEffect(() => pickButton.current?.focus(), []);

    const handleBotsChange = () => {
        setBots([...BotRegistry.getInstance().getUploadedBots()]);
        onBotsChange();
    };

    const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) {
            return;
        }
        setUploading(true);
        setMessage(undefined);
        try {
            const { BotUploader } = await import('@/game/ai/thirdpartbot/BotUploader');
            const result = await BotUploader.processUpload(file);
            if (result.success && result.meta) {
                setMessage({ text: strings.get('GUI:BotUpload:Success'), type: 'success' });
                handleBotsChange();
            }
            else {
                setMessage({ text: [strings.get('GUI:BotUpload:Fail'), ...(result.errors ?? []).map(({ code, value }) => strings.get(`GUI:BotUpload:${code}`, value))].join('\n'), type: 'error' });
            }
        }
        catch (error) {
            console.error('[BotUploadDialog] The upload failed:', error);
            setMessage({ text: `${strings.get('GUI:BotUpload:Fail')}\n${strings.get('GUI:BotUpload:Unreadable')}`, type: 'error' });
        }
        setUploading(false);
        if (fileInput.current) {
            fileInput.current.value = '';
        }
    };

    const handleRemove = (botId: string) => {
        BotRegistry.getInstance().unregister(botId);
        handleBotsChange();
    };

    return (
        <div
            className="bot-upload-dialog-overlay"
            onClick={(event) => event.target === event.currentTarget && onClose()}
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    // Not for the lobby below, there it would lead back to the menu.
                    event.stopPropagation();
                    onClose();
                }
            }}
        >
            <div className="bot-upload-dialog" role="dialog" aria-modal="true" aria-labelledby="bot-upload-title" tabIndex={-1} style={{ outline: 'none' }}>
                <div className="bot-upload-header">
                    <h3 id="bot-upload-title">{strings.get('GUI:BotUpload:Title')}</h3>
                    <button type="button" className="bot-upload-close" aria-label={strings.get('TS:Close')} onClick={onClose}/>
                </div>
                <div className="bot-upload-body">
                    <div className="bot-upload-section fc-card">
                        <div className="fc-heading">{strings.get('GUI:BotUpload:Select')}</div>
                        {/* The browser labels its own file field in its own language. */}
                        <button ref={pickButton} type="button" className="dialog-button bot-upload-pick" disabled={uploading} onClick={() => fileInput.current?.click()}>
                            {strings.get('TS:GameRes_Browse_Archive')}
                        </button>
                        <input ref={fileInput} type="file" accept=".zip" className="bot-upload-input" hidden disabled={uploading} onChange={handleFileSelect}/>
                        <div className="bot-upload-hint">{strings.get('GUI:BotUpload:Hint')}</div>
                    </div>
                    {uploading && <div className="bot-upload-status">{strings.get('TS:BotReading')}</div>}
                    {message && <div className={`bot-upload-message bot-upload-message-${message.type}`}>{message.text}</div>}
                    <div className="bot-upload-section fc-card">
                        <div className="fc-heading">{strings.get('GUI:BotUpload:Manage')}</div>
                        {bots.length === 0 ? <div className="bot-upload-empty">{strings.get('GUI:BotUpload:NoBot')}</div> : (
                            <ul className="bot-upload-list">
                                {bots.map((bot) => (
                                    <li key={bot.id} className="bot-upload-item">
                                        <div className="bot-upload-item-info">
                                            <span className="bot-upload-item-name">{bot.displayName}</span>
                                            <span className="bot-upload-item-version">v{bot.version}</span>
                                            <span className="bot-upload-item-author">{strings.get('TS:BotAuthor', bot.author)}</span>
                                        </div>
                                        <button type="button" className="bot-upload-item-remove" onClick={() => handleRemove(bot.id)}>
                                            {strings.get('GUI:BotUpload:Remove')}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
                <div className="bot-upload-footer">
                    <button type="button" className="dialog-button" onClick={onClose}>{strings.get('GUI:Ok')}</button>
                </div>
            </div>
        </div>
    );
};
