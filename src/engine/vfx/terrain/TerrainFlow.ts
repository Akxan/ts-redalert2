import { VfxRandom } from "../core/VfxRandom";
import { DEEP, levelPools } from "./crater/levelPools";
import { getDrying, getHeatFactor } from "./crater/pitFlow";
import { getOoze, MudFlow, SOFT } from "./MudFlow";
import { COVER_SEEN, getVeil, LEVEL_SEEN, look, MUD_SEEN, SOIL_SEEN, SOOT_SEEN, STAIN_SEEN, sumUp, UNSEEN } from "./noticing";
import { BLOCK, BLOCK_CELLS, BLOCK_COUNT, BLOCK_OF, FIRST_CELL, notes, SHORTEST } from "./PageWork";
import { Bed, getTileBit, STRIDE, type TerrainPage } from "./TerrainPage";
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
}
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
/** The same for earth that a hit has thrown there. */
const CRUMB_SECONDS = 420;
/** Nothing grows in mud, and what is left of it below a crust is as hard as stone. */
const HARD_TRACK_SECONDS = 2400;
/** Ground with less bare soil than this grows over. Craters have more. */
const FIRM_SOIL = 0.75;
/** Ground above this level is not a hollow. */
const FLAT = -0.5;
/** Water deeper than this carries blood and swallows snow. */
const OPEN_WATER = 1;
/** Less water than this stays where it is, and more than this soaks dug earth. */
export const LEAST_WATER = 0.05;
const DAMPING = 0.5;
/** Less blood than this is lost in water, so a cloud of it does not grow for ever. */
const LEAST_BLOOD = 0.004;
/** Lakes stand this much lower than the land next to them and rush into deeper hollows, this share of the difference per second. */
const LAKE_LEVEL = -6;
const LAKE_INFLOW = 4;
/** Seconds in which blood in water, the snow with it and oil get less by themselves. */
const BLOOD_SECONDS = 200;
const RED_SECONDS = 1200;
const OIL_SECONDS = 600;
/** Share of what is too much that red snow gives to the snow next to it in the shortest step. */
const RED_PACE = 0.12;
/** Share of dried blood that standing water dissolves per second. */
const DISSOLVING = 0.12;
/** Snow fills up a hollow more slowly where less than this is missing. */
const NEARLY_FULL = 6;
/** Puddles on untouched ground cover at most this share of it. */
const PUDDLE_SHARE = 0.3;
export const PUDDLE_DEPTH = 26;
/** Water that gets less per cell than this in the shortest step does not run: a pool sways a little for ever, a film on a wall still feeds one. */
const CALM_POOL = 0.3;
const CALM_FILM = 0.04;
/** What counts of water and of thicker liquids that arrive on the next block, see `noticing.ts`. */
const WATER_ARRIVES = 2;
const FLUID_ARRIVES = 60;
/** Uneven ground holds liquids back differently, this gives pools their outline. */
const grain = createGrain();
/** Height of ground, snow and water around everything that runs, kept up to date while a page is worked on. */
const heights = new Float32Array(STRIDE * STRIDE);
const evenGround = new Float32Array(STRIDE * STRIDE);
/** Blocks whose heights are known. */
const surveyed = new Uint8Array(BLOCK_COUNT);
/** Cells from which something can run into another block. */
const isEdge = Uint8Array.from({ length: STRIDE * STRIDE }, (_, i) => ([1, -1, STRIDE, -STRIDE].some((way) => BLOCK_OF[i + way] !== BLOCK_OF[i]) ? 1 : 0));
const { arrived } = notes;
const mudFlow = new MudFlow();
let backwards = false;
let flowing = false;
/** Level up to which hollows of untouched ground are full. On soaked ground they grow, and dry up long after the rain. */
export function getPuddleLevel({ wetness, snow, mud }: Climate): number {
    const standing = Math.max((wetness - 0.35) / 0.65, (mud - 0.4) * 0.8, 0) * (1 + 0.25 * mud);
    return standing * Math.max(0, 1 - snow / 0.6) * PUDDLE_SHARE;
}
/** Puddles lie on flat ground: rims stick out of them, and craters have their own water. */
export function getPuddleDepth(level: number, hollow: number, relief: number): number {
    return level > hollow ? Math.max(0, (level - hollow) * PUDDLE_DEPTH - Math.max(relief, -relief - 6, 0)) : 0;
}
/** Before the blocks of a page get a step. Changing the direction every time keeps liquids from drifting to one side. */
export function beginSteps(isBackwards: boolean): void {
    backwards = isBackwards;
    surveyed.fill(0);
    rates.dt = -1;
}
/** What a step does that is the same for all cells: shares and amounts for its length in this weather. */
const rates = {
    dt: -1, standing: -1, thaw: 0, rainStep: 0, snowStep: 0, meltStep: 0, drying: 0, seeping: 0, coverStep: 0, regrowth: 1, crumbled: 1, hardened: 1, wash: 1,
    clotting: 0, soaking: 0, stainWash: 1, sootWash: 1, dissolved: 1, bloodLeft: 1, redLeft: 1, redPace: 0, oilLeft: 1, puddles: 0,
};
function setRates(dt: number, standing: number, climate: Climate): void {
    const { rain, snowfall, frozen, gale } = climate;
    rates.dt = dt;
    rates.standing = standing;
    rates.thaw = frozen || snowfall ? 0 : THAW * dt;
    rates.rainStep = frozen ? 0 : rain * RAIN_INFLOW * dt;
    rates.snowStep = snowfall * SNOW_INFLOW * (1 + DRIFTING * gale) * dt;
    rates.meltStep = frozen || snowfall ? 0 : MELT_INFLOW * dt;
    rates.drying = rain || frozen ? 0 : EVAPORATION * getHeatFactor(climate.heat) * standing;
    rates.seeping = SEEPAGE * standing;
    rates.coverStep = 1 - Math.exp((-snowfall * dt) / COVER_SECONDS);
    rates.regrowth = Math.exp(-dt / TRACK_SECONDS);
    rates.crumbled = Math.exp(-dt / CRUMB_SECONDS);
    rates.hardened = Math.exp(-dt / HARD_TRACK_SECONDS);
    rates.wash = Math.exp((-rain * standing) / 20);
    rates.clotting = standing;
    rates.soaking = standing;
    rates.stainWash = Math.exp(-dt * (rain / 45 + 1 / 420));
    rates.sootWash = Math.exp(-dt * (rain / 120 + 1 / 1500));
    rates.dissolved = Math.exp(-dt * DISSOLVING);
    rates.bloodLeft = Math.exp(-standing / BLOOD_SECONDS);
    rates.redLeft = Math.exp(-dt / RED_SECONDS);
    rates.redPace = Math.min(0.4, (RED_PACE * dt) / SHORTEST);
    rates.oilLeft = Math.exp(-standing / OIL_SECONDS);
    rates.puddles = getPuddleLevel(climate);
}
/**
 * Moves everything on a block of a page forward in time, except for the way of its liquids, which is `flowOn`: rain and
 * snow fill hollows, blood dries and soaks into snow, tracks fade. One long step does the same as many short ones.
 * @param standing Match seconds for which its liquids have been there, at most `dt`
 */
