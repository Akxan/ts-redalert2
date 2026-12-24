import { afterEach, expect, test } from 'bun:test';
import { findHomes } from '@/tools/live/homes';
import { LiveBridge, NoServiceError } from '@/tools/live/LiveBridge';
import { planWave, shortenName, type EventKind, type LiveEvent, type LiveStatus } from '@/tools/live/liveEvents';
const say = (kind: EventKind, details: Partial<LiveEvent> = {}): LiveEvent => ({ id: '1', kind, cmd: '', timestamp: 0, ...details });
const count = (event: LiveEvent) => Object.values(planWave(event)?.units ?? {}).reduce((sum, number) => sum + number, 0);
const { fetch: realFetch } = globalThis;
afterEach(() => {
    globalThis.fetch = realFetch;
});
test('what costs nothing helps red, what costs something helps blue, and more brings more', () => {
    for (const kind of ['room-enter', 'like', 'live-start'] as const) {
        expect(planWave(say(kind))!.side).toBe('red');
    }
    for (const kind of ['gift', 'guard', 'super-chat', 'live-end'] as const) {
        expect(planWave(say(kind))!.side).toBe('blue');
    }
    const gifts = [100, 500, 2000].map((totalPrice) => count(say('gift', { totalPrice })));
    expect(gifts).toEqual([...gifts].sort((a, b) => a - b));
    expect(new Set(gifts).size).toBe(3);
    expect(planWave(say('gift', { price: 250, giftNum: 2 }))).toEqual(planWave(say('gift', { totalPrice: 500 })));
    expect(count(say('like', { likeCount: 5000 }))).toBe(5);
    expect(count(say('like', { likeCount: 0 }))).toBe(1);
    expect(planWave(say('unknown'))).toBeUndefined();
});
test('viewers choose their side with a word, and a tank with another one', () => {
    for (const [message, side] of [['红军 上上上', 'red'], ['蓝军 冲锋', 'blue'], ['下路', 'blue'], ['go BLUE', 'blue'], ['hello', 'red']]) {
        expect(planWave(say('danmaku', { message }))!.side).toBe(side as 'red');
    }
    expect(planWave(say('danmaku', { message: '蓝军坦克' }))!.units.light).toBe(1);
    expect(planWave(say('danmaku', { message: '蓝军' }))!.units.light).toBeUndefined();
});
test('names of viewers fit over a soldier', () => {
    expect(shortenName('  A \n very long name of somebody ')).toBe('A very lon');
    expect(shortenName(undefined)).toBe('');
});
test('the bases lie above each other in the picture, not further apart than necessary, the upper one first', () => {
    const top = { x: 30, y: 30 }, middle = { x: 52, y: 54 }, bottom = { x: 66, y: 68 }, left = { x: 20, y: 60 }, right = { x: 62, y: 20 };
    expect(findHomes([bottom, middle, top])).toEqual([top, middle]);
    // Side by side is no up and down, and next door leaves no room for a battle.
    expect(findHomes([left, right, bottom])).toEqual([left, bottom]);
    expect(findHomes([{ x: 32, y: 33 }, bottom, top])).toEqual([{ x: 32, y: 33 }, bottom]);
    expect(findHomes([right, left])).toHaveLength(2);
    expect(findHomes([top])).toBeUndefined();
});
test('bases that are too far apart for one picture move towards each other', () => {
    const [upper, lower] = findHomes([{ x: 30, y: 30 }, { x: 130, y: 110 }])!;
    expect(lower.x + lower.y - upper.x - upper.y).toBeGreaterThan(70);
    expect(lower.x + lower.y - upper.x - upper.y).toBeLessThan(82);
    // On the straight way between the two places.
    expect(Math.abs((upper.y - 30) / (upper.x - 30) - 0.8)).toBeLessThan(0.05);
    expect(upper.x - 30).toBe(130 - lower.x);
});
test('without the live service the page simulates the viewers itself', async () => {
    // Servers of web pages send their start page for addresses they do not know.
    globalThis.fetch = (async () => new Response('<!doctype html>')) as unknown as typeof fetch;
    const events: LiveEvent[] = [], bridge = new LiveBridge({ onStatus: () => { }, onEvent: (event) => events.push(event), onLoss: () => { } });
    expect(await bridge.open()).toBe(false);
    expect(bridge.isOpen).toBe(false);
    await bridge.simulate('like', { uname: 'A', likeCount: 2 });
    await bridge.simulate('guard', {});
    expect(events.map(({ kind }) => kind)).toEqual(['like', 'guard']);
    expect(events[0].likeCount).toBe(2);
    expect(events[0].id).not.toBe(events[1].id);
    expect(bridge.connect({ mode: 'live' })).rejects.toBeInstanceOf(NoServiceError);
    globalThis.fetch = (async () => {
        throw new TypeError('no network');
    }) as unknown as typeof fetch;
    expect(await bridge.open()).toBe(false);
});
test('what the service complains about reaches the visitor', async () => {
    const seen: LiveStatus[] = [], bridge = new LiveBridge({ onStatus: (status) => seen.push(status), onEvent: () => { }, onLoss: () => { } });
    globalThis.fetch = (async () => Response.json({ error: 'wrong code' }, { status: 400 })) as unknown as typeof fetch;
    expect(bridge.connect({ mode: 'live' })).rejects.toThrow('wrong code');
    expect(seen).toHaveLength(0);
});
