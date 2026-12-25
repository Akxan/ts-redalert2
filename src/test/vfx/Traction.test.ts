import { describe, expect, test } from 'bun:test';
import { layOn, type Rest } from '@/engine/vfx/traction/resting';
import { MOST_SLIDE, Traction, type Bed } from '@/engine/vfx/traction/Traction';

const REACH = 80;
const PLACES = 5;

/** Lays a hull of 160 world units on the ground with its centre at `x`. */
function rest(ground: (x: number) => number, x: number, slope = 0): Rest {
    const target = { height: 0, slope };
    layOn(Array.from({ length: PLACES }, (_, i) => ground(x + REACH * (i / 2 - 1))), REACH, target);
    return target;
}

describe('layOn', () => {
    /** Flat, then a wall that falls away. */
    const edge = (x: number) => Math.min(0, -x * 0.6);

    test('keeps a hull level on level ground', () => {
        expect(rest(() => 7, 0)).toEqual({ height: 7, slope: 0 });
    });

    test('lets the nose hang over an edge until the centre has passed it', () => {
        const before = rest(edge, -30);
        const after = rest(edge, 30);
        expect(before.height).toBe(0);
        expect(before.slope).toBeWithin(-0.12, 0);
        expect(after.slope).toBeWithin(-0.6, -0.3);
    });

    test('holds the nose up in the air on the way out', () => {
        const wall = (x: number) => Math.min(0, x * 0.6);
        expect(rest(wall, -30, 0.6).slope).toBeWithin(0.3, 0.6);
        expect(rest(wall, 30, 0.6).slope).toBeWithin(0, 0.2);
    });

    test('spans a hollow with both ends', () => {
        const { height, slope } = rest((x) => (Math.abs(x) < 60 ? -40 : 0), 0);
        expect(height).toBe(0);
        expect(slope).toBeCloseTo(0, 9);
    });
});

const FIRM: Bed = { slope: 0, ahead: 0, grip: 0.8, drag: 0.05, loose: 0.4, care: 0 };
const RADIUS = 230;

/** The bowl of a shell with its rim, as the terrain digs it. */
function crater(depth: number) {
    return (x: number) => {
        const r = Math.abs(x) / RADIUS;
        return (r < 1 ? -depth * (1 - r ** 2.4) : 0) + (r > 1.7 ? 0 : 0.27 * depth * Math.exp(-(((r - 1.1) / 0.2) ** 2)));
    };
}

interface Drive {
    ground?: (x: number) => number;
    bed?: Partial<Bed>;
    heft?: number;
    speed?: number;
    burden?: number;
    fps?: number;
    maySlide?: boolean;
    seed?: number;
}

/** Drives from far before the place 0 to far behind it. The match moves 30 times a second, `fps` pictures are drawn. */
function drive({ ground = () => 0, bed, heft = 1, speed = 700, burden = 0, fps = 60, maySlide = true, seed = 5 }: Drive = {}) {
    const traction = new Traction(heft, seed);
    const seen = {
        hardest: 0, ahead: 0, behind: 0, slip: 0, effort: 0, edges: 0, blows: 0, bites: 0, last: 0, finite: true, lock: 0, yaw: 0, spread: 0, slowest: 0,
        most: 1, least: 1, uneven: 0,
    };
    let x = -1500;
    let ticks = 0;
    for (let frame = 1; x < 2200; frame++) {
        const now = Math.floor((frame / fps) * 30);
        const way = ((now - ticks) * speed) / 30;
        ticks = now;
        x += way;
        const at = x + traction.slide;
        const before = traction.slide;
        const { slope } = rest(ground, at, traction.bed.slope);
        const front = at + REACH;
        Object.assign(traction.bed, FIRM, Math.abs(at) < RADIUS * 1.3 ? { loose: 1, ...bed } : {}, { slope, ahead: (ground(front + 60) - ground(front)) / 60 });
        traction.update(1 / fps, way, 0, 45, burden, maySlide);
        seen.ahead = Math.max(seen.ahead, traction.slide);
        seen.behind = Math.min(seen.behind, traction.slide);
        seen.slip = Math.max(seen.slip, traction.slip);
        seen.lock = Math.min(seen.lock, traction.slip);
        seen.yaw = Math.max(seen.yaw, Math.abs(traction.yaw));
        seen.spread = Math.max(seen.spread, Math.abs(traction.trackL - traction.trackR));
        seen.slowest = Math.min(seen.slowest, traction.trackL, traction.trackR);
        seen.effort = Math.max(seen.effort, x > -RADIUS && x < 2 * RADIUS ? traction.effort : 0);
        seen.edges += traction.edge > 0 ? 1 : 0;
        seen.blows += traction.impact > 0 ? 1 : 0;
        seen.hardest = Math.max(seen.hardest, traction.impact);
        seen.bites += traction.bite > 0 ? 1 : 0;
        seen.last = traction.slide;
        const moved = way + traction.slide - before;
        const turns = traction.unroll(moved, 1 / fps) / moved;
        if (moved > 4) {
            seen.most = Math.max(seen.most, turns);
            seen.least = Math.min(seen.least, turns);
        }
        seen.uneven = Math.max(seen.uneven, Math.abs(traction.unroll(moved, 1 / fps, 1) - traction.unroll(moved, 1 / fps, -1)));
        seen.finite &&= [traction.slide, traction.effort, traction.slip, traction.trackL, traction.trackR, traction.yaw].every(Number.isFinite);
    }
    return { ...seen, traction };
}

