import { CloseCode, isValidCloseCode, Opcode } from './frames';

const MAX_CONTROL_PAYLOAD = 125;
/** Messages split into more pieces than this only serve to keep the server busy. */
const MAX_FRAGMENTS = 1024;

export type WebSocketMessage = string | Uint8Array;

export interface FrameHandler {
    message(message: WebSocketMessage): void;
    ping(payload: Buffer): void;
    pong(): void;
    /** The other side wants to close; code is NoStatus when it gave none. */
    close(code: number, reason: string): void;
}

/** Breaks a rule of RFC 6455; the code tells the other side which one. */
export class WebSocketError extends Error {
    constructor(readonly code: CloseCode, message: string) {
        super(message);
        this.name = 'WebSocketError';
    }
}

interface FrameHead {
    isFinal: boolean;
    opcode: Opcode;
    headLength: number;
    payloadLength: number;
}

/**
 * Turns the bytes of a client into messages. Bytes arrive in pieces of any size: a frame head may be cut
 * in the middle, one piece may hold many frames. Every breach throws a WebSocketError.
 */
export class FrameReader {
    private chunks: Buffer[] = [];
    private buffered = 0;
    private fragments: Buffer[] = [];
    private fragmentBytes = 0;
    private fragmentOpcode?: Opcode;
    private closed = false;

    constructor(private readonly handler: FrameHandler, private readonly maxMessageBytes: number) { }

    push(chunk: Buffer): void {
        if (this.closed || !chunk.length) {
            return;
        }
        this.chunks.push(chunk);
        this.buffered += chunk.length;
        let head: FrameHead | undefined;
        while (!this.closed && (head = this.readHead())) {
            if (this.buffered < head.headLength + 4 + head.payloadLength) {
                return;
            }
            const frame = this.take(head.headLength + 4 + head.payloadLength);
            const mask = frame.subarray(head.headLength, head.headLength + 4);
            const payload = frame.subarray(head.headLength + 4);
            unmask(payload, mask);
            this.handleFrame(head, payload);
        }
    }

    /** Reads and checks the head without taking it; undefined while it is not complete. */
    private readHead(): FrameHead | undefined {
        if (this.buffered < 2) {
            return undefined;
        }
        const first = this.peek(0);
        const second = this.peek(1);
        const head: FrameHead = { isFinal: (first & 0x80) !== 0, opcode: first & 0x0f, headLength: 2, payloadLength: second & 0x7f };
        const isControl = head.opcode >= Opcode.Close;
        if (first & 0x70) {
            throw new WebSocketError(CloseCode.ProtocolError, 'Reserved bits are set');
        }
        if ((head.opcode > Opcode.Binary && !isControl) || head.opcode > Opcode.Pong) {
            throw new WebSocketError(CloseCode.ProtocolError, 'Unknown opcode');
        }
        if (!(second & 0x80)) {
            throw new WebSocketError(CloseCode.ProtocolError, 'Frame of a client without a mask');
        }
        if (isControl && (!head.isFinal || head.payloadLength > MAX_CONTROL_PAYLOAD)) {
            throw new WebSocketError(CloseCode.ProtocolError, 'Control frame is split or too long');
        }
        if (head.payloadLength === 126) {
            if (this.buffered < 4) {
                return undefined;
            }
            head.headLength = 4;
            head.payloadLength = this.peekNumber(2, 2);
            if (head.payloadLength < 126) {
                throw new WebSocketError(CloseCode.ProtocolError, 'Length is not in its shortest form');
            }
        }
        else if (head.payloadLength === 127) {
            if (this.buffered < 10) {
                return undefined;
            }
            head.headLength = 10;
            head.payloadLength = this.peekNumber(2, 8);
            if (head.payloadLength < 0x10000) {
                throw new WebSocketError(CloseCode.ProtocolError, 'Length is not in its shortest form');
            }
        }
        // Checked before the payload arrives, so nobody can make the server collect it.
        if (!isControl && head.payloadLength + this.fragmentBytes > this.maxMessageBytes) {
            throw new WebSocketError(CloseCode.TooBig, 'Message too long');
        }
        return head;
    }

    private handleFrame(head: FrameHead, payload: Buffer): void {
        switch (head.opcode) {
            case Opcode.Ping:
                this.handler.ping(payload);
                break;
            case Opcode.Pong:
                this.handler.pong();
                break;
            case Opcode.Close:
                this.closed = true;
                this.handleClose(payload);
                break;
            default:
                this.handleData(head, payload);
        }
    }

    private handleData(head: FrameHead, payload: Buffer): void {
        const isContinuation = head.opcode === Opcode.Continuation;
        if (isContinuation !== (this.fragmentOpcode !== undefined)) {
            throw new WebSocketError(CloseCode.ProtocolError, isContinuation ? 'Nothing to continue' : 'Message inside another one');
        }
        const opcode = isContinuation ? this.fragmentOpcode! : head.opcode;
        if (!head.isFinal || isContinuation) {
            this.fragments.push(payload);
            this.fragmentBytes += payload.length;
            this.fragmentOpcode = opcode;
            if (this.fragments.length > MAX_FRAGMENTS) {
                throw new WebSocketError(CloseCode.PolicyViolation, 'Message in too many pieces');
            }
        }
        if (!head.isFinal) {
            return;
        }
        const data = isContinuation ? Buffer.concat(this.fragments, this.fragmentBytes) : payload;
        this.fragments = [];
        this.fragmentBytes = 0;
        this.fragmentOpcode = undefined;
        this.handler.message(opcode === Opcode.Text ? decodeText(data) : data);
    }

    private handleClose(payload: Buffer): void {
        if (!payload.length) {
            this.handler.close(CloseCode.NoStatus, '');
            return;
        }
        const code = payload.length >= 2 ? payload.readUInt16BE(0) : 0;
        if (!isValidCloseCode(code)) {
            throw new WebSocketError(CloseCode.ProtocolError, 'Close frame without a valid code');
        }
        this.handler.close(code, decodeText(payload.subarray(2)));
    }

    private peek(index: number): number {
        let at = index;
        for (const chunk of this.chunks) {
            if (at < chunk.length) {
                return chunk[at];
            }
            at -= chunk.length;
        }
        throw new RangeError('Read beyond the buffered bytes');
    }

    private peekNumber(index: number, length: number): number {
        let value = 0;
        for (let i = 0; i < length; i++) {
            value = value * 256 + this.peek(index + i);
        }
        return value;
    }

    private take(length: number): Buffer {
        const all = this.chunks.length === 1 ? this.chunks[0] : Buffer.concat(this.chunks, this.buffered);
        this.buffered -= length;
        this.chunks = this.buffered ? [all.subarray(length)] : [];
        return all.subarray(0, length);
    }
}

const textDecoder = new TextDecoder('utf-8', { fatal: true });

function decodeText(bytes: Uint8Array): string {
    try {
        return textDecoder.decode(bytes);
    }
    catch {
        throw new WebSocketError(CloseCode.BadData, 'Text is not UTF-8');
    }
}

function unmask(payload: Buffer, mask: Buffer): void {
    const [a, b, c, d] = mask;
    const whole = payload.length & ~3;
    for (let i = 0; i < whole; i += 4) {
        payload[i] ^= a;
        payload[i + 1] ^= b;
        payload[i + 2] ^= c;
        payload[i + 3] ^= d;
    }
    for (let i = whole; i < payload.length; i++) {
        payload[i] ^= mask[i & 3];
    }
}
