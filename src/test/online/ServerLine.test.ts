import { afterEach, beforeEach, describe, expect, jest, test } from "bun:test";
import { CLOSE_BROKEN_RULES, HEARTBEAT } from "@/network/online/protocol";
import { ServerLine } from "@/network/online/ServerLine";

/** The end of a line a test holds in its hand. */
class FakeSocket {
    binaryType = "";
    bufferedAmount = 0;
    beats = 0;
    isClosed = false;
    onopen?: () => void;
    onmessage?: (event: { data: string | ArrayBuffer }) => void;
    onclose?: (event: { code: number; reason: string }) => void;

    send(message: string | Uint8Array): void {
        if (message === HEARTBEAT) {
            this.beats++;
        }
    }

    answer(): void {
        this.onmessage!({ data: HEARTBEAT.slice().buffer });
    }

    close(): void {
        this.isClosed = true;
    }
}

const sockets: FakeSocket[] = [];
let line: ServerLine;
let delays: number[];

function pass(seconds: number, everySecond?: () => void): void {
    for (let i = 0; i < seconds; i++) {
        jest.advanceTimersByTime(1000);
        everySecond?.();
    }
}

beforeEach(() => {
    jest.useFakeTimers();
    sockets.length = 0;
    delays = [];
    line = new ServerLine("ws://test", () => {
        const socket = new FakeSocket();
        sockets.push(socket);
        return socket as unknown as WebSocket;
    });
    line.onDelay.subscribe((millis) => delays.push(millis));
    line.open();
    sockets[0].onopen!();
});

afterEach(() => {
    line.close();
    jest.useRealTimers();
});

describe("the line of a page to the server", () => {
    test("is given up when no answer comes, and opened anew", () => {
        pass(4, () => sockets[0].answer());
        expect(sockets).toHaveLength(1);
        pass(16);
        expect(sockets[0].isClosed).toBe(true);
        expect(sockets.length).toBeGreaterThan(1);
    });

    test("lets the server hear the page also while a long map comes in", () => {
        const { beats } = sockets[0];
        pass(60, () => sockets[0].onmessage!({ data: "{}" }));
        expect(sockets).toHaveLength(1);
        expect(sockets[0].beats - beats).toBeGreaterThanOrEqual(10);
    });

    test("is not opened for ever when the server cuts it off for what this page sends", () => {
        const refusals: string[] = [];
        line.onRefused.subscribe((reason) => refusals.push(reason));
        pass(60, () => sockets.at(-1)!.answer());
        for (let cuts = 1; cuts < 10 && !refusals.length; cuts++) {
            sockets.at(-1)!.onclose!({ code: CLOSE_BROKEN_RULES, reason: "broken-rules" });
            pass(6);
            sockets.at(-1)!.onopen!();
        }
        expect(refusals).toEqual(["broken-rules"]);
        expect(sockets).toHaveLength(5);
        pass(60);
        expect(sockets).toHaveLength(5);
    });

    test("carries nothing more once the page goes away, and is there again if the page stays", () => {
        globalThis.dispatchEvent(new Event("pagehide"));
        const { beats } = sockets[0];
        line.send(HEARTBEAT);
        expect([sockets[0].isClosed, sockets[0].beats - beats, line.isOpen]).toEqual([true, 0, false]);
        pass(1);
        sockets[1].onopen!();
        expect(line.isOpen).toBe(true);
    });

    test("measures the delay of an answer from its own question", () => {
        sockets[0].answer();
        expect(delays).toEqual([0]);
        // Everything waits behind the map: two questions are on their way before the first answer.
        pass(9, () => sockets[0].onmessage!({ data: "{}" }));
        sockets[0].answer();
        sockets[0].answer();
        expect(delays.slice(1).map((millis) => Math.round(millis / 1000))).toEqual([5, 1]);
    });
});
