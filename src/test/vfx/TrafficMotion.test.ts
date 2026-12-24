import { describe, expect, test } from 'bun:test';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { Mover, Roster } from '@/engine/vfx/traffic/Mover';
import { Progress } from '@/engine/vfx/traffic/Progress';
import { Drive } from '@/engine/vfx/traffic/UnitProfile';
import { TestUnit, createProfile } from './trafficFixture';

const createUnit = (id = 1) => new TestUnit(id, createProfile(Drive.Tracks));

describe('Progress', () => {
    test('meets every mark exactly once, however the way is cut into frames', () => {
        const step = 32;
        const start = 13;
        const random = new VfxRandom(7);
        const way = new Progress(start);
        const met: number[] = [];
        let now = start;
        while (now < 5000) {
            const piece = random.chance(0.2) ? 0 : random.range(0, 90);
            way.advance(piece);
            for (let mark = way.first(step); mark <= way.last(step); mark++) {
                met.push(mark);
                expect(now + way.share(mark, step) * piece).toBeCloseTo(mark * step, 5);
            }
            now += piece;
        }
        expect(met).toEqual(Array.from({ length: Math.floor(now / step) }, (_, i) => i + 1));
    });
});

describe('Mover', () => {
    test('reads speed and heading from the picture', () => {
        const unit = createUnit();
        const mover = new Mover(unit);
        for (let i = 0; i < 60; i++) {
            unit.position.x += 10;
            mover.update(1 / 60);
        }
        expect(mover.speed).toBeCloseTo(600, 0);
        expect(mover.dirX).toBeCloseTo(1, 5);
        expect(mover.dirZ).toBeCloseTo(0, 5);
        expect(mover.moving).toBe(true);
    });

    test('notices a start and a stop once each, although units of the match move in steps', () => {
        const unit = createUnit();
        const mover = new Mover(unit);
        let starts = 0;
        let stops = 0;
        const run = (seconds: number, step: number) => {
            for (let frame = 0; frame < seconds * 120; frame++) {
                unit.position.x += frame % 4 ? 0 : step;
                mover.update(1 / 120);
                starts += mover.started ? 1 : 0;
                stops += mover.stopped ? 1 : 0;
            }
        };
        run(1, 0);
        run(1, 20);
        expect([starts, stops]).toEqual([1, 0]);
        run(1, 0);
        expect([starts, stops]).toEqual([1, 1]);
        run(1, 20);
        run(0.2, 0);
        run(1, 20);
        expect([starts, stops]).toEqual([2, 2]);
    });

    test('has no way behind it after a jump', () => {
        const unit = createUnit();
        const mover = new Mover(unit);
        unit.position.x += 5;
        mover.update(1 / 60);
        unit.position.x += 3000;
        mover.update(1 / 60);
        expect(mover.way.length).toBe(0);
        expect(mover.fromX).toBe(unit.position.x);
        expect(mover.speed).toBe(0);
    });
});

describe('Roster', () => {
    test('forgets whoever was not seen and has room for only so many', () => {
        const roster = new Roster(3);
        const see = (...ids: number[]) => {
            for (const id of ids) {
                if (!roster.keep(id)) {
                    roster.add(createUnit(id));
                }
            }
            roster.sweep();
            return [...roster.movers.keys()];
        };
        expect(see(1, 2, 3, 4, 5)).toEqual([1, 2, 3]);
        expect(see(2)).toEqual([2]);
        expect(see(2, 4, 5)).toEqual([2, 4, 5]);
        expect(see()).toEqual([]);
    });
});
