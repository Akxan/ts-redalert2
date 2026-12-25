/** Frame format of RFC 6455, section 5. */
export enum Opcode {
    Continuation = 0x0,
    Text = 0x1,
    Binary = 0x2,
    Close = 0x8,
    Ping = 0x9,
    Pong = 0xa,
}

export enum CloseCode {
    Normal = 1000,
    GoingAway = 1001,
    ProtocolError = 1002,
    NoStatus = 1005,
    Abnormal = 1006,
    BadData = 1007,
    PolicyViolation = 1008,
    TooBig = 1009,
}

const MAX_CONTROL_PAYLOAD = 125;

/** One complete frame of the server, which never masks and never splits. */
export function encodeFrame(opcode: Opcode, payload: Uint8Array): Buffer {
    const length = payload.length;
    const headLength = length < 126 ? 2 : length < 0x10000 ? 4 : 10;
    const frame = Buffer.allocUnsafe(headLength + length);
    frame[0] = 0x80 | opcode;
    if (headLength === 2) {
        frame[1] = length;
    }
    else if (headLength === 4) {
        frame[1] = 126;
        frame.writeUInt16BE(length, 2);
    }
    else {
        frame[1] = 127;
        frame.writeUInt32BE(0, 2);
        frame.writeUInt32BE(length, 6);
    }
    frame.set(payload, headLength);
    return frame;
}

export function encodeClose(code: CloseCode | number, reason: string): Buffer {
    const text = Buffer.from(reason, 'utf8').subarray(0, MAX_CONTROL_PAYLOAD - 2);
    const payload = Buffer.allocUnsafe(2 + text.length);
    payload.writeUInt16BE(code, 0);
    payload.set(text, 2);
    return encodeFrame(Opcode.Close, payload);
}

/** Codes that may stand in a close frame of the other side. */
export function isValidCloseCode(code: number): boolean {
    return (code >= 1000 && code <= 1003) || (code >= 1007 && code <= 1014) || (code >= 3000 && code <= 4999);
}
