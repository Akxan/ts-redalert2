import type { Stage } from "./Stage";
import { getSurfaceY, getWaterDepth } from "./surface";
export interface ContaminatedTile {
    rx: number;
    ry: number;
}
interface Spot {
    x: number;
    z: number;
    /** 0 to 1 */
    level: number;
}
const TILE = 256;
const MAX_TILES = 512;
/** Things that rise per second from one tile at full level, and from all together. */
const PER_TILE = 3;
const PER_FIELD = 130;
/** Green motes, blisters and haze above contaminated ground. */
export class RadiationField {
    private spots = new Map<ContaminatedTile, Spot>();
    private list: Spot[] = [];
    private total = 0;
    private due = 0;
    get size(): number {
        return this.spots.size;
    }
    /** @param level 0 to 1, 0 = clean again */
    set(tile: ContaminatedTile, level: number): void {
        const spot = this.spots.get(tile);
        if (level > 0 && (spot || this.spots.size < MAX_TILES)) {
            this.spots.set(tile, { x: tile.rx * TILE, z: tile.ry * TILE, level: Math.min(1, level) });
        }
        else if (level <= 0) {
            this.spots.delete(tile);
        }
        this.total = -1;
    }
    update({ ctx, kinds, isRevealed }: Stage, dt: number): void {
        if (this.total < 0) {
            this.list = [...this.spots.values()];
            this.total = this.list.reduce((sum, spot) => sum + spot.level, 0);
        }
        if (!this.list.length) {
            return;
        }
        const { random, ground, particles, view } = ctx;
        this.due = Math.min(6, this.due + dt * Math.min(PER_FIELD, this.total * PER_TILE));
        for (; this.due >= 1; this.due--) {
            const spot = random.pick(this.list);
            const x = spot.x + random.next() * TILE;
            const z = spot.z + random.next() * TILE;
            const y = getSurfaceY(ctx, x, z);
            if (random.next() > 0.15 + spot.level || !ctx.amount(1) || !view.contains(x, y, z, 20) || ground.hasRoof(x, z) || !isRevealed(x, z)) {
                continue;
            }
            if (random.chance(getWaterDepth(ctx, x, z, y) > 1 ? 0.8 : 0.3)) {
                particles.spawn(kinds.bubble, x, y, z);
            }
            else if (random.chance(0.22)) {
                particles.spawn(kinds.haze, x, y + 14, z);
            }
            else {
                particles.spawn(kinds.spore, x, y + 6, z, random.spread(20), random.range(20, 70), random.spread(20));
            }
        }
    }
    clear(): void {
        this.spots.clear();
        this.list.length = 0;
        this.total = 0;
    }
}
