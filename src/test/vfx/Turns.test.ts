import { describe, expect, test } from 'bun:test';
import { Turns } from '@/engine/vfx/core/Turns';

/** Turns of both halves within a second at this rate, after it has gone on for a while, and frames in which both had one. */
function count(rate: number): { first: number; second: number; both: number } {
    const turns = new Turns(), found = { first: 0, second: 0, both: 0 };
    for (let i = 0; i < rate * 3; i++) {
        turns.advance(1 / rate);
        if (i >= rate * 2) {
            const first = turns.has(0), second = turns.has(1);
            found.first += Number(first);
            found.second += Number(second);
            found.both += Number(first && second);
        }
    }
    return found;
}

describe('Turns', () => {
    test('everybody has one in every frame at 60 Hz and below', () => {
        for (const rate of [24, 30, 45, 60, 75]) {
            expect(count(rate)).toEqual({ first: rate, second: rate, both: rate });
        }
    });
    test('a fast screen gives each half one in every second frame, never both together', () => {
        expect(count(120)).toEqual({ first: 60, second: 60, both: 0 });
        expect(count(144)).toEqual({ first: 72, second: 72, both: 0 });
        expect(count(240)).toEqual({ first: 60, second: 60, both: 0 });
    });
    test('one slow frame changes nothing, and what is urgent is seen by everybody at once', () => {
        const turns = new Turns();
        for (let i = 0; i < 200; i++) {
            turns.advance(1 / 120);
        }
        turns.advance(0.2);
        expect(turns.has(0) && turns.has(1)).toBeFalse();
        turns.advance(1 / 120, true);
        expect(turns.has(0) && turns.has(1)).toBeTrue();
    });
    test('what waits is on its way in every frame, by the same part of it', () => {
        for (const [rate, parts] of [[60, [1, 1, 1, 1]], [120, [0.5, 1, 0.5, 1]], [240, [0.25, 0.5, 0.75, 1]]] as const) {
            const turns = new Turns(), shares: number[] = [];
            for (let i = 0; i < rate * 3; i++) {
                turns.advance(1 / rate);
                shares.push(turns.share(1));
            }
            const last = shares.lastIndexOf(1) + 1;
            expect(shares.slice(last - parts.length, last)).toEqual([...parts]);
        }
    });
    test('nothing stops on its way when the pace changes or something urgent happens', () => {
        const turns = new Turns();
        // Steps that were made, and how far one sees them.
        let steps = 0, shown = 0;
        for (let i = 0; i < 1200; i++) {
            const rate = i < 300 ? 120 : i < 600 ? 60 : i < 900 ? 240 : 120;
            turns.advance(1 / rate, i % 97 === 50);
            steps += Number(turns.has(0));
            const now = steps - 1 + turns.share(0);
            expect(now).toBeGreaterThan(shown);
            shown = now;
        }
    });
});
