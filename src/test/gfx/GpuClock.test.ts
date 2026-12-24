import { expect, test } from 'bun:test';
import { GpuClock } from '@/engine/gfx/GpuClock';

/** A card that needs the same time for every frame and answers at once. */
function start(milliseconds: number) {
    let now = 0, questions = 0;
    const gl = {
        QUERY_RESULT: 1, QUERY_RESULT_AVAILABLE: 2,
        getExtension: () => ({}), createQuery: () => ({}), beginQuery: () => questions++, endQuery() { }, getParameter: () => false,
        getQueryParameter: (_query: unknown, name: number) => name === 2 || milliseconds * 1e6,
    };
    const clock = new GpuClock(gl as unknown as WebGL2RenderingContext, () => now);
    /** @returns The number of questions in this time */
    const draw = (seconds: number): number => {
        const before = questions;
        for (const end = now + seconds * 1000; now < end; now += 20) {
            clock.begin();
            clock.end();
        }
        return questions - before;
    };
    return { clock, draw };
}

test('asks the graphics card nothing in the first seconds, when it has the most to do', () => {
    const { clock, draw } = start(8);
    expect(draw(5)).toBe(0);
    expect(clock.time).toBeUndefined();
    expect(draw(2)).toBeGreaterThan(10);
    expect(clock.time).toBe(8);
});

test('does so again when something else is drawn, and forgets what it knew', () => {
    const { clock, draw } = start(8);
    draw(7);
    clock.rest();
    expect(clock.time).toBeUndefined();
    expect(draw(5)).toBe(0);
    draw(1);
    expect(clock.time).toBe(8);
});
