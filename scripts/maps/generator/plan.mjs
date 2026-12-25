// Lays out one skirmish map: water, plateaus with ways up, roads and bridges, hills, ground, ore, houses, trees.
//
// Places are given as (s, t): cells from the middle of the map, s to the right and t down on the screen.
// Blocks of 3x3 cells carry plateaus, ways and roads, so that few different pictures are enough for all maps:
// a block (p, q) lies 3p cells along x and 3q along y from the middle. Everything a map asks for is repeated by its
// symmetry, so that every player gets the same.
import { HARNESS } from './paths.mjs';

const { rng, clamp, fbm } = await import(HARNESS + '/lib/draw.mjs');
export { rng, clamp };

const Q = Math.SQRT1_2;
/** Water levels of a corner: dry land, wet sand, shallow and deep water. */
export const DRY = -2, SAND = -0.75, SHALLOW = 0.75, DEEP = 2.5;
export const UP = 4;

// ---- shapes: functions of a place that tell how far inside it is, in cells, negative outside
export const disc = (s, t, r) => (a, b) => r - Math.hypot(a - s, b - t);
export const oval = (s, t, rs, rt, deg = 0) => {
    const c = Math.cos((deg * Math.PI) / 180), d = Math.sin((deg * Math.PI) / 180);
    return (a, b) => {
        const x = (a - s) * c + (b - t) * d, y = (b - t) * c - (a - s) * d, k = Math.hypot(x / rs, y / rt);
        return k < 1e-6 ? Math.min(rs, rt) : Math.hypot(x, y) * (1 / k - 1);
    };
};
export const box = (s, t, hs, ht, deg = 0) => {
    const c = Math.cos((deg * Math.PI) / 180), d = Math.sin((deg * Math.PI) / 180);
    return (a, b) => Math.min(hs - Math.abs((a - s) * c + (b - t) * d), ht - Math.abs((b - t) * c - (a - s) * d));
};
/** Everything beyond a line `dist` cells away from the middle, in direction `deg` (0 = right, 90 = down). */
export const side = (deg, dist) => { const c = Math.cos((deg * Math.PI) / 180), d = Math.sin((deg * Math.PI) / 180); return (a, b) => a * c + b * d - dist; };
/** A band along points, `half` cells to both sides (a list for a changing width). */
export const band = (points, half) => (a, b) => {
    let best = -1e9;
    for (let k = 1; k < points.length; k++) {
        const [x0, y0] = points[k - 1], [x1, y1] = points[k], lx = x1 - x0, ly = y1 - y0, l2 = lx * lx + ly * ly || 1;
        const f = clamp(((a - x0) * lx + (b - y0) * ly) / l2);
        const w = Array.isArray(half) ? half[k - 1] + (half[k] - half[k - 1]) * f : half;
        best = Math.max(best, w - Math.hypot(a - x0 - f * lx, b - y0 - f * ly));
    }
    return best;
};
export const ring = (r0, r1) => (a, b) => { const r = Math.hypot(a, b); return Math.min(r - r0, r1 - r); };
/** Land up to `dist` cells from the middle line in t, its edge runs in long steps along the grid. */
export const cliffs = (dist, period = 24, shift = 0) => (a, b) => (dist + Math.abs(((Math.abs(a) + shift) % period) - period / 2) - Math.abs(b)) * Q;
export const wedge = (deg, half) => (a, b) => { const r = Math.hypot(a, b); let d = Math.abs((Math.atan2(b, a) * 180) / Math.PI - deg) % 360; d = d > 180 ? 360 - d : d; return r * Math.sin((clamp(half - d, -90, 90) * Math.PI) / 180); };
export const any = (...f) => (a, b) => Math.max(...f.map((g) => g(a, b)));
export const both = (...f) => (a, b) => Math.min(...f.map((g) => g(a, b)));
export const not = (f) => (a, b) => -f(a, b);
export const grown = (f, by) => (a, b) => f(a, b) + by;
/** A place `r` cells from the middle, 0 degrees = right, 90 = down. */
export const at = (deg, r) => [Math.cos((deg * Math.PI) / 180) * r, Math.sin((deg * Math.PI) / 180) * r];

// ---- symmetries, as matrices for (x, y)
const turn = (deg) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [c, -s, s, c].map((v) => (Math.abs(v) < 1e-9 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-9 ? Math.sign(v) : v)); };
const mul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3]].map((v) => (Math.abs(v) < 1e-9 ? 0 : v));
const LR = [0, 1, 1, 0], TB = [0, -1, -1, 0];
const turns = (n) => Array.from({ length: n }, (_, i) => turn((360 / n) * i));
const SYM = {
    r1: [turn(0)], r2: turns(2), r3: turns(3), r4: turns(4), r6: turns(6),
    lr: [turn(0), LR], tb: [turn(0), TB], d2: [turn(0), LR, TB, turn(180)],
    mx: [turn(0), [-1, 0, 0, 1]], my: [turn(0), [1, 0, 0, -1]], x2: [turn(0), [-1, 0, 0, 1], [1, 0, 0, -1], turn(180)],
    d3: turns(3).flatMap((m) => [m, mul(m, LR)]), d4: turns(4).flatMap((m) => [m, mul(m, LR)]), d6: turns(6).flatMap((m) => [m, mul(m, LR)]),
};
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Ground that may meet in one cell. Everything else gets the ground of the map in between. */
const PAIRS = new Set(['grass,lush', 'grass,sand', 'dirt,grass', 'grass,pave', 'dirt,sand', 'pave,sand', 'dirt,pave']);

