import React, { useLayoutEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import { isForInputMethod } from '@/gui/component/inputMethod';
import { readableColour } from './brightness';
import { IconButton } from './Button';
import { ScrollArea } from './ScrollArea';
import { playPartSound } from './sounds';
export interface ChatLine {
    id?: string | number;
    /** Who said it. Without a name it is a message of the room. */
    from?: string;
    /** Colour of the player. It is made lighter until it can be read. */
    colour?: string;
    text: React.ReactNode;
    /** Only for the own side, only for one person, or from the operator of the server. */
    kind?: 'all' | 'team' | 'whisper' | 'operator';
    time?: string;
}
export interface ChatProps {
    label: string;
    lines: readonly ChatLine[];
    /** Without it one can only read. */
    onSend?(text: string): void;
    sendLabel?: string;
    placeholder?: string;
    maxLength?: number;
    /** To whom one speaks: something in front of the field. */
    before?: React.ReactNode;
    /** Somebody has pressed on a name, to answer only that person. */
    onName?(name: string): void;
    autoFocus?: boolean;
    inputRef?: React.RefObject<HTMLInputElement | null>;
    className?: string;
}
/** Older lines are no longer shown. */
const MOST = 300;
const LINK = /(https?:\/\/[^\s<>"']+)/;
/** Addresses in what somebody says can be opened. */
function withLinks(text: React.ReactNode): React.ReactNode {
    return typeof text !== 'string' || !LINK.test(text) ? text : text.split(LINK).map((part, i) => (i % 2 ? <a key={i} href={part} target="_blank" rel="noopener noreferrer">{part}</a> : part));
}
/** What was said, and a field to say something. Stands in a plate. */
export const Chat: React.FC<ChatProps> = ({ label, lines, onSend, sendLabel = '', placeholder, maxLength = 120, before, onName, autoFocus, inputRef, className }) => {
    const [text, setText] = useState(''), area = useRef<HTMLDivElement>(null), isAtEnd = useRef(true);
    const latest = lines[lines.length - 1];
    useLayoutEffect(() => {
        // Whoever reads what was said before is left alone.
        if (isAtEnd.current && area.current) {
            area.current.scrollTop = area.current.scrollHeight;
        }
    }, [latest, lines.length]);
    const send = (): void => {
        const said = text.trim();
        if (!said) {
            return playPartSound('denied');
        }
        isAtEnd.current = true;
        onSend?.(said);
        setText('');
    };
    return (<div className={classNames('th-chat', className)}>
      <ScrollArea areaRef={area} readable role="log" aria-label={label} onScroll={() => {
                const { scrollTop, scrollHeight, clientHeight } = area.current!;
                isAtEnd.current = scrollTop > scrollHeight - clientHeight - 30;
            }}>
        {lines.slice(-MOST).map(({ id, from, colour, text: said, kind, time }, i) => (<p key={id ?? Math.max(0, lines.length - MOST) + i} className={classNames(kind, { note: from === undefined && kind !== 'operator' })}>
            {time && <time>{time}</time>}
            {from !== undefined && (onName
                ? <button type="button" className="th-from" tabIndex={-1} style={{ color: colour && readableColour(colour) }} data-part-sound="tab" onClick={() => onName(from)}>{from}</button>
                : <b style={{ color: colour && readableColour(colour) }}>{from}</b>)}
            {withLinks(said)}
          </p>))}
      </ScrollArea>
      {onSend && (<form className="th-say" onSubmit={(event) => {
                event.preventDefault();
                send();
            }}>
          {before}
          <input ref={inputRef} type="text" className="th-input" value={text} maxLength={maxLength} placeholder={placeholder} aria-label={placeholder ?? label} autoFocus={autoFocus} autoComplete="off" onChange={(event) => setText(event.target.value)} onKeyDown={(event) => {
                // Some input methods accept a word with Enter: that sends nothing.
                if (event.key === 'Enter' && isForInputMethod(event.nativeEvent)) {
                    event.preventDefault();
                }
            }}/>
          <IconButton icon="send" label={sendLabel} type="submit" onClick={() => undefined}/>
        </form>)}
    </div>);
};
