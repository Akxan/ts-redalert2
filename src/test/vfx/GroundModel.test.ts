import { describe, expect, test } from 'bun:test';
import { Coords } from '@/game/Coords';
import { rampHeights } from '@/game/theater/rampHeights';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel, Surface, type GroundObject } from '@/engine/vfx/core/GroundModel';
import { createBuilding, createMap } from './fixture';

const level = Coords.tileHeightToWorld(1);

describe('GroundModel', () => {
    test('matches the corner heights of every ramp type', () => {
        rampHeights.forEach(([near, back, right, front], rampType) => {
            const { map } = createMap(3, (rx, ry) => (rx === 1 && ry === 1 ? { z: 2, rampType } : {}));
            const ground = new GroundModel(map, TheaterType.Temperate);
            const inset = 0.01;
            const at = (fx: number, fz: number) => ground.groundY(256 * (1 + fx), 256 * (1 + fz)) / level - 2;
            expect(at(inset, 1 - inset)).toBeCloseTo(near, 1);
            expect(at(inset, inset)).toBeCloseTo(back, 1);
            expect(at(1 - inset, inset)).toBeCloseTo(right, 1);
            expect(at(1 - inset, 1 - inset)).toBeCloseTo(front, 1);
        });
    });

    test('has no step along the diagonal of a ramp, and slope matches the height', () => {
        rampHeights.forEach((_, rampType) => {
            const { map } = createMap(1, () => ({ rampType }));
            const ground = new GroundModel(map, TheaterType.Temperate);
            for (let position = 16; position < 256; position += 32) {
                expect(ground.groundY(position + 0.01, position)).toBeCloseTo(ground.groundY(position, position + 0.01), 1);
            }
            const slope = { x: 0, y: 0 };
            for (const [x, z] of [[200, 50], [50, 200]]) {
                ground.slope(x, z, slope);
                expect(ground.groundY(x + 4, z) - ground.groundY(x, z)).toBeCloseTo(slope.x * 4, 2);
                expect(ground.groundY(x, z + 4) - ground.groundY(x, z)).toBeCloseTo(slope.y * 4, 2);
            }
        });
    });

    test('follows buildings that are placed and removed', () => {
        const world = createMap(4);
        const ground = new GroundModel(world.map, TheaterType.Temperate);
        const building = createBuilding(3);
        expect(ground.hasRoof(300, 300)).toBe(false);
        world.place(building, [[1, 1], [2, 1]], true);
        expect(ground.roofY(300, 300)).toBeCloseTo(3 * level, 3);
        expect(ground.hasRoof(300, 600)).toBe(false);
        expect(ground.version).toBe(1);
        world.place(building, [[1, 1], [2, 1]], false);
        expect(ground.hasRoof(300, 300)).toBe(false);
    });

    test('ignores units moving around', () => {
        const world = createMap(2);
        const ground = new GroundModel(world.map, TheaterType.Temperate);
        const unit: GroundObject = { isBuilding: () => false, isOverlay: () => false, rules: {}, art: { height: 2 } };
        world.place(unit, [[0, 0]], true);
        expect(ground.version).toBe(0);
        expect(ground.hasRoof(10, 10)).toBe(false);
    });

    test('puts things on top of a high bridge, but not what is below its deck', () => {
        const world = createMap(2, () => ({ terrainType: TerrainType.Water }));
        const ground = new GroundModel(world.map, TheaterType.Temperate);
        const bridge: GroundObject = {
            isBuilding: () => false, isOverlay: () => true, isBridge: () => true, isHighBridge: () => true,
            rules: {}, art: {}, tile: { z: 0 }, tileElevation: 4,
        };
        world.place(bridge, [[0, 0]], true);
        expect(ground.floorY(10, 10, 4.5 * level)).toBeCloseTo(4 * level, 3);
        expect(ground.surfaceAt(10, 10, 4.5 * level)).toBe(Surface.Hard);
        expect(ground.floorY(10, 10, level)).toBe(0);
        expect(ground.isWater(10, 10, level)).toBe(true);
    });

    test('is safe outside the map and stops listening when disposed', () => {
        const world = createMap(2);
        const ground = new GroundModel(world.map, TheaterType.Temperate);
        for (const [x, z] of [[-1, 0], [0, -1], [5000, 0], [0, 5000], [NaN, 0]]) {
            expect(ground.groundY(x, z)).toBe(0);
            expect(ground.hasRoof(x, z)).toBe(false);
            expect(ground.surfaceAt(x, z)).toBe(Surface.Soil);
        }
        ground.dispose();
        expect(world.listeners.size).toBe(0);
    });
});
