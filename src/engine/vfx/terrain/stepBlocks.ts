import { DEEP } from "./crater/levelPools";
import { stepPits } from "./crater/pitFlow";
import { look, sumUp } from "./noticing";
import { BLOCK, BLOCK_CELLS, BLOCK_COUNT, FIRST_CELL, MOST_SWEEPS, notes, SHORTEST, turns } from "./PageWork";
import { beginSteps, flowOn, LEAST_WATER, levelWater, stepPage, type Climate } from "./TerrainFlow";
import { STRIDE, type TerrainPage } from "./TerrainPage";
/** What it takes to let the liquids of a cell get one cell further, compared with everything else that goes on there. */
const SWEEP_COST = 0.4;
/** Water, blood, oil and red snow of the blocks before they run, and which of them each block had, see `PageWork.wet`. */
const before = [0, 1, 2, 3].map(() => new Float32Array(STRIDE * STRIDE));
const had = new Uint8Array(BLOCK_COUNT);
/** Cells that the liquids of each block get further. */
const sweeps = new Uint8Array(BLOCK_COUNT);
/**
 * Moves the blocks in `turns` forward to a time and plans their next step. The border cells next to them must be up to
 * date; what flows out of the page is found there afterwards.
 * @returns What that was worth, in cells
 */
export function stepBlocks(page: TerrainPage, count: number, time: number, climate: Climate): number {
    const { work } = page;
    const { from, ran, since, used, wet } = work;
    const { arrived, change, flowing, lively, moved, pouring, stepped } = notes;
    const isBackwards = work.isBackwards = !work.isBackwards;
    const isWeather = climate.rain > 0.01 || climate.snowfall > 0.01;
    let cells = 0;
    let most = 0;
    stepped.fill(0);
    arrived.fill(0);
    beginSteps(isBackwards);
    for (let k = 0; k < count; k++) {
        const b = turns[isBackwards ? count - 1 - k : k];
        stepped[b] = 1;
        change[b] = flowing[b] = sweeps[b] = 0;
        if (work.isFull(b, time)) {
            const dt = time - since[b];
            work.block = b;
            stepPage(page, dt, Math.min(dt, time - from[b]), climate);
            stepPits(page, dt, climate);
            work.plan(b, time, dt, change[b], lively[b] > 0, pouring[b] > 0, isWeather);
            cells += BLOCK_CELLS;
        }
        had[b] = wet[b];
        if (wet[b]) {
            remember(page, b);
            sweeps[b] = Math.max(1, Math.min(MOST_SWEEPS, Math.round((time - ran[b]) / SHORTEST)));
            most = Math.max(most, sweeps[b]);
        }
    }
    for (let sweep = 0; sweep < most; sweep++) {
        const isReverse = isBackwards === (sweep % 2 === 0);
        for (let k = 0; k < count; k++) {
            const b = turns[isReverse ? count - 1 - k : k];
            if (sweep < sweeps[b] && (!sweep || flowing[b])) {
                flowOn(page, b, isReverse, climate);
                cells += BLOCK_CELLS * SWEEP_COST;
            }
        }
    }
    levelWater(page, time);
    for (let b = 0; b < BLOCK_COUNT; b++) {
        moved[b] = arrived[b] ? 1 : 0;
        if (stepped[b]) {
            const amount = had[b] || arrived[b] ? compare(page, b) : 0;
            work.planRun(b, time, amount, flowing[b] > 0, arrived[b]);
            work.change(b, change[b] + amount);
            moved[b] |= change[b] || amount ? 1 : 0;
            used[b] ||= wet[b] ? 1 : 0;
            if (!used[b]) {
                clear(page, b);
                work.close(b);
            }
        }
        else if (arrived[b]) {
            work.receive(b, arrived[b], time, climate.mud);
        }
    }
    page.fit();
    work.settle(time);
    return cells;
}
function remember({ fluids, work }: TerrainPage, b: number): void {
    const first = FIRST_CELL[b];
    for (let f = 0; f < fluids.length; f++) {
        if ((work.wet[b] >> f) & 1) {
            const fluid = fluids[f];
            const old = before[f];
            for (let row = 0; row < BLOCK; row++) {
                for (let i = first + row * STRIDE; i < first + BLOCK + row * STRIDE; i++) {
                    old[i] = fluid[i];
                }
            }
        }
    }
}
/** Finds out which liquids a block still has, and how much of a change one sees since they were remembered, see `noticing.ts`. */
function compare({ fluids, water, work }: TerrainPage, b: number): number {
    const first = FIRST_CELL[b];
    let largest = 0;
    let sum = 0;
    let found = 0;
    let deepest = 0;
    for (let f = 0; f < fluids.length; f++) {
        const isNew = !((had[b] >> f) & 1);
        if (isNew && !notes.arrived[b]) {
            continue;
        }
        const fluid = fluids[f];
        const old = before[f];
        let highest = 0;
        for (let row = 0; row < BLOCK; row++) {
            for (let i = first + row * STRIDE; i < first + BLOCK + row * STRIDE; i++) {
                const is = fluid[i];
                const was = isNew ? 0 : old[i];
                highest = is > highest ? is : highest;
                if (is !== was) {
                    const change = (look(f, is, water[i]) - look(f, was, water[i])) ** 2;
                    largest = change > largest ? change : largest;
                    sum += change;
                }
            }
        }
        found |= highest > (f ? 0 : LEAST_WATER) ? 1 << f : 0;
        deepest = f ? deepest : highest;
    }
    work.wet[b] = found;
    work.deep[b] = deepest > DEEP ? 1 : 0;
    return sumUp(largest, sum);
}
/** Nobody can tell any more that a shell has dug in a block. */
function clear({ firm, grit, stir, damp, packed }: TerrainPage, b: number): void {
    const first = FIRST_CELL[b];
    for (const field of [firm, grit, stir, damp, packed]) {
        for (let row = 0; row < BLOCK; row++) {
            field.fill(0, first + row * STRIDE, first + BLOCK + row * STRIDE);
        }
    }
}
