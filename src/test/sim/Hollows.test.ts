import { describe, expect, test } from 'bun:test';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { getPuddleDepth } from '@/engine/vfx/terrain/TerrainFlow';
import { getTerrainNoise, hollowNoise, NOISE_SIZE } from '@/engine/vfx/terrain/terrainNoise';
import { createHollows, getPuddleRank, NOISE_SEED } from '@/game/weather/hollows';
import { getPuddleLevel, getPuddlePercent } from '@/game/weather/puddles';

const CELL = 256;
/** Square metres of water that the picture shows on a flat cell of 25. @param share See `getPuddleShare` */
function getOpenWater(rx: number, ry: number, level: number, share: number): number {
    const side = 16;
    let under = 0;
    for (let i = 0; i < side * side; i++) {
        const x = (rx + ((i % side) + 0.5) / side) * CELL, z = (ry + (Math.floor(i / side) + 0.5) / side) * CELL;
        under += getPuddleDepth(level, hollowNoise(x, z) / share, 0) > 0.5 ? 1 : 0;
    }
    return (under * 25) / (side * side);
}

describe('hollows of the ground', () => {
    test('the rules and the picture have the same ones', () => {
        const noise = getTerrainNoise(), hollows = createHollows(new VfxRandom(NOISE_SEED));
        for (let i = 0; i < NOISE_SIZE * NOISE_SIZE; i++) {
            if (noise[i * 4] !== hollows[i]) {
                throw new Error(`Place ${i} differs`);
            }
        }
        // As the shaders read them: both layers from the first channel of the texture.
        const read = (u: number, v: number) => {
            const x = Math.floor(u - 0.5), y = Math.floor(v - 0.5), fx = u - 0.5 - x, fy = v - 0.5 - y;
            const at = (i: number, j: number) => noise[(((x + i) & 255) + ((y + j) & 255) * NOISE_SIZE) * 4] / 255;
            return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
        };
        for (let i = 0; i < 2000; i++) {
            const x = (i * 7919.7) % 50000, z = (i * 1047.3) % 50000;
            expect(hollowNoise(x, z)).toBeCloseTo(0.62 * read(x / 16, z / 16) + 0.38 * read(x / 11.3 + 71, z / 11.3 + 23), 10);
        }
    });

    test('a rank stands for as many cells as every other one', () => {
        const count = new Array(10).fill(0);
        for (let i = 0; i < 10000; i++) {
            const rank = getPuddleRank(i % 100, Math.floor(i / 100));
            expect(rank).toBeWithin(0, 100);
            expect(Number.isInteger(rank)).toBe(true);
            count[Math.floor(rank / 10)]++;
        }
        count.forEach((cells) => expect(cells).toBeWithin(850, 1150));
        expect([[0, 0], [1, 0], [0, 1], [63, 57], [255, 255], [400, 13]].map(([rx, ry]) => getPuddleRank(rx, ry))).toEqual([34, 47, 16, 79, 35, 63]);
    });

    test('who sees a puddle stands on one of the cells that carry current, on grass and on roads', () => {
        // From a shower to soaked ground, see `getWetness` and `hasPuddle`.
        for (const [wetness, mud] of [[0.675, 0], [0.75, 0.1], [0.85, 0.2], [1, 0], [1, 0.3], [1, 0.6], [1, 1], [0.2, 1]]) {
            const level = getPuddleLevel({ wetness, snow: 0, mud }), percent = getPuddlePercent({ wetness, snow: 0, mud });
            expect(percent).toBeWithin(40, 101);
            let seen = 0;
            for (let i = 0; i < 400; i++) {
                const rx = 30 + (i % 20), ry = 70 + Math.floor(i / 20);
                for (const share of [0.7, 1]) {
                    if (getOpenWater(rx, ry, level, share) >= 1) {
                        seen++;
                        expect(getPuddleRank(rx, ry)).toBeLessThan(percent * 0.75);
                    }
                }
            }
            expect(seen).toBeGreaterThan(60);
        }
    });
});
