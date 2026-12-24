import type { Core } from "../solid/paints";
import type { Steps } from "./ArtCache";
import { countClosing } from "./boxes";
import type { Footprint } from "./footprint";
import { finishMassive, type MassiveArt } from "./massiveArt";
import { wrap, type PlacedImage } from "./shellArt";
import { VoxelList } from "./VoxelList";
const LEVEL = 104.5;
/** World units between the road and the bottom of the deck. */
const THICKNESS = 62;
/** A piece of a bridge as something massive. The footprint is that on the ground or the water below, its `levels` reach up to the road. */
export function* cutDeck(name: string, image: PlacedImage, { width, depth, levels }: Footprint, core: Core, getColor: (index: number) => number): Steps<MassiveArt> {
    const { imageData } = image;
    const top = levels * LEVEL;
    const boxes = [{ x0: 0, x1: width, y0: Math.max(0, top - THICKNESS), y1: top, z0: 0, z1: depth }];
    const list = new VoxelList(imageData.length * 2 + countClosing(boxes));
    wrap(image, new Uint8Array(imageData.length), { x: 0, y: 0, z: 0, width, depth, levels }, list);
    if (!list.count) {
        return undefined;
    }
    yield;
    return finishMassive(name, list, boxes, { x: width / 2, z: depth / 2 }, imageData, core, getColor);
}
