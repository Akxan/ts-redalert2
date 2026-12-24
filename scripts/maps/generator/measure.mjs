// How a map plays: room for a base, way to the ore, ways between the players, water for shipyards.
import { SIZES } from './plan.mjs';

const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
export function measure(world, store) {
    const SIDE = 512, land = new Uint8Array(SIDE * SIDE), sea = new Uint8Array(SIDE * SIDE), level = new Int8Array(SIDE * SIDE).fill(-1), build = new Uint8Array(SIDE * SIDE);
    for (const [key, cell] of world.cells) {
        const rx = key % SIDE, ry = (key - rx) / SIDE;
        if (!world.usable(rx, ry)) continue;
        const { terrain, ramp } = store.place(world, rx, ry);
        level[key] = cell.z;
        land[key] = terrain === 9 || terrain === 15 ? 0 : 1;
        sea[key] = terrain === 9 ? 1 : 0;
        build[key] = (terrain === 13 || terrain === 14 || terrain === 11 || terrain === 12) && !ramp ? 1 : 0;
    }
    for (const { rx, ry, name } of world.objects.structures) { const [w, h] = SIZES[name] ?? [1, 1]; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (ry + j) * SIDE + rx + i; land[k] = build[k] = 0; } }
    for (const { rx, ry } of world.objects.terrain) land[ry * SIDE + rx] = build[ry * SIDE + rx] = sea[ry * SIDE + rx] = 0;
    const ore = new Map();
    for (const o of world.overlays.values()) {
        const k = o.ry * SIDE + o.rx, isBridge = (o.id >= 205 && o.id <= 230) || (o.id >= 74 && o.id <= 99);
        if (isBridge) { if (level[k] >= 0) land[k] = 1; sea[k] = 0; build[k] = 0; }
        else if ((o.id >= 102 && o.id <= 121) || (o.id >= 27 && o.id <= 38)) { build[k] = 0; ore.set(k, (o.value + 1) * (o.id < 40 ? 50 : 25)); }
        else { land[k] = build[k] = 0; }
    }
    const isBridge = new Set([...world.overlays.values()].filter((o) => (o.id >= 205 && o.id <= 230) || (o.id >= 74 && o.id <= 99)).map((o) => o.ry * SIDE + o.rx));
    /** Ways from a cell, in cells. */
    const walk = (from, open, usesBridges = true) => {
        const d = new Float64Array(SIDE * SIDE).fill(Infinity), heap = [[0, from]];
        d[from] = 0;
        const push = (e) => { heap.push(e); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
        const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
        while (heap.length) {
            const [w, k] = pop();
            if (w > d[k]) continue;
            for (const [a, b, l] of STEPS) {
                const m = k + b * SIDE + a;
                if (!open[m] || Math.abs(level[m] - level[k]) > 1 || (!usesBridges && isBridge.has(m)) || (a && b && (!open[k + a] || !open[k + b * SIDE]))) continue;
                if (w + l < d[m]) { d[m] = w + l; push([w + l, m]); }
            }
        }
        return d;
    };
    /** Land with a cell of room on all sides: tanks do not queue there. */
    const wide = land.slice();
    for (const key of world.cells.keys()) if (land[key]) for (const [a, b] of STEPS) if (!land[key + b * SIDE + a] || Math.abs(level[key + b * SIDE + a] - level[key]) > 1) wide[key] = 0;
    const starts = world.starts.map(({ rx, ry }) => ry * SIDE + rx), players = [];
    starts.forEach((from, number) => {
        const { rx, ry } = world.starts[number], d = walk(from, land), broad = walk(from, wide);
        let free = 0, all = 0, money = 0, first = Infinity, reach = 0;
        for (let j = -15; j <= 15; j++) for (let i = -15; i <= 15; i++) if (Math.hypot(i, j) <= 15) { all++; const k = (ry + j) * SIDE + rx + i; if (build[k] && d[k] < 40) free++; }
        for (const [k, worth] of ore) { if (d[k] < first) first = d[k]; if (d[k] <= 34) money += worth; }
        // For a race: how far the nearest 150 cells of ore are.
        const oreWays = [...ore.keys()].map((k) => d[k]).sort((a, b) => a - b).slice(0, 150), oreWay = oreWays.reduce((a, b) => a + b, 0) / oreWays.length;
        const wells = world.objects.structures.filter((s) => s.name === 'CAOILD').map((s) => { let best = Infinity; for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) best = Math.min(best, d[(s.ry + j) * SIDE + s.rx + i]); return best; }).sort((a, b) => a - b);
        const ways = starts.map((to) => d[to]).filter((v, k) => k !== number), wideWays = starts.map((to) => broad[to]).filter((v, k) => k !== number);
        for (const key of world.cells.keys()) if (d[key] < Infinity) reach++;
        // Nearest place for a shipyard: 4 x 4 cells of water, counted from the edge of a construction yard.
        let yard = Infinity, spot;
        for (let j = -26; j <= 26; j++) for (let i = -26; i <= 26; i++) { let ok = true; for (let b = 0; b < 4 && ok; b++) for (let a = 0; a < 4 && ok; a++) if (!sea[(ry + j + b) * SIDE + rx + i + a]) ok = false; if (ok) { const gap = Math.max(Math.max(-2 - (i + 3), i - 2), Math.max(-2 - (j + 3), j - 2)); if (gap < yard) { yard = gap; spot = (ry + j) * SIDE + rx + i; } } }
        players.push({ free, all, money, first, oreWay, ways, wideWays, wells, yard, spot, reach });
    });
    // Do the shipyards share one sea?
    let sameSea;
    if (players.every((p) => p.spot !== undefined)) { const d = walk(players[0].spot, sea); sameSea = players.every((p) => d[p.spot] < Infinity); }
    let water = 0, total = 0;
    for (const key of world.cells.keys()) { total++; if (sea[key]) water++; }
    const lost = [...ore.keys()].filter((k) => { let best = Infinity; for (const p of [walk0()]) best = Math.min(best, p[k]); return best === Infinity; });
    function walk0() { return (measure.first ??= new WeakMap()).get(world) ?? (() => { const d = walk(starts[0], land); measure.first.set(world, d); return d; })(); }
    return { players, sameSea, water: water / total, lost, ore: [...ore.values()].reduce((a, b) => a + b, 0) };
}
const range = (list) => { const a = Math.min(...list), b = Math.max(...list); return [a, b]; };
/** What is wrong or unfair, as a list of sentences. */
export function judge(result, { naval, money = true, wells = false, duel = false } = {}) {
    const { players } = result, out = [], f = (v) => (Number.isFinite(v) ? Math.round(v) : 'none');
    const [freeLow, freeHigh] = range(players.map((p) => p.free)), [firstLow, firstHigh] = range(players.map((p) => p.first)), [cashLow, cashHigh] = range(players.map((p) => p.money));
    const near = players.map((p) => Math.min(...p.ways)), mean = players.map((p) => p.ways.reduce((a, b) => a + b, 0) / p.ways.length);
    if (freeLow < (duel ? 200 : 330)) out.push(`only ${freeLow} free cells at a start`);
    if (!duel && freeLow / freeHigh < 0.85) out.push(`free cells ${freeLow}..${freeHigh}`);
    if (money && firstHigh > (duel ? 60 : 16)) out.push(`first ore ${f(firstLow)}..${f(firstHigh)} cells away`);
    if (money && !duel && firstHigh - firstLow > 3) out.push(`first ore differs: ${f(firstLow)}..${f(firstHigh)}`);
    if (money && !duel && cashLow / cashHigh < 0.85) out.push(`ore near the starts ${cashLow}..${cashHigh}`);
    if (players.some((p) => p.ways.some((w) => w === Infinity))) out.push('a start cannot be reached');
    else if (players.some((p) => p.wideWays.some((w) => w === Infinity))) out.push('only a narrow way between two starts');
    if (!duel && Math.min(...near) / Math.max(...near) < 0.84) out.push(`nearest enemy ${f(Math.min(...near))}..${f(Math.max(...near))} cells away`);
    if (!duel && Math.min(...mean) / Math.max(...mean) < 0.86) out.push(`mean way ${f(Math.min(...mean))}..${f(Math.max(...mean))}`);
    if (naval && !(result.sameSea && players.every((p) => p.yard <= 12))) out.push(`shipyard ${players.map((p) => f(p.yard)).join()} one sea: ${result.sameSea}`);
    if (wells) { const have = players.map((p) => p.wells.filter((d) => d < 34).length); if (Math.min(...have) < 3) out.push('derricks near the starts: ' + have); const far = players.map((p) => p.wells.slice(0, 4).reduce((a, b) => a + b, 0) / Math.min(4, p.wells.length)); if (Math.min(...far) / Math.max(...far) < 0.78) out.push('way to the four nearest derricks: ' + far.map(f)); }
    if (duel) { const far = players.map((p) => p.oreWay); if (Math.min(...far) / Math.max(...far) < 0.82) out.push('mean way to the nearest ore: ' + far.map(f)); }
    if (result.lost.length) out.push(`${result.lost.length} cells of ore out of reach`);
    return out;
}
export const summary = ({ players, water, sameSea, ore }) => { const m = (g) => { const [a, b] = range(players.map(g)); return Math.round(a) === Math.round(b) ? `${Math.round(a)}` : `${Math.round(a)}-${Math.round(b)}`; }; return { free: m((p) => p.free), first: m((p) => p.first), money: m((p) => p.money), nearest: m((p) => Math.min(...p.ways)), mean: m((p) => p.ways.reduce((a, b) => a + b, 0) / p.ways.length), yard: m((p) => p.yard), wells: m((p) => p.wells.filter((d) => d < 34).length), water: Math.round(water * 100), sameSea, ore }; };
