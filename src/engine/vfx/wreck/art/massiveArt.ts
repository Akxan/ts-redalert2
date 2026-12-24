import { VfxRandom } from "../../core/VfxRandom";
import { choosePaints, Shading, type Core, type PaintSet } from "../solid/paints";
import { createGrain, createPart, range, type Part } from "../solid/Solid";
import { closeBoxes, findBrightColor, type Box, type Middle } from "./boxes";
import type { VoxelList } from "./VoxelList";
/** Something massive wrapped in its picture. Its space is that of `ShellArt`. */
export interface MassiveArt {
    whole: Part;
    paints: PaintSet;
    /** Height of the highest voxel. */
    height: number;
    boxes: readonly Box[];
    middle: Middle;
    /** First tone of the paint that it has inside. */
    inside: number;
}
/**
 * Closes something massive on all sides and colours it.
 * @param pixels All pictures that share its row of colours
 */
export function finishMassive(name: string, list: VoxelList, boxes: readonly Box[], middle: Middle, pixels: ArrayLike<number>, core: Core,
    getColor: (index: number) => number): MassiveArt {
    const { height } = list;
    const bright = findBrightColor(pixels, getColor);
    closeBoxes(boxes, middle, list, bright);
    const paints = choosePaints(pixels, getColor, Shading.Picture, core);
    const { count, places, facings, glow, colors } = list;
    const whole = createPart({
        places, facings, paints: colors.map((color) => paints.tones[color]), grain: createGrain(places.subarray(0, count * 3), VfxRandom.fromName(name)), glow, set: paints,
    }, range(count));
    return { whole, paints, height, boxes, middle, inside: paints.tones[bright] };
}
