import { SIDES } from '@/game/breach/ramps';
import type { RockDamageEvent } from '@/game/event/RockDamageEvent';
import { LEVEL } from './fall/findFallingWalls';
import { rockMap } from './RockMap';
import type { RockScene } from './RockScene';
const TILE = 256;
/** Stages of a wall until it falls, see `RockDamageEvent`. */
const STAGES = 4;
/** For each stage: how far the cells beside it have cracked, one and two cells away. */
const STRAIN = [[], [0.08], [0.3, 0.06], [0.55, 0.24]];
/** Places where dust shoots out of the joints, single stones that fly out, and stones per second that run down for so many seconds. */
const JETS = [0, 2, 4, 7], STONES = [0, 1, 2.4, 4], RATES = [0, 0.7, 1.5, 3], SECONDS = [0, 7, 18, 45];
const upper = [0, 0, 0, 0], lower = [0, 0, 0, 0];
/** Walls that have been hit hard: their fissures grow, dust comes out of them, and small stones run down as a warning. */
export class WallCracks {
    constructor(private readonly scene: RockScene) { }
    crack({ tile: { rx, ry }, direction, stage }: RockDamageEvent): void {
        const { scene } = this, { ctx: { ground, random }, dust, hits, trickle, lines } = scene, outX = -(direction?.x ?? 0), outZ = -(direction?.y ?? 0);
        rockMap.crack(rx, ry, stage / STAGES);
        STRAIN[stage]?.forEach((amount, i) => {
            for (const side of [-1 - i, 1 + i]) {
                rockMap.strain(rx - outZ * side, ry + outX * side, amount);
            }
        });
        // Middle of the wall, between the cell above it and the one at its foot.
        const x = (rx + 0.5 + outX * 0.5) * TILE, z = (ry + 0.5 + outZ * 0.5) * TILE, half = TILE / 2, foot = ground.indexAt(x + outX * half, z + outZ * half);
        const side = SIDES.find(({ dx, dy }) => dx === outX && dy === outZ);
        if (foot < 0 || !side) {
            return;
        }
        // The rock beside it gives way a stage later.
        for (const across of [0, -1, 1]) {
            const besideX = rx - outZ * across, besideY = ry + outX * across, { low, top } = this.measure(besideX, besideY, side);
            top - low > LEVEL * 0.9 && lines.wall(besideX, besideY, outX, outZ, low, top, across ? stage - 1 : stage);
        }
        if (!(scene.isRevealed(x + outX * half, z + outZ * half) || scene.isRevealed(x - outX * half, z - outZ * half))) {
            return;
        }
        const { top, low: floor } = this.measure(rx, ry, side), low = Math.min(top - LEVEL, floor), length = TILE * (stage < 2 ? 0.8 : stage < 3 ? 1.5 : 2.4);
        const pick = () => {
            const along = random.spread(length / 2);
            return { x: x - outZ * along + outX * 6, y: low + (top - low) * random.range(0.15, 0.97), z: z + outX * along + outZ * 6, outX, outZ };
        };
        for (let i = JETS[stage]; i > 0; i--) {
            const { x: px, y: py, z: pz } = pick();
            dust.burst(px, py, pz, outX, outZ, random.range(0.5, 0.8) + stage * 0.1, 1.2 + stage * 0.5);
        }
        for (let i = random.round(STONES[stage]); i > 0; i--) {
            hits.scatter({ ...pick(), force: 0.12 + 0.1 * stage }, 1);
        }
        trickle.start(rx + ry * ground.width, { x, y: top - 8, z, outX, outZ, length, depth: (top - low) * 0.6, rate: RATES[stage], seconds: SECONDS[stage] });
        scene.note('crack', x, (top + low) / 2, z, stage / 3);
    }
    /** @returns Heights of the foot and of the edge of the rock on this side of a cell, the same twice at the border of the map */
    private measure(rx: number, ry: number, { dx, dy, own, other }: typeof SIDES[number]): { low: number; top: number } {
        const { ground } = this.scene.ctx, { width } = ground, index = rx + ry * width, foot = index + dx + dy * width;
        if (!ground.contains(index) || !ground.contains(foot)) {
            return { low: 0, top: 0 };
        }
        ground.corners(index, upper);
        ground.corners(foot, lower);
        return { low: (lower[other[0]] + lower[other[1]]) / 2, top: (upper[own[0]] + upper[own[1]]) / 2 };
    }
}