export class Plan {
    /**
     * @param size N, or [W, H]: the map shows about N cells in a row and N rows
     * @param sym one of SYM
     * @param base ground of the map, `coast` that along its water
     */
    constructor({ size, sym = 'r2', theater = 'temperate', base = 'grass', coast, seed = 'map', variant = '' }) {
        const [W, H] = Array.isArray(size) ? size : [size, size];
        if ((W + H) % 2 || ((W + H) / 2) % 3 !== 1) throw new Error(`size ${W} x ${H}: half of the sum has to be 3k + 1`);
        this.W = W;
        this.H = H;
        this.n = W + H + 4;
        this.C = (W + H) / 2;
        this.group = SYM[sym];
        this.isExact = this.group.every((m) => m.every((v) => Number.isInteger(v)));
        this.theater = theater;
        this.base = base;
        this.coast = coast ?? base;
        this.seed = seed;
        this.variant = variant;
        this.isMiddleHigh = false;
        this.rand = rng(seed + ':' + variant);
        this.starts = [];
        this.notes = [];
        this.ops = { water: [], high: [], ways: [], roads: [], hills: [], mats: [], ore: [], things: [], towns: [], woods: [], fences: [], level: [] };
        this.K = Math.ceil(this.n / 6) + 1;
        this.span = 2 * this.K + 1;
        this.noises = new Map();
        this.trees = treeNames({ snow: 'snow', urban: 'street' }[theater] ?? 'mixed');
        this.lamp = { snow: 'LT_GEN02', urban: 'LT_EUR01' }[theater] ?? 'LT_GEN01';
    }
    // ---- what a map can ask for
    /** A place to start, dry, level and free for `r` cells. `up`: on a plateau. */
    start(s, t, { r = 11.5, up = false, images = true } = {}) {
        if (this.variant === 'du') { this.ops.level.push({ s, t, r: r - 0.5, up, isDry: true, isSite: true }); return this; }
        for (const c of images ? this.cellsOf(s, t) : [this.cellOf(s, t)]) this.starts.push({ ...c, r, up });
        return this;
    }
    /** Everybody close together in the middle, for the race to the best places. */
    startTogether(count, r = { 2: 6, 3: 7, 4: 8, 6: 11, 8: 14 }[count] ?? 12) {
        // Everybody looks at a place for a base of his own, all about equally far from it.
        const sites = this.ops.level.filter((o) => o.isSite).flatMap((o) => this.cellsOf(o.s, o.t).map((c) => this.placeOf(c.rx, c.ry))), far = sites.map((c) => Math.hypot(...c)), least = Math.min(...far);
        this.ops.level.push({ s: 0, t: 0, r: r + 6, up: this.isMiddleHigh, isDry: true });
        for (let k = 0; k < count; k++) {
            const [s, t] = sites.length === count ? [sites[k][0], sites[k][1]].map((v) => (v / far[k]) * (r + Math.min(6, (far[k] - least) / 2))) : at((360 / count) * k + (count === 8 ? 22.5 : 0), r);
            this.starts.push({ ...this.cellOf(s, t), r: 6, up: this.isMiddleHigh });
        }
        return this;
    }
    sea(shape, wob = 1.8, opt = {}) { this.ops.water.push({ shape, wob, wet: true, scale: 11, ...opt }); return this; }
    land(shape, wob = 1.4, opt = {}) { this.ops.water.push({ shape, wob, wet: false, scale: 11, ...opt }); return this; }
    /** A plateau. `sea`: it may stand in the water. */
    high(shape, wob = 1.5, opt = {}) { this.ops.high.push({ shape, wob, up: true, ...opt }); return this; }
    low(shape, wob = 0, opt = {}) { this.ops.high.push({ shape, wob, up: false, ...opt }); return this; }
    /** A way up near a place, `wide` blocks wide. */
    way(s, t, opt = {}) { this.ops.ways.push({ s, t, wide: 2, ...opt }); return this; }
    /** Round hills, `top` levels high, one level every `slope` cells. */
    hill(shape, top = 2, { wob = 1.6, slope = 2.2, images = true } = {}) { this.ops.hills.push({ shape, top, wob, slope, images }); return this; }
    paint(mat, shape, wob = 1.4, opt = {}) { this.ops.mats.push({ mat, shape, wob, ...opt }); return this; }
    /** Patches of another ground all over the map, `share` 0..1 of it. */
    speckle(mat, share = 0.25, scale = 9) { this.ops.mats.push({ mat, speckle: share, scale }); return this; }
    /** Sand along the water, up to `wide` cells. */
    beach(wide = 3, mat = 'sand') { this.ops.mats.push({ mat, beach: wide }); return this; }
    ore(s, t, r = 5.4, opt = {}) { this.ops.ore.push({ s, t, r, ...opt }); return this; }
    gems(s, t, r = 2.8, opt = {}) { this.ops.ore.push({ s, t, r, gems: true, ...opt }); return this; }
    /** A road along blocks: [[p, q], [p, q], ...], every step along x or y. */
    road(points, opt = {}) { this.ops.roads.push({ points, kind: 'asphalt', ...opt }); return this; }
    track(points, opt = {}) { this.ops.roads.push({ points, kind: 'dirt', ...opt }); return this; }
    /** Houses between streets, see `addTown`. */
    town(opt) { this.ops.towns.push(opt); return this; }
    thing(name, s, t, opt = {}) { this.ops.things.push({ name, s, t, ...opt }); return this; }
    /** Trees: `dense` 0..1 of the cells inside a shape. */
    wood(shape, dense = 0.3, opt = {}) { this.ops.woods.push({ shape, dense, ...opt }); return this; }
    /** Fence around a box of cells, open in the middle of its sides. */
    fence(s, t, hx, hy, opt = {}) { this.ops.fences.push({ s, t, hx, hy, ...opt }); return this; }
    /** Fence along points, open at some places: `gates` in cells from its beginning. */
    fenceLine(points, opt = {}) { this.ops.fences.push({ points, ...opt }); return this; }
    /** Keeps ground flat and free of trees. */
    clearing(s, t, r, opt = {}) { this.ops.level.push({ s, t, r, ...opt }); return this; }

