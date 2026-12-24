import { ChatRecipientType } from '@/network/chat/ChatMessage';
import { RECIPIENT_ALL, RECIPIENT_TEAM } from '@/network/gservConfig';
import type { ChatLine } from '@/gui/shell/parts';
export interface MessageRecipient {
    readonly type: ChatRecipientType;
    readonly name: string;
}
export interface MatchMessage {
    /** A note of the game itself has no sender. */
    readonly from?: string;
    readonly to?: MessageRecipient;
    readonly text: string;
    readonly time?: Date;
    readonly operator?: boolean;
}
interface Words {
    get(key: string, ...args: any[]): string;
}
export const TO_ALL: MessageRecipient = { type: ChatRecipientType.Channel, name: RECIPIENT_ALL };
export const TO_TEAM: MessageRecipient = { type: ChatRecipientType.Channel, name: RECIPIENT_TEAM };
export const toPlayer = (name: string): MessageRecipient => ({ type: ChatRecipientType.Whisper, name });
export const keyOf = ({ type, name }: MessageRecipient): string => `${type} ${name}`;
/** What was said, in the colours of the players. */
export function toLines(messages: readonly MatchMessage[], own: string, colours: ReadonlyMap<string, string>, strings: Words): ChatLine[] {
    return messages.map(({ from, to, text, time, operator }) => {
        const isWhisper = to?.type === ChatRecipientType.Whisper;
        return {
            text, colour: from === undefined ? undefined : colours.get(from),
            // One's own words to a single person say to whom they went.
            from: isWhisper && from === own ? strings.get('TS:MatchWhisperTo', to.name) : from,
            kind: operator ? 'operator' : isWhisper || to?.type === ChatRecipientType.Page ? 'whisper' : to?.name === RECIPIENT_TEAM ? 'team' : 'all',
            time: from !== undefined && time ? time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : undefined,
        };
    });
}
/** Behind a name that was pressed: who is answered then. The own whispers bear the name of the other one. */
export function personOf(label: string, people: readonly string[], strings: Words): string | undefined {
    return people.find((name) => name === label || strings.get('TS:MatchWhisperTo', name) === label);
}
export interface Command {
    /** Name of the only one who shall hear it. Missing when there is nobody to answer. */
    whisper?: string;
    text: string;
}
/** `/w name words`, also `/whisper`, `/msg`, `/m` and `/page`, and `/r words` to whoever has whispered last. Undefined for anything else. */
export function readCommand(said: string, lastWhisperFrom?: string): Command | undefined {
    const [, name, words = ''] = /^\/(?:page|whisper|w|msg|m)\s+(\S+)\s*(.*)$/i.exec(said) ?? [];
    if (name) {
        return { whisper: name, text: words.trim() };
    }
    const reply = /^\/r(?:eply)?(?:\s+(.*))?$/i.exec(said);
    return reply ? { whisper: lastWhisperFrom, text: (reply[1] ?? '').trim() } : undefined;
}
