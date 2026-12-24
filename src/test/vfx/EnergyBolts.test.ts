import { describe, expect, test } from 'bun:test';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { BoltShape, MAX_BOLT_POINTS, type BoltOptions } from '@/engine/vfx/energy/BoltShape';
import { MAX_BOLT_STROKES, strokeBolt, strokeChrono, strokeLaser, strokeRadiation } from '@/engine/vfx/energy/beams';
import { ELECTRIC, getBeamColors, getLightColor, TOXIC } from '@/engine/vfx/energy/beamColors';
import { PixelStrokes } from '@/engine/vfx/energy/PixelStrokes';
import { ScreenLine, screenRight, screenUp } from '@/engine/vfx/energy/ScreenLine';

const FROM = { x: 1200, y: 180, z: 900 };
const NEAR = { x: 1900, y: 40, z: 1500 };
const RICH: BoltOptions = { forks: 6, strands: 2, twigs: 2, sway: 2, bend: 1 };

function build(to = NEAR, options: BoltOptions = RICH, seed = 7) {
    const shape = new BoltShape();
    shape.build(new VfxRandom(seed), FROM, to, options);
    return shape;
}
const point = ({ points }: BoltShape, index: number) => ({ x: points[index * 3], y: points[index * 3 + 1], z: points[index * 3 + 2] });

describe('BoltShape', () => {
    test('every channel begins at the weapon and ends exactly at the target', () => {
        for (let seed = 1; seed < 40; seed++) {
            const shape = build(NEAR, RICH, seed);
            const channels = shape.branches.slice(0, shape.branchCount).filter(({ level }) => level === 0);
            expect(channels.length).toBe(3);
            for (const { start, count } of channels) {
                const first = point(shape, start);
                const last = point(shape, start + count - 1);
                for (const axis of ['x', 'y', 'z'] as const) {
                    expect(first[axis]).toBeCloseTo(FROM[axis], 2);
                    expect(last[axis]).toBeCloseTo(NEAR[axis], 2);
                }
            }
        }
    });

    test('forks start on the channel they leave', () => {
        const shape = build();
        const [main, ...others] = shape.branches.slice(0, shape.branchCount);
        const onMain = Array.from({ length: main.count }, (_, i) => JSON.stringify(point(shape, main.start + i)));
        const forks = others.filter(({ level }) => level === 1);
        expect(forks.length).toBeGreaterThan(0);
        forks.forEach(({ start }) => expect(onMain).toContain(JSON.stringify(point(shape, start))));
    });

    test('stays within its buffers at any distance', () => {
        const strokes = new PixelStrokes(MAX_BOLT_STROKES * 2, 0);
        for (const reach of [1, 30, 800, 5000, 1e5, 1e7]) {
            for (let seed = 1; seed < 30; seed++) {
                const shape = build({ x: FROM.x + reach, y: FROM.y, z: FROM.z - reach / 2 }, RICH, seed);
                expect(shape.pointCount).toBeLessThanOrEqual(MAX_BOLT_POINTS);
                expect(shape.points.every(Number.isFinite)).toBe(true);
                strokes.begin();
                strokeBolt(strokes, shape, ELECTRIC, 3);
                expect(strokes.count).toBeLessThanOrEqual(MAX_BOLT_STROKES);
            }
        }
    });

    test('a bolt without length is a single short stroke, not NaN', () => {
        const shape = build(FROM);
        expect(shape.branchCount).toBe(1);
        expect(point(shape, 0)).toEqual(FROM);
        expect(point(shape, shape.pointCount - 1)).toEqual(FROM);
    });

    test('strays from the straight line, but not far', () => {
        const right = screenRight(NEAR.x - FROM.x, NEAR.z - FROM.z);
        const up = screenUp(NEAR.x - FROM.x, NEAR.y - FROM.y, NEAR.z - FROM.z);
        const length = Math.hypot(right, up);
        let widest = 0;
        for (let seed = 1; seed < 40; seed++) {
            const shape = build(NEAR, { forks: 0 }, seed);
            for (let i = 0; i < shape.branches[0].count; i++) {
                const { x, y, z } = point(shape, i);
                const side = (screenRight(x - FROM.x, z - FROM.z) * up - screenUp(x - FROM.x, y - FROM.y, z - FROM.z) * right) / length;
                widest = Math.max(widest, Math.abs(side));
            }
        }
        expect(widest).toBeGreaterThan(6);
        expect(widest).toBeLessThan(70);
    });
});

