import { describe, expect, test } from 'bun:test';
import { Excavation } from '@/game/breach/Excavation';
import { DIRECTIONS, findWall, isEdge } from '@/game/breach/findCut';
import { findReach } from '@/game/breach/findReach';
import { GroundPlan, Loose } from '@/game/breach/GroundPlan';
import type { Direction } from '@/game/breach/groundTypes';
import { findRamp } from '@/game/breach/ramps';
import { Prng } from '@/game/Prng';
import { type CellSpec, createTiles } from './breachFixture';

const SIZE = 32;
const MIDDLE = SIZE / 2;
const no = () => false, yes = () => true;
function dig(spec: (rx: number, ry: number) => CellSpec, { isHeld = no, isOccupied = no }: { isHeld?: (index: number) => boolean; isOccupied?: () => boolean } = {}): Excavation {
    return new Excavation({ plan: new GroundPlan(createTiles(SIZE, spec)), isHeld, isFixed: no, isLand: yes, isWater: no, isOccupied });
}
const walk = (plan: GroundPlan, x: number, y: number) => findReach({ plan, isLand: yes, isWater: no }, plan.indexOf(x, y));
/** Every shape is one that the game has a ramp for. */
function check({ plan }: Excavation): void {
    plan.changed.forEach(({ corners }) => expect(findRamp(corners)).toBeDefined());
}
function findEdge(plan: GroundPlan, direction: Direction): { x: number; y: number } | undefined {
    for (let i = 0; i < SIZE; i++) {
        const x = direction.x ? (direction.x > 0 ? i : SIZE - 1 - i) : MIDDLE, y = direction.y ? (direction.y > 0 ? i : SIZE - 1 - i) : MIDDLE;
        if (plan.indexOf(x - direction.x, y - direction.y) >= 0 && findWall(plan, x, y, direction)) {
            return { x, y };
        }
    }
    return undefined;
}

describe('a cliff that gives way', () => {
    for (const direction of DIRECTIONS) {
        const inside = (x: number, y: number) => (direction.x ? (x - MIDDLE + 0.5) * direction.x : (y - MIDDLE + 0.5) * direction.y);
        for (const height of [2, 3, 4, 5, 6, 8]) {
            test(`${height} levels high, facing ${-direction.x},${-direction.y}`, () => {
                const ground = dig((x, y) => ({ z: inside(x, y) > 0 ? height : 0 })), { plan } = ground;
                const low = { x: MIDDLE - 10 * direction.x, y: MIDDLE - 10 * direction.y }, edge = findEdge(plan, direction)!;
                expect(walk(plan, low.x, low.y).size).toBe(SIZE * SIZE / 2);
                const { cut } = ground.open(edge.x, edge.y, direction, 1)!;
                expect(cut.edges.length).toBe(3);
                expect(walk(plan, low.x, low.y).size).toBe(SIZE * SIZE);
                check(ground);
                for (let step = 0; step < 6; step++) {
                    expect(ground.advance(cut)).toBeDefined();
                    expect(walk(plan, low.x, low.y).size).toBe(SIZE * SIZE);
                    check(ground);
                }
                // The way behind the slope is flat, clean and as low as the ground in front.
                expect(plan.changed.get(plan.indexOf(edge.x, edge.y))).toMatchObject({ corners: [0, 0, 0, 0], loose: Loose.Cleared });
            });
        }
    }
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        test(`in steps along the diagonal ${sx},${sy}`, () => {
            const ground = dig((x, y) => ({ z: (x - MIDDLE) * sx + (y - MIDDLE) * sy > 0 ? 4 : 0 })), { plan } = ground;
            for (const direction of [{ x: sx, y: 0 }, { x: 0, y: sy }] as Direction[]) {
                const edge = findEdge(plan, direction)!, { cut } = ground.open(edge.x, edge.y, direction, 1)!;
                expect(cut.edges.length).toBe(3);
                expect(walk(plan, MIDDLE - 9 * sx, MIDDLE - 9 * sy).size).toBe(SIZE * SIZE);
                check(ground);
                while (ground.advance(cut) && cut.progress < 9) {
                    check(ground);
                }
            }
        });
    }
    test('leaves the rest of the cliff alone', () => {
        const ground = dig((x) => ({ z: x >= MIDDLE ? 4 : 0 }));
        ground.open(MIDDLE, 8, { x: 1, y: 0 }, 1);
        expect([...ground.plan.changed.keys()].every((index) => Math.abs(Math.floor(index / SIZE) - 8) <= 3)).toBe(true);
        expect(isEdge(ground.plan, MIDDLE, 8)).toBe(false);
        expect(isEdge(ground.plan, MIDDLE, 12)).toBe(true);
    });
});

