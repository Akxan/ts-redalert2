import type { Socket } from 'node:net';
import { CloseCode, encodeClose, encodeFrame, Opcode } from './frames';
import { FrameReader, WebSocketError, type WebSocketMessage } from './FrameReader';

export interface ConnectionLimits {
    maxMessageBytes: number;
    /** Beyond this the reader is given up: his messages would only pile up in the memory of the server. */
    maxBufferedBytes: number;
    pingMillis: number;
    /** Without any byte for this time the line counts as dead. */
    silenceMillis: number;
}

export interface ConnectionHandler {
    message(message: WebSocketMessage): void;
    /** Everything sent so far has left the process. */
    drain(): void;
    closed(code: number, reason: string): void;
}

const CLOSE_WAIT_MILLIS = 2000;
/** Pings of a client that are answered; nobody needs more. */
const MAX_PINGS_PER_INTERVAL = 20;

/** One WebSocket on an upgraded socket: messages in and out, signs of life, orderly and disorderly ends. */
export class WebSocketConnection {
    private readonly reader: FrameReader;
    private readonly timer: NodeJS.Timeout;
    private state: 'open' | 'closing' | 'closed' = 'open';
    private receivedAt = Date.now();
    private pingedAt?: number;
    private _roundTripMillis?: number;
    private pings = 0;
    private closeCode: number = CloseCode.Abnormal;
    private closeReason = '';

    constructor(private readonly socket: Socket, private readonly handler: ConnectionHandler, private readonly limits: ConnectionLimits) {
        this.reader = new FrameReader({
            message: (message) => this.state === 'open' && handler.message(message),
            ping: (payload) => this.answerPing(payload),
            pong: () => this.measure(),
            close: (code, reason) => this.answerClose(code, reason),
        }, limits.maxMessageBytes);
        socket.setNoDelay(true);
        socket.setTimeout(0);
        socket.on('data', this.handleData);
        socket.on('drain', () => this.state === 'open' && handler.drain());
        socket.on('error', () => socket.destroy());
        socket.on('end', () => socket.destroy());
        socket.on('close', this.handleClosed);
        this.timer = setInterval(this.checkLife, limits.pingMillis);
    }

    get isOpen(): boolean {
        return this.state === 'open';
    }

    get bufferedBytes(): number {
        return this.socket.writableLength;
    }

    /** Time a message takes to the other end and back; unknown until the first answer. */
    get roundTripMillis(): number | undefined {
        return this._roundTripMillis;
    }

    /** Feeds bytes that came together with the request for the upgrade. */
    begin(head: Buffer): void {
        this.ping();
        if (head.length) {
            this.handleData(head);
        }
    }

    send(message: string | Uint8Array): void {
        if (this.state !== 'open') {
            return;
        }
        const isText = typeof message === 'string';
        this.socket.write(encodeFrame(isText ? Opcode.Text : Opcode.Binary, isText ? Buffer.from(message, 'utf8') : message));
        if (this.bufferedBytes > this.limits.maxBufferedBytes) {
            this.closeCode = CloseCode.PolicyViolation;
            this.closeReason = 'Reads too slowly';
            this.socket.destroy();
        }
    }

    close(code: number, reason = ''): void {
        if (this.state !== 'open') {
            return;
        }
        this.state = 'closing';
        this.closeCode = code;
        this.closeReason = reason;
        this.socket.write(encodeClose(code, reason));
        setTimeout(() => this.socket.destroy(), CLOSE_WAIT_MILLIS).unref();
    }

    private readonly handleData = (chunk: Buffer): void => {
        this.receivedAt = Date.now();
        try {
            this.reader.push(chunk);
        }
        catch (error) {
            if (!(error instanceof WebSocketError)) {
                throw error;
            }
            this.close(error.code, error.message);
            this.socket.off('data', this.handleData);
            this.socket.resume();
        }
    };

    private readonly handleClosed = (): void => {
        if (this.state === 'closed') {
            return;
        }
        this.state = 'closed';
        clearInterval(this.timer);
        this.handler.closed(this.closeCode, this.closeReason);
    };

    private readonly checkLife = (): void => {
        this.pings = 0;
        if (Date.now() - this.receivedAt > this.limits.silenceMillis) {
            this.socket.destroy();
        }
        else if (this.state === 'open') {
            this.ping();
        }
    };

    private ping(): void {
        this.pingedAt = Date.now();
        this.socket.write(encodeFrame(Opcode.Ping, new Uint8Array()));
    }

    private measure(): void {
        if (this.pingedAt !== undefined) {
            this._roundTripMillis = Date.now() - this.pingedAt;
            this.pingedAt = undefined;
        }
    }

    private answerPing(payload: Buffer): void {
        if (this.state === 'open' && this.pings++ < MAX_PINGS_PER_INTERVAL) {
            this.socket.write(encodeFrame(Opcode.Pong, payload));
        }
    }

    private answerClose(code: number, reason: string): void {
        if (this.state === 'open') {
            this.close(code === CloseCode.NoStatus ? CloseCode.Normal : code, '');
            this.closeCode = code;
            this.closeReason = reason;
        }
        this.socket.end();
    }
}
