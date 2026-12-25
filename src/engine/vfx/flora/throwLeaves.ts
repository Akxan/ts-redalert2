import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import type { VfxContext } from "../core/VfxContext";
import { crownOf } from "./crowns";
import { LeafShape } from "./leafKinds";
import { leafSwarm } from "./LeafSwarm";
import { turnColor } from "./TreeLoss";
/** For a tree whose model nobody knows. */
const GREENS = [0x5f7a34, 0x6f8a3a, 0x4c6a2c] as const;
/**
 * A cloud of leaves in the 3D view, for a tree that breaks or falls.
 * @param radius World units around the place in which they appear @param speed To all sides, world units per second @param rise The same upwards
 */
export function throwLeaves({ random, amount }: VfxContext, model: LoadedModel | undefined, count: number, x: number, y: number, z: number, radius: number, speed: number, rise: number): void {
    const crown = model && crownOf(model);
    for (let i = amount(count); i > 0; i--) {
        const k = crown ? random.int(0, crown.count - 1) : 0, shape = crown ? crown.shapes[k] as LeafShape : LeafShape.Leaf;
        leafSwarm.launch(shape, turnColor(crown ? crown.colors[k] : random.pick(GREENS), shape, random.next()),
            x + random.spread(radius), y + random.spread(radius * 0.6), z + random.spread(radius), random.spread(speed), rise * random.range(0.2, 1), random.spread(speed), random);
    }
}