export function stepPage(page: TerrainPage, dt: number, standing: number, climate: Climate): void {
    const { relief, fill, water, blood, oil, stain, soot, soil, mire, crust, cover, redSnow, buried, bed, grit } = page;
    const { rain, snowfall, wetness, snow, frozen } = climate;
    if (dt !== rates.dt || standing !== rates.standing) {
        setRates(dt, standing, climate);
    }
    const {
        thaw, rainStep, snowStep, meltStep, drying, seeping, coverStep, regrowth, crumbled, hardened, wash, clotting, soaking, stainWash, sootWash, dissolved,
        bloodLeft, redLeft, oilLeft, puddles,
    } = rates;
    const { work } = page;
    const { block } = work;
    const first = FIRST_CELL[block];
    const icy = isIcy(page, first, climate);
    // Most ground is dry earth: nothing there can turn to mud.
    const isMuddy = climate.mud > 0 || work.mud[block] > 0;
    mudFlow.begin(page, dt, climate);
    let lively = false;
    let pouring = false;
    let isUsed = false;
    let liquids = 0;
    let deepest = 0;
    // What one sees of all that, see `sumUp`.
    let largest = 0;
    let sum = 0;
    for (let k = 0; k < BLOCK_CELLS; k++) {
        const n = backwards ? BLOCK_CELLS - 1 - k : k;
        const i = first + (n & 7) + (n >> 3) * STRIDE;
        if (bed[i] >= Bed.Drain) {
            water[i] = blood[i] = oil[i] = redSnow[i] = buried[i] = 0;
            continue;
        }
        const cold = bed[i] === Bed.Snowy ? 1 : snow;
        const height = relief[i] + fill[i], bare = soil[i], damp = mire[i], dry = crust[i], covered = cover[i];
        let mud = 0;
        if (isMuddy || damp || dry || (thaw && covered < 0.9 && cold > 0.05)) {
            mud = mudFlow.step(i, cold);
            lively ||= mire[i] > 0 || crust[i] > 0 || (mud > SOFT && relief[i] !== 0);
        }
        const wetted = water[i];
        let level = relief[i] + fill[i];
        let depth = wetted;
        if (depth > OPEN_WATER && !icy) {
            cover[i] = 0;
        }
        else if (covered < 1 && (snowfall || !cold)) {
            const step = cold ? (1 - covered) * coverStep : dt * 0.1;
            cover[i] = covered > 0.98 ? 1 : Math.min(1, covered + step);
            lively = true;
        }
        if (snowStep && level + depth < -1) {
            lively = pouring = true;
            if (icy || depth < OPEN_WATER) {
                fill[i] += collect(-(level + depth), snowStep);
            }
            else {
                depth += snowStep * SNOW_WATER;
            }
        }
        else if (thaw && fill[i] > 0) {
            const melted = Math.min(fill[i], thaw);
            fill[i] -= melted;
            depth += melted * SNOW_WATER;
            lively = pouring = true;
        }
        level = relief[i] + fill[i];
        if (level + depth < FLAT) {
            const ooze = frozen ? 0 : getOoze(mud, level + depth, dt);
            depth += rainStep + meltStep * cold + ooze;
            depth = depth > 0 ? Math.max(0, depth - drying * getDrying(bed[i], relief[i])) : 0;
            const missing = LAKE_LEVEL - level - depth;
            if (missing > 0 && page.coast && isShore(bed, i)) {
                depth += missing * Math.min(1, LAKE_INFLOW * dt);
                lively = pouring = true;
            }
            if (rainStep) {
                lively = pouring = true;
            }
        }
        else if (depth > 0) {
            depth = Math.max(0, depth - (1 - SATURATED * Math.max(mud, wetness)) * seeping);
        }
        if (depth !== wetted) {
            water[i] = depth;
            lively ||= !frozen;
        }
        const bloody = blood[i], red = redSnow[i], isRed = red > 0 || buried[i] > 0, dyed = stain[i];
        if (bloody > 0 || isRed || dyed > 0) {
            const wet = !icy && isOpen(page, i, puddles);
            const snowy = fill[i] > 1 ? 1 : cover[i] * cold;
            lively = true;
            if (bloody > 0 && wet) {
                blood[i] = bloody * bloodLeft;
            }
            else if (bloody > 0) {
                if (snowy > 0.12) {
                    soak(page, i, soaking * snowy);
                    pouring = true;
                }
                if (level >= FLAT) {
                    blood[i] *= wash;
                }
                const dried = Math.min(blood[i], clotting * (0.001 + 0.008 * (1 - Math.max(rain, snowy))));
                blood[i] -= dried;
                stain[i] = Math.min(1, dyed + dried * 1.8);
            }
            if (isRed || redSnow[i] > 0) {
                keepInSnow(page, i, snowfall ? coverStep : 0, wet ? dt * 0.5 : !frozen || snowy < 0.1 ? dt * (0.02 + 0.3 * (1 - snowy)) : 0, redLeft);
            }
            if (stain[i] > 0) {
                // Dried blood dissolves again in water.
                const left = stain[i] < 0.02 && !blood[i] ? 0 : stain[i] * (wet ? dissolved : stainWash);
                blood[i] += wet || rain > 0.2 ? (stain[i] - left) * 0.4 : 0;
                stain[i] = left;
            }
        }
        if (oil[i] > 0) {
            oil[i] = oil[i] < 0.003 ? 0 : oil[i] * oilLeft;
            lively = true;
        }
        const black = soot[i];
        if (black > 0) {
            soot[i] = black < 0.02 ? 0 : black * sootWash;
            lively = true;
        }
        if (soil[i] < FIRM_SOIL && (soil[i] > 0 || relief[i] !== 0)) {
            const grown = grit[i] > 0 ? crumbled : regrowth;
            const left = grown + (hardened - grown) * Math.min(1, 2 * Math.max(mud, crust[i]));
            soil[i] = soil[i] < 0.02 && !mire[i] ? 0 : soil[i] * left;
            relief[i] = Math.abs(relief[i]) < 0.2 ? 0 : relief[i] * left;
            lively = true;
        }
        if (relief[i] || soil[i] || depth || blood[i] || stain[i] || soot[i] || cover[i] !== 1 || fill[i] || redSnow[i] || buried[i] || oil[i] || mire[i] || crust[i]) {
            isUsed = true;
            liquids |= (depth > LEAST_WATER ? 1 : 0) | (blood[i] > 0 ? 2 : 0) | (oil[i] > 0 ? 4 : 0) | (redSnow[i] > 0 ? 8 : 0);
            deepest = Math.max(deepest, depth);
        }
        const shade = (black - soot[i]) * SOOT_SEEN + (blood[i] > 0.3 ? 0 : Math.abs(stain[i] - dyed) * STAIN_SEEN) + Math.abs(soil[i] - bare) * SOIL_SEEN +
            (Math.abs(mire[i] - damp) + Math.abs(crust[i] - dry)) * MUD_SEEN + Math.abs(cover[i] - covered) * COVER_SEEN * (cold + UNSEEN);
        let change = (shade ? (shade * getVeil(depth) + UNSEEN) ** 2 : 0) + ((relief[i] + fill[i] - height) * LEVEL_SEEN) ** 2;
        if (depth !== wetted) {
            change += (look(0, depth, 0) - look(0, wetted, 0)) ** 2;
        }
        if (blood[i] !== bloody || redSnow[i] !== red) {
            change += (look(1, blood[i], depth) - look(1, bloody, depth) + look(3, redSnow[i], depth) - look(3, red, depth)) ** 2;
        }
        largest = change > largest ? change : largest;
        sum += change;
    }
    work.used[block] = isUsed ? 1 : 0;
    work.wet[block] = liquids;
    work.deep[block] = deepest > DEEP ? 1 : 0;
    notes.lively[block] = lively ? 1 : 0;
    notes.pouring[block] = pouring ? 1 : 0;
    notes.change[block] = sumUp(largest, sum);
}
/**
 * Lets the liquids of a block get one cell further: they run downhill, blood mixes with water. The border cells next to the
 * block must be up to date; what flows out of the page is found in them afterwards.
 */
