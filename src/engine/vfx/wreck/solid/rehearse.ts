import { VfxRandom } from "../../core/VfxRandom";
import { cutSolid, shatterSolid } from "./carve";
import { DIRECTIONS } from "./directions";
import { drawPiece } from "./drawPiece";
import { createFrame } from "./frame";
import { choosePaints, Shading } from "./paints";
import { Piece } from "./Piece";
import { createRooms } from "./rooms";
import { fromDirection } from "./rotation";
import { Solid } from "./Solid";
const VOXELS = 6000;
/** Half of the box they lie in. */
const SPREAD = 30;
const SIZE = 128;
const WEARS = [0, 0.3];
const medleys = new Map<Shading, Solid>();
/**
 * Draws and cuts voxels of all kinds for nobody while there is time. Browsers are slow at whatever they do for the first time,
 * and that must not be in the moment in which several buildings fall.
 */
export function* rehearse(): Generator<undefined, void, undefined> {
    const picture = new Uint8Array(SIZE * SIZE);
    for (const shading of [Shading.Model, Shading.Picture]) {
        const solid = medleys.get(shading) ?? createMedley(shading);
        medleys.set(shading, solid);
        for (const wear of WEARS) {
            yield;
            const piece = new Piece({
                members: [{ solid, x: 0, y: 0, z: 0 }], row: 0, rotation: fromDirection(wear * 90), x: 0, y: 0, z: 0, soot: wear, heat: wear, floor: -99, isHeld: true,
            });
            Object.assign(piece.wear, { gone: wear * 90, snow: wear * 99 });
            drawPiece(piece, SIZE, SIZE, picture, 0, SIZE);
        }
    }
    const random = VfxRandom.fromName("rehearsal");
    const solid = medleys.get(Shading.Picture)!;
    const shell = { solid, center: { x: 0, y: 0, z: SPREAD } };
    yield;
    cutSolid(solid, { x: 0, y: 0, z: 1, distance: 0, ragged: 3, glow: 0 }, random);
    yield;
    shatterSolid(solid, 9, random);
    yield;
    createFrame(SPREAD * 2, SPREAD * 2, SPREAD * 2, shell, random);
    yield;
    createRooms([{ axis: 0, at: 0, from: -SPREAD, to: SPREAD }], SPREAD * 2, shell, random);
}
/** One in which every branch of the drawing has something to do. */
function createMedley(shading: Shading): Solid {
    const random = VfxRandom.fromName("medley");
    const pick = (count: number) => Uint8Array.from({ length: VOXELS }, () => random.int(0, count - 1));
    const colors = Uint8Array.from({ length: 256 }, (_, index) => index);
    const set = choosePaints(colors, (index) => index * 0x010101, shading, "stone");
    return new Solid(Float32Array.from({ length: VOXELS * 3 }, () => random.spread(SPREAD)), pick(DIRECTIONS), pick(256), pick(256), pick(256), set);
}