    // ---- places
    cellOf(s, t) { return { rx: this.C + Math.round((s + t) * Q), ry: this.C + Math.round((t - s) * Q) }; }
    cellsOf(s, t, images = true) {
        if (!images) return [this.cellOf(s, t)];
        const out = [], seen = new Set(), c = this.cellOf(s, t), x = (s + t) * Q, y = (t - s) * Q;
        for (const m of this.group) {
            const rx = this.isExact ? this.C + m[0] * (c.rx - this.C) + m[1] * (c.ry - this.C) : this.C + Math.round(m[0] * x + m[1] * y);
            const ry = this.isExact ? this.C + m[2] * (c.rx - this.C) + m[3] * (c.ry - this.C) : this.C + Math.round(m[2] * x + m[3] * y);
            const key = ry * 512 + rx;
            if (!seen.has(key)) { seen.add(key); out.push({ rx, ry, m }); }
        }
        return out;
    }
    placeOf(rx, ry) { const x = rx - this.C, y = ry - this.C; return [(x - y) * Q, (x + y) * Q]; }
    inside(rx, ry, margin = 0) {
        const dx = rx - ry + this.W - 1, dy = rx + ry - this.W - 1;
        return dx >= margin * 2 && dx <= 2 * this.W - 2 - margin * 2 && dy >= margin * 2 && dy <= 2 * this.H - 1 - margin * 2;
    }
    /** Where one can build and drive: the map shows a little more than that. */
    usable(rx, ry, margin = 0) {
        const dx = rx - ry + this.W - 1, dy = rx + ry - this.W - 1, m = margin * 2;
        return dx >= 5 + m && dx <= 2 * this.W - 7 - m && dy >= 11 + m && dy <= 2 * this.H - 12 - m;
    }
    i(a, b) { return b * this.n + a; }
    block(p, q) { return (q + this.K) * this.span + p + this.K; }
    isBlock(p, q) { return Math.abs(p) <= this.K && Math.abs(q) <= this.K; }
    /** Noise -1..1 that is the same for all players. */
    noise(name, scale, octaves = 3) {
        const key = name + scale;
        let f = this.noises.get(key);
        if (!f) {
            const g = fbm([...(this.seed + name)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7) & 0xffff, octaves), { group } = this, k = 2.6 / Math.sqrt(group.length);
            f = (x, y) => { let sum = 0; for (const m of group) sum += g((m[0] * x + m[1] * y) / scale + 700, (m[2] * x + m[3] * y) / scale + 700) - 0.5; return clamp(sum * k, -1.4, 1.4); };
            this.noises.set(key, f);
        }
        return f;
    }
    /** The largest value of a shape over all players. */
    reach(shape, x, y, images = true) {
        if (!images) return shape((x - y) * Q, (x + y) * Q);
        let best = -1e9;
        for (const m of this.group) { const a = m[0] * x + m[1] * y, b = m[2] * x + m[3] * y; best = Math.max(best, shape((a - b) * Q, (a + b) * Q)); }
        return best;
    }
    // ---- the map
    build() {
        this.pickRoadBlocks();
        this.fillWater();
        this.raisePlateaus();
        this.cutWays();
        this.layRoads();
        this.shapeHills();
        this.makeCells();
        this.paintGround();
        this.reserve();
        this.addOre();
        this.addThings();
        this.ops.towns.forEach((town) => this.addTown(town));
        this.addFences();
        this.addLamps();
        this.addWoods();
        return this;
    }
    eachVertex(fn) { for (let j = 1; j < this.n - 1; j++) for (let i = 1; i < this.n - 1; i++) fn(i, j, j * this.n + i, i - this.C - 0.5, j - this.C - 0.5); }
    pickRoadBlocks() {
        this.lanes = [];
        const seen = new Set();
        for (const { points, kind, images = true } of this.ops.roads) {
            for (const m of images && this.isExact ? this.group : [this.group[0]]) {
                for (let k = 1; k < points.length; k++) {
                    const [a, b] = [points[k - 1], points[k]].map(([p, q]) => [m[0] * p + m[1] * q, m[2] * p + m[3] * q]);
                    if (a[0] !== b[0] && a[1] !== b[1]) throw new Error('roads run along x or y: ' + JSON.stringify(points));
                    const axis = a[1] === b[1] ? 'x' : 'y', row = axis === 'x' ? a[1] : a[0], from = Math.min(axis === 'x' ? a[0] : a[1], axis === 'x' ? b[0] : b[1]), to = Math.max(axis === 'x' ? a[0] : a[1], axis === 'x' ? b[0] : b[1]);
                    const key = [axis, row, from, to].join();
                    if (!seen.has(key)) { seen.add(key); this.lanes.push({ axis, row, from, to, kind }); }
                }
            }
        }
        // Lanes on one line that touch become one.
        for (let k = 0; k < this.lanes.length; k++) {
            for (let l = k + 1; l < this.lanes.length; l++) {
                const a = this.lanes[k], b = this.lanes[l];
                if (a.axis === b.axis && a.row === b.row && a.kind === b.kind && a.from <= b.to && b.from <= a.to) { a.from = Math.min(a.from, b.from); a.to = Math.max(a.to, b.to); this.lanes.splice(l, 1); l = k; }
            }
        }
        this.laneBlocks = new Uint8Array(this.span * this.span);
        for (const { axis, row, from, to } of this.lanes) for (let k = from; k <= to; k++) { const [p, q] = axis === 'x' ? [k, row] : [row, k]; if (this.isBlock(p, q)) this.laneBlocks[this.block(p, q)] = 1; }
    }
    fillWater() {
        const { n } = this, wet = new Uint8Array(n * n);
        const noise = this.ops.water.map((op, k) => this.noise('water' + (op.like ?? k), op.scale)), rim = this.noise('rim', 9);
        const dry = [...this.starts, ...this.ops.level.filter((o) => o.isDry).flatMap((o) => this.cellsOf(o.s, o.t).map((c) => ({ ...c, r: o.r })))];
        for (let j = 0; j < n; j++) {
            for (let i = 0; i < n; i++) {
                const x = i - this.C - 0.5, y = j - this.C - 0.5;
                let w = -99;
                this.ops.water.forEach((op, k) => {
                    const v = this.reach(op.shape, x, y, op.images !== false) + noise[k](x, y) * op.wob;
                    w = op.wet ? Math.max(w, v) : Math.min(w, -v);
                });
                if (w > 0) for (const { rx, ry, r } of dry) w = Math.min(w, Math.hypot(i - rx - 0.5, j - ry - 0.5) - r - 1.6 - rim(x, y) * 1.6);
                wet[j * n + i] = w > 0 ? 1 : 0;
            }
        }
        const count = (m, k) => m[k - 1] + m[k + 1] + m[k - n] + m[k + n] + m[k - n - 1] + m[k - n + 1] + m[k + n - 1] + m[k + n + 1];
        const soften = (times) => { for (let pass = 0; pass < times; pass++) { const src = wet.slice(); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i, c = count(src, k); wet[k] = c > 4 ? 1 : c < 4 ? 0 : src[k]; } } };
        soften(3);
        this.dropSpecks(wet, 1, 46);
        this.dropSpecks(wet, 0, 30);
        this.wet = wet;
        const level = (this.vw = new Float32Array(n * n).fill(DRY));
        for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i, c = count(wet, k); level[k] = wet[k] ? (c === 8 ? DEEP : SHALLOW) : c ? SAND : DRY; }
        this.shore = this.spread((k) => wet[k] === 1);
        this.hasWater = wet.includes(1);
    }
    /** Turns connected areas of `value` with fewer than `least` corners into the opposite. */
    dropSpecks(mask, value, least) {
        const { n } = this, seen = new Uint8Array(n * n), stack = [];
        for (let k = 0; k < n * n; k++) {
            if (seen[k] || mask[k] !== value) continue;
            const part = [];
            seen[k] = 1;
            stack.push(k);
            while (stack.length) {
                const c = stack.pop(), i = c % n, j = (c - i) / n;
                part.push(c);
                for (const [a, b] of DIRS) { const x = i + a, y = j + b, d = y * n + x; if (x >= 0 && y >= 0 && x < n && y < n && !seen[d] && mask[d] === value) { seen[d] = 1; stack.push(d); } }
            }
            if (part.length < least) part.forEach((c) => (mask[c] = 1 - value));
        }
    }
    /** Cells to the nearest corner that `test` likes, up to 40. */
    spread(test) {
        const { n } = this, d = new Float32Array(n * n);
        for (let k = 0; k < n * n; k++) d[k] = test(k) ? 0 : 40;
        const pull = (k, l, w) => { if (d[l] + w < d[k]) d[k] = d[l] + w; };
        for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; pull(k, k - 1, 1); pull(k, k - n, 1); pull(k, k - n - 1, 1.41); pull(k, k - n + 1, 1.41); }
        for (let j = n - 2; j > 0; j--) for (let i = n - 2; i > 0; i--) { const k = j * n + i; pull(k, k + 1, 1); pull(k, k + n, 1); pull(k, k + n + 1, 1.41); pull(k, k + n - 1, 1.41); }
        return d;
    }
    /** Corner numbers of a block and `margin` cells around it. */
    cornersOf(p, q, margin = 0) {
        const x0 = this.C - 1 + 3 * p - margin, y0 = this.C - 1 + 3 * q - margin, out = [];
        for (let j = y0; j <= y0 + 3 + 2 * margin; j++) for (let i = x0; i <= x0 + 3 + 2 * margin; i++) if (i >= 0 && j >= 0 && i < this.n && j < this.n) out.push(j * this.n + i);
        return out;
    }
    raisePlateaus() {
        const { K, span } = this, high = (this.highBlocks = new Uint8Array(span * span)), noise = this.noise('high', 10);
        const inSea = new Uint8Array(span * span);
        for (let q = -K; q <= K; q++) {
            for (let p = -K; p <= K; p++) {
                let v = -99, sea = false;
                for (const op of this.ops.high) {
                    const d = this.reach(op.shape, 3 * p, 3 * q, op.images !== false) + noise(3 * p, 3 * q) * op.wob;
                    if (op.up) { if (d > v) { v = d; sea = !!op.sea; } } else v = Math.min(v, -d);
                }
                for (const { rx, ry, r, up } of this.starts) { const d = Math.hypot(3 * p - rx + this.C, 3 * q - ry + this.C); v = up ? Math.max(v, r + 1.5 - d) : Math.min(v, d - r - 2.4); }
                for (const { s, t, r, up } of this.ops.level) for (const c of this.cellsOf(s, t)) { const d = Math.hypot(3 * p - c.rx + this.C, 3 * q - c.ry + this.C); v = up ? Math.max(v, r + 1.5 - d) : Math.min(v, d - r - 2.4); }
                const k = this.block(p, q);
                inSea[k] = sea ? 1 : 0;
                high[k] = v > 0 ? 1 : 0;
                if (high[k] && !sea && this.cornersOf(p, q, 3).some((c) => this.wet[c])) high[k] = 0;
            }
        }
        const lane = (p, q) => this.isBlock(p, q) && this.laneBlocks[this.block(p, q)];
        for (let q = -K + 1; q < K; q++) for (let p = -K + 1; p < K; p++) { let near = false; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) near ||= !!lane(p + a, q + b); if (near) high[this.block(p, q)] = 0; }
        for (let pass = 0; pass < 6; pass++) {
            const src = high.slice(), h = (p, q) => src[this.block(p, q)];
            for (let q = -K + 1; q < K; q++) {
                for (let p = -K + 1; p < K; p++) {
                    const k = this.block(p, q), four = h(p - 1, q) + h(p + 1, q) + h(p, q - 1) + h(p, q + 1);
                    if (h(p, q) && four <= 1) high[k] = 0;
                    // Blocks that only touch with a corner leave a hole nobody can use.
                    else if (h(p, q) && [[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([a, b]) => h(p + a, q + b) && !h(p + a, q) && !h(p, q + b))) high[k] = 0;
                    else if (!h(p, q) && four >= 3 && !(near(this, p, q))) high[k] = 1;
                    // A strip of one block is too narrow to stand on.
                    else if (h(p, q) && ((!h(p - 1, q) && !h(p + 1, q)) || (!h(p, q - 1) && !h(p, q + 1)))) high[k] = 0;
                }
            }
        }
        function near(plan, p, q) { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (lane(p + a, q + b)) return true; return plan.cornersOf(p, q, 3).some((c) => plan.wet[c]) && !inSea[plan.block(p, q)]; }
    }
    isHighBlock(p, q) { return this.isBlock(p, q) && this.highBlocks[this.block(p, q)] === 1; }
    isHigh(rx, ry) { return this.isHighBlock(Math.floor((rx - this.C + 1) / 3), Math.floor((ry - this.C + 1) / 3)); }
    cutWays() {
        this.fixed = new Map();
        this.ways = [];
        const taken = new Set(), h = (p, q) => this.isHighBlock(p, q);
        const isFree = (p, q) => !h(p, q) && !taken.has(p + ',' + q) && this.cornersOf(p, q, 1).every((c) => this.vw[c] === DRY);
        /** Points a way gets for a place, undefined where none is possible. */
        const rate = (p, q, d, wide) => {
            const u = [d[1] ? 1 : 0, d[0] ? 1 : 0];
            let score = 0;
            for (let k = 0; k < wide; k++) {
                const a = p + u[0] * k, b = q + u[1] * k;
                if (!h(a, b) || !h(a - d[0], b - d[1]) || !isFree(a + d[0], b + d[1]) || !isFree(a + 2 * d[0], b + 2 * d[1])) return undefined;
                if (h(a + 3 * d[0], b + 3 * d[1])) return undefined;
                if (!this.usable(this.C + 3 * (a + 2 * d[0]), this.C + 3 * (b + 2 * d[1]), 1)) return undefined;
            }
            for (const k of [-1, wide]) {
                const a = p + u[0] * k, b = q + u[1] * k;
                if (!h(a, b)) score += 4;
                if (h(a + d[0], b + d[1])) return undefined;
                if (h(a + 2 * d[0], b + 2 * d[1])) score += 6;
            }
            return score;
        };
        const cut = (p, q, d, wide) => {
            const u = [d[1] ? 1 : 0, d[0] ? 1 : 0], dir = d.join();
            for (let k = 0; k < wide; k++) for (let t = -1; t <= 2; t++) taken.add(p + u[0] * k + d[0] * t + ',' + (q + u[1] * k + d[1] * t));
            // First low cell next to the edge, then four cells down.
            const x = this.C + 3 * p + (d[0] > 0 ? 2 : d[0] < 0 ? -2 : -1), y = this.C + 3 * q + (d[1] > 0 ? 2 : d[1] < 0 ? -2 : -1);
            const cells = [];
            for (let k = 0; k < 3 * wide; k++) {
                for (let t = 0; t < 4; t++) {
                    const rx = x + u[0] * k + d[0] * t, ry = y + u[1] * k + d[1] * t, near = UP - t, far = UP - 1 - t;
                    this.fixed.set(ry * 512 + rx, dir === '1,0' ? [near, near, far, far] : dir === '-1,0' ? [far, far, near, near] : dir === '0,1' ? [far, near, near, far] : [near, far, far, near]);
                }
                for (let t = -4; t < 8; t++) cells.push([x + u[0] * k + d[0] * t, y + u[1] * k + d[1] * t]);
            }
            this.ways.push({ p, q, d, wide, cells });
        };
        const imageOf = (m, p, q, d, wide) => {
            const u = [d[1] ? 1 : 0, d[0] ? 1 : 0], ends = [[p, q], [p + u[0] * (wide - 1), q + u[1] * (wide - 1)]].map(([a, b]) => [m[0] * a + m[1] * b, m[2] * a + m[3] * b]);
            return { p: Math.min(ends[0][0], ends[1][0]), q: Math.min(ends[0][1], ends[1][1]), d: [m[0] * d[0] + m[1] * d[1], m[2] * d[0] + m[3] * d[1]].map((v) => v + 0) };
        };
        /** Whether the images of a way for the other players lie across it. */
        const isDoubled = (p, q, d, wide) => {
            const key = (w) => [w.p, w.q, w.d].join(), own = key({ p, q, d }), area = (w) => { const u = [w.d[1] ? 1 : 0, w.d[0] ? 1 : 0], out = []; for (let k = -1; k <= wide; k++) for (let t = k < 0 || k === wide ? 1 : 0; t <= 2; t++) out.push(w.p + u[0] * k + w.d[0] * t + ',' + (w.q + u[1] * k + w.d[1] * t)); return out; };
            const mine = new Set(area({ p, q, d }));
            return this.group.some((m) => { const w = imageOf(m, p, q, d, wide); return key(w) !== own && area(w).some((k) => mine.has(k)); });
        };
        for (const { s, t, wide, images = true } of this.ops.ways) {
            const targets = (images ? this.group : [this.group[0]]).map((m) => { const x = (s + t) * Q, y = (t - s) * Q; return [m, m[0] * x + m[1] * y, m[2] * x + m[3] * y]; });
            const find = (x, y) => {
                let best;
                for (let q = -this.K + 3; q <= this.K - 3; q++) {
                    for (let p = -this.K + 3; p <= this.K - 3; p++) {
                        if (!h(p, q)) continue;
                        for (const d of DIRS) {
                            const u = [d[1] ? 1 : 0, d[0] ? 1 : 0], cx = 3 * (p + u[0] * (wide - 1) / 2 + d[0] / 2), cy = 3 * (q + u[1] * (wide - 1) / 2 + d[1] / 2), away = Math.hypot(cx - x, cy - y);
                            if (away > 16 || (best && away >= best.score)) continue;
                            const more = rate(p, q, d, wide);
                            if (more !== undefined && (!best || away + more < best.score) && !(images && this.isExact && isDoubled(p, q, d, wide))) best = { score: away + more, p, q, d };
                        }
                    }
                }
                return best;
            };
            if (this.isExact) {
                const best = find(targets[0][1], targets[0][2]);
                if (!best) { this.notes.push(`no way up near ${s.toFixed(0)}, ${t.toFixed(0)}`); continue; }
                const done = new Set();
                for (const [m] of targets) {
                    const { p, q, d } = imageOf(m, best.p, best.q, best.d, wide), key = [p, q, d].join();
                    if (done.has(key)) continue;
                    done.add(key);
                    if (rate(p, q, d, wide) === undefined) { this.notes.push(`a way up at ${p}, ${q} is blocked`); continue; }
                    cut(p, q, d, wide);
                }
            }
            else for (const [, x, y] of targets) { const best = find(x, y); if (best) cut(best.p, best.q, best.d, wide); else this.notes.push(`no way up near ${x.toFixed(0)}, ${y.toFixed(0)}`); }
        }
    }
    /** Roads with their bridges. A bridge begins and ends on dry ground. */
    layRoads() {
        this.roads = [];
        this.bridges = [];
        this.overlays = new Map();
        for (const { axis, row, from, to, kind } of this.lanes) {
            const at = this.C + 3 * row, a0 = this.C + 3 * from - 1, a1 = this.C + 3 * to + 1;
            const cell = (k, side) => (axis === 'x' ? [k, at + side] : [at + side, k]);
            const isWet = (k) => { for (let v = -1; v <= 2; v++) for (const u of [0, 1]) { const [i, j] = axis === 'x' ? [k + u, at + v] : [at + v, k + u]; if (this.vw[j * this.n + i] !== DRY) return true; } return false; };
            const isIn = (k) => { const [rx, ry] = cell(k, 0); return this.inside(rx, ry, 0); };
            const runs = [];
            for (let k = a0; k <= a1; k++) if (isIn(k) && isWet(k)) { const last = runs.at(-1); if (last && k - last[1] <= 4) last[1] = k; else runs.push([k, k]); }
            const half = kind === 'dirt' ? 0.62 : 0.95;
            let begin = a0 + 1 - half + 0.5, end = a1 - 1 + half + 0.5;
            const piece = (f, t) => { if (t - f > 1) this.roads.push({ axis, at: at + 0.5, from: f, to: t, half, kind, fray: true }); };
            // A lane that runs off the map goes on to its edge, one that ends in the water stops before it.
            for (const [b0, b1] of runs) {
                const isOpen = !isIn(b0 - 2) || !isIn(b1 + 2) || b0 <= a0 || b1 >= a1;
                piece(begin, b0 - (isOpen ? 0.5 : 0));
                begin = b1 + 1 + (isOpen ? 0.5 : 0);
                if (!isOpen) this.bridges.push({ axis, from: b0 - 1, to: b1 + 1, side: at - 1, wood: kind === 'dirt' });
            }
            piece(begin, end);
        }
        for (const { axis, from, to, side, wood } of this.bridges) {
            const [first, last, body] = axis === 'x' ? [20, 18, 0] : [22, 24, 9];
            for (let k = from; k <= to; k++) for (let j = 0; j < 3; j++) { const [rx, ry] = axis === 'x' ? [k, side + j] : [side + j, k]; this.overlays.set(ry * 512 + rx, { rx, ry, id: (wood ? 74 : 205) + (k === from ? first : k === to ? last : body + ((k * 7) % 4)), value: j }); }
        }
    }
    /** Marks corners that have to stay level. */
    levelMask() {
        const { n } = this, flat = new Uint8Array(n * n);
        const rim = this.spread((k) => { const i = k % n, j = (k - i) / n; if (i < 1 || j < 1 || i > n - 2 || j > n - 2) return false; const a = this.isHigh(i, j), b = this.isHigh(i - 1, j), c = this.isHigh(i, j - 1), d = this.isHigh(i - 1, j - 1); return a !== b || c !== d || a !== c; });
        this.rim = rim;
        for (let k = 0; k < n * n; k++) if (this.shore[k] < 3 || rim[k] < 3.5) flat[k] = 1;
        const discs = [...this.starts.map(({ rx, ry, r }) => [rx, ry, r]), ...this.ops.ore.flatMap((o) => this.cellsOf(o.s, o.t, o.images).map(({ rx, ry }) => [rx, ry, o.r + 1.8])), ...this.ops.level.flatMap((o) => this.cellsOf(o.s, o.t).map(({ rx, ry }) => [rx, ry, o.r])), ...this.ops.things.flatMap((o) => this.cellsOf(o.s, o.t, o.images).map(({ rx, ry }) => [rx, ry, 4]))];
        for (const [rx, ry, r] of discs) for (let j = Math.floor(ry - r); j <= ry + r + 1; j++) for (let i = Math.floor(rx - r); i <= rx + r + 1; i++) if (i >= 0 && j >= 0 && i < n && j < n && Math.hypot(i - rx - 0.5, j - ry - 0.5) <= r) flat[j * n + i] = 1;
        for (const { cells } of this.ways) for (const [rx, ry] of cells) for (let b = -1; b <= 2; b++) for (let a = -1; a <= 2; a++) flat[(ry + b) * n + rx + a] = 1;
        const strip = (axis, at, from, to) => { for (let k = Math.floor(from) - 2; k <= to + 3; k++) for (let v = -3; v <= 4; v++) { const [i, j] = axis === 'x' ? [k, at + v] : [at + v, k]; if (i >= 0 && j >= 0 && i < n && j < n) flat[j * n + i] = 1; } };
        for (const { axis, at, from, to } of this.roads) strip(axis, Math.floor(at), from, to);
        for (const { axis, from, to, side } of this.bridges) strip(axis, side + 1, from - 2, to + 2);
        for (const { p, q, images } of this.ops.towns) for (const m of images === false || !this.isExact ? [this.group[0]] : this.group) {
            const ends = [[p[0], q[0]], [p[1], q[1]]].map(([a, b]) => [m[0] * a + m[1] * b, m[2] * a + m[3] * b]);
            for (let b = Math.min(ends[0][1], ends[1][1]); b <= Math.max(ends[0][1], ends[1][1]); b++) for (let a = Math.min(ends[0][0], ends[1][0]); a <= Math.max(ends[0][0], ends[1][0]); a++) this.cornersOf(a, b, 1).forEach((c) => (flat[c] = 1));
        }
        return flat;
    }
    shapeHills() {
        const { n } = this, vh = (this.vh = new Int8Array(n * n)), flat = this.levelMask(), noise = this.noise('hill', 8);
        this.eachVertex((i, j, k, x, y) => {
            if (flat[k]) return;
            let h = 0;
            for (const { shape, top, wob, slope, images } of this.ops.hills) h = Math.max(h, clamp((this.reach(shape, x, y, images) + noise(x, y) * wob) / slope, 0, top));
            vh[k] = Math.round(h - 1e-6);
        });
        for (let pass = 0, moved = true; moved && pass < 40; pass++) {
            moved = false;
            this.eachVertex((i, j, k) => { const m = Math.min(vh[k - 1], vh[k + 1], vh[k - n], vh[k + n]) + 1; if (vh[k] > m) { vh[k] = m; moved = true; } });
        }
        this.eachVertex((i, j, k) => { if (vh[k] && !vh[k - 1] && !vh[k + 1] && !vh[k - n] && !vh[k + n]) vh[k] = 0; });
    }
    makeCells() {
        this.cells = new Map();
        for (let ry = 1; ry < this.n - 2; ry++) {
            for (let rx = 1; rx < this.n - 2; rx++) {
                if (!this.inside(rx, ry)) continue;
                const i = this.i(rx, ry), up = this.isHigh(rx, ry) ? UP : 0, { vh, n } = this;
                const h = this.fixed.get(ry * 512 + rx) ?? [vh[i + n] + up, vh[i] + up, vh[i + 1] + up, vh[i + n + 1] + up];
                this.cells.set(ry * 512 + rx, { h, z: Math.min(...h) });
            }
        }
    }
    paintGround() {
        const { n, base, coast } = this, mats = (this.vm = new Array(n * n).fill(base));
        this.ops.mats.forEach((op, number) => {
            const noise = this.noise('mat' + (op.speckle === undefined ? 'edge' : number), op.scale ?? 7);
            let least = 0;
            if (op.speckle !== undefined) { const all = []; this.eachVertex((i, j, k, x, y) => { if (this.inside(i, j) && (i + j) % 3 === 0) all.push(noise(x, y)); }); all.sort((a, b) => b - a); least = all[Math.floor(all.length * op.speckle)] ?? 9; }
            this.eachVertex((i, j, k, x, y) => {
                const v = op.beach !== undefined ? op.beach + noise(x, y) * 1.4 - this.shore[k] : op.speckle !== undefined ? noise(x, y) - least : this.reach(op.shape, x, y, op.images !== false) + noise(x, y) * op.wob;
                if (v > 0) mats[k] = op.mat;
            });
        });
        // Along cliffs and ways, on slopes and at the water there is only one ground: every mixture would need pictures of its own.
        const keep = new Uint8Array(n * n), set = (k, mat) => { if (!keep[k]) { mats[k] = mat; keep[k] = 1; } };
        for (let k = 0; k < n * n; k++) if (this.shore[k] < 2.9) set(k, coast);
        for (let k = 0; k < n * n; k++) if (this.rim[k] < 3) set(k, base);
        for (const { cells } of this.ways) for (const [rx, ry] of cells) for (let b = -2; b <= 3; b++) for (let a = -2; a <= 3; a++) set((ry + b) * n + rx + a, base);
        for (const [key, { h }] of this.cells) if (h.some((v) => v !== h[0])) { const rx = key % 512, k = ((key - rx) / 512) * n + rx; for (const c of [k, k + 1, k + n, k + n + 1]) set(c, base); }
        for (const { axis, at, from, to } of this.roads) {
            for (let u = Math.floor(from) - 1; u <= to + 1; u++) {
                for (let v = -1; v <= 2; v++) { const [i, j] = axis === 'x' ? [u, Math.floor(at) + v] : [Math.floor(at) + v, u], k = j * n + i; if (mats[k] !== 'pave' && !keep[k]) mats[k] = base; }
            }
        }
        const count = new Map();
        for (let pass = 0, moved = true; moved && pass < 30; pass++) {
            moved = false;
            for (const key of this.cells.keys()) {
                const rx = key % 512, k = ((key - rx) / 512) * n + rx, four = [k, k + 1, k + n, k + n + 1];
                count.clear();
                for (const c of four) count.set(mats[c], (count.get(mats[c]) ?? 0) + 1);
                if (count.size === 1 || (count.size === 2 && PAIRS.has([...count.keys()].sort().join()))) continue;
                for (const c of four) if (mats[c] !== base && !(keep[c] && mats[c] === coast)) { mats[c] = base; moved = true; }
                    else if (mats[c] === coast && coast !== base && keep[c]) for (const d of four) if (!keep[d] && mats[d] !== coast) { mats[d] = coast; moved = true; }
            }
        }
    }
    // ---- for the painter of the pictures
    cell(rx, ry) { return this.cells.get(ry * 512 + rx); }
    mat(i, j) { return this.vm[j * this.n + i] ?? this.base; }
    water(i, j) { return this.vw[j * this.n + i] ?? DRY; }

    // ---- things on the ground
    reserve() {
        this.blocked = new Uint8Array(512 * 512);
        this.used = new Uint8Array(512 * 512);
        this.objects = { terrain: [], structures: [] };
        const block = (rx, ry) => { if (rx >= 0 && ry >= 0 && rx < 512 && ry < 512) this.blocked[ry * 512 + rx] = 1; };
        for (const { rx, ry, r } of this.starts) { const f = Math.min(7.5, r - 3); for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) if (Math.hypot(i, j) <= f) block(rx + i, ry + j); }
        for (const { cells } of this.ways) for (const [rx, ry] of cells) block(rx, ry);
        for (const { axis, at, from, to } of this.roads) for (let u = Math.floor(from); u <= to; u++) for (let v = -1; v <= 1; v++) block(...(axis === 'x' ? [u, Math.floor(at) + v] : [Math.floor(at) + v, u]));
        for (const { axis, from, to, side } of this.bridges) for (let u = from - 5; u <= to + 5; u++) for (let v = 0; v < 3; v++) block(...(axis === 'x' ? [u, side + v] : [side + v, u]));
        for (const { s, t, r, keep } of this.ops.level) if (keep !== false) for (const c of this.cellsOf(s, t)) for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r); i <= r; i++) if (Math.hypot(i, j) <= r - 1) block(c.rx + i, c.ry + j);
    }
    isDry(rx, ry) { if (this.isHigh(rx, ry)) return true; const k = ry * this.n + rx, w = this.vw; return w[k] === DRY && w[k + 1] === DRY && w[k + this.n] === DRY && w[k + this.n + 1] === DRY; }
    isFlat(rx, ry) { const c = this.cell(rx, ry); return !!c && c.h[0] === c.h[1] && c.h[1] === c.h[2] && c.h[2] === c.h[3]; }
    /** Level dry ground without anything on it, `gap` cells around too. */
    free(rx, ry, w = 1, h = 1, gap = 0) {
        const z = this.cell(rx, ry)?.z;
        if (z === undefined) return false;
        for (let j = -gap; j < h + gap; j++) {
            for (let i = -gap; i < w + gap; i++) {
                const x = rx + i, y = ry + j, c = this.cell(x, y);
                if (!c || c.z !== z || !this.isFlat(x, y) || !this.isDry(x, y) || this.blocked[y * 512 + x] || this.used[y * 512 + x]) return false;
                for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [-1, -1]]) { const o = this.cell(x + a, y + b); if (o && Math.abs(o.z - z) > 1) return false; }
            }
        }
        return true;
    }
    take(rx, ry, w = 1, h = 1) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.used[(ry + j) * 512 + rx + i] = 1; }
    /** The free place for w x h cells that is nearest to a cell. */
    near(rx, ry, w, h, gap, reach = 9) {
        for (const [a, b] of (Plan.rings ??= Array.from({ length: 41 * 41 }, (_, i) => [(i % 41) - 20, Math.floor(i / 41) - 20]).sort((x, y) => Math.hypot(...x) - Math.hypot(...y) || x[0] - y[0] || x[1] - y[1]))) {
            if (Math.hypot(a, b) > reach) return undefined;
            if (this.usable(rx + a, ry + b, 1) && this.usable(rx + a + w - 1, ry + b + h - 1, 1) && this.free(rx + a, ry + b, w, h, gap)) return { rx: rx + a, ry: ry + b };
        }
        return undefined;
    }
    /** The cell nearest to another one that `test` likes. */
    nearest(rx, ry, reach, test) {
        this.near(-99, -99, 1, 1, 0, -1);
        for (const [a, b] of Plan.rings) { if (Math.hypot(a, b) > reach) return undefined; if (test(rx + a, ry + b)) return { rx: rx + a, ry: ry + b }; }
        return undefined;
    }
    /** Cells from an open water cell to the land. */
    shoreOf(rx, ry) {
        this.landward ??= this.spread((k) => this.wet[k] === 0);
        const k = ry * this.n + rx;
        return Math.min(this.landward[k], this.landward[k + 1], this.landward[k + this.n], this.landward[k + this.n + 1]);
    }
    house(name, rx, ry, w, h) { this.objects.structures.push({ owner: 'Neutral', name, health: 256, rx, ry }); this.take(rx, ry, w, h); }
    addOre() {
        this.fields = [];
        const isMoney = this.variant === 'mw';
        this.ops.ore.forEach(({ s, t, r, gems, density = 1, images = true, drill = !gems, wells }, number) => {
            const grain = fbm((number * 131 + this.seed.length * 17) & 0xffff, 2), dice = rng(this.seed + 'ore' + number), cells = this.cellsOf(s, t, images), R = Math.ceil(r + 2);
            if (isMoney) { this.addWells(cells, wells ?? (gems ? 2 : r > 5 ? 3 : 2)); return; }
            const drop = [];
            for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j) / r + (grain(i * 0.45 + 40, j * 0.45 + 40) - 0.5) * 0.7; if (d <= 1) drop.push([i, j, Math.round(clamp((1 - d) * 15 * density + dice.range(-1.5, 1.5), 0, 11)), gems ? 27 + dice.int(0, 11) : 102 + dice.int(0, 19)]); }
            for (const { rx, ry, m } of cells) {
                let worth = 0;
                if (drill && this.free(rx, ry)) { this.objects.terrain.push({ rx, ry, name: density < 1 ? 'TIBTRE02' : 'TIBTRE01' }); this.take(rx, ry); }
                for (const [i, j, value, id] of drop) {
                    const x = rx + (this.isExact ? m[0] * i + m[1] * j : i), y = ry + (this.isExact ? m[2] * i + m[3] * j : j);
                    if (!this.usable(x, y) || !this.free(x, y)) continue;
                    this.overlays.set(y * 512 + x, { rx: x, ry: y, id, value });
                    this.take(x, y);
                    worth += (value + 1) * (gems ? 50 : 25);
                }
                this.fields.push({ rx, ry, r, gems: !!gems, worth });
            }
        });
    }
    /** Oil derricks instead of ore, for the matches in which they are the only money. */
    addWells(cells, count) {
        for (const { rx, ry, m } of cells) {
            for (let k = 0; k < count; k++) {
                const [a, b] = [[-2, -1], [2, -1], [0, 3], [4, 3]][k], x = rx + (this.isExact ? m[0] * a + m[1] * b : a), y = ry + (this.isExact ? m[2] * a + m[3] * b : b), spot = this.near(x, y, 2, 2, 1, 8);
                if (spot) { this.house('CAOILD', spot.rx, spot.ry, 2, 2); this.fields.push({ ...spot, r: 1, well: true, worth: 6000 }); } else this.notes.push('no place for a derrick');
            }
        }
    }
    addThings() {
        for (const { name, s, t, images = true, gap = 1, reach = 7 } of this.ops.things) {
            const [w, h] = SIZES[name] ?? [1, 1];
            for (const { rx, ry } of this.cellsOf(s, t, images)) {
                if (/^ICE/.test(name)) {
                    // Ice floats, away from the coast.
                    const spot = this.nearest(rx, ry, reach, (x, y) => this.usable(x, y, 1) && !this.used[y * 512 + x] && this.shoreOf(x, y) > 2.4);
                    if (spot) { this.objects.terrain.push({ ...spot, name }); this.take(spot.rx, spot.ry); }
                    continue;
                }
                const spot = this.near(rx - Math.floor((w - 1) / 2), ry - Math.floor((h - 1) / 2), w, h, gap, reach);
                if (!spot) { this.notes.push(`no place for ${name} near ${s.toFixed(0)}, ${t.toFixed(0)}`); continue; }
                if (SIZES[name]) this.house(name, spot.rx, spot.ry, w, h);
                else { this.objects.terrain.push({ ...spot, name }); this.take(spot.rx, spot.ry); }
            }
        }
        for (const { axis, from, to, side } of this.bridges) {
            // Engineers repair a bridge from the hut at its end.
            for (const [u, v] of [[from - 2, -1], [to + 2, 3]]) { const [x, y] = axis === 'x' ? [u, side + v] : [side + v, u]; const spot = this.near(x, y, 1, 1, 0, 4); if (spot) this.house('CABHUT', spot.rx, spot.ry, 1, 1); }
        }
    }
    /**
     * Houses on the lots between streets.
     * @param p,q first and last block along x and y; streets are lanes of `road()` that cross it
     * @param kinds names in SIZES, `fill` 0..1 how many of the places are used, `ground` of the lots
     */
    addTown({ p, q, kinds, fill = 0.75, gap = 1, images = true, most = 99, trees = 0.04 }) {
        for (const m of images && this.isExact ? this.group : [this.group[0]]) {
            const ends = [[p[0], q[0]], [p[1], q[1]]].map(([a, b]) => [m[0] * a + m[1] * b, m[2] * a + m[3] * b]);
            const x0 = this.C - 1 + 3 * Math.min(ends[0][0], ends[1][0]), x1 = this.C + 1 + 3 * Math.max(ends[0][0], ends[1][0]), y0 = this.C - 1 + 3 * Math.min(ends[0][1], ends[1][1]), y1 = this.C + 1 + 3 * Math.max(ends[0][1], ends[1][1]);
            if (images && this.isExact && this.townsDone?.has([x0, y0, x1, y1].join())) continue;
            (this.townsDone ??= new Set()).add([x0, y0, x1, y1].join());
            const dice = rng(this.seed + 'town' + kinds.length + p.join() + q.join()), names = [...kinds];
            let placed = 0;
            for (let y = y0; y <= y1; y++) {
                for (let x = x0; x <= x1 && placed < most; x++) {
                    if (!this.free(x, y) || dice() > 0.5) continue;
                    // A few tries with other houses, big ones first where there is room.
                    for (let k = 0; k < 5; k++) {
                        const name = names[dice.int(0, names.length - 1)], [w, h] = SIZES[name];
                        if (x + w - 1 > x1 || y + h - 1 > y1 || !this.free(x, y, w, h, gap)) continue;
                        if (dice() < fill) { this.house(name, x, y, w, h); placed++; } else this.take(x, y, w, h);
                        break;
                    }
                }
            }
            if (trees) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (dice() < trees && this.free(x, y)) { this.objects.terrain.push({ rx: x, ry: y, name: dice.pick(this.trees) }); this.take(x, y); }
        }
    }
    addFences() {
        const link = (posts, id) => { for (const k of posts) { const x = k % 512, y = (k - x) / 512; this.overlays.set(k, { rx: x, ry: y, id, value: (posts.has(k - 512) ? 1 : 0) | (posts.has(k + 1) ? 2 : 0) | (posts.has(k + 512) ? 4 : 0) | (posts.has(k - 1) ? 8 : 0) }); this.take(x, y); } };
        for (const { points, id = 204, images = true, gates = [], gate = 3 } of this.ops.fences) {
            if (!points) continue;
            for (const m of images ? this.group : [this.group[0]]) {
                const ends = points.map(([s, t]) => { const x = (s + t) * Q, y = (t - s) * Q; return [this.C + Math.round(m[0] * x + m[1] * y), this.C + Math.round(m[2] * x + m[3] * y)]; }), path = [];
                for (let k = 1; k < ends.length; k++) {
                    let [x, y] = ends[k - 1];
                    const [x1, y1] = ends[k], dx = Math.abs(x1 - x), dy = Math.abs(y1 - y), sx = Math.sign(x1 - x), sy = Math.sign(y1 - y);
                    // Steps along x and y only, or the posts would not join.
                    for (let i = 0, j = 0; ;) { path.push(y * 512 + x); if (i >= dx && j >= dy) break; if ((i + 0.5) / (dx || 1e-3) < (j + 0.5) / (dy || 1e-3)) { i++; x += sx; } else { j++; y += sy; } }
                }
                link(new Set(path.filter((k, i) => !gates.some((g) => Math.abs(i / Math.SQRT2 - g) < gate) && this.free(k % 512, Math.floor(k / 512)))), id);
            }
        }
        for (const { points, s, t, hx, hy, id = 204, images = true, gate = 2 } of this.ops.fences) {
            if (points) continue;
            for (const { rx, ry, m } of this.cellsOf(s, t, images)) {
                const [a, b] = this.isExact && m[0] === 0 ? [hy, hx] : [hx, hy], posts = new Set();
                for (let j = -b; j <= b; j++) for (let i = -a; i <= a; i++) if (Math.abs(i) === a || Math.abs(j) === b) { if ((Math.abs(i) === a && Math.abs(j) < gate) || (Math.abs(j) === b && Math.abs(i) < gate)) continue; if (this.free(rx + i, ry + j)) posts.add((ry + j) * 512 + rx + i); }
                link(posts, id);
                for (let j = -b + 1; j < b; j++) for (let i = -a + 1; i < a; i++) this.used[(ry + j) * 512 + rx + i] ||= 2;
            }
        }
    }
    addLamps() {
        const name = this.lamp;
        for (const { axis, at, from, to, kind } of this.roads) {
            if (kind === 'dirt') continue;
            for (let u = Math.ceil(from) + 2, k = 0; u < to - 1; u += 7, k++) { const v = Math.floor(at) + (k % 2 ? 2 : -2), [rx, ry] = axis === 'x' ? [u, v] : [v, u]; if (this.usable(rx, ry) && this.free(rx, ry)) { this.objects.terrain.push({ rx, ry, name }); this.take(rx, ry); } }
        }
    }
    addWoods() {
        const dice = rng(this.seed + 'wood'), tree = (rx, ry, kinds) => { this.objects.terrain.push({ rx, ry, name: dice.pick(kinds) }); this.take(rx, ry); };
        const clump = this.noise('clump', 4, 2);
        for (const { shape, dense, kinds = this.trees, images = true, open } of this.ops.woods) {
            for (const key of this.cells.keys()) {
                const rx = key % 512, ry = (key - rx) / 512, x = rx - this.C, y = ry - this.C;
                if (this.used[key] || this.reach(shape, x, y, images) + clump(x, y) * 2 <= 0) continue;
                // The same places for every player, but not the same trees.
                const pick = this.luck(x, y);
                if (pick < dense * (1 + clump(x, y) * 0.8) && this.inside(rx, ry, 1) && this.free(rx, ry) && !this.isNearStart(rx, ry, open)) tree(rx, ry, kinds);
            }
        }
        // Lone trees and rocks, and a green rim around the map.
        for (const key of this.cells.keys()) {
            const rx = key % 512, ry = (key - rx) / 512, x = rx - this.C, y = ry - this.C, pick = this.luck(x, y, 1);
            if (this.used[key] || !this.inside(rx, ry, 1)) continue;
            const isRim = !this.usable(rx, ry, 1);
            if (pick < (isRim ? this.rimTrees ?? 0.2 : this.loneTrees ?? 0.012) && this.free(rx, ry) && !this.isNearStart(rx, ry)) tree(rx, ry, this.trees);
            else if (pick > 1 - (this.stones ?? 0.004) && this.free(rx, ry) && !this.isNearStart(rx, ry, 11)) { this.overlays.set(key, { rx, ry, id: (this.theater === 'snow' ? 168 : 173) + dice.int(0, 4), value: 0 }); this.take(rx, ry); }
        }
    }
    isNearStart(rx, ry, r = 9.5) { return this.starts.some((c) => Math.hypot(c.rx - rx, c.ry - ry) < r); }
    /** A dice 0..1 for a cell, the same for all players. */
    luck(x, y, salt = 0) {
        let best = Infinity;
        for (const m of this.isExact ? this.group : [this.group[0]]) { const a = m[0] * x + m[1] * y, b = m[2] * x + m[3] * y; best = Math.min(best, a * 1024 + b); }
        let h = Math.imul(best | 0, 374761393) + Math.imul(salt + 11, 668265263) + this.seed.length * 97;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }
}

