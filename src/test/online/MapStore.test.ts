import { expect, test } from "bun:test";
import { digestMap, encodeMapChunk, nextMapOffset } from "@/network/online/MapTransfer";
import { MapStore } from "../../../server/MapStore";
import type { Session } from "../../../server/Session";
import { CUSTOM_MAP } from "./serverFixture";

test("the way of a map is half done when it is at the server", () => {
    let room = 0;
    const guest = { get writable() { return room-- > 0; }, sendBytes: () => { } } as unknown as Session;
    const store = new MapStore(digestMap(CUSTOM_MAP), CUSTOM_MAP.length);
    expect(store.isWanted).toBe(false);
    store.request(guest);
    expect(store.isWanted).toBe(true);
    expect(store.percentOf(guest)).toBeUndefined();
    store.expect();
    expect(store.percentOf(guest)).toBe(0);

    const percents: number[] = [];
    for (let offset = 0; offset < CUSTOM_MAP.length; offset = nextMapOffset(offset)) {
        store.receive(encodeMapChunk(CUSTOM_MAP, store.digest, offset));
        percents.push(store.percentOf(guest)!);
    }
    expect(percents).toEqual([...percents].sort((one, other) => one - other));
    expect(percents.at(-1)).toBe(50);
    expect(store.isWanted).toBe(false);

    room = 3;
    store.pump(guest);
    expect(store.percentOf(guest)).toBeGreaterThan(50);
    room = Infinity;
    store.pump(guest);
    expect(store.percentOf(guest)).toBeUndefined();
});