describe('Traction', () => {
    test('rolls along on level ground without any effort worth mentioning, whatever the frame rate', () => {
        for (const fps of [15, 30, 50, 60, 144]) {
            const { traction, edges, blows, bites } = drive({ fps });
            expect(traction.slide).toBeWithin(-1, 1);
            expect(traction.slip).toBe(0);
            expect(traction.effort).toBeWithin(0.08, 0.25);
            expect(traction.trackL).toBeWithin(600, 800);
            expect(traction.trackR).toBe(traction.trackL);
            expect([edges, blows, bites]).toEqual([0, 0, 0]);
        }
    });

    test('slides into a crater, falls behind on the way out at full throttle, and is back in its place soon after', () => {
        for (const speed of [400, 540, 740]) {
            const { ahead, behind, effort, edges, blows, last } = drive({ ground: crater(90), bed: { grip: 0.6, drag: 0.09 }, speed });
            expect(ahead).toBeWithin(12, MOST_SLIDE);
            expect(behind).toBeWithin(-MOST_SLIDE, -40);
            expect(effort).toBeGreaterThan(0.9);
            expect(edges).toBe(2);
            expect(blows).toBeWithin(1, 3);
            expect(Math.abs(last)).toBeLessThan(1);
        }
    });

    test('hits the bottom harder the faster it is and the deeper the crater', () => {
        const hardest = (speed: number, depth: number) => drive({ ground: crater(depth), bed: { grip: 0.6 }, speed }).hardest;
        expect(hardest(400, 90)).toBeLessThan(hardest(1000, 90));
        expect(hardest(700, 40)).toBeLessThan(hardest(700, 170));
        expect(hardest(700, 10)).toBe(0);
    });

    test('never leaves its place further than a quarter of a tile, on any ground and at any frame rate', () => {
        for (const fps of [7, 20, 60, 240]) {
            for (const grip of [0.1, 0.4, 0.9]) {
                for (const speed of [120, 700, 1400]) {
                    const { ahead, behind, finite } = drive({ ground: crater(190), bed: { grip, drag: 0.3 }, speed, fps, heft: 0.4 });
                    expect({ fps, grip, speed, finite, ahead: ahead <= MOST_SLIDE + 1e-6, behind: behind >= -MOST_SLIDE - 1e-6 })
                        .toEqual({ fps, grip, speed, finite: true, ahead: true, behind: true });
                }
            }
        }
    });

    test('spins in mud more than on dry ground, finds hold again and swings its tail', () => {
        const slips = (grip: number) => [1, 2, 3, 4, 5, 6].reduce((sum, seed) => {
            const { slip, bites, spread, yaw } = drive({ ground: crater(77), bed: { grip, drag: 0.12 }, seed });
            return { slip: sum.slip + slip, bites: sum.bites + bites, spread: Math.max(sum.spread, spread), yaw: Math.max(sum.yaw, yaw) };
        }, { slip: 0, bites: 0, spread: 0, yaw: 0 });
        const mud = slips(0.3);
        const dry = slips(0.75);
        expect(mud.slip).toBeGreaterThan(dry.slip * 1.2);
        expect(mud.bites).toBeGreaterThan(dry.bites);
        expect(mud.spread).toBeGreaterThan(100);
        expect(mud.yaw).toBeWithin(0.01, 0.1);
    });

    test('slides with locked tracks, but these never run backwards', () => {
        for (const seed of [1, 2, 3, 4, 5, 6]) {
            const { lock, slowest } = drive({ ground: crater(110), bed: { grip: 0.3 }, seed });
            expect(lock).toBeLessThan(-0.4);
            expect(slowest).toBeGreaterThan(-40);
        }
    });

    test('its tracks turn as far as it is seen to move, further when they spin and less when the brakes are locked', () => {
        const level = drive();
        expect([level.most, level.least, level.uneven]).toEqual([1, 1, 0]);
        const { most, least, uneven } = drive({ ground: crater(110), bed: { grip: 0.35 } });
        expect(most).toBeGreaterThan(1.5);
        expect(least).toBeWithin(0, 0.6);
        // Only the track without grip races.
        expect(uneven).toBeGreaterThan(1);
    });

    test('labours on a slope that leads up, not on one that leads down', () => {
        const strain = (slope: number, speed = 640) => {
            const traction = new Traction(1, 2);
            Object.assign(traction.bed, FIRM, { slope, loose: 0 });
            for (let i = 0; i < 40; i++) {
                traction.update(1 / 60, speed / 60, 0, 45, 0, true);
            }
            return traction.strain;
        };
        expect(strain(0.4)).toBeWithin(0.6, 1.001);
        expect(strain(0.1)).toBeWithin(0.02, 0.2);
        expect([strain(0), strain(-0.4)]).toEqual([0, 0]);
    });

    test('a load makes the climb harder', () => {
        const hill = (x: number) => Math.min(100, Math.max(0, x * 0.16));
        const climb = (burden: number) => drive({ ground: hill, speed: 540, burden, bed: { grip: 0.9, loose: 0 } });
        expect(climb(1).behind).toBeLessThan(climb(0).behind - 5);
        expect(climb(1).effort).toBeGreaterThan(climb(0).effort + 0.1);
    });

    test('no two passes are the same', () => {
        const pass = (seed: number) => drive({ ground: crater(77), bed: { grip: 0.35 }, seed }).behind;
        expect(new Set([1, 2, 3, 4].map(pass)).size).toBe(4);
    });

    test('nothing slides when nobody moves the picture, but the engine still has to work', () => {
        const { ahead, behind, effort } = drive({ ground: crater(77), maySlide: false });
        expect([ahead, behind]).toEqual([0, 0]);
        expect(effort).toBeGreaterThan(0.6);
    });

    test('comes to rest where the match stops it, on any slope, and lets the engine idle there', () => {
        for (const slope of [0.8, 0.35, -0.5]) {
            const traction = new Traction(1, 3);
            Object.assign(traction.bed, FIRM, { grip: 0.35, loose: 1, slope });
            for (let i = 0; i < 60; i++) {
                traction.update(1 / 60, 700 / 60, 0, 45, 0, true);
            }
            expect(Math.abs(traction.slide)).toBeGreaterThan(10);
            for (let i = 0; i < 120; i++) {
                traction.update(1 / 60, 0, 0, 45, 0, true);
            }
            expect(traction.slide).toBeCloseTo(0, 1);
            expect(traction.slip).toBeCloseTo(0, 3);
            expect(traction.effort).toBeLessThan(0.02);
        }
    });

    test('slides to the outside of a curve that the ground does not hold it in, and comes back', () => {
        const curve = (grip: number) => {
            const traction = new Traction(1, 4);
            let widest = 0;
            Object.assign(traction.bed, FIRM, { grip });
            for (let i = 0; i < 150; i++) {
                traction.update(1 / 60, 700 / 60, i < 40 ? 2.5 : 0, 45, 0, true);
                widest = Math.min(widest, traction.drift);
            }
            return { widest, last: traction.drift };
        };
        const ice = curve(0.12);
        expect(ice.widest).toBeWithin(-MOST_SLIDE / 2 - 1e-6, -8);
        expect(curve(0.9).widest).toBeGreaterThan(ice.widest / 3);
        expect(ice.last).toBeCloseTo(0, 0);
    });

    test('keeps to a smaller room', () => {
        const traction = new Traction(1, 5, 24);
        Object.assign(traction.bed, FIRM, { grip: 0.2, loose: 1, slope: 0.7 });
        let furthest = 0;
        for (let i = 0; i < 90; i++) {
            traction.update(1 / 60, 5, i % 40 < 20 ? 3 : -3, 20, 0, true);
            furthest = Math.max(furthest, Math.abs(traction.slide), 2 * Math.abs(traction.drift));
        }
        expect(furthest).toBeWithin(20, 24 + 1e-6);
    });

    test('one track runs faster in a curve', () => {
        const traction = new Traction(1, 1);
        Object.assign(traction.bed, FIRM);
        for (let i = 0; i < 60; i++) {
            traction.update(1 / 60, 8, 2, 45, 0, true);
        }
        expect(traction.trackR - traction.trackL).toBeCloseTo(180, 5);
    });

    test('forgets everything when it is put somewhere else', () => {
        const { traction } = drive({ ground: crater(77) });
        traction.slide = 30;
        traction.reset();
        expect(traction).toMatchObject({ slide: 0, slideSpeed: 0, effort: 0, slip: 0, yaw: 0, trackL: 0, trackR: 0 });
    });
});