export function flowOn(page: TerrainPage, block: number, isBackwards: boolean, climate: Climate): void {
    const { water, blood, oil, cover, damp, relief, bed } = page;
    const first = FIRST_CELL[block];
    const icy = isIcy(page, first, climate);
    const puddles = getPuddleLevel(climate);
    const thinning = getThinning(climate);
    survey(page, block);
    flowing = false;
    for (let k = 0; k < BLOCK_CELLS; k++) {
        const n = isBackwards ? BLOCK_CELLS - 1 - k : k;
        const i = first + (n & 7) + (n >> 3) * STRIDE;
        const depth = water[i];
        if (depth <= LEAST_WATER && !blood[i] && !oil[i]) {
            continue;
        }
        if (bed[i] >= Bed.Drain) {
            heights[i] -= depth;
            water[i] = blood[i] = oil[i] = 0;
            continue;
        }
        if (depth > LEAST_WATER) {
            if (depth > OPEN_WATER && !icy) {
                cover[i] = 0;
            }
            if (depth > DAMPING && relief[i]) {
                damp[i] = 1;
            }
            flowWater(water, blood, i);
        }
        if (blood[i] > 0) {
            if (!icy && isOpen(page, i, puddles)) {
                if (blood[i] < LEAST_BLOOD) {
                    blood[i] = 0;
                }
                else {
                    mix(page, i, puddles);
                }
            }
            else {
                creep(blood, i, getBloodFilm(i, thinning), 0.4, heights);
            }
        }
        if (oil[i] > 0) {
            creep(oil, i, getOilFilm(i), 0.2, heights);
        }
    }
    notes.flowing[block] = flowing ? 1 : 0;
}
/** Evens out the pools of a page in which something runs, as much as the time since then allows. */
export function levelWater(page: TerrainPage, time: number): void {
    const { deep, ran } = page.work;
    let dt = 0;
    for (let block = 0; block < BLOCK_COUNT; block++) {
        if (deep[block]) {
            dt = Math.max(dt, notes.stepped[block] && (notes.flowing[block] || arrived[block]) ? time - ran[block] : 0);
        }
    }
    if (dt) {
        for (let block = 0; block < BLOCK_COUNT; block++) {
            if (deep[block]) {
                survey(page, block);
            }
        }
        levelPools(page, heights, Math.round(dt / SHORTEST));
    }
}
/** Finds out how high ground and water are in a block and next to it, once per step of the page. */
function survey({ base, relief, fill, water, bed }: TerrainPage, block: number): void {
    if (surveyed[block]) {
        return;
    }
    surveyed[block] = 1;
    const first = FIRST_CELL[block] - 1 - STRIDE;
    for (let row = 0; row < BLOCK + 2; row++) {
        for (let i = first + row * STRIDE; i < first + BLOCK + 2 + row * STRIDE; i++) {
            heights[i] = bed[i] === Bed.Built ? Infinity : base[i] + relief[i] + fill[i] + water[i];
        }
    }
}
/** Whether water stands at a place, on changed ground or in a puddle of the map. */
function isOpen({ water, hollow, relief }: TerrainPage, i: number, puddles: number): boolean {
    return water[i] > OPEN_WATER || (puddles > 0 && puddles > hollow[i] && getPuddleDepth(puddles, hollow[i], relief[i]) > OPEN_WATER);
}
/** What of falling snow stays in a hollow: all of it, until it is nearly full. */
function collect(missing: number, fallen: number): number {
    const free = Math.min(fallen, Math.max(0, missing - NEARLY_FULL));
    return free < fallen ? free + Math.min(missing, NEARLY_FULL) * (1 - Math.exp((free - fallen) / NEARLY_FULL)) : fallen;
}
/** Frozen water, but the sea does not freeze. A block lies within one tile, so all of it is or is not. */
function isIcy({ coast }: TerrainPage, first: number, { frozen }: Climate): boolean {
    return frozen && (coast & getTileBit(first % STRIDE, Math.floor(first / STRIDE))) === 0;
}
/** Thickness of the film that sticks to the ground. Rain makes blood run further. */
function getBloodFilm(i: number, thinning: number): number {
    return Math.max(0.05, 0.16 + 0.34 * grain[i] - thinning);
}
function getOilFilm(i: number): number {
    return 0.12 + 0.3 * grain[i];
}
function getThinning({ rain, wetness }: Climate): number {
    return 0.1 * Math.max(rain, wetness * 0.8);
}
function isShore(bed: Uint8Array, i: number): boolean {
    return bed[i + 1] === Bed.Lake || bed[i - 1] === Bed.Lake || bed[i + STRIDE] === Bed.Lake || bed[i - STRIDE] === Bed.Lake;
}
/** Lets water run to lower neighbours, together with what swims in it. */
function flowWater(water: Float32Array, blood: Float32Array, i: number): void {
    const height = heights[i];
    const right = Math.max(0, height - heights[i + 1]);
    const left = Math.max(0, height - heights[i - 1]);
    const down = Math.max(0, height - heights[i + STRIDE]);
    const up = Math.max(0, height - heights[i - STRIDE]);
    const total = right + left + down + up;
    if (total < 0.03) {
        return;
    }
    const depth = water[i];
    const out = Math.min(depth, Math.max(right, left, down, up) * 0.45);
    const share = out / total;
    pass(water, i, 1, right * share);
    pass(water, i, -1, left * share);
    pass(water, i, STRIDE, down * share);
    pass(water, i, -STRIDE, up * share);
    if (blood[i] > 0) {
        const swept = (blood[i] * out) / depth / total;
        spread(blood, i, 1, right * swept);
        spread(blood, i, -1, left * swept);
        spread(blood, i, STRIDE, down * swept);
        spread(blood, i, -STRIDE, up * swept);
        blood[i] -= total * swept;
    }
    heights[i] = height - out;
    water[i] = depth - out;
    flowing ||= out > (depth > DEEP ? CALM_POOL : CALM_FILM);
}
function pass(water: Float32Array, i: number, way: number, amount: number): void {
    if (amount > 0) {
        water[i + way] += amount;
        heights[i + way] += amount;
        if (isEdge[i]) {
            report(i, way, amount * WATER_ARRIVES);
        }
    }
}
function spread(fluid: Float32Array, i: number, way: number, amount: number): void {
    if (amount > 0) {
        fluid[i + way] += amount;
        if (isEdge[i]) {
            report(i, way, amount * FLUID_ARRIVES);
        }
    }
}
/** Tells the block next to that of a cell that something has run into it. */
function report(i: number, way: number, amount: number): void {
    const block = BLOCK_OF[i + way];
    if (amount > arrived[block] && block !== BLOCK_OF[i]) {
        arrived[block] = amount;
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
    spread(fluid, i, 1, right * share);
    spread(fluid, i, -1, left * share);
    spread(fluid, i, STRIDE, down * share);
    spread(fluid, i, -STRIDE, up * share);
    fluid[i] -= out;
    flowing ||= out > 0.004;
}
/** Blood spreads out in standing water, in clouds rather than evenly. */
function mix(page: TerrainPage, i: number, puddles: number): void {
    const { blood } = page;
    const speed = 0.05 + 0.26 * grain[(i * 7) % grain.length];
    for (let side = 0; side < 4; side++) {
        const way = side === 0 ? 1 : side === 1 ? -1 : side === 2 ? STRIDE : -STRIDE;
        if (blood[i + way] < blood[i] && isOpen(page, i + way, puddles)) {
            const flux = (blood[i] - blood[i + way]) * speed * 0.6;
            blood[i] -= flux;
            spread(blood, i, way, flux);
            flowing ||= flux > 0.004;
        }
    }
}
/** Warm blood melts its way into the snow and colours it. */
function soak({ blood, redSnow, cover, fill }: TerrainPage, i: number, rate: number): void {
    // Half of it in a second, and a little more as long as there is any.
    const soaked = blood[i] - Math.max(0, (blood[i] + 0.04) * Math.exp(-0.5 * rate) - 0.04);
    blood[i] -= soaked;
    redSnow[i] += soaked;
    cover[i] = Math.max(0.35, cover[i] - soaked * 0.5);
    fill[i] = Math.max(0, fill[i] - soaked * 2);
}
/** Red snow spreads like in blotting paper, is snowed over and gives the blood back when it melts: what is buried shows up three times as fast. */
function keepInSnow({ blood, redSnow, buried }: TerrainPage, i: number, covered: number, melted: number, kept: number): void {
    creep(redSnow, i, 0.12 + 0.4 * grain[i], rates.redPace, evenGround);
    const hidden = redSnow[i] * covered;
    const left = melted ? Math.exp(-melted) : 1;
    const unseen = left * left * left;
    const visible = (redSnow[i] - hidden) * left + 1.5 * buried[i] * (left - unseen);
    const below = buried[i] * unseen + hidden;
    blood[i] += Math.max(0, redSnow[i] + buried[i] - visible - below);
    redSnow[i] = visible < 0.002 && !(melted && buried[i]) && !blood[i] ? 0 : visible * kept;
    buried[i] = below < 0.01 && !hidden ? 0 : below;
}
function createGrain(): Float32Array {
    const random = new VfxRandom(977);
    const rough = Float32Array.from({ length: STRIDE * STRIDE }, () => random.next());
    return rough.map((value, i) => (value + rough[(i + 1) % rough.length] + rough[(i + STRIDE) % rough.length]) / 3);
}
