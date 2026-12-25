import * as THREE from 'three';
import type { VfxContext } from '@/engine/vfx/core/VfxContext';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import type { ViewArea } from '../../camera/ViewArea';
import type { BankLine } from './bankLines';
import type { BankTraits, Trait } from './BankTraits';
import { Find, FIND_VALUES } from './growthPlan';
/** Roughness of the water from which on waves hit so hard that water flies up. */
const LEAST_ROUGH = 0.35;
/** World units between two places along a wall, and values of one: where it is, and the direction from the land to the water. */
const APART = 90, VALUES = 5;
/** Smallest stone in the water that breaks a wave. */
const LEAST_STONE = 13;
/** Seconds between two waves that hit somewhere in the picture, in the strongest storm. */
const PAUSE: readonly [number, number] = [0.1, 0.34];
/** Places that are tried for one wave: most of them are out of sight or in the lee. */
const TRIES = 5;
const place = new THREE.Vector3(), trait: Trait = { edge: 0, gravel: 0, green: 0, town: 0 };
/** In a storm the waves hit walls, edges of earth and stones on the windward side, and water flies up there. */
export class BankSpray {
    private readonly spots: Float32Array;
    private pause = 0;
    private isWanted = false;
    /** @param finds What lies at the banks, see `FIND_VALUES` @param levelAt Height of the water */
    constructor(private readonly ctx: VfxContext, private readonly traits: BankTraits, lines: readonly BankLine[], finds: readonly number[], levelAt: (x: number, z: number) => number) {
        const spots: number[] = [];
        for (const { count, points, normals, ways } of lines) {
            for (let i = 0, next = 0; i < count; i++) {
                const x = points[i * 2], z = points[i * 2 + 1], nx = normals[i * 2], nz = normals[i * 2 + 1];
                if (ways[i] >= next && traits.at(x - nx * 24, z - nz * 24, trait).edge > 0.6 && ctx.ground.indexAt(x, z) >= 0) {
                    next = ways[i] + APART;
                    spots.push(x + nx * 5, levelAt(x + nx * 5, z + nz * 5), z + nz * 5, nx, nz);
                }
            }
        }
        for (let i = 0; i < finds.length; i += FIND_VALUES) {
            const [x, , z, size, , kind] = finds.slice(i, i + FIND_VALUES);
            kind === Find.Stone && size >= LEAST_STONE && spots.push(x, levelAt(x, z), z, 0, 0);
        }
        this.spots = Float32Array.from(spots);
    }
    setQuality(tier: QualityTier): void {
        this.isWanted = tier >= EffectsQuality.Medium;
    }
    /** @param rough How rough the water is, 0..1 */
    update(area: ViewArea, dt: number, rough: number): void {
        const { ctx: { random, wind }, spots } = this;
        this.pause -= dt;
        if (rough < LEAST_ROUGH || this.pause > 0 || !this.isWanted || !spots.length) {
            return;
        }
        this.pause = random.range(...PAUSE) / rough;
        const force = Math.max(1, Math.hypot(wind.x, wind.z));
        for (let n = 0; n < TRIES; n++) {
            const at = Math.min(spots.length / VALUES - 1, Math.floor(random.next() * spots.length / VALUES)) * VALUES, nx = spots[at + 3], nz = spots[at + 4];
            // A stone is hit from every side.
            const facing = nx || nz ? -(nx * wind.x + nz * wind.z) / force : 0.7;
            place.set(spots[at], spots[at + 1], spots[at + 2]);
            if (facing > 0.15 && area.isNear(place, 40)) {
                this.hit(rough * facing * (0.5 + 0.5 * this.traits.openAt(place.x + nx * 200, place.z + nz * 200)), nx, nz);
                return;
            }
        }
    }
    /** Drops fly up, the wind takes them onto the land. @param strength 0..1 */
    private hit(strength: number, nx: number, nz: number): void {
        const { random, kit, particles, wind, signals } = this.ctx, { x, y, z } = place, count = random.round(3 + 11 * strength);
        kit.splash(x, y, z, 0.25);
        for (let i = 0; i < count; i++) {
            const aside = random.spread(26), rise = random.range(120, 260 + 300 * strength), out = random.range(-30, 60);
            particles.spawn(kit.droplet, x - nz * aside, y + 3, z + nx * aside, nx * out + wind.x * 0.3 - nz * aside * 2, rise, nz * out + wind.z * 0.3 + nx * aside * 2, 1);
        }
        if (strength > 0.35 && random.chance(0.3)) {
            signals.splash.emit({ x, y, z, size: 0.65 });
        }
    }
}
