/** A message that does not follow the protocol. The sender is cut off, never the match. */
export class ProtocolError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ProtocolError';
    }
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

/** Growing buffer for the small binary messages of a match. */
export class ByteWriter {
    private bytes: Uint8Array;
    private length = 0;

    constructor(capacity = 64) {
        this.bytes = new Uint8Array(capacity);
    }

    get size(): number {
        return this.length;
    }

    u8(value: number): this {
        this.reserve(1);
        this.bytes[this.length++] = value;
        return this;
    }

    u32(value: number): this {
        this.reserve(4);
        this.bytes[this.length++] = value & 0xff;
        this.bytes[this.length++] = (value >>> 8) & 0xff;
        this.bytes[this.length++] = (value >>> 16) & 0xff;
        this.bytes[this.length++] = (value >>> 24) & 0xff;
        return this;
    }

    /** Whole numbers from 0 to 2^53 in groups of seven bits. */
    varint(value: number): this {
        if (!Number.isSafeInteger(value) || value < 0) {
            throw new RangeError(`Not a whole number: ${value}`);
        }
        let rest = value;
        while (rest > 0x7f) {
            this.u8((rest % 0x80) | 0x80);
            rest = Math.floor(rest / 0x80);
        }
        return this.u8(rest);
    }

    raw(bytes: Uint8Array): this {
        this.reserve(bytes.length);
        this.bytes.set(bytes, this.length);
        this.length += bytes.length;
        return this;
    }

    block(bytes: Uint8Array): this {
        return this.varint(bytes.length).raw(bytes);
    }

    text(value: string): this {
        return this.block(textEncoder.encode(value));
    }

    finish(): Uint8Array {
        return this.bytes.slice(0, this.length);
    }

    private reserve(count: number): void {
        const needed = this.length + count;
        if (needed <= this.bytes.length) {
            return;
        }
        const grown = new Uint8Array(Math.max(needed, this.bytes.length * 2));
        grown.set(this.bytes.subarray(0, this.length));
        this.bytes = grown;
    }
}

/** Reads what ByteWriter wrote; every read beyond the end or above a given limit is a ProtocolError. */
export class ByteReader {
    private position = 0;

    constructor(private readonly bytes: Uint8Array) { }

    get remaining(): number {
        return this.bytes.length - this.position;
    }

    u8(): number {
        this.need(1);
        return this.bytes[this.position++];
    }

    u32(): number {
        this.need(4);
        const at = this.position;
        this.position += 4;
        return (this.bytes[at] | (this.bytes[at + 1] << 8) | (this.bytes[at + 2] << 16) | (this.bytes[at + 3] << 24)) >>> 0;
    }

    varint(max = Number.MAX_SAFE_INTEGER): number {
        let value = 0;
        let factor = 1;
        for (;;) {
            const byte = this.u8();
            value += (byte & 0x7f) * factor;
            if (value > max) {
                throw new ProtocolError(`Number above ${max}`);
            }
            if (byte < 0x80) {
                return value;
            }
            factor *= 0x80;
        }
    }

    raw(length: number): Uint8Array {
        this.need(length);
        const at = this.position;
        this.position += length;
        return this.bytes.slice(at, at + length);
    }

    block(maxLength: number): Uint8Array {
        return this.raw(this.varint(maxLength));
    }

    text(maxBytes: number): string {
        try {
            return textDecoder.decode(this.block(maxBytes));
        }
        catch (error) {
            throw error instanceof ProtocolError ? error : new ProtocolError('Text is not UTF-8');
        }
    }

    end(): void {
        if (this.remaining) {
            throw new ProtocolError(`${this.remaining} bytes too many`);
        }
    }

    private need(count: number): void {
        if (count > this.remaining) {
            throw new ProtocolError('Message too short');
        }
    }
}
