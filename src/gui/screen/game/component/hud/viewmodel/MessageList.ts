import { EventDispatcher } from "@/util/event";
export interface Message {
    text: string;
    color: string;
    time: number;
    animate: boolean;
    durationSeconds?: number;
    topic?: string;
}
/** So many lines about one topic stand there at a time, the others wait until there is room. */
const TOPIC_LINES = 2;
/** Milliseconds in which a line goes away before the next one takes its place. */
const TOPIC_PAUSE = 500;
export class MessageList {
    messageDurationSeconds: number;
    maxMessages: number;
    localPlayer: any;
    isComposing: boolean;
    messages: Message[];
    private waiting: Message[] = [];
    /** When the last line of a topic has gone. */
    private readonly freedAt = new Map<string, number>();
    private _onNewMessage: EventDispatcher<[
        MessageList,
        Message
    ]>;
    constructor(messageDurationSeconds: number, maxMessages: number, localPlayer: any) {
        this.messageDurationSeconds = messageDurationSeconds;
        this.maxMessages = maxMessages;
        this.localPlayer = localPlayer;
        this.isComposing = false;
        this.messages = [];
        this._onNewMessage = new EventDispatcher();
    }
    get onNewMessage() {
        return this._onNewMessage.asEvent();
    }
    addUiFeedbackMessage(text: string) {
        const msg: Message = {
            text,
            color: this.localPlayer?.color.asHexString() ?? "grey",
            time: Date.now(),
            animate: false,
        };
        this.messages.push(msg);
        this._onNewMessage.dispatch(this as any, msg);
    }
    addSystemMessage(text: string, colorOrPlayer: string | {
        color: {
            asHexString: () => string;
        };
    }, durationSeconds?: number) {
        const color = typeof colorOrPlayer === "string"
            ? colorOrPlayer
            : colorOrPlayer.color.asHexString();
        const msg: Message = {
            text,
            color,
            time: Date.now(),
            animate: true,
            durationSeconds,
        };
        this.messages.push(msg);
        this._onNewMessage.dispatch(this as any, msg);
    }
    /** For news that come many at a time. They never take more than a part of the list. */
    addTopicMessage(topic: string, text: string, color: string, durationSeconds: number) {
        this.waiting.push({ topic, text, color, time: 0, animate: true, durationSeconds });
        this.admitWaiting();
    }
    /** What was to be said about it is out of date. */
    dropWaiting(topic: string) {
        this.waiting = this.waiting.filter((message) => message.topic !== topic);
    }
    private admitWaiting() {
        for (const msg of [...this.waiting]) {
            if (this.messages.filter(({ topic }) => topic === msg.topic).length < TOPIC_LINES && Date.now() >= (this.freedAt.get(msg.topic!) ?? 0) + TOPIC_PAUSE) {
                this.waiting.splice(this.waiting.indexOf(msg), 1);
                msg.time = Date.now();
                this.messages.push(msg);
                this._onNewMessage.dispatch(this as any, msg);
            }
        }
    }
    addChatMessage(text: string, color: string) {
        const msg: Message = {
            text,
            color,
            time: Date.now(),
            animate: true,
        };
        this.messages.push(msg);
        this._onNewMessage.dispatch(this as any, msg);
    }
    prune() {
        const now = Date.now();
        for (let i = this.messages.length - 1; i >= 0; i--) {
            const { time, topic, durationSeconds = this.messageDurationSeconds } = this.messages[i];
            if (time < now - 1000 * durationSeconds) {
                topic !== undefined && this.freedAt.set(topic, now);
                this.messages.splice(i, 1);
            }
        }
        if (this.messages.length > this.maxMessages) {
            this.messages.splice(0, this.messages.length - this.maxMessages);
        }
        this.waiting.length && this.admitWaiting();
    }
    getAll(): Message[] {
        return this.messages;
    }
}
