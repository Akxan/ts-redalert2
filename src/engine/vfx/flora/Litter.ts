import { Foliage } from "@/engine/view3d/plants/plantNature";
import { hash } from "@/engine/view3d/things/hash";
import { Surface } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import { LeafShape, mixColors } from "./leafKinds";
import { leafSwarm } from "./LeafSwarm";
import type { LostTree } from "./TreeLoss";
/** Crown of a tree of middle size, world units from the trunk to its edge. */
const USUAL_RADIUS = 170;
/** Leaves lie a little further out than the crown reaches, and most of them close to the trunk. */
const SPREAD = 1.28;
/** What they turn into on the ground. */
const WITHERED = [0x8a6a35, 0x6f4f2a, 0xa37b34, 0x5f4a2b] as const;
/** Share of them that is left where snow lies, and where few leaves stay. */
const ON_SNOW = 0.2;
const FEW = 0.45;
/** Share that stays where it falls. */
const LYING_ON: Partial<Record<Surface, number>> = { [Surface.Water]: 0, [Surface.Snow]: ON_SNOW };
/** Leaves that have always been lying below the trees. They are the same whenever somebody looks, unless the wind has taken them. */
export class Litter {
    constructor(private readonly ctx: VfxContext) { }
    /** A tree comes into the picture. @param below Leaves for one of middle size */
    lay(tree: LostTree, below: number): void {
        const { ctx: { ground, random, weather } } = this, { sway: { figure: { place, scale }, nature }, crown, home } = tree;
        const radius = crown.radius * scale;
        if (tree.below < 0) {
            const share = nature.foliage === Foliage.Leaves ? 1 : nature.foliage === Foliage.Needles ? FEW : FEW / 2;
            tree.below = Math.round(below * share * Math.min(1.6, Math.max(0.35, radius / USUAL_RADIUS)) * (1 - (1 - ON_SNOW) * Math.min(1, weather.snow * 1.5)));
        }
        const seedX = Math.round(place.x), seedZ = Math.round(place.z);
        for (let i = 0; i < tree.below; i++) {
            const angle = hash(seedX, seedZ, i * 4 + 11) * Math.PI * 2, away = radius * SPREAD * Math.sqrt(hash(seedX, seedZ, i * 4 + 12)) * (0.5 + 0.5 * hash(seedX, seedZ, i * 4 + 13));
            const x = place.x + Math.cos(angle) * away, z = place.z + Math.sin(angle) * away, y = ground.groundY(x, z);
            const chance = hash(seedX, seedZ, i * 4 + 14), k = Math.floor(chance * crown.count);
            if (chance > (LYING_ON[ground.surfaceAt(x, z)] ?? 1) || ground.hasRoof(x, z) || ground.isAwash(x, z, y)) {
                continue;
            }
            const shape = crown.shapes[k] as LeafShape, color = shape === LeafShape.Twig || shape === LeafShape.Petal ? crown.colors[k]
                : mixColors(crown.colors[k], WITHERED[Math.floor(chance * 97) % WITHERED.length], Math.min(1, 0.25 + 1.1 * hash(seedX, seedZ, i * 4 + 15)));
            leafSwarm.lay(shape, color, x, y, z, random, home);
        }
    }
}
