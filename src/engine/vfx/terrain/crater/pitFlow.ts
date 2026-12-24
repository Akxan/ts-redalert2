import { getMud } from "../MudFlow";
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
/** Roads dry first, the bottom of a deep crater last. */
export function getDrying(bed: Bed, relief: number): number {
    return bed === Bed.Hard ? 2.4 : 1 / (1 + Math.max(0, -relief - 20) / 55);
}
export function getHeatFactor(heat: number): number {
    return 1 + (HOT - 1) * heat;
}
/** What happens in dug ground besides running water: it gets wet from below, cools down, settles and dries. */
export function stepPits(page: TerrainPage, dt: number, { frozen, rain, wetness, mud, heat }: Climate): void {
    const { relief, firm, grit, fill, water, stir, damp, packed, bed, firmness, soil, mire } = page;
    const cloud = Math.min(1, dt * CLOUDING);
    const drying = (dt / DRYING) * (1 - Math.max(rain, wetness * 0.8)) * getHeatFactor(heat);
    const cooling = dt / (COOLING * (1 - QUENCHING * rain));
    const crumbling = dt * (1 / CRUMBLING + rain / WASHING);
    const isSealed = page.steppedAt < page.sealedUntil;
    let busy = false, slow = false;
    page.isWet = false;
    for (let row = page.top; row <= page.bottom; row++) {
        for (let i = page.left + row * STRIDE; i <= page.right + row * STRIDE; i++) {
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
            if (packed[i] > 0) {
                packed[i] = Math.max(0, packed[i] - crumbling);
                slow = true;
            }
            const wet = water[i] > 0.5;
            const rest = wet && grit[i] && !frozen ? TURBID * getMud(mud, firmness[i], soil[i], mire[i]) : 0;
            if (stir[i] > rest) {
                stir[i] = Math.max(rest, stir[i] - (wet ? dt / SETTLING : cooling));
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
                page.isWet ||= grit[i] > 0;
            }
            else if (damp[i] > 0) {
                damp[i] = Math.max(0, damp[i] - drying * getDrying(bed[i], relief[i]));
                slow = true;
            }
            if (frozen || bed[i] >= Bed.Drain) {
                continue;
            }
            if (!isSealed && relief[i] + fill[i] < -WATER_TABLE && water[i] < GROUND_WATER) {
                water[i] += SEEPING * dt;
                busy = true;
            }
            if (relief[i] > 0.5 && water[i] > 0.3) {
                relief[i] = Math.max(firm[i], relief[i] - EROSION * dt * Math.min(4, water[i]));
            }
        }
    }
    page.lively ||= busy || slow;
    page.isCalm &&= !busy;
}
/** Brown water drifts into clear water, further in some places than in others. */
function spread({ water, stir }: TerrainPage, i: number, share: number): void {
    const uneven = 0.25 * ((i * 7919) % 97) / 97;
    for (const n of [i + 1, i - 1, i + STRIDE, i - STRIDE]) {
        if (water[n] > 0.5 && stir[n] < stir[i]) {
            const flux = (stir[i] - stir[n]) * share * uneven;
            stir[i] -= flux;
            stir[n] += flux;
        }
    }
}
