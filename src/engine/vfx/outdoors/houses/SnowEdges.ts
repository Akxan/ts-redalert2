import type { VfxContext } from "../../core/VfxContext";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import type { Point } from "../../life/Facade";
import { LUMP_COLUMNS, type House } from "./House";
import { DEEPEST, isModelShape, type ModelEave } from "./ModelRoof";
/** Pieces of snow and icicles at once by quality level from Minimal to Ultra. */
const MOST_ROLLS = [0, 0, 160, 420, 800, 1200];
const MOST_ICICLES = [0, 0, 100, 420, 900, 1500];
/** By how much snow and icicles give way in a second as long as there are more of them than that. */
const GIVING_WAY = 0.5;
/** Thickness of the snow on a parapet, that of a wide roof is 1, and how much of it is left where an edge ends. */
const THIN = 0.5;
const END = 0.5;
const THINNEST = 0.03;
/** Places for icicles per piece of snow, and the share of them where one hangs below a steep roof. */
const PLACES = 2;
const ICICLES = 0.55;
/** Where there are too many of them, those go first whose number is so close below the limit. They shrink before that. */
const LEAVING = 0.12;
/** World units: the longest icicle, the shortest one that is drawn, and steps of its length. */
const LONGEST = 46;
const SHORTEST = 5;
const STEP = 0.5;
/** Share of the way down that one hangs at most. */
const DEEP = 0.5;
const roll = { from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 0 }, out: { x: 0, y: 0, z: 0 }, first: 0, middle: 0, last: 0, depth: 0, slope: 0, id: 0 };
const spot: Point = { x: 0, y: 0, z: 0 };
/** Finds out how much has to give way so that there is not too much of it, little by little, so that nothing vanishes at once. */
class Crowd {
    /** 0 to 1 */
    excess = 0;
    count = 0;
    begin(most: number, dt: number): void {
        // Slower and slower towards the goal, or it would swing around it.
        const share = this.count / Math.max(1, most), step = share > 1 || share < 0.8 ? Math.max(-1, Math.min(1, (share - 0.9) * 2)) : 0;
        this.excess = Math.max(0, Math.min(1, this.excess + step * GIVING_WAY * dt));
        this.count = 0;
    }
}
/** Lays out what hangs at the edges of the roofs of models: the snow as a rounded roll, and icicles below it. */
export class SnowEdges {
    private readonly rolls = new Crowd();
    private readonly icicles = new Crowd();
    constructor(private readonly ctx: VfxContext) { }
    /** @param dt Seconds since the last time */
    begin(dt: number): void {
        const { models, quality: { tier } } = this.ctx;
        this.rolls.begin(MOST_ROLLS[tier], dt);
        this.icicles.begin(MOST_ICICLES[tier], dt);
        models.hangings?.begin();
    }
    end(): void {
        this.ctx.models.hangings?.end();
    }
    /** Shows the snow and the icicles that the house remembers. */
    add(house: House): void {
        const { shape, memory: { overhang, icicles }, chance, id } = house, { hangings } = this.ctx.models;
        if (!hangings || !isModelShape(shape) || !(icicles || overhang.length)) {
            return;
        }
        let first = 0;
        for (const eave of shape.eaves) {
            const count = Math.ceil(eave.rows.length / LUMP_COLUMNS), share = THIN + (1 - THIN) * eave.depth / DEEPEST;
            house.faceOf({ eave, index: 0 }, roll.out);
            roll.depth = eave.depth;
            roll.slope = eave.slope;
            roll.id = id;
            let before = 0, here = this.thicknessAt(overhang, first) * share;
            for (let i = 0; i < count; i++) {
                const after = i < count - 1 ? this.thicknessAt(overhang, first + i + 1) * share : 0;
                roll.first = i ? (before + here) / 2 : here * END;
                roll.middle = here;
                roll.last = i < count - 1 ? (here + after) / 2 : here * END;
                if (Math.max(roll.first, here, roll.last) > THINNEST) {
                    house.placeAlong(eave, i * LUMP_COLUMNS - 0.5, roll.from);
                    house.placeAlong(eave, Math.min((i + 1) * LUMP_COLUMNS, eave.rows.length) - 0.5, roll.to);
                    hangings.addSnow(roll);
                    this.rolls.count++;
                }
                if (icicles) {
                    this.addIcicles(house, eave, i, (first + i) * PLACES + chance * 977, here, icicles);
                }
                before = here;
                here = after;
            }
            first += count;
        }
    }
    private thicknessAt(overhang: Float32Array, lump: number): number {
        return Math.max(0, (overhang[lump] ?? 0) - this.rolls.excess);
    }
    /** @param snow Thickness of the snow that they hang below */
    private addIcicles(house: House, eave: ModelEave, lump: number, seed: number, snow: number, grown: number): void {
        const { out } = roll, columns = eave.rows.length, most = ICICLES * eave.water, limit = 1 - this.icicles.excess * (1 + LEAVING);
        for (let i = 0; i < PLACES; i++) {
            const own = scatter(seed + i) / most, index = Math.min(columns - 1, (lump + (i + own * 0.8) / PLACES) * LUMP_COLUMNS);
            if (own > Math.min(1, limit + LEAVING)) {
                continue;
            }
            const share = Math.min(1, (limit + LEAVING - own) / LEAVING) * grown * (0.3 + 0.7 * scatter(seed * 1.7 + i * 3.1 + 5));
            const length = Math.round(Math.min(share * LONGEST, eave.falls[Math.floor(index)] * PIXEL_RISE * DEEP) / STEP) * STEP;
            if (length < SHORTEST) {
                continue;
            }
            house.placeAlong(eave, index, spot);
            spot.x += out.x * (1 + 4 * snow);
            spot.y -= 5 * snow;
            spot.z += out.z * (1 + 4 * snow);
            this.ctx.models.hangings!.addIcicle(spot, length, 1.1 + length * 0.05, house.id);
            this.icicles.count++;
        }
    }
}
/** The same number from 0 to 1 for the same place. */
function scatter(value: number): number {
    const share = Math.sin(value * 12.9898) * 43758.5453;
    return share - Math.floor(share);
}