/** Cells of the neutral buildings that have a picture. */
export const SIZES = {
    CAHSE01: [3, 2], CAHSE02: [3, 2], CAHSE04: [3, 2], CAHSE05: [1, 2], CAHSE06: [2, 1], CAHSE07: [2, 3], CAFRMA: [2, 2], CABARN02: [2, 2], CAFARM01: [2, 2], CAFARM02: [1, 1], CAFARM06: [2, 2],
    CAWT01: [1, 1], CAGAS01: [3, 3], CACITY03: [3, 3], CATEXS01: [2, 2], CAWASH03: [4, 3], CANEWY07: [3, 3], CANEWY10: [3, 2], CANEWY12: [2, 3], CANEWY16: [2, 2], CANEWY17: [2, 2], CANEWY18: [2, 2],
    CAIND01: [4, 4], CACHIG04: [2, 2], CAPARK03: [2, 2], CAMSC10: [4, 4], CABUNK01: [2, 2], CABUNK02: [2, 2], CAMISC01: [1, 1], CAMISC02: [1, 1], CAMISC03: [1, 1], CAMISC04: [1, 1],
    CAHOSP: [6, 4], CAAIRP: [3, 3], CAOILD: [2, 2], CABHUT: [1, 1],
};
export const HOUSES = {
    city: ['CACITY03', 'CATEXS01', 'CANEWY07', 'CANEWY10', 'CANEWY12', 'CANEWY16', 'CANEWY17', 'CANEWY18', 'CACHIG04', 'CAWASH03'],
    suburb: ['CAHSE01', 'CAHSE02', 'CAHSE04', 'CAHSE07', 'CAHSE01', 'CAHSE02', 'CAHSE04', 'CAGAS01', 'CAWT01'],
    village: ['CAHSE02', 'CAHSE04', 'CAHSE05', 'CAHSE06', 'CAHSE07', 'CAFRMA', 'CAWT01'],
    farm: ['CAFRMA', 'CABARN02', 'CAFARM01', 'CAFARM02', 'CAFARM02', 'CABARN02'],
    works: ['CAIND01', 'CAIND01', 'CAMISC01', 'CAMISC02', 'CACITY03', 'CAGAS01', 'CATEXS01'],
    camp: ['CABUNK01', 'CABUNK02', 'CAMISC01', 'CAMISC02', 'CAHSE05', 'CAHSE06'],
};
export const TREES = {
    mixed: [1, 2, 3, 5, 6, 7, 8, 10, 11, 12, 14, 15], leafy: [1, 2, 5, 8, 10, 22, 24, 25, 29, 12], jungle: [1, 2, 5, 8, 24, 29, 21, 26, 12, 28, 22], dry: [12, 28, 10, 13, 30, 19, 28, 12], island: [6, 21, 26, 10, 12, 28, 22, 6],
    autumn: [14, 23, 7, 27, 2, 14, 24], firs: [3, 4, 9, 11, 15, 16, 18, 20], snow: [4, 9, 13, 16, 17, 18, 19, 20], street: [1, 3, 6, 7, 21, 22, 25, 26], dead: [13, 17, 19, 30, 13],
};
export const treeNames = (kind) => TREES[kind].map((n) => 'TREE' + String(n).padStart(2, '0'));
