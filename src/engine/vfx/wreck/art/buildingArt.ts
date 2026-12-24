import type { BodyType } from "../../core/BodyPool";
import type { SpriteRef } from "../../core/SpriteBank";
import { VfxRandom } from "../../core/VfxRandom";
import type { GameShades } from "../cut/GameShades";
import { cutFragments, shatterImage } from "../cut/imageCut";
import type { Steps } from "./ArtCache";
import type { ImageFile } from "./ArtSource";
import type { AtlasShare } from "./AtlasShare";
const FRAGMENT_VIEWS = 3;
const MAX_FRAGMENTS = 8;
const FRAGMENT_SIZE = 11;
const MIN_SLAB = 22;
const MAX_SLAB = 40;
/** An image of a building breaks into about this many slabs. */
const SLABS = 15;
export interface BuildingArt {
    /** Big pieces that fall where they stood, one variant each. */
    slabs?: SpriteRef;
    /** Centre of each slab in screen pixels from the north corner of the footprint. */
    places: readonly (readonly [number, number])[];
    /** Small pieces that fly around. */
    fragments?: BodyType;
}
export interface BuildingCut {
    /** Walls and other things that only burst into fragments. */
    isSmall?: boolean;
    /** Picture to take, the one of the damaged building if left out. */
    frame?: number;
}
/** @param createBody Makes a flying body from the fragments */
export function* cutBuilding(name: string, file: ImageFile, { isSmall, frame = getBattleWornFrame(file) }: BuildingCut, shades: GameShades,
    share: AtlasShare, createBody: (sprite: SpriteRef) => BodyType): Steps<BuildingArt> {
    const random = VfxRandom.fromName(name);
    const image = file.getImage(Math.min(frame, file.numImages - 1));
    const fragments = share.store("wreck.fragments:" + name,
        cutFragments(image, FRAGMENT_SIZE, MAX_FRAGMENTS, FRAGMENT_VIEWS, random, shades), FRAGMENT_VIEWS);
    if (!fragments) {
        return undefined;
    }
    if (isSmall) {
        return { places: [], fragments: createBody(fragments) };
    }
    yield;
    const size = Math.min(MAX_SLAB, Math.max(MIN_SLAB, Math.sqrt((image.width * image.height) / SLABS)));
    const pieces = shatterImage(image, size, random, (color) => shades.shade(color, 0.45, 0.35));
    return {
        slabs: share.store("wreck.slabs:" + name, pieces.map((piece) => piece.canvas), 1),
        places: pieces.map((piece) => [image.x + piece.x - Math.floor(file.width / 2), image.y + piece.y - Math.floor(file.height / 2)] as const),
        fragments: createBody(fragments),
    };
}
/** The second image shows the damaged building. Half of the file are shadows. */
export function getBattleWornFrame(file: ImageFile): number {
    return file.numImages >= 4 ? 1 : 0;
}