describe('beams', () => {
    /** World positions of both ends of every stroke. */
    function getEnds(stroke: (strokes: PixelStrokes) => void): number[] {
        const strokes = new PixelStrokes(400, 0);
        stroke(strokes);
        strokes.end();
        const { data } = strokes.mesh.geometry.getAttribute('aFrom') as unknown as { data: { array: Float32Array } };
        return [...data.array.subarray(0, strokes.count * 8)];
    }

    test('are finite for a target at the muzzle and at any stage', () => {
        for (const to of [FROM, NEAR]) {
            for (const progress of [0, 0.3, 0.7, 0.99]) {
                for (const values of [
                    getEnds((strokes) => strokeLaser(strokes, FROM, to, ELECTRIC, 2, progress)),
                    getEnds((strokes) => strokeRadiation(strokes, FROM, to, TOXIC, progress, progress)),
                    getEnds((strokes) => strokeChrono(strokes, FROM, to, ELECTRIC, progress, progress)),
                ]) {
                    expect(values.every(Number.isFinite)).toBe(true);
                }
            }
        }
    });

    test('a laser is as long as the way from the weapon to the target', () => {
        const values = getEnds((strokes) => strokeLaser(strokes, FROM, NEAR, ELECTRIC, 1, 0));
        expect(values[0]).toBeCloseTo(FROM.x, 2);
        const lasts = [values.length - 4, values.length - 3, values.length - 2].map((i) => values[i]);
        expect(lasts[0]).toBeCloseTo(NEAR.x, 0);
        expect(lasts[2]).toBeCloseTo(NEAR.z, 0);
    });
});

describe('ScreenLine', () => {
    test('a step aside moves by pixels at right angles to the line', () => {
        const line = new ScreenLine().set(FROM, NEAR);
        const { x, y, z } = line.at(0.5);
        line.at(0.5, 10);
        const right = screenRight(line.x - x, line.z - z);
        const up = screenUp(line.x - x, line.y - y, line.z - z);
        expect(Math.hypot(right, up)).toBeCloseTo(10, 3);
        expect(right * line.dirX + up * line.dirY).toBeCloseTo(0, 3);
    });
});

describe('beam colours', () => {
    test('use the ramps of the effects for the colours of the game', () => {
        expect(getBeamColors(0x00ff00)).toBe(TOXIC);
        expect(getBeamColors(0x80c8ff)).toBe(ELECTRIC);
    });

    test('get lighter towards the core for any colour', () => {
        const sum = (color: number) => (color >> 16) + ((color >> 8) & 255) + (color & 255);
        for (const color of [0x000000, 0xffffff, 0x123456, 0xc040ff, 0xff8000, 0x808080]) {
            const { core, light, bright, dark } = getBeamColors(color);
            expect(sum(core)).toBeGreaterThanOrEqual(sum(light));
            expect(sum(light)).toBeGreaterThanOrEqual(sum(bright));
            expect(sum(bright)).toBeGreaterThanOrEqual(sum(dark));
            expect(core).toBeLessThanOrEqual(0xffffff);
        }
    });

    test('the light on the ground has the hue of the beam', () => {
        expect([0xff0000, 0xffc000, 0x20ff20, 0x3060ff, 0xffffff].map(getLightColor)).toEqual(['blood', 'gold', 'toxic', 'electric', 'steam']);
    });
});