describe('a way through high ground', () => {
    for (let width = 1; width <= 9; width++) {
        test(`${width} cells wide`, () => {
            const ground = dig((x) => ({ z: x >= MIDDLE && x < MIDDLE + width ? 4 : 0 })), { plan } = ground;
            const { cut } = ground.open(MIDDLE, 10, { x: 1, y: 0 }, 1)!;
            let steps = 0;
            for (; !ground.findBackWall(cut); steps++) {
                expect(walk(plan, 0, 0).has(plan.indexOf(SIZE - 1, 0))).toBe(false);
                expect(ground.advance(cut)).toBeDefined();
                check(ground);
            }
            // One cell of the top is left between both slopes, so that whoever is up there still gets down.
            expect(steps).toBe(Math.max(0, width - 3));
            const { x, y, direction } = ground.findBackWall(cut)!, back = ground.open(x, y, direction, 1)!.cut;
            expect(walk(plan, 0, 0).has(plan.indexOf(SIZE - 1, 0))).toBe(true);
            check(ground);
            for (const one of width % 2 ? [cut, back] : [back, cut]) {
                while (ground.advance(one)) {
                    expect(walk(plan, 0, 0).has(plan.indexOf(SIZE - 1, 0))).toBe(true);
                    check(ground);
                }
            }
            // At last the way is level from one side to the other.
            for (let place = MIDDLE - 3; place < MIDDLE + width + 3; place++) {
                expect(plan.readCorners(plan.indexOf(place, 10))).toEqual([0, 0, 0, 0]);
            }
        });
    }
    test('ends at higher ground on the other side with a slope', () => {
        const ground = dig((x) => ({ z: x < MIDDLE ? 0 : x < MIDDLE + 6 ? 8 : 3 })), { plan } = ground;
        const { cut } = ground.open(MIDDLE, 10, { x: 1, y: 0 }, 1)!;
        while (ground.advance(cut)) {
            const wall = ground.findBackWall(cut);
            wall && ground.open(wall.x, wall.y, wall.direction, 1);
            check(ground);
        }
        expect(walk(plan, 0, 0).has(plan.indexOf(SIZE - 1, 0))).toBe(true);
        expect(plan.readCorners(plan.indexOf(MIDDLE + 5, 10))).toEqual([2, 2, 3, 3]);
    });
});

describe('ground that must not move', () => {
    test('a building on the edge holds its part of the cliff', () => {
        const held = MIDDLE + 11 * SIZE;
        const ground = dig((x) => ({ z: x >= MIDDLE ? 4 : 0 }), { isHeld: (index) => index === held });
        const { cut } = ground.open(MIDDLE, 10, { x: 1, y: 0 }, 1)!;
        expect(cut.column).toBe(8);
        expect(cut.edges.length).toBe(3);
        expect(ground.plan.changed.has(held)).toBe(false);
    });
    test('a building behind the edge stops the slope until it is gone', () => {
        let isStanding = true;
        const ground = dig((x) => ({ z: x >= MIDDLE ? 4 : 0 }), { isHeld: (index) => isStanding && index === MIDDLE + 4 + 10 * SIZE });
        const { cut } = ground.open(MIDDLE, 10, { x: 1, y: 0 }, 1)!;
        while (ground.advance(cut)) {
            check(ground);
        }
        expect(cut.progress).toBe(2);
        isStanding = false;
        expect(ground.advance(cut)).toBeDefined();
    });
    test('rubble does not cover what stands below', () => {
        const held = MIDDLE - 1 + 10 * SIZE;
        const ground = dig((x) => ({ z: x >= MIDDLE ? 4 : 0 }), { isHeld: (index) => index === held });
        expect(ground.open(MIDDLE, 10, { x: 1, y: 0 }, 1)).toBeDefined();
        expect(ground.plan.readCorners(held)).toEqual([0, 0, 0, 0]);
    });
});

