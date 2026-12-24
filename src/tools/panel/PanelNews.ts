import type { MessageList } from '@/gui/screen/game/component/hud/viewmodel/MessageList';
import type { Text } from '@/tools/models/elements';
/** Seconds between two lines that nobody has caused, and until the first one. */
const PAUSE = 7, FIRST = 1.2;
interface Line {
    key: string;
    /** Colour of the player who says it, undefined for reports of the headquarters. */
    color?: string;
}
/** The course of a match, as far as one hears of it. */
export const CHATTER: readonly Line[] = [
    { key: 'TS:PanelNewsOptions' },
    { key: 'TS:PanelChatNorth', color: '#f8d820' },
    { key: 'TS:PanelNewsStorm' },
    { key: 'TS:PanelChatBridge', color: '#30c848' },
    { key: 'TS:PanelNewsAttack' },
    { key: 'TS:PanelChatFleet', color: '#e08a30' },
];
/** Puts messages into the upper left corner of the screen, as a match does. */
export class PanelNews {
    private wait = FIRST;
    private next = 0;
    constructor(private readonly messages: MessageList, private readonly text: Text, private readonly getColor: () => string) { }
    /** @param seconds Since the last call */
    update(seconds: number): void {
        this.wait -= seconds;
        if (this.wait > 0) {
            return;
        }
        const { key, color } = CHATTER[this.next++ % CHATTER.length], text = this.text(key);
        this.wait = PAUSE;
        if (color) {
            this.messages.addChatMessage(text, color);
        }
        else {
            this.messages.addSystemMessage(text, this.getColor());
        }
    }
    /** @param about Takes the place of `#1` in the text */
    report(key: string, about = ''): void {
        this.messages.addSystemMessage(this.text(key).replace('#1', about), this.getColor());
        // Both at once would push each other away.
        this.wait = Math.max(this.wait, PAUSE / 2);
    }
}
