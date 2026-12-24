import React, { useRef, useState } from 'react';
import { BotRegistry } from '@/game/ai/thirdpartbot/BotRegistry';
import { Button, Question, toParagraphs } from '@/gui/shell/parts';
import './lobby.css';
import type { LobbyFormModel } from './viewmodel/lobbyForm';
export interface BotBoxProps extends Pick<LobbyFormModel, 'strings'> {
    onClose(): void;
    /** The bots of the player are not the same any more. @param uploaded The new one, nothing when one is gone */
    onChange(uploaded?: string): void;
}
/** The opponents a player has made himself: adds one from a file, or takes one away. */
export const BotBox: React.FC<BotBoxProps> = ({ strings, onClose, onChange }) => {
    const [state, setState] = useState<{ text: string; isError?: boolean }>(), [isReading, setReading] = useState(false), file = useRef<HTMLInputElement>(null);
    const bots = BotRegistry.getInstance().getUploadedBots();
    const read = async (chosen: File | undefined): Promise<void> => {
        if (!chosen) {
            return;
        }
        setReading(true);
        setState({ text: strings.get('TS:BotReading') });
        let errors: string[] | undefined;
        try {
            const { BotUploader } = await import('@/game/ai/thirdpartbot/BotUploader'), result = await BotUploader.processUpload(chosen);
            if (result.success && result.meta) {
                setState({ text: strings.get('GUI:BotUpload:Success') });
                onChange(result.meta.id);
            }
            else {
                errors = (result.errors ?? []).map(({ code, value }) => strings.get(`GUI:BotUpload:${code}`, value));
            }
        }
        catch (error) {
            console.error('[BotBox] The upload failed:', error);
            errors = [strings.get('GUI:BotUpload:Unreadable')];
        }
        if (errors) {
            setState({ text: [strings.get('GUI:BotUpload:Fail'), ...errors].join('\n'), isError: true });
        }
        setReading(false);
    };
    return (<Question title={strings.get('GUI:BotUpload:Title')} width={38} onClose={onClose} buttons={[
            { label: strings.get('TS:Close'), onClick: onClose },
            { label: strings.get('GUI:BotUpload:Select'), main: true, disabled: isReading, onClick: () => file.current?.click() },
        ]}>
      <p>{strings.get('GUI:BotUpload:Hint')}</p>
      {bots.length ? (<div className="lobby-bots" role="list">
          {bots.map(({ id, displayName, version, author }) => (<div key={id} role="listitem">
              <b>{displayName}</b>
              <span>v{version} · {strings.get('TS:BotAuthor', author)}</span>
              <Button danger label={strings.get('GUI:BotUpload:Remove')} onClick={() => {
                BotRegistry.getInstance().unregister(id);
                setState(undefined);
                onChange();
            }}/>
            </div>))}
        </div>) : <p className="lobby-no-bots">{strings.get('GUI:BotUpload:NoBot')}</p>}
      {state && <div className={state.isError ? 'lobby-bot-said wrong' : 'lobby-bot-said'} role="status">{toParagraphs(state.text)}</div>}
      <input ref={file} type="file" accept=".zip" hidden aria-label={strings.get('GUI:BotUpload:Select')} onChange={(event) => {
            void read(event.target.files?.[0]);
            event.target.value = '';
        }}/>
    </Question>);
};
