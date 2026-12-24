import { afterEach, describe, expect, test } from 'bun:test';
import { Film } from '@/engine/vfx/core/OpenWater';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { createSea, SEA, TILE } from './seaFixture';

const X = 14 * TILE;
const Z = 20 * TILE;
/** So many bodies in open water, close to each other. */
function createFeast(bodies: number, { x = X, seed = 1 } = {}) {
    const sea = createSea({ screen: 4000 });
    Object.assign(sea.ctx.random, { state: seed * 7919 });
    const { sprites, water } = sea.ctx;
    for (let i = 0; i < bodies; i++) {
        water.float({
            sprite: sprites.get('sea.lap18'), image: 0, palette: 0, x: x + (i % 3) * 60, y: 0, z: Z + Math.floor(i / 3) * 60,
            vx: 0, vz: 0, weight: 0.6, isFlesh: true, seconds: 70,
        });
    }
    const fish = (sea.module as any).fish;
    const all = () => fish.meals.flatMap((meal: any) => meal.fish);
    return { ...sea, fish, all, sharks: () => all().filter(({ isShark }: any) => isShark) };
}
/** The first feast that a shark comes to. */
function findShark(options: object = {}) {
    for (let seed = 1; seed < 12; seed++) {
        const feast = createFeast(6, { ...options, seed });
        feast.run(14);
        if (feast.sharks().length) {
            return feast;
        }
    }
    return undefined;
}

afterEach(() => getVisualQuality().setDeviceTier(EffectsQuality.High));

describe('Fish', () => {
    test('come to a body, stay around it, and are gone when it is', () => {
        const { fish, all, pieces, run, hasFailed } = createFeast(1);
        run(4);
        expect(fish.count).toBe(0);
        run(16);
        expect(fish.count).toBeGreaterThan(4);
        for (const { x, z, depth } of all()) {
            expect(Math.hypot(x - pieces[0].x, z - pieces[0].z)).toBeLessThan(420);
            expect(depth).toBeLessThan(0.5);
        }
        run(110);
        expect([fish.count, fish.meals.length, hasFailed()]).toEqual([0, 0, false]);
    });
    test('pick at it without moving it away', () => {
        const { pieces, run } = createFeast(1);
        run(12);
        const { x, z } = pieces[0];
        run(12);
        expect(Math.hypot(pieces[0].x - x, pieces[0].z - z)).toBeLessThan(400);
        expect(Math.abs(pieces[0].spin)).toBeLessThan(2);
    });
    test('flee from explosions and from ships', () => {
        for (const disturb of ['blast', 'ship']) {
            const { ctx, fish, module, run } = createFeast(1);
            run(16);
            expect(fish.count).toBeGreaterThan(0);
            if (disturb === 'blast') {
                ctx.signals.blast.emit({ x: X, y: 0, z: Z, power: 1, kind: 'shell' });
            }
            else {
                (module as any).flow.stir = () => 1;
            }
            run(2.5);
            expect(fish.count).toBe(0);
        }
    });
    test('nobody comes to weak devices, to planks, or without the option for blood', () => {
        const { fish, settings, run } = createFeast(1);
        run(16);
        settings.gore.value = false;
        expect(fish.count).toBe(0);
        const wood = createSea();
        wood.drop('plank', 8);
        wood.run(16);
        expect((wood.module as any).fish.meals.length).toBe(0);
        getVisualQuality().setDeviceTier(EffectsQuality.Low);
        const weak = createFeast(6);
        weak.run(16);
        expect(weak.fish.meals.length).toBe(0);
    });
});
describe('Sharks', () => {
    test('come to much flesh on the open sea and take it below', () => {
        const feast = findShark()!;
        const { sharks, pieces, slicks, run } = feast;
        expect(sharks().length).toBe(1);
        const before = pieces.length;
        const blood = slicks.filter(({ film }) => film === Film.Blood).length;
        let isSeen = false;
        let waves = 0;
        feast.ctx.signals.ripple.on(() => waves++);
        run(24, () => {
            isSeen ||= sharks().some(({ depth }: any) => depth < 0.1);
        });
        expect(isSeen).toBe(true);
        expect(waves).toBeGreaterThan(5);
        expect(pieces.length).toBeLessThan(before);
        expect(slicks.filter(({ film }) => film === Film.Blood).length).toBeGreaterThanOrEqual(blood);
    });
    test('do not come to a single body or near the coast', () => {
        for (let seed = 1; seed < 8; seed++) {
            const { sharks, run } = createFeast(1, { seed });
            run(20);
            expect(sharks().length).toBe(0);
        }
        expect(findShark({ x: (SEA - 1.3) * TILE })?.sharks().length).toBeUndefined();
    });
    test('never swim on land', () => {
        const { all, coast, run } = createFeast(4, { x: (SEA - 1) * TILE });
        run(40, () => {
            for (const { x, z, depth } of all()) {
                expect(depth === 1 || coast.isWater(x, z)).toBe(true);
            }
        });
    });
});
