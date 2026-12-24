import { EventDispatcher } from '@/util/event';
import { CLOSE_BROKEN_RULES, CLOSE_REFUSED, HEARTBEAT } from './protocol';

const CHECK_MILLIS = 2000;
/** So often the server is asked for a sign of life, and hears that this page is there: also while a map comes in for minutes. */
const BEAT_MILLIS = 4000;
/** Without a message for this long after a question the line is dead. */
const ANSWER_MILLIS = 8000;
/** A line that held this long was a good one: when it breaks, the next try follows at once. */
const STABLE_MILLIS = 10000;
const FIRST_PAUSE_MILLIS = 500;
const MAX_PAUSE_MILLIS = 5000;
/** A page whose lines are cut off so often for what it sends would only go on like that. */
const MAX_OFFENCES = 4;

/**
 * The line of this page to the server. It notices a dead line, and opens a new one until it is closed
 * here or the server refuses.
 */
export class ServerLine {
    readonly onOpen = new EventDispatcher<this, void>();
    readonly onText = new EventDispatcher<this, string>();
    readonly onBytes = new EventDispatcher<this, Uint8Array>();
    /** The line broke or could not be opened; the next try follows by itself. */
    readonly onBroken = new EventDispatcher<this, void>();
    /** The server does not want this computer and says why; nothing is tried again. */
    readonly onRefused = new EventDispatcher<this, string>();
    /** Milliseconds a sign of life took to the server and back. */
    readonly onDelay = new EventDispatcher<this, number>();

    private socket?: WebSocket;
    private checkTimer?: ReturnType<typeof setInterval>;
    private retryTimer?: ReturnType<typeof setTimeout>;
    private failures = 0;
    private triedAt = 0;
    private openedAt?: number;
    /** The first question since the server was heard. */
    private askedAt?: number;
    /** Times of the questions whose answers have not come yet; they come in the same order. */
    private beats: number[] = [];
    private beatAt = 0;
    private checkedAt = 0;

    constructor(private readonly url: string, private readonly createSocket: (url: string) => WebSocket = (address) => new WebSocket(address)) {
        // What breaks off in a page that goes away, such as a download, must not look like a wish of the player.
        ['beforeunload', 'pagehide'].forEach((type) => globalThis.addEventListener?.(type, () => this.reset()));
    }

    get isOpen(): boolean {
        return this.openedAt !== undefined;
    }

    /** Bytes that wait to be sent. */
    get bufferedBytes(): number {
        return this.socket?.bufferedAmount ?? 0;
    }

    open(): void {
        this.close();
        this.failures = 0;
        this.checkTimer = setInterval(this.check, CHECK_MILLIS);
        this.connect();
    }

    /** What is sent while the line is broken is lost. */
    send(message: string | Uint8Array): void {
        if (this.isOpen) {
            this.socket!.send(message as string | Uint8Array<ArrayBuffer>);
        }
    }

    /** Cuts a line that delivers nonsense and opens a new one. */
    reset(): void {
        if (this.socket) {
            this.drop();
            this.retry();
        }
    }

    close(): void {
        clearInterval(this.checkTimer);
        clearTimeout(this.retryTimer);
        this.drop();
    }

    private readonly connect = (): void => {
        const socket = this.createSocket(this.url);
        socket.binaryType = 'arraybuffer';
        this.socket = socket;
        this.triedAt = performance.now();
        socket.onopen = () => {
            if (this.socket === socket) {
                this.openedAt = performance.now();
                this.onOpen.dispatch(this);
                this.beat();
            }
        };
        socket.onmessage = ({ data }) => {
            if (this.socket === socket) {
                this.receive(data);
            }
        };
        socket.onclose = ({ code, reason }) => {
            if (this.socket === socket) {
                this.handleClosed(code, reason);
            }
        };
    };

    private receive(data: string | ArrayBuffer): void {
        this.askedAt = undefined;
        if (typeof data === 'string') {
            this.onText.dispatch(this, data);
        }
        else if (data.byteLength !== HEARTBEAT.length) {
            this.onBytes.dispatch(this, new Uint8Array(data));
        }
        else {
            const beatAt = this.beats.shift();
            if (beatAt !== undefined) {
                this.onDelay.dispatch(this, performance.now() - beatAt);
            }
        }
    }

    private handleClosed(code: number, reason: string): void {
        if (code === CLOSE_REFUSED || (code === CLOSE_BROKEN_RULES && this.failures + 1 >= MAX_OFFENCES)) {
            this.close();
            this.onRefused.dispatch(this, reason);
        }
        else {
            this.reset();
        }
    }

    private readonly check = (): void => {
        const now = performance.now();
        // After a pause of the page, or while it is hidden, an answer may be here but not delivered yet.
        const isLate = now - this.checkedAt > CHECK_MILLIS * 2;
        this.checkedAt = now;
        const waitingSince = this.isOpen ? this.askedAt : this.triedAt;
        if (this.socket && waitingSince !== undefined && !isLate && now - waitingSince > ANSWER_MILLIS) {
            this.reset();
        }
        else if (this.isOpen && now - this.beatAt >= BEAT_MILLIS) {
            this.beat();
        }
    };

    private beat(): void {
        this.beatAt = performance.now();
        this.askedAt ??= this.beatAt;
        this.beats.push(this.beatAt);
        this.send(HEARTBEAT);
    }

    private drop(): void {
        const socket = this.socket;
        this.socket = undefined;
        this.askedAt = undefined;
        this.beats = [];
        this.failures = this.openedAt !== undefined && performance.now() - this.openedAt > STABLE_MILLIS ? 0 : this.failures + 1;
        this.openedAt = undefined;
        socket?.close();
    }

    private retry(): void {
        const pause = this.failures ? Math.min(MAX_PAUSE_MILLIS, FIRST_PAUSE_MILLIS * 2 ** (this.failures - 1)) : 0;
        this.retryTimer = setTimeout(this.connect, pause);
        this.onBroken.dispatch(this);
    }
}
