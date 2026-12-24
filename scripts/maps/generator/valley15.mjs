// The snow valley of the lab for the two other rules: oil instead of ore, and all players around the bridge in its middle.
import { HARNESS } from './paths.mjs';
import { Plan } from './plan.mjs';

const { buildWorld } = await import(HARNESS + '/assets/game/_maps.mjs');
const key = (rx, ry) => ry * 512 + rx;

function valley() {
    const w = buildWorld('snow');
    w.C = (w.W + w.H) / 2;
    w.notes = [];
    w.fields = [];
    w.isExact = true;
    w.usable = Plan.prototype.usable;
    w.placeOf = Plan.prototype.placeOf;
    w.isHigh = (rx, ry) => !!w.high[w.i(rx, ry)];
    return w;
}
const isOre = (o) => (o.id >= 102 && o.id <= 121) || (o.id >= 27 && o.id <= 38);
/** Every field of ore becomes two or three derricks, a field of gems one. */
function oil() {
    const w = valley();
    for (const [k, o] of w.overlays) if (isOre(o)) { w.overlays.delete(k); w.blocked.delete(k); }
    w.objects.terrain = w.objects.terrain.filter((t) => { if (!/^TIBTRE/.test(t.name)) return true; w.blocked.delete(key(t.rx, t.ry)); return false; });
    for (const [u, v, count] of [[28, 13, 3], [10, 28, 2], [60, 13, 3], [78, 28, 2], [28, 75, 3], [10, 61, 2], [60, 75, 3], [78, 60, 2], [30, 36, 1], [58, 52, 1]]) {
        const c = w.cellAt(u, v);
        for (let k = 0; k < count; k++) {
            const [a, b] = [[-2, -1], [2, -1], [0, 3]][k];
            let spot;
            for (let r = 0; r < 9 && !spot; r++) for (let j = -r; j <= r && !spot; j++) for (let i = -r; i <= r && !spot; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r && w.free(c.rx + a + i, c.ry + b + j, 2, 2, 1)) spot = { rx: c.rx + a + i, ry: c.ry + b + j };
            if (!spot) { w.notes.push(`no place for a derrick near ${u}, ${v}`); continue; }
            w.house('CAOILD', spot.rx, spot.ry, 2, 2);
            w.fields.push({ ...spot, r: 1, well: true, worth: 6000 });
        }
    }
    return w;
}
/** Two players at each end of the bridge, everybody has the way to a place for a base of his own. */
function race() {
    const w = valley(), sites = w.starts.map((c) => ({ ...c }));
    const isOpen = (rx, ry) => { const c = w.cell(rx, ry); if (!c || !w.isLand(rx, ry)) return false; return true; };
    const things = new Set([...w.objects.terrain.map((t) => key(t.rx, t.ry)), ...w.overlays.keys()]);
    const SIZE = { CAHSE01: [3, 2], CAHSE02: [3, 2], CAHSE04: [3, 2], CAHSE05: [1, 2], CAHSE06: [2, 1], CAHSE07: [2, 3], CAIND01: [4, 4], CAHOSP: [6, 4], CAOILD: [2, 2], CABUNK01: [2, 2] };
    for (const s of w.objects.structures) { const [a, b] = SIZE[s.name] ?? [1, 1]; for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) things.add(key(s.rx + i, s.ry + j)); }
    const isBridge = (k) => { const o = w.overlays.get(k); return !!o && o.id >= 205 && o.id <= 230; };
    /** Cells to drive from a place, by breadth first search. */
    const walk = (from) => {
        const d = new Map([[key(from.rx, from.ry), 0]]);
        let line = [from];
        while (line.length) {
            const next = [];
            for (const c of line) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const rx = c.rx + a, ry = c.ry + b, k = key(rx, ry);
                if (d.has(k) || !w.cell(rx, ry) || (!isBridge(k) && (!isOpen(rx, ry) || things.has(k))) || Math.abs(w.cell(rx, ry).z - w.cell(c.rx, c.ry).z) > 1) continue;
                d.set(k, d.get(key(c.rx, c.ry)) + 1);
                next.push({ rx, ry });
            }
            line = next;
        }
        return d;
    };
    const clear = (rx, ry, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const c = w.cell(rx + i, ry + j), k = key(rx + i, ry + j); if (!c || !isOpen(rx + i, ry + j) || !w.isFlat(rx + i, ry + j) || things.has(k) || c.z !== w.cell(rx, ry).z) return false; } return true; };
    const M = { rx: 88, ry: 88.5 }, options = sites.map((site) => {
        const d = walk(site), out = [];
        for (let ry = 60; ry < 120; ry++) for (let rx = 60; rx < 120; rx++) { const away = Math.hypot(rx - M.rx, ry - M.ry); if (away < 26 && d.has(key(rx, ry)) && clear(rx, ry, 2)) out.push({ rx, ry, away, way: d.get(key(rx, ry)) }); }
        return out;
    });
    // The same way for all, and as close to the middle as that allows.
    let best;
    for (let aim = 30; aim < 90; aim++) {
        const pick = [];
        for (const list of options) {
            const fit = list.filter((c) => Math.abs(c.way - aim) <= 1 && pick.every((p) => Math.hypot(p.rx - c.rx, p.ry - c.ry) >= 9)).sort((a, b) => a.away - b.away)[0];
            if (!fit) break;
            pick.push(fit);
        }
        if (pick.length < sites.length) continue;
        const score = Math.max(...pick.map((c) => c.away));
        if (!best || score < best.score) best = { score, pick, aim };
    }
    w.notes.push(`starts ${best.pick.map((c) => `${c.rx},${c.ry} way ${c.way}`).join('; ')}`);
    w.starts = best.pick.map(({ rx, ry }) => ({ rx, ry }));
    // Trees in the first steps of the vehicles go away.
    w.objects.terrain = w.objects.terrain.filter((t) => !/^TREE/.test(t.name) || w.starts.every((c) => Math.hypot(c.rx - t.rx, c.ry - t.ry) > 5));
    return w;
}
/** Looks like a plan for `build.mjs`. */
export const snowValley = (variant) => ({ build: variant === 'mw' ? oil : race, startTogether() { return this; } });
