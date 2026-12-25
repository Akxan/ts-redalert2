import { giveClothes } from './clothes';
import { giveEars } from './ears';
import { PieceCutter } from './pieces';
import type { PackData } from './readPack';
/** Makes whatever can move on its own a part of its own: in the packs ears, hems, scarves, long hair and aerials are one piece with the body. */
export function loosenParts(pack: PackData): void {
    const cutter = new PieceCutter(pack);
    giveEars(cutter);
    giveClothes(cutter);
    cutter.finish();
}
