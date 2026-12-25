import { getPuddleLevel } from "@/game/weather/puddles";
import { VfxRandom } from "../core/VfxRandom";
import type { TrackDrift } from "../snow/trackDrift";
import { levelPools } from "./crater/levelPools";
import { getDrying, getHeatFactor } from "./crater/pitFlow";
import { getOoze, MudFlow, SOFT } from "./MudFlow";
import { Bed, getTileBit, PAGE, STRIDE, type TerrainPage } from "./TerrainPage";
import type { TurfMap } from "./turf/TurfMap";
/** What the sky does to the ground. */
export interface Climate {
    /** 0 to 1, falls right now. */
    rain: number;
    snowfall: number;
    /** 0 to 1, state of untouched ground. */
    wetness: number;
    snow: number;
    /** How deep the water has soaked in: slower than `wetness` in both directions, see `MudClimate`. */
    mud: number;
    /** Standing water is ice and fallen snow stays. */
    frozen: boolean;
    /** 0 to 1, water dries up sooner. */
    heat: number;
    /** 0 to 1, the bottom of pits has cracked. */
    parched: number;
    /** 0 to 1, wind that carries snow into hollows. */
    gale: number;
    /** Snow that the wind drives over the ground. */
    drift?: TrackDrift;
}
/** The rule for wet ground asks the same function, so whoever sees puddles is right about them. */
export { getPuddleLevel } from "@/game/weather/puddles";
/** World units of water per second that heavy rain leads into a hollow, with what runs in from around it. */
const RAIN_INFLOW = 0.24;
const EVAPORATION = 0.07;
/** What the wind of a blizzard adds to the snow that falls into a hollow. */
const DRIFTING = 1.2;
/** Untouched ground swallows water this fast. Wet or soaked ground takes hardly any more. */
const SEEPAGE = 2.5;
const SATURATED = 0.85;
const SNOW_INFLOW = 0.36;
/** Seconds of thick snowfall until most of a track, a wreck's place or a pool of blood lies below it. */
const COVER_SECONDS = 55;
const THAW = 0.3;
/** What runs into a hollow from the melting snow around it. */
const MELT_INFLOW = 0.12;
/** Water in snow of the same height. */
const SNOW_WATER = 0.45;
/** Height of blood of thickness 1. */
const FLUID_HEIGHT = 3;
const TRACK_SECONDS = 90;
/** The groove itself stays longer than its fresh earth: a shallow trace in the grass. */
const GROOVE_SECONDS = 400;
/** The same for earth that a hit has thrown there. */
const CRUMB_SECONDS = 420;
/** What is left of a track in mud and below a crust is as hard as stone. */
const HARD_TRACK_SECONDS = 1100;
/** Ground with less bare soil than this grows over. Craters have more. */
const FIRM_SOIL = 0.75;
/** Heaps of a hit that are higher than this keep their shape for good, as its hole does, also below new grass. */
const LASTING_HEAP = 4.5;
/** Bare earth, soot and crust that a meadow hides below its blades. Where it closes nothing more than this is left of them. */
const HIDDEN_SOIL = 0.16;
const HIDDEN_SOOT = 0.05;
/** Soot on a dry day: between the roots of a meadow, and on open ground, from where the wind takes it before the match is over. */
const SOOT_SECONDS = 1500;
const BLOWN_SOOT_SECONDS = 480;
/** Ground above this level is not a hollow. */
const FLAT = -0.5;
/** Water deeper than this carries blood and swallows snow. */
const OPEN_WATER = 1;
/** Lakes stand this much lower than the land next to them and rush into deeper hollows, this share of the difference per second. */
const LAKE_LEVEL = -6;
const LAKE_INFLOW = 4;
export const PUDDLE_DEPTH = 26;
/** Uneven ground holds liquids back differently, this gives pools their outline. */
const grain = createGrain();
/** Height of ground, snow and water, kept up to date while a page is worked on. */
const heights = new Float32Array(STRIDE * STRIDE);
const evenGround = new Float32Array(STRIDE * STRIDE);
/** Depth of standing water including the puddles of untouched ground. */
const pools = new Float32Array(STRIDE * STRIDE);
const mudFlow = new MudFlow();
let backwards = false;
let flowing = false;
/** Puddles lie on flat ground: rims stick out of them, and craters have their own water. */
export function getPuddleDepth(level: number, hollow: number, relief: number): number {
    return level > hollow ? Math.max(0, (level - hollow) * PUDDLE_DEPTH - Math.max(relief, -relief - 6, 0)) : 0;
}
/**
 * Moves everything on a page forward in time: liquids run downhill, rain and snow fill
 * hollows, blood dries, mixes with water and soaks into snow, tracks fade. The border cells
 * must be up to date; what flows out of the page is found in them afterwards.
 */
