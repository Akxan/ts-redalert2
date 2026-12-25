import { describe, expect, test } from "bun:test";
import { AddressLimits } from "../../../server/AddressLimits";
import { DownloadPacer } from "../../../server/DownloadPacer";
import { RequestBrake } from "../../../server/RequestBrake";
import { visitorOf } from "../../../server/visitorOf";

/** 8 Mbit/s are 1000 bytes in a millisecond. */
const MBIT = 8;
const FILE = new Uint8Array(200_000).map((_, index) => index);

async function* readFile(): AsyncGenerator<Uint8Array> {
    for (let at = 0; at < FILE.length; at += 65536) {
        yield FILE.subarray(at, at + 65536);
    }
}

async function download(pacer: DownloadPacer): Promise<{ bytes: Uint8Array; millis: number }> {
    const began = performance.now(), chunks: Uint8Array[] = [];
    for await (const chunk of pacer.pace(readFile())) {
        chunks.push(chunk);
    }
    return { bytes: Buffer.concat(chunks), millis: performance.now() - began };
}

describe("downloads", () => {
    test("are as fast as they can be while nobody plays", async () => {
        const { bytes, millis } = await download(new DownloadPacer(MBIT, () => false));
        expect(Buffer.compare(bytes, FILE)).toBe(0);
        expect(millis).toBeLessThan(100);
        expect((await download(new DownloadPacer(0, () => true))).millis).toBeLessThan(100);
    });

    test("share the limit during a match and arrive complete", async () => {
        const pacer = new DownloadPacer(MBIT, () => true);
        const began = performance.now();
        const all = await Promise.all([download(pacer), download(pacer)]);
        expect(performance.now() - began).toBeGreaterThan(350);
        all.forEach(({ bytes }) => expect(Buffer.compare(bytes, FILE)).toBe(0));
    });

    test("speed up as soon as the match is over", async () => {
        let isPlaying = true;
        setTimeout(() => isPlaying = false, 50);
        expect((await download(new DownloadPacer(1, () => isPlaying))).millis).toBeLessThan(1500);
    });
});

describe("requests", () => {
    test("are answered at once, then late, then not at all", async () => {
        const brake = new RequestBrake(), answers = { now: 0, later: 0, cut: 0 };
        let isLater = false;
        for (let i = 0; i < 3500; i++) {
            brake.pass("203.0.113.1", () => answers[isLater ? "later" : "now"]++, () => answers.cut++);
        }
        isLater = true;
        expect(answers.now).toBeGreaterThanOrEqual(3000);
        expect(answers.now).toBeLessThan(3100);
        expect(answers.now + answers.cut).toBe(3300);
        brake.pass("203.0.113.2", () => answers.now++, () => { });
        expect(answers.now + answers.cut).toBe(3301);
        await Bun.sleep(1100);
        expect(answers.later).toBe(200);
    });

    test("an address that was quiet is forgotten", () => {
        const limits = new AddressLimits(2, 1);
        expect([0, 0, 0].map((now) => limits.take("a", now))).toEqual([true, true, false]);
        limits.forgetOld(1000);
        expect(limits.take("a", 1000)).toBe(true);
        expect(limits.take("a", 1000)).toBe(false);
        limits.forgetOld(3000);
        expect([3000, 3000, 3000].map((now) => limits.take("a", now))).toEqual([true, true, false]);
    });
});

test("all addresses of an IPv6 network are one visitor, every IPv4 address is another", () => {
    expect(visitorOf("2001:db8:1:2::1")).toBe("2001:db8:1:2");
    expect(visitorOf("2001:db8:1:2:ffff:0:0:9")).toBe("2001:db8:1:2");
    expect(visitorOf("2001:db8:1:3::1")).toBe("2001:db8:1:3");
    expect(visitorOf("2001::1:2:3:4:5:6")).toBe("2001:0:1:2");
    expect(visitorOf("2001:db8::")).toBe("2001:db8:0:0");
    expect(visitorOf("::1")).toBe("0:0:0:0");
    ["203.0.113.1", "::ffff:203.0.113.1", "unknown"].forEach((address) => expect(visitorOf(address)).toBe(address));
});
