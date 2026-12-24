import { describe, expect, test } from 'bun:test';
import { UnitGlide } from '../../engine/renderable/UnitGlide';

/** A unit in a match that moves by `step` per tick, drawn several times per tick. */
function setUp() {
    const match = { currentTick: 10 };
    const glide = new UnitGlide(match);
    let drawn = { x: 100, y: 0, z: 0 };
    let x = 100;
    const unit = {
        getPosition: () => drawn,
        setPosition: ({ x, y, z }: typeof drawn) => void (drawn = { x, y, z }),
    };
    return {
        match, glide, unit,
        tick(step: number): void {
            if (step) {
                // The match often sets the tile first and then the place on it.
                glide.follow(unit, { x: x - 50, y: 0, z: 0 });
                glide.follow(unit, { x: (x += step), y: 0, z: 0 });
            }
            match.currentTick++;
        },
        draw(progress?: number): number {
            glide.update(0, progress);
            return drawn.x;
        },
    };
}

describe('UnitGlide', () => {
    test('moves a unit evenly from tick to tick', () => {
        const { tick, draw } = setUp();
        const places: number[] = [];
        for (let i = 0; i < 3; i++) {
            tick(12);
            places.push(draw(0), draw(0.25), draw(0.5), draw(0.75));
        }
        expect(places).toEqual([100, 103, 106, 109, 112, 115, 118, 121, 124, 127, 130, 133]);
    });

    test('is never more than a tick behind, however the frames fall', () => {
        const { tick, draw } = setUp();
        for (let i = 1; i < 60; i++) {
            tick(12);
            // One frame per tick, and always right after it.
            expect(draw(0.02)).toBeCloseTo(100 + 12 * (i - 1) + 0.24, 5);
        }
        tick(12);
        tick(12);
        expect(draw(0.5)).toBe(100 + 12 * 60 + 6);
    });

    test('stops where the match has it', () => {
        const { tick, draw } = setUp();
        tick(12);
        draw(0.4);
        tick(0);
        expect(draw(0)).toBe(112);
        expect(draw(0.5)).toBe(112);
    });

    test('jumps with a unit that was put somewhere else, and forgets who is gone', () => {
        const { glide, unit, match, tick, draw } = setUp();
        tick(5000);
        expect(draw(0)).toBe(5100);
        glide.follow(unit, { x: 5110, y: 0, z: 0 });
        match.currentTick++;
        glide.forget(unit);
        expect(draw(1)).toBe(5100);
    });
});