export function stepPage(page: TerrainPage, dt: number, climate: Climate, turf: TurfMap): void {
    if (page.isUntouched) {
        page.lively = page.flowing = false;
        return;
    }
    const { relief, fill, water, blood, oil, stain, soot, soil, mire, crust, cover, redSnow, buried, base, hollow, bed, grit, firm, meadow } = page;
    const { rain, snowfall, wetness, snow, frozen, gale, drift } = climate;
    const blown = drift ? drift.rate * dt : 0, windward = drift ? drift.x + drift.z * STRIDE : 0;
    const thaw = frozen || snowfall ? 0 : THAW * dt;
    const rainStep = frozen ? 0 : rain * RAIN_INFLOW * dt;
    const snowStep = snowfall * SNOW_INFLOW * (1 + DRIFTING * gale) * dt;
    const meltStep = frozen || snowfall ? 0 : MELT_INFLOW * dt;
    const drying = rain || frozen ? 0 : EVAPORATION * getHeatFactor(climate.heat) * dt;
    const coverStep = 1 - Math.exp((-snowfall * dt) / COVER_SECONDS);
    const regrowth = Math.exp(-dt / TRACK_SECONDS);
    const settled = Math.exp(-dt / GROOVE_SECONDS);
    const crumbled = Math.exp(-dt / CRUMB_SECONDS);
    const hardened = Math.exp(-dt / HARD_TRACK_SECONDS);
    const wash = Math.exp((-rain * dt) / 20);
    const thinning = 0.1 * Math.max(rain, wetness * 0.8);
    const stainWash = Math.exp(-dt * (rain / 45 + 1 / 420));
    const sootWash = Math.exp(-dt * (rain / 120 + 1 / SOOT_SECONDS));
    const sootBlown = Math.exp(-dt * (rain / 120 + 1 / BLOWN_SOOT_SECONDS));
    const puddles = getPuddleLevel(climate);
    // Liquids get one cell further per step at most.
    const left = Math.max(1, page.left - 1);
    const right = Math.min(PAGE, page.right + 1);
    const top = Math.max(1, page.top - 1);
    const bottom = Math.min(PAGE, page.bottom + 1);
    for (let row = top - 1; row <= bottom + 1; row++) {
        for (let i = left - 1 + row * STRIDE; i <= right + 1 + row * STRIDE; i++) {
            heights[i] = bed[i] === Bed.Built ? Infinity : base[i] + relief[i] + fill[i] + water[i];
            pools[i] = Math.max(water[i], getPuddleDepth(puddles, hollow[i], relief[i]));
        }
    }
    mudFlow.begin(page, dt, climate, turf);
    const { isFirm } = mudFlow;
    let lively = false, fading = false;
    let usedLeft = PAGE + 1;
    let usedRight = 0;
    let usedTop = PAGE + 1;
    let usedBottom = 0;
    flowing = false;
    // Changing the direction keeps liquids from drifting to one side.
    backwards = !backwards;
    const columns = right - left + 1;
    const cells = columns * (bottom - top + 1);
    for (let k = 0; k < cells; k++) {
        const n = backwards ? cells - 1 - k : k;
        const column = left + (n % columns);
        const row = top + Math.floor(n / columns);
        const i = column + row * STRIDE;
        if (bed[i] >= Bed.Drain) {
            water[i] = blood[i] = oil[i] = redSnow[i] = buried[i] = 0;
            if (soot[i] > 0 && bed[i] === Bed.Built) {
                // Burnt ground pales below a house as it does around it, or its outline would show there one day.
                soot[i] = soot[i] < 0.02 ? 0 : soot[i] * (meadow[i] ? sootWash : sootBlown);
                soil[i] *= soil[i] < FIRM_SOIL ? crumbled : 1;
                fading = true;
                usedLeft = Math.min(usedLeft, column);
                usedRight = Math.max(usedRight, column);
                usedTop = Math.min(usedTop, row);
                usedBottom = Math.max(usedBottom, row);
            }
            continue;
        }
        if (relief[i] === 0 && cover[i] === 1 && soil[i] === 0 && soot[i] === 0 && stain[i] === 0 && water[i] === 0 && fill[i] === 0 && blood[i] === 0 &&
            mire[i] === 0 && crust[i] === 0 && oil[i] === 0 && redSnow[i] === 0 && buried[i] === 0 &&
            (isFirm || (relief[i + 1] === 0 && relief[i - 1] === 0 && relief[i + STRIDE] === 0 && relief[i - STRIDE] === 0))) {
            // About half of the box around what has happened is ground like this, on which none of the lines below does anything.
            continue;
        }
        const cold = bed[i] === Bed.Snowy ? 1 : snow;
        const icy = frozen && (page.coast & getTileBit(column, row)) === 0;
        const mud = mudFlow.step(i, cold);
        lively ||= mire[i] > 0 || crust[i] > 0 || (mud > SOFT && relief[i] !== 0);
        let level = relief[i] + fill[i];
        let depth = water[i];
        if (depth > OPEN_WATER && !icy) {
            cover[i] = 0;
        }
        else if (cover[i] < 1 && (snowfall || !cold)) {
            const step = cold ? (1 - cover[i]) * coverStep : dt * 0.1;
            cover[i] = cover[i] > 0.98 ? 1 : Math.min(1, cover[i] + step);
            lively = true;
        }
        if (blown && cold && cover[i] < 1 && depth <= OPEN_WATER) {
            // What the wind drives along lies down right behind the edge of a track: it fills from the side of the wind.
            const share = 1 - Math.exp(-blown * cold * (0.04 + cover[i + windward] ** 3));
            cover[i] = cover[i] > 0.98 ? 1 : cover[i] + (1 - cover[i]) * share;
            if (relief[i] < 0 && !grit[i]) {
                relief[i] *= 1 - share;
                level = relief[i] + fill[i];
            }
            lively = true;
        }
        if (snowStep && level + depth < -1) {
            lively = flowing = true;
            if (icy || depth < OPEN_WATER) {
                fill[i] += snowStep * Math.min(1, -(level + depth) / 6);
            }
            else {
                depth += snowStep * SNOW_WATER;
            }
        }
        else if (thaw && fill[i] > 0) {
            const melted = Math.min(fill[i], thaw);
            fill[i] -= melted;
            depth += melted * SNOW_WATER;
            lively = flowing = true;
        }
        level = relief[i] + fill[i];
        if (level + depth < FLAT) {
            const ooze = frozen ? 0 : getOoze(mud, level + depth, dt);
            depth = Math.max(0, depth + rainStep + meltStep * cold + ooze - drying * getDrying(bed[i], relief[i]));
            const missing = LAKE_LEVEL - level - depth;
            if (missing > 0 && isShore(bed, i)) {
                depth += missing * Math.min(1, LAKE_INFLOW * dt);
                lively = flowing = true;
            }
            if (rainStep) {
                lively = flowing = true;
            }
        }
        else if (depth > 0) {
            depth = Math.max(0, depth - SEEPAGE * (1 - SATURATED * Math.max(mud, wetness)) * dt);
        }
        water[i] = depth;
        heights[i] = base[i] + level + depth;
        if (depth > 0.05) {
            flowWater(water, blood, i);
            lively ||= flowing || !frozen;
        }
        const wet = pools[i] > OPEN_WATER && !icy;
        const snowy = fill[i] > 1 ? 1 : cover[i] * cold;
        if (blood[i] > 0) {
            lively = true;
            if (wet) {
                mix(blood, i);
                blood[i] = blood[i] < 0.004 ? 0 : blood[i] * (1 - dt / 200);
            }
            else {
                if (snowy > 0.12) {
                    soak(page, i, dt * snowy);
                }
                creep(blood, i, Math.max(0.05, 0.16 + 0.34 * grain[i] - thinning), 0.4, heights);
                if (level >= FLAT) {
                    blood[i] *= wash;
                }
                const dried = Math.min(blood[i], dt * (0.001 + 0.008 * (1 - Math.max(rain, snowy))));
                blood[i] -= dried;
                stain[i] = Math.min(1, stain[i] + dried * 1.8);
            }
        }
        if (redSnow[i] > 0 || buried[i] > 0) {
            lively = true;
            keepInSnow(page, i, snowfall ? coverStep : 0, wet ? dt * 0.5 : !frozen || snowy < 0.1 ? dt * (0.02 + 0.3 * (1 - snowy)) : 0, dt);
        }
        if (oil[i] > 0) {
            creep(oil, i, 0.12 + 0.3 * grain[i], 0.2, heights);
            oil[i] = oil[i] < 0.003 ? 0 : oil[i] * (1 - dt / 600);
            lively = true;
        }
        if (stain[i] > 0) {
            // Dried blood dissolves again in water.
            const left = stain[i] < 0.02 && !blood[i] ? 0 : stain[i] * (wet ? 1 - 0.12 * dt : stainWash);
            blood[i] += wet || rain > 0.2 ? (stain[i] - left) * 0.4 : 0;
            stain[i] = left;
            lively ||= wet;
            fading = true;
        }
        if (meadow[i] && (soil[i] > HIDDEN_SOIL || soot[i] > HIDDEN_SOOT || crust[i] > HIDDEN_SOIL)) {
            // The grass closes over what was torn up or burnt.
            const bare = turf.bareOf(page, i);
            soil[i] = Math.min(soil[i], HIDDEN_SOIL + bare);
            crust[i] = Math.min(crust[i], HIDDEN_SOIL + bare);
            soot[i] = Math.min(soot[i], HIDDEN_SOOT + turf.ashOf(page, i));
        }
        if (soot[i] > 0) {
            soot[i] = soot[i] < 0.02 ? 0 : soot[i] * (meadow[i] ? sootWash : sootBlown);
            fading = true;
        }
        // Craters keep their shape, whatever grows in them.
        const isShaped = grit[i] > 0 && (firm[i] < 0 || relief[i] > LASTING_HEAP);
        if (soil[i] < FIRM_SOIL && (soil[i] > 0 || (relief[i] !== 0 && !isShaped))) {
            const isThrown = grit[i] > 0, grown = isThrown ? crumbled : regrowth, sunk = isThrown ? crumbled : settled;
            const hard = Math.min(1, 2 * Math.max(mud, crust[i]));
            soil[i] = soil[i] < 0.02 && !mire[i] ? 0 : soil[i] * (grown + (hardened - grown) * hard);
            if (!isShaped) {
                relief[i] = Math.abs(relief[i]) < 0.2 ? 0 : relief[i] * (sunk + (hardened - sunk) * hard);
            }
            fading = true;
        }
        if (relief[i] || soil[i] || water[i] || blood[i] || stain[i] || soot[i] || cover[i] !== 1 || fill[i] || redSnow[i] || buried[i] || oil[i] ||
            mire[i] || crust[i]) {
            usedLeft = Math.min(usedLeft, column);
            usedRight = Math.max(usedRight, column);
            usedTop = Math.min(usedTop, row);
            usedBottom = Math.max(usedBottom, row);
        }
    }
    mudFlow.end();
    page.lively = lively || fading;
    page.isCalm = !lively && !rain;
    page.left = usedLeft;
    page.right = usedRight;
    page.top = usedTop;
    page.bottom = usedBottom;
    page.flowing = levelPools(page, heights) || flowing;
    if (page.lively && usedLeft <= usedRight) {
        // Cells that got something after their own turn.
        page.include(usedLeft - 1, usedTop - 1, usedRight + 1, usedBottom + 1);
    }
}
function isShore(bed: Uint8Array, i: number): boolean {
    return bed[i + 1] === Bed.Lake || bed[i - 1] === Bed.Lake || bed[i + STRIDE] === Bed.Lake || bed[i - STRIDE] === Bed.Lake;
}
/** Lets water run to lower neighbours, together with what swims in it. */
function flowWater(water: Float32Array, blood: Float32Array, i: number): void {
    const height = heights[i];
    const depth = water[i];
    const right = Math.max(0, height - heights[i + 1]);
    const left = Math.max(0, height - heights[i - 1]);
    const down = Math.max(0, height - heights[i + STRIDE]);
    const up = Math.max(0, height - heights[i - STRIDE]);
    const total = right + left + down + up;
    if (total < 0.03) {
        return;
    }
    const out = Math.min(depth, Math.max(right, left, down, up) * 0.45);
    const share = out / total;
    const swept = (blood[i] * out) / depth / total;
    pass(water, i + 1, right * share);
    pass(water, i - 1, left * share);
    pass(water, i + STRIDE, down * share);
    pass(water, i - STRIDE, up * share);
    blood[i + 1] += right * swept;
    blood[i - 1] += left * swept;
    blood[i + STRIDE] += down * swept;
    blood[i - STRIDE] += up * swept;
    blood[i] -= total * swept;
    heights[i] -= out;
    water[i] = depth - out;
    flowing ||= out > 0.04;
}
function pass(water: Float32Array, i: number, amount: number): void {
    if (amount > 0) {
        water[i] += amount;
        heights[i] += amount;
    }
}
/** Thick liquids creep downhill as soon as they are thicker than the film that sticks to the ground. */
function creep(fluid: Float32Array, i: number, film: number, speed: number, ground: Float32Array): void {
    const surplus = fluid[i] - film;
    if (surplus <= 0) {
        return;
    }
    const height = ground[i] + fluid[i] * FLUID_HEIGHT;
    const right = Math.max(0, height - ground[i + 1] - fluid[i + 1] * FLUID_HEIGHT);
    const left = Math.max(0, height - ground[i - 1] - fluid[i - 1] * FLUID_HEIGHT);
    const down = Math.max(0, height - ground[i + STRIDE] - fluid[i + STRIDE] * FLUID_HEIGHT);
    const up = Math.max(0, height - ground[i - STRIDE] - fluid[i - STRIDE] * FLUID_HEIGHT);
    const total = right + left + down + up;
    if (total < 0.02) {
        return;
    }
    const out = Math.min(surplus, (Math.max(right, left, down, up) / FLUID_HEIGHT) * speed);
    const share = out / total;
    fluid[i + 1] += right * share;
    fluid[i - 1] += left * share;
    fluid[i + STRIDE] += down * share;
    fluid[i - STRIDE] += up * share;
    fluid[i] -= out;
    flowing ||= out > 0.004;
}
/** Blood spreads out in standing water, in clouds rather than evenly. */
function mix(blood: Float32Array, i: number): void {
    const speed = 0.05 + 0.26 * grain[(i * 7) % grain.length];
    for (let side = 0; side < 4; side++) {
        const n = side === 0 ? i + 1 : side === 1 ? i - 1 : side === 2 ? i + STRIDE : i - STRIDE;
        if (pools[n] > OPEN_WATER && blood[n] < blood[i]) {
            const flux = (blood[i] - blood[n]) * speed * 0.6;
            blood[i] -= flux;
            blood[n] += flux;
            flowing ||= flux > 0.004;
        }
    }
}
/** Warm blood melts its way into the snow and colours it. */
function soak({ blood, redSnow, cover, fill }: TerrainPage, i: number, rate: number): void {
    const soaked = Math.min(blood[i], rate * (0.02 + 0.5 * blood[i]));
    blood[i] -= soaked;
    redSnow[i] += soaked;
    cover[i] = Math.max(0.35, cover[i] - soaked * 0.5);
    fill[i] = Math.max(0, fill[i] - soaked * 2);
    flowing = true;
}
/** Red snow spreads like in blotting paper, is snowed over and gives the blood back when it melts. */
function keepInSnow({ blood, redSnow, buried }: TerrainPage, i: number, covered: number, melted: number, dt: number): void {
    creep(redSnow, i, 0.12 + 0.4 * grain[i], 0.12, evenGround);
    const hidden = redSnow[i] * covered;
    const shown = Math.min(1, melted * 3) * buried[i];
    const freed = Math.min(1, melted) * redSnow[i];
    const visible = redSnow[i] + shown - hidden - freed;
    const below = buried[i] + hidden - shown;
    redSnow[i] = visible < 0.002 && !shown && !blood[i] ? 0 : visible * (1 - dt / 1200);
    buried[i] = below < 0.01 && !hidden ? 0 : below;
    blood[i] += freed;
}
function createGrain(): Float32Array {
    const random = new VfxRandom(977);
    const rough = Float32Array.from({ length: STRIDE * STRIDE }, () => random.next());
    return rough.map((value, i) => (value + rough[(i + 1) % rough.length] + rough[(i + STRIDE) % rough.length]) / 3);
}
