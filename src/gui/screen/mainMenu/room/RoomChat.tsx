import React, { useLayoutEffect, useRef } from 'react';
import { Chat, Plate, type ChatLine } from '@/gui/shell/parts';
import type { MappedSeat } from './roomMap';
import type { Strings } from './Strings';
export interface RoomMessage {
    /** A note of the game itself has no sender. */
    from?: string;
    text: string;
    time?: Date;
}
/** What was said, in the colours the players have now. */
export function toLines(messages: readonly RoomMessage[], seats: readonly (MappedSeat | undefined)[]): ChatLine[] {
    return messages.map(({ from, text, time }) => ({
        from, text, colour: from === undefined ? undefined : seats.find((seat) => seat?.name === from)?.color || undefined,
        time: from !== undefined && time ? time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : undefined,
    }));
}
export interface RoomChatProps {
    strings: Strings;
    lines: readonly ChatLine[];
    maxLength: number;
    onSay(text: string): void;
}
export const RoomChat: React.FC<RoomChatProps> = ({ strings, lines, maxLength, onSay }) => {
    const field = useRef<HTMLInputElement>(null);
    useLayoutEffect(() => {
        // The page begins with the field of the chat. On a telephone that would open the keyboard over half of it.
        field.current?.toggleAttribute('data-autofocus', !window.matchMedia?.('(pointer: coarse)').matches);
    }, []);
    useLayoutEffect(() => {
        const said = field.current?.closest('.th-chat')?.querySelector('[role=log]');
        if (!said || typeof ResizeObserver === 'undefined') {
            return;
        }
        // The last words stay in sight when the window gets lower. Whoever reads what was said before is left alone.
        let isAtEnd = true;
        const look = (): void => {
            isAtEnd = said.scrollTop > said.scrollHeight - said.clientHeight - 30;
        };
        const observer = new ResizeObserver(() => {
            if (isAtEnd) {
                said.scrollTop = said.scrollHeight;
            }
        });
        said.addEventListener('scroll', look);
        observer.observe(said);
        return () => {
            said.removeEventListener('scroll', look);
            observer.disconnect();
        };
    }, []);
    return (<Plate className="shell-pad room-chat">
      <Chat label={strings.get('TS:RoomChat')} lines={lines} maxLength={maxLength} placeholder={strings.get('TS:RoomSayAll')} sendLabel={strings.get('TS:RoomSend')} onSend={onSay} inputRef={field}/>
    </Plate>);
};
