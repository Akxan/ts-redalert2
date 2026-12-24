import { getMud } from "../MudFlow";
import { DAMP_SEEN, getVeil, LEVEL_SEEN, lookFresh, PACKED_SEEN, sumUp } from "../noticing";
import { BLOCK, BLOCK_COUNT, BLOCK_OF, FIRST_CELL, notes } from "../PageWork";
import { Bed, STRIDE, type TerrainPage } from "../TerrainPage";
import type { Climate } from "../TerrainFlow";
/** Ground water comes in below this depth, until it stands this high. */
const WATER_TABLE = 108;
const GROUND_WATER = 8;
const SEEPING = 0.035;
/** Seconds until splinters have cooled down, stirred water is clear again, and damp earth is dry. */
const COOLING = 12;
const SETTLING = 45;
const DRYING = 110;
/** How much sooner everything dries in great heat. */
const HOT = 4;
/** How much sooner splinters are cold in heavy rain, as a share. */
const QUENCHING = 0.7;
/** Soaked banks keep crumbling into the water, so it stays as brown as this. */
const TURBID = 0.22;
/** Seconds until nothing is left of tracks in dug earth, by themselves and in heavy rain. */
const CRUMBLING = 700;
const WASHING = 90;
/** Share of the difference to a neighbour by which stirred water spreads per second. */
const CLOUDING = 4;
/** Water that runs over a rim takes this much of it along per second and unit of depth. */
const EROSION = 0.05;
/** What counts of brown water that drifts into the next block, see `noticing.ts`. */
const CLOUD_ARRIVES = 25;
const { arrived } = notes;
/** Roads dry first, the bottom of a deep crater last. */
export function getDrying(bed: Bed, relief: number): number {
    return bed === Bed.Hard ? 2.4 : 1 / (1 + Math.max(0, -relief - 20) / 55);
}
export function getHeatFactor(heat: number): number {
    return 1 + (HOT - 1) * heat;
}
/** What happens in the dug ground of a block besides running water: it gets wet from below, cools down, settles and dries. */
export function stepPits(page: TerrainPage, dt: number, { frozen, rain, wetness, mud, heat }: Climate): void {
    const { relief, firm, grit, fill, water, stir, damp, packed, bed, firmness, soil, mire } = page;
    const cloud = dt * CLOUDING;
    const drying = (dt / DRYING) * (1 - Math.max(rain, wetness * 0.8)) * getHeatFactor(heat);
    const cooling = dt / (COOLING * (1 - QUENCHING * rain));
    const crumbling = dt * (1 / CRUMBLING + rain / WASHING);
    const { block } = page.work;
    const first = FIRST_CELL[block];
    let busy = false;
    let largest = 0;
    let sum = 0;
    for (let row = 0; row < BLOCK; row++) {
        for (let i = first + row * STRIDE; i < first + BLOCK + row * STRIDE; i++) {
            if (relief[i] < firm[i]) {
                if (firm[i] < 0) {
                    // A soft wall has sunk.
                    firm[i] = relief[i];
                }
                else {
                    // Wheels have pressed down what lay here.
                    grit[i] = 0;
                }
            }
            if (!relief[i] && !stir[i] && !damp[i]) {
                continue;
            }
            let change = 0;
            if (packed[i] > 0) {
                change = (Math.min(packed[i], crumbling) * PACKED_SEEN) ** 2;
                packed[i] = Math.max(0, packed[i] - crumbling);
                busy = true;
            }
            const wet = water[i] > 0.5;
            const rest = wet && grit[i] && !frozen ? TURBID * getMud(mud, firmness[i], soil[i], mire[i]) : 0;
            const fresh = stir[i], moist = damp[i];
            if (fresh > rest) {
                stir[i] = Math.max(rest, fresh - (wet ? dt / SETTLING : cooling));
                busy = true;
                if (wet) {
                    spread(page, i, cloud);
                }
            }
            else {
                stir[i] = rest;
            }
            if (wet) {
                damp[i] = 1;
            }
            else if (moist > 0) {
                damp[i] = Math.max(0, moist - drying * getDrying(bed[i], relief[i]));
                busy = true;
            }
            if (stir[i] !== fresh) {
                change += (lookFresh(fresh, water[i]) - lookFresh(stir[i], water[i])) ** 2;
            }
            if (damp[i] !== moist) {
                change += ((damp[i] - moist) * DAMP_SEEN * getVeil(water[i])) ** 2;
            }
            if (!frozen && bed[i] < Bed.Drain) {
                if (relief[i] + fill[i] < -WATER_TABLE && water[i] < GROUND_WATER) {
                    water[i] += SEEPING * dt;
                    busy = true;
                }
                if (relief[i] > 0.5 && water[i] > 0.3) {
                    const eroded = Math.min(relief[i] - firm[i], EROSION * dt * Math.min(4, water[i]));
                    relief[i] -= eroded;
                    change += (eroded * LEVEL_SEEN) ** 2;
                }
            }
            largest = change > largest ? change : largest;
            sum += change;
        }
    }
    notes.lively[block] |= busy ? 1 : 0;
    notes.change[block] = Math.hypot(notes.change[block], sumUp(largest, sum));
}
/** Brown water drifts into clear water, further in some places than in others. */
function spread({ water, stir }: TerrainPage, i: number, share: number): void {
    // In a long step it gets as far as in many short ones, but never past the middle.
    const part = Math.min(0.5, (share * 0.25 * ((i * 7919) % 97)) / 97);
    const own = BLOCK_OF[i];
    for (let side = 0; side < 4; side++) {
        const n = side === 0 ? i + 1 : side === 1 ? i - 1 : side === 2 ? i + STRIDE : i - STRIDE;
        const block = BLOCK_OF[n];
        if (water[n] > 0.5 && stir[n] < stir[i] && block < BLOCK_COUNT) {
            const flux = (stir[i] - stir[n]) * part;
            stir[i] -= flux;
            stir[n] += flux;
            if (block !== own) {
                arrived[block] = Math.max(arrived[block], flux * CLOUD_ARRIVES);
            }
        }
    }
}
