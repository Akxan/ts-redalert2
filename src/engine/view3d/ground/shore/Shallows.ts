import type { TerrainSurface } from '@/engine/vfx/core/Terrain';
import { shoreAt, type ShoreField } from '@/engine/vfx/terrain/water/ShoreField';
import { waterDrop, type NearBank } from '../groundMesh';
import { WATER_DROP } from '../waterShader';
import { ramp } from './BankTraits';
/** Nobody can go where it is deeper, in world units. */
const DEEPEST = 34;
/** World units that the bottom lies below the land, as the shader of the beach draws it. @param way World units from the bank */
export function bedDepth(way: number): number {
    return way > 0 ? 0.35 * way * way / (way + 254) : 0;
}
type Footing = Pick<TerrainSurface, 'reliefAt' | 'waterAt' | 'mudAt'>;
/** The ground as feet and tracks find it: along a bank it goes on below the water. */
export class Shallows implements Footing {
    constructor(private readonly terrain: Footing, private readonly field: ShoreField, private readonly bankAt: (x: number, z: number) => NearBank) { }
    reliefAt(x: number, z: number): number {
        return Math.min(this.terrain.reliefAt(x, z), this.sinkAt(x, z));
    }
    waterAt(x: number, z: number): number {
        return Math.max(this.terrain.waterAt(x, z), this.depthAt(shoreAt(this.field, x, z)));
    }
    /** Below the water nothing sticks to feet and wheels. */
    mudAt(x: number, z: number): number {
        return shoreAt(this.field, x, z) > 0 ? 0 : this.terrain.mudAt(x, z);
    }
    /** World units, 0 or less, from the land down to the bottom, or to the water for what floats on it. */
    sinkAt(x: number, z: number, floats: boolean = false): number {
        const way = shoreAt(this.field, x, z);
        return way > 0 ? -ramp(way, 0, 14) * waterDrop(this.bankAt(x, z), WATER_DROP) - (floats ? 0 : this.depthAt(way)) : 0;
    }
    private depthAt(way: number): number {
        return Math.min(DEEPEST, bedDepth(way));
    }
}
