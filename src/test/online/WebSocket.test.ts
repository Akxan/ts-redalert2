import { afterEach, describe, expect, jest, test } from "bun:test";
import { FrameReader, WebSocketError } from "../../../server/ws/FrameReader";
import { encodeFrame } from "../../../server/ws/frames";
import { checkHandshake, computeAccept } from "../../../server/ws/handshake";
import { WebSocketConnection } from "../../../server/ws/WebSocketConnection";
import { clientFrame, FakeSocket, serverFrames } from "./webSocketFixture";

const TEXT = 1;
const BINARY = 2;
const CLOSE = 8;
const PING = 9;
const PONG = 10;

function createReader(maxMessageBytes = 1 << 20) {
    const events: any[] = [];
    const reader = new FrameReader({
        message: (message) => events.push(["message", typeof message === "string" ? message : Buffer.from(message)]),
        ping: (payload) => events.push(["ping", payload.toString()]),
        pong: () => events.push(["pong"]),
        close: (code, reason) => events.push(["close", code, reason]),
    }, maxMessageBytes);
    return { reader, events };
}

function read(...frames: Buffer[]): any[] {
    const { reader, events } = createReader();
    reader.push(Buffer.concat(frames));
    return events;
}

function codeOf(...frames: Buffer[]): number | undefined {
    try {
        read(...frames);
    }
    catch (error) {
        return (error as WebSocketError).code;
    }
    return undefined;
}

describe("frames of a client", () => {
    test("the masked example of RFC 6455 reads as Hello", () => {
        expect(read(Buffer.from([0x81, 0x85, 0x37, 0xfa, 0x21, 0x3d, 0x7f, 0x9f, 0x4d, 0x51, 0x58]))).toEqual([["message", "Hello"]]);
    });

    test.each([0, 1, 3, 4, 5, 125, 126, 127, 65535, 65536, 300000])("a message of %p bytes arrives unchanged", (length) => {
        const data = Buffer.from(Array.from({ length }, (_, index) => (index * 31) & 0xff));
        expect(read(clientFrame(BINARY, data))).toEqual([["message", data]]);
    });

    test("bytes may be cut anywhere", () => {
        const bytes = Buffer.concat([clientFrame(TEXT, "战场 one"), clientFrame(BINARY, Buffer.alloc(200, 7)), clientFrame(PING, "x"), clientFrame(TEXT, "two")]);
        const { reader, events } = createReader();
        for (const byte of bytes) {
            reader.push(Buffer.from([byte]));
        }
        expect(events).toEqual([["message", "战场 one"], ["message", Buffer.alloc(200, 7)], ["ping", "x"], ["message", "two"]]);
    });

    test("fragments become one message, and a ping may come in between", () => {
        expect(read(
            clientFrame(TEXT, "one ", { fin: false }), clientFrame(PING, "alive"),
            clientFrame(0, "two ", { fin: false }), clientFrame(0, "three"),
        )).toEqual([["ping", "alive"], ["message", "one two three"]]);
    });

    test("a letter split between two fragments stays whole", () => {
        const text = Buffer.from("红警");
        expect(read(clientFrame(TEXT, text.subarray(0, 4), { fin: false }), clientFrame(0, text.subarray(4)))).toEqual([["message", "红警"]]);
    });

    test("the reason of the end arrives, and nothing after it counts", () => {
        const close = clientFrame(CLOSE, Buffer.concat([Buffer.from([0x03, 0xe8]), Buffer.from("bye")]));
        expect(read(close, clientFrame(TEXT, "late"))).toEqual([["close", 1000, "bye"]]);
        expect(read(clientFrame(CLOSE, ""))).toEqual([["close", 1005, ""]]);
    });

    test.each([
        ["no mask", 1002, [clientFrame(TEXT, "x", { masked: false })]],
        ["reserved bits", 1002, [clientFrame(TEXT, "x", { rsv: 4 })]],
        ["an unknown data opcode", 1002, [clientFrame(3, "x")]],
        ["an unknown control opcode", 1002, [clientFrame(11, "x")]],
        ["a split ping", 1002, [clientFrame(PING, "x", { fin: false })]],
        ["a long ping", 1002, [clientFrame(PING, Buffer.alloc(126))]],
        ["a continuation of nothing", 1002, [clientFrame(0, "x")]],
        ["a message inside another", 1002, [clientFrame(TEXT, "a", { fin: false }), clientFrame(TEXT, "b")]],
        ["a length not in its shortest form", 1002, [clientFrame(TEXT, "x", { longLength: 126 })]],
        ["a 64-bit length not in its shortest form", 1002, [clientFrame(TEXT, "x", { longLength: 127 })]],
        ["broken UTF-8", 1007, [clientFrame(TEXT, Buffer.from([0xc3, 0x28]))]],
        ["a close code nobody may send", 1002, [clientFrame(CLOSE, Buffer.from([0x03, 0xed]))]],
        ["a close frame of one byte", 1002, [clientFrame(CLOSE, Buffer.from([3]))]],
        ["a message above the limit", 1009, [clientFrame(BINARY, Buffer.alloc((1 << 20) + 1))]],
        ["fragments above the limit", 1009, [clientFrame(BINARY, Buffer.alloc(1 << 19), { fin: false }), clientFrame(0, Buffer.alloc((1 << 19) + 1))]],
        ["a message in very many pieces", 1008, [clientFrame(BINARY, "", { fin: false }), ...Array.from({ length: 1100 }, () => clientFrame(0, "", { fin: false }))]],
    ] as [string, number, Buffer[]][])("%s ends the line with %p", (_, code, frames) => {
        expect(codeOf(...frames)).toBe(code);
    });

    test("an announced monster is refused before its bytes arrive", () => {
        const head = Buffer.from([0x82, 0xff, 0, 0, 0x7f, 0xff, 0xff, 0xff, 0xff, 0xff]);
        expect(codeOf(head)).toBe(1009);
    });
});

