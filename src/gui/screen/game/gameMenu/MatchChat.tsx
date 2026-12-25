import React, { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { isForInputMethod } from '@/gui/component/inputMethod';
import { Chat, Lamp, Plate, Select } from '@/gui/shell/parts';
import type { BoxedVar } from '@/util/BoxedVar';
import { keyOf, personOf, readCommand, TO_ALL, TO_TEAM, toLines, toPlayer, type MatchMessage, type MessageRecipient } from './chatLines';
import type { DiploPlayer } from './diploRows';
import type { DiploNeeds, DiploParams } from './DiploScreen';
interface Signal {
    subscribe(listener: () => void): void;
    unsubscribe(listener: () => void): void;
}
export interface MatchChatHistory {
    getAll(): readonly MatchMessage[];
    readonly onNewMessage: Signal;
    /** To whom one speaks, also in the line over the battle. */
    readonly lastComposeTarget: BoxedVar<MessageRecipient>;
    readonly lastWhisperFrom: BoxedVar<string | undefined>;
}
interface MatchChatProps {
    needs: DiploNeeds;
    params: DiploParams;
    localPlayer: DiploPlayer;
    history: MatchChatHistory;
    /** The foot of the page says it. */
    onNotice(text: string): void;
}
/** Every message has so many letters at most. */
const LONGEST = 128;
function useSignal<T>(signal: Signal, read: () => T): T {
    return useSyncExternalStore((listener) => {
        signal.subscribe(listener);
        return () => signal.unsubscribe(listener);
    }, read);
}
/** Writes into a field that belongs to another part, as if the player had done it. */
function write(field: HTMLInputElement, text: string): void {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
}
/** What the players of a match over the network say to each other, and whether their taunts are heard. */
export const MatchChat: React.FC<MatchChatProps> = ({ needs: { strings, taunts }, params: { game, onSendMessage }, localPlayer, history, onNotice }) => {
    const field = useRef<HTMLInputElement>(null), lastSaid = useRef('');
    const count = useSignal(history.onNewMessage, () => history.getAll().length), target = useSignal(history.lastComposeTarget.onChange, () => history.lastComposeTarget.value), hearsTaunts = useSignal(taunts.onChange, () => taunts.value);
    const players = game.getNonNeutralPlayers(), people = players.filter((player) => !player.isAi && player !== localPlayer).map(({ name }) => name);
    const recipients = [TO_ALL, TO_TEAM, ...people.map(toPlayer)], chosen = recipients.find((one) => keyOf(one) === keyOf(target)) ?? TO_ALL;
    const colours = new Map([localPlayer, ...players].map(({ name, color }) => [name, color.asHexString()]));
    const speakTo = (recipient: MessageRecipient): void => {
        history.lastComposeTarget.value = recipient;
        field.current?.focus({ preventScroll: true });
    };
    const send = (said: string): void => {
        const command = readCommand(said, history.lastWhisperFrom.value);
        lastSaid.current = said;
        if (!command) {
            return onSendMessage({ value: said, recipient: chosen });
        }
        const { whisper, text } = command, name = people.find((one) => one.toLowerCase() === whisper?.toLowerCase());
        if (!name) {
            return onNotice(whisper === undefined ? strings.get('TS:MatchNoWhisper') : strings.get('TS:MatchNobody', whisper));
        }
        speakTo(toPlayer(name));
        if (text) {
            onSendMessage({ value: text, recipient: toPlayer(name) });
        }
    };
    const handleKey = (event: React.KeyboardEvent): void => {
        const { current: input } = field, { key } = event;
        if (event.target !== input || !input || isForInputMethod(event.nativeEvent)) {
            return;
        }
        if (key === 'Tab' && !event.shiftKey) {
            history.lastComposeTarget.value = recipients[(recipients.indexOf(chosen) + 1) % recipients.length];
        }
        else if (key === 'ArrowUp' && lastSaid.current) {
            write(input, lastSaid.current);
        }
        else if (key === 'Escape' && input.value) {
            // The next one leaves the page.
            write(input, '');
        }
        else {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
    };
    useLayoutEffect(() => {
        const input = field.current!;
        // The page begins with the field. On a telephone that would open the keyboard over half of it.
        if (!window.matchMedia?.('(pointer: coarse)').matches) {
            input.setAttribute('data-autofocus', '');
        }
        // The foot tells what else the keys do there.
        input.setAttribute('data-r-tooltip', strings.get('TS:MatchSayHint'));
        input.setAttribute('data-r-title', strings.get('GUI:Chat'));
    }, [strings]);
    const lines = useMemo(() => toLines(history.getAll(), localPlayer.name, colours, strings), [count, history]);
    return (<Plate className="shell-pad match-chat">
      <div onKeyDownCapture={handleKey}>
        <Lamp label={strings.get('GUI:TauntsOn')} hint={strings.get('STT:TauntsOn')} on={hearsTaunts} onChange={(on) => {
                taunts.value = on;
            }}/>
        <Chat label={strings.get('GUI:Chat')} lines={lines} maxLength={LONGEST} inputRef={field} placeholder={strings.get('TS:MatchSay')} sendLabel={strings.get('TS:MatchSend')} onSend={send} onName={(label) => {
                const name = personOf(label, people, strings);
                if (name) {
                    speakTo(toPlayer(name));
                }
            }} before={<Select className="match-to" label={strings.get('TS:MatchSayTo')} value={keyOf(chosen)} options={recipients.map((one) => ({
                value: keyOf(one), text: one === TO_ALL ? strings.get('TS:MatchToAll') : one === TO_TEAM ? strings.get('TS:MatchToTeam') : one.name,
            }))} onChange={(key) => speakTo(recipients.find((one) => keyOf(one) === key)!)}/>}/>
      </div>
    </Plate>);
};
