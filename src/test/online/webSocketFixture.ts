import { EventEmitter } from "events";

/** Frame as a browser sends it; every deviation from the rules can be asked for. */
export function clientFrame(opcode: number, payload: Uint8Array | string, options: { fin?: boolean; masked?: boolean; rsv?: number; longLength?: 126 | 127 } = {}): Buffer {
    const data = Buffer.from(payload as Uint8Array);
    const { fin = true, masked = true, rsv = 0 } = options;
    const form = options.longLength ?? (data.length < 126 ? data.length : data.length < 0x10000 ? 126 : 127);
    const length = Buffer.alloc(form === 126 ? 2 : form === 127 ? 8 : 0);
    if (form === 126) {
        length.writeUInt16BE(data.length, 0);
    }
    else if (form === 127) {
        length.writeUInt32BE(data.length, 4);
    }
    const head = Buffer.from([(fin ? 0x80 : 0) | (rsv << 4) | opcode, (masked ? 0x80 : 0) | form]);
    const mask = Buffer.from([0x12, 0xa7, 0x5c, 0xff]);
    const body = masked ? Buffer.from(data.map((byte, index) => byte ^ mask[index & 3])) : data;
    return Buffer.concat([head, length, ...(masked ? [mask] : []), body]);
}

/** Frames the server wrote, taken apart again. */
export function serverFrames(bytes: Buffer): { opcode: number; payload: Buffer }[] {
    const frames = [];
    let at = 0;
    while (at < bytes.length) {
        const form = bytes[at + 1];
        const start = at + (form < 126 ? 2 : form === 126 ? 4 : 10);
        const length = form < 126 ? form : form === 126 ? bytes.readUInt16BE(at + 2) : bytes.readUInt32BE(at + 6);
        frames.push({ opcode: bytes[at] & 0x0f, payload: bytes.subarray(start, start + length) });
        at = start + length;
    }
    return frames;
}

/** A socket whose other end reads only when it is told to. */
export class FakeSocket extends EventEmitter {
    written = Buffer.alloc(0);
    writableLength = 0;
    destroyed = false;
    isReading = true;

    setNoDelay(): this { return this; }
    setTimeout(): this { return this; }
    resume(): this { return this; }

    write(data: Uint8Array | string): boolean {
        this.written = Buffer.concat([this.written, Buffer.from(data as Uint8Array)]);
        this.writableLength += this.isReading ? 0 : data.length;
        return this.isReading;
    }

    read(): void {
        this.isReading = true;
        this.writableLength = 0;
        this.emit("drain");
    }

    end(): this {
        this.destroy();
        return this;
    }

    destroy(): this {
        if (!this.destroyed) {
            this.destroyed = true;
            this.emit("close");
        }
        return this;
    }
}
