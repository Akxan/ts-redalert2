import type { GroundZero } from "../../../core/GroundZeros";
import { burnt, type PieceModel } from "../../../core/pieces/LoosePiece";
import type { Piece } from "../../solid/Piece";
import type { Fabric } from "../../sprites/rubbleSprites";
import type { WreckTools } from "../../WreckTools";
import { HEAP_MODELS } from "../../pieces/DebrisTypes";
import { sweepOff, throwOut } from "../blastThrow";
import type { BuildingDeath } from "../BuildingCollapse";
import type { BuildingScene } from "./BuildingScene";
const TILE = 256;
/** Soot on whatever comes out of the fire, of 255, and the share of its heat that is left after one second. */
const BLACK = 225;
const COOLING = 0.62;
/** Rubble swept away from a tile: rows that get thinner and lower outwards. World units, and share of its height that is in the ground. */
const ROWS = [
    { from: 10, to: 170, share: 0.75, deep: [0.35, 0.6] }, { from: 250, to: 430, share: 0.45, deep: [0.5, 0.7] }, { from: 500, to: 820, share: 0.22, deep: [0.62, 0.8] },
] as const;
const KEEP_SECONDS = 172;
/** Seconds in which that comes to rest, the dust hides it. */
const DRIFTING = 0.7;
/** Nothing lies closer to the hole than this, in radii of it. */
const RIM = 1.08;
const BURNT_HEAPS: Record<Fabric, readonly PieceModel[]> = {
    concrete: burnt(HEAP_MODELS.concrete, 0.85), steel: burnt(HEAP_MODELS.steel, 0.85), wood: burnt(HEAP_MODELS.wood, 0.92),
};
/** Long things lie along the way the pressure went. */
const BEAMS: readonly PieceModel[] = burnt([{ model: "PC_BEAM_BURNT", size: 1.9 }, { model: "PC_BEAM_BURNT", size: 1.4 }, { model: "PC_PILLAR", size: 1.5 }], 0.85);
/** In the hole: torn to pieces that come down beyond the rim. Nothing is left where it stood. */
export function tearAway(scene: BuildingScene, zero: GroundZero): void {
    const { random, whole, size } = scene;
    blacken(scene.release(whole, 6 + 3 * size, (spot) => ({
        ...throwOut(zero, spot, random, random.range(60, 900), random.range(0.8, 3)), burn: random.chance(0.5) ? random.range(2, 6) : 0,
    }), 200), 0.9);
    scene.fling(8 * size, () => scene.pickWall(), 1500, 900, zero);
}
/** Around it: pressed flat and swept away, with its foundation broken up. */
export function sweepAway(scene: BuildingScene, zero: GroundZero): void {
    const { random, whole, size } = scene;
    // What is high above the ground gets the full pressure, the rest is held for a moment by its foundation.
    blacken(scene.release(whole, 8 + 4 * size, (spot) => ({
        ...sweepOff(zero, spot, random, 0.35 + 0.65 * Math.min(1, spot.up), random.range(30, 110) + 90 * spot.up, random.range(0.3, 1.4)),
        burn: random.chance(0.3) ? random.range(3, 9) : 0,
    }), 110), 0.5);
    scene.breakYard(zero);
    scene.fling(9 * size, () => scene.pickWall(), 1300, 420, zero);
    scene.glass(14 * size);
    scene.raiseDust(4 * size);
    leaveTrail(scene.tools, scene.end, zero);
}
/** Low rows of black rubble that point away from the centre, with a few fires. */
export function leaveTrail({ ctx, rubble, fires }: WreckTools, { x: left, z: top, width, depth, fabric }: BuildingDeath, zero: GroundZero): void {
    const { random, decals, ground, palette, amount } = ctx;
    const sprite = rubble.heaps[fabric];
    const isFree = (x: number, z: number) => zero.distanceTo(x, z) > zero.core * RIM && !ground.isWater(x, z) && !ground.hasRoof(x, z);
    const lay = (x: number, z: number, models: readonly PieceModel[], deep: number, turn?: number): void => {
        if (isFree(x, z)) {
            decals.add({
                sprite, image: random.int(0, sprite.variants - 1), palette: palette.row("master"), size: 0.7, x, y: ground.groundY(x, z), z,
                seconds: KEEP_SECONDS + random.spread(24), models, deep, turn, rise: DRIFTING,
            });
        }
    };
    for (let x = left + TILE / 2; x < left + width; x += TILE) {
        for (let z = top + TILE / 2; z < top + depth; z += TILE) {
            const { dirX, dirZ } = zero.pushAt(x, z, 0);
            for (const { from, to, share, deep } of ROWS) {
                const away = random.range(from, to), aside = random.spread(80);
                if (amount(share)) {
                    lay(x + dirX * away - dirZ * aside, z + dirZ * away + dirX * aside, BURNT_HEAPS[fabric], random.range(deep[0], deep[1]));
                }
            }
            if (amount(0.6)) {
                const away = random.range(120, 760), aside = random.spread(130);
                lay(x + dirX * away - dirZ * aside, z + dirZ * away + dirX * aside, BEAMS, random.range(0.1, 0.4), Math.atan2(-dirZ, dirX) + random.spread(0.35));
            }
        }
    }
    const tiles = (width * depth) / (TILE * TILE);
    for (let n = Math.min(3, random.round(0.5 + tiles / 5)); n > 0; n--) {
        const { dirX, dirZ } = zero.pushAt(left + width / 2, top + depth / 2, 0), away = random.range(40, 420);
        const x = left + width * random.next() + dirX * away, z = top + depth * random.next() + dirZ * away;
        if (isFree(x, z)) {
            fires.add({ x, y: ground.groundY(x, z) + 14, z, size: random.range(0.5, 1), seconds: random.range(18, 42), isOily: random.chance(0.3) });
        }
    }
}
function blacken(pieces: readonly Piece[], heat: number): void {
    for (const piece of pieces) {
        piece.wear.soot = Math.max(piece.wear.soot, BLACK);
        piece.wear.heat = Math.max(piece.wear.heat, heat * 255);
        piece.cooling = COOLING;
    }
}
