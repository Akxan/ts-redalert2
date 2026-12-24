import { afterEach, beforeEach, expect, test } from 'bun:test';
import { GameAnimationLoop } from '../../engine/GameAnimationLoop';
import { getGraphicsHealth } from '../../engine/gfx/recovery/GraphicsHealth';

const TURN = 100;
const originals = { ...globalThis };
let frame: ((time: number) => void) | undefined;
beforeEach(() => {
    Object.assign(globalThis, {
        requestAnimationFrame: (callback: (time: number) => void) => (frame = callback, 1),
        cancelAnimationFrame: () => { },
        document: { hidden: false, addEventListener() { }, removeEventListener() { } },
    });
});
afterEach(() => {
    const { requestAnimationFrame, cancelAnimationFrame, document } = originals;
    Object.assign(globalThis, { requestAnimationFrame, cancelAnimationFrame, document });
});

test('tells the renderer how much of the turn has passed since the match moved', () => {
    let turns = 0;
    const seen: [turns: number, progress: number][] = [];
    const renderer = { getStats: () => null, update: (_time: number, progress: number) => void seen.push([turns, progress]), render() { }, flush() { } };
    const turnManager = { getTurnMillis: () => TURN, doGameTurn: () => { turns++; return true; }, setErrorState() { } };
    const loop = new GameAnimationLoop({ isObserver: false }, renderer, { audioSystem: { setMuted() { } } }, turnManager, { skipFrames: true });
    loop.start();
    for (let time = 5000; time <= 5400; time += 25) {
        frame!(time);
    }
    loop.stop();
    const places = seen.map(([turn, progress]) => turn + progress);
    // Turns and progress together run as evenly as the clock.
    places.forEach((place, i) => expect(place).toBeCloseTo(places[0] + i / 4, 5));
    expect(turns).toBe(4);
    expect(Math.min(...seen.map(([, progress]) => progress))).toBe(0);
    expect(Math.max(...seen.map(([, progress]) => progress))).toBe(0.75);
});

test('without a graphics card only a match against others goes on, the other one continues where it stopped', () => {
    for (const waitsForPicture of [true, false]) {
        const health = getGraphicsHealth();
        let turns = 0, now = 5000;
        const renderer = { getStats: () => null, update() { }, render() { }, flush() { } };
        const turnManager = { getTurnMillis: () => TURN, doGameTurn: () => { turns++; return true; }, setErrorState() { } };
        const loop = new GameAnimationLoop({ isObserver: false }, renderer, { audioSystem: { setMuted() { } } }, turnManager, { skipFrames: true, waitsForPicture });
        const play = (seconds: number): number => {
            const before = turns;
            for (const end = now + seconds * 1000; now < end; now += 20) {
                frame!(now);
            }
            return turns - before;
        };
        loop.start();
        expect(play(2)).toBe(20);
        health.lose(now);
        const missed = play(30);
        expect(missed).toBe(waitsForPicture ? 0 : 300);
        health.recover();
        // Nothing is made up for in a hurry.
        const next = play(1);
        expect(next).toBeGreaterThanOrEqual(9);
        expect(next).toBeLessThanOrEqual(11);
        loop.stop();
    }
});

test('the seconds in which the first picture after the reset is built are no turns either', () => {
    for (const waitsForPicture of [true, false]) {
        const health = getGraphicsHealth();
        let turns = 0, now = 5000;
        // The picture is back at the end of the frame that shows it.
        const renderer = { getStats: () => null, update() { }, render() { if (isBack) { health.recover(); } }, flush() { } };
        const turnManager = { getTurnMillis: () => TURN, doGameTurn: () => { turns++; return true; }, setErrorState() { } };
        const loop = new GameAnimationLoop({ isObserver: false }, renderer, { audioSystem: { setMuted() { } } }, turnManager, { skipFrames: true, waitsForPicture });
        let isBack = false;
        const play = (milliseconds: number): number => {
            const before = turns;
            frame!(now += milliseconds);
            return turns - before;
        };
        loop.start();
        play(20);
        health.lose(now);
        play(20);
        isBack = true;
        play(20);
        expect(health.isBroken).toBe(false);
        // Drawing it took two seconds. The others in a network match have played on, nobody else has.
        expect(play(2000)).toBe(waitsForPicture ? 0 : 20);
        expect(play(TURN)).toBe(1);
        expect(play(TURN)).toBe(1);
        loop.stop();
    }
});

test('neither a pause nor another speed makes anything jump', () => {
    let turns = 0, turnMillis = TURN;
    const places: number[] = [];
    const renderer = { getStats: () => null, update: (_time: number, progress: number) => void places.push(turns + progress), render() { }, flush() { } };
    const turnManager = { getTurnMillis: () => turnMillis, doGameTurn: () => { turns++; return true; }, setErrorState() { } };
    const loop = new GameAnimationLoop({ isObserver: false }, renderer, { audioSystem: { setMuted() { } } }, turnManager, { skipFrames: true });
    let now = 5000;
    const play = (milliseconds: number): number[] => {
        const before = places.length;
        for (const end = now + milliseconds; now < end; now += 10) {
            frame!(now);
        }
        return places.slice(before);
    };
    loop.start();
    // Every speed and every pause begins at another place within a turn.
    for (const [length, milliseconds] of [[TURN, 430], [TURN / 3, 270], [TURN / Number.EPSILON, 5000], [TURN / 3, 180], [TURN * 2, 710], [TURN / Number.EPSILON, 60], [TURN, 300]]) {
        const before = 10 / turnMillis, last = places.at(-1);
        turnMillis = length;
        const seen = play(milliseconds), step = 10 / length;
        for (const [i, place] of seen.entries()) {
            const previous = i ? seen[i - 1] : last;
            if (previous !== undefined) {
                expect(place - previous).toBeGreaterThanOrEqual(-1e-6);
                // The first picture shows the time before the change as well.
                expect(place - previous).toBeLessThanOrEqual((i ? step : before) + 0.02);
            }
        }
        if (step < 1e-6) {
            expect(seen.at(-1)).toBeCloseTo(seen[0], 5);
        }
    }
    loop.stop();
    expect(turns).toBeGreaterThan(17);
});