describe("frames of the server", () => {
    test.each([0, 125, 126, 65535, 65536])("%p bytes carry the right length and no mask", (length) => {
        const frame = encodeFrame(BINARY, new Uint8Array(length).fill(9));
        expect(frame[1] & 0x80).toBe(0);
        expect(serverFrames(frame)).toEqual([{ opcode: BINARY, payload: Buffer.alloc(length, 9) }]);
    });
});

describe("the opening handshake", () => {
    const request = (headers: Record<string, string> = {}, rest = {}): any => ({
        method: "GET", httpVersion: "1.1", ...rest,
        headers: {
            host: "game.example", upgrade: "websocket", connection: "keep-alive, Upgrade", origin: "https://game.example",
            "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==", "sec-websocket-version": "13", ...headers,
        },
    });

    test("the key of RFC 6455 gets its answer", () => {
        expect(computeAccept("dGhlIHNhbXBsZSBub25jZQ==")).toBe("s3pPLMBiTxaQ9kYGzzhZRbK+xOo=");
    });

    test("the page of the game may connect, also a tool without a page", () => {
        expect(checkHandshake(request(), [])).toBeUndefined();
        expect(checkHandshake(request({ origin: undefined as any }), [])).toBeUndefined();
        expect(checkHandshake(request({ origin: "http://localhost:4000" }), ["http://localhost:4000"])).toBeUndefined();
    });

    test.each([
        ["another page", 403, request({ origin: "https://elsewhere.example" })],
        ["an origin that is none", 403, request({ origin: "null" })],
        ["an old version", 426, request({ "sec-websocket-version": "8" })],
        ["a short key", 400, request({ "sec-websocket-key": "abc" })],
        ["no upgrade", 400, request({ connection: "keep-alive" })],
        ["a post", 405, request({}, { method: "POST" })],
    ] as [string, number, any][])("%s is refused with %p", (_, status, refused) => {
        expect(checkHandshake(refused, [])?.status).toBe(status);
    });
});

describe("a line", () => {
    const LIMITS = { maxMessageBytes: 1000, maxBufferedBytes: 10000, pingMillis: 1000, silenceMillis: 3000 };

    afterEach(() => {
        jest.useRealTimers();
    });

    function open(limits = LIMITS) {
        jest.useFakeTimers();
        const socket = new FakeSocket();
        const events: any[] = [];
        const line = new WebSocketConnection(socket as any, {
            message: (message) => events.push(["message", message]),
            drain: () => events.push(["drain"]),
            closed: (code, reason) => events.push(["closed", code, reason]),
        }, limits);
        return { socket, events, line };
    }

    test("answers a ping with the same bytes", () => {
        const { socket } = open();
        socket.emit("data", clientFrame(PING, "abc"));
        expect(serverFrames(socket.written)).toEqual([{ opcode: PONG, payload: Buffer.from("abc") }]);
    });

    test("bytes that came with the handshake are read first", () => {
        const { line, events } = open();
        line.begin(clientFrame(TEXT, "early"));
        expect(events).toEqual([["message", "early"]]);
    });

    test("answers a close and reports it once", () => {
        const { socket, events } = open();
        socket.emit("data", clientFrame(CLOSE, Buffer.from([0x03, 0xe9])));
        expect(serverFrames(socket.written)[0].payload.readUInt16BE(0)).toBe(1001);
        expect(events).toEqual([["closed", 1001, ""]]);
    });

    test("nonsense closes the line with its reason and nothing is read after it", () => {
        const { socket, events } = open();
        socket.emit("data", clientFrame(TEXT, "x", { masked: false }));
        socket.emit("data", clientFrame(TEXT, "y"));
        expect(serverFrames(socket.written)[0].payload.readUInt16BE(0)).toBe(1002);
        jest.advanceTimersByTime(2500);
        expect(events).toEqual([["closed", 1002, "Frame of a client without a mask"]]);
    });

    test("a slow reader is told apart by the waiting bytes and given up in the end", () => {
        const { socket, events, line } = open();
        socket.isReading = false;
        line.send(new Uint8Array(4000));
        expect(line.bufferedBytes).toBeGreaterThan(4000);
        socket.read();
        expect(line.bufferedBytes).toBe(0);
        socket.isReading = false;
        for (let i = 0; i < 3; i++) {
            line.send(new Uint8Array(4000));
        }
        expect(socket.destroyed).toBe(true);
        expect(events).toEqual([["drain"], ["closed", 1008, "Reads too slowly"]]);
    });

    test("a silent line is asked and then given up", () => {
        const { socket, events } = open();
        jest.advanceTimersByTime(2000);
        socket.emit("data", clientFrame(PONG, ""));
        jest.advanceTimersByTime(2000);
        expect(serverFrames(socket.written).filter((frame) => frame.opcode === PING)).toHaveLength(4);
        expect(events).toEqual([]);
        jest.advanceTimersByTime(3000);
        expect(events).toEqual([["closed", 1006, ""]]);
    });
});
