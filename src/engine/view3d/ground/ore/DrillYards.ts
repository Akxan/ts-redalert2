import type { GroundObject } from '@/engine/vfx/core/GroundModel';
import { WORN, type OreCell } from './OreField';
import { noiseAt, smoothstep } from './oreNoise';
const TILE = 256;
/** World units from a drill up to which the earth is dug over, from which on it is only trodden, and where the meadow begins. */
const DUG = 150, TRODDEN = 310, MEADOW = 480;
/** How bare the dug earth is. A few blades are always left. */
const BAREST = 0.9;
/** By how much the outline swings in and out, and the sizes of the noise that makes its bays and frays them. */
const SWINGS = 1.35, BAYS = 11000, FRAYS = 4300;
/** Cells to each side of a drill into which its yard reaches at the most. */
const REACH = 2;
/** Beyond this it ends in any case, before the last of these cells does. */
const ENDS = 360;
interface Yard extends OreCell {
    readonly x: number;
    readonly z: number;
    readonly level: number;
}
/** The ground around the ore drills of the map: they dig it over, and whoever looks after them wears off the grass. */
export class DrillYards {
    private readonly yards = new Map<GroundObject, Yard>();
    static isDrill(object: GroundObject): boolean {
        return !!(object.rules as { spawnsTiberium?: boolean } | undefined)?.spawnsTiberium;
    }
    /** @param level Height of its cell in steps */
    add(drill: GroundObject, rx: number, ry: number, level: number): void {
        this.yards.set(drill, { rx, ry, level, x: (rx + 0.5) * TILE, z: (ry + 0.5) * TILE });
    }
    remove(drill: GroundObject): void {
        this.yards.delete(drill);
    }
    forEachCell(action: (rx: number, ry: number) => void): void {
        for (const { rx, ry } of this.yards.values()) {
            for (let y = ry - REACH; y <= ry + REACH; y++) {
                for (let x = rx - REACH; x <= rx + REACH; x++) {
                    action(x, y);
                }
            }
        }
    }
    /** Worn earth at a place, as `OreField` counts it: 0 meadow, `WORN` trodden, 1 dug bare. @param level Height of the place in steps */
    wornAt(x: number, z: number, level: number): number {
        let most = 0;
        for (const yard of this.yards.values()) {
            const straight = Math.hypot(x - yard.x, z - yard.z);
            if (straight > REACH * TILE || Math.abs(level - yard.level) > 1) {
                continue;
            }
            const away = straight * (1 + SWINGS * (0.68 * noiseAt(x + 700, z, BAYS, 1) + 0.32 * noiseAt(x, z + 300, FRAYS, 0) - 0.5));
            const worn = WORN * (1 - smoothstep(TRODDEN, MEADOW, away)) + (BAREST - WORN) * (1 - smoothstep(DUG, TRODDEN, away));
            most = Math.max(most, worn * (1 - smoothstep(ENDS, REACH * TILE, straight)));
        }
        return most;
    }
}