describe('nobody is locked in', () => {
    const pocket = (x: number, y: number) => ({ z: Math.max(Math.abs(x - MIDDLE), Math.abs(y - MIDDLE)) <= 3 ? 0 : 4 });
    test('a cut out of a pit keeps a slope while somebody is there', () => {
        const ground = dig(pocket, { isOccupied: yes }), { plan } = ground;
        const { cut } = ground.open(MIDDLE + 4, MIDDLE, { x: 1, y: 0 }, 1)!;
        while (ground.advance(cut)) {
            expect(walk(plan, MIDDLE, MIDDLE).size).toBeGreaterThan(SIZE * SIZE - 60);
        }
        expect(cut.progress).toBeLessThan(cut.limit);
    });
    test('and goes on to the end when it is empty', () => {
        const ground = dig(pocket);
        const { cut } = ground.open(MIDDLE + 4, MIDDLE, { x: 1, y: 0 }, 1)!;
        while (ground.advance(cut));
        expect(cut.progress).toBe(cut.limit);
    });
});

test('only cells that touch each other have a step between them, all others can be asked for as well', () => {
    const { plan } = dig((x, y) => ({ z: x >= MIDDLE ? 4 : Number(y >= MIDDLE) * 2 })), start = plan.indexOf(MIDDLE - 1, MIDDLE - 1);
    for (let y = -1; y < SIZE; y++) {
        for (let x = -1; x < SIZE; x++) {
            const wayX = x - MIDDLE + 1, wayY = y - MIDDLE + 1, isBeside = Math.max(Math.abs(wayX), Math.abs(wayY)) === 1;
            expect([x, y, plan.findStep(start, plan.indexOf(x, y))]).toEqual([x, y, !isBeside ? 0 : wayX === 1 ? 4 : wayY === 1 ? 2 : 0]);
            expect(plan.findStep(plan.indexOf(x, y), start)).toBe(plan.findStep(start, plan.indexOf(x, y)));
        }
    }
});
test('hits in any order on rough land', () => {
    const random = Prng.factory('7', 1);
    for (let round = 0; round < 60; round++) {
        const hills = Array.from({ length: 7 }, () => ({
            x: random.generateRandomInt(0, SIZE), y: random.generateRandomInt(0, SIZE), size: random.generateRandomInt(2, 9),
            z: 4 * random.generateRandomInt(0, 3), isRound: random.generateRandomInt(0, 1) === 1,
        }));
        const ground = dig((x, y) => {
            const hill = hills.find((one) => (one.isRound
                ? Math.abs(x - one.x) + Math.abs(y - one.y) <= one.size
                : Math.max(Math.abs(x - one.x), Math.abs(y - one.y)) <= one.size));
            return { z: hill?.z ?? 4 };
        }, { isOccupied: yes });
        for (let hit = 0; hit < 40; hit++) {
            const x = random.generateRandomInt(1, SIZE - 2), y = random.generateRandomInt(1, SIZE - 2), direction = DIRECTIONS[random.generateRandomInt(0, 3)];
            const isOpened = findWall(ground.plan, x, y, direction) && ground.open(x, y, direction, random.generateRandomInt(0, 4));
            if (!isOpened && ground.cuts.length) {
                const cut = ground.cuts[random.generateRandomInt(0, ground.cuts.length - 1)];
                ground.advance(cut);
                const wall = ground.findBackWall(cut);
                wall && ground.open(wall.x, wall.y, wall.direction, 1);
            }
            check(ground);
        }
        // The shape does not depend on the order of the cuts.
        const { plan, cuts } = ground, list = (order: typeof cuts) => [...plan.compute(order, no)].sort(([a], [b]) => a - b);
        expect(list([...cuts].reverse())).toEqual(list(cuts));
    }
});
