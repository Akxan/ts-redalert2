/** Lamps, traffic lights, signs, poles, loudspeakers, boxes, ore drills and headstones. */
const MAN_MADE = /^(lt_|trff|sign|pole|spkr|boxes|tibtre|hdstn)/i;
/** Most terrain objects are trees, the others rust and carry snow like buildings. */
export function isManMade(terrainName: string): boolean {
    return MAN_MADE.test(terrainName);
}
