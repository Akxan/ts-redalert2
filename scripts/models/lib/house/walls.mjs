// Walls with their real thickness, windows, doors and gates in them, storeys with rooms behind, firing ports.
import { above, clear, FROST, LETTER, LIT, M, MAT, PANE, SIDE, SIDES, SIZE, TAU, TEAM, WARM, bar, bookOf, breachIn, rails, canvas, ceramic, clamp, cloth, dice, edgeOf, frame, hash, inner, isTorn, lamp, louvre, mesh, mirrored, nearBreach, on, onWall, once, plain, planks, plaster, plate, post, ring, sheetOf, sideOf, slats, spanOf, stand, tornEdge, tube, wood } from './base.mjs';
import { bag, blossoms, wallLamp } from './small.mjs';
import { furnish } from './inside.mjs';

const T = SIZE.wall, SLAB = SIZE.slab;
const near = (m, z, fn) => (z < 24 ? m.texels(4, fn) : fn());

// ---------------------------------------------------------------- walls
// One wall. side, at = where it lies and faces, a0..a1 along it, z0..z1. holes = openings [{ a, z, w, h }] (lower left corner, size).
//   mat, lining = outside and inside, core = the broken edge of a breach, t = thickness, low = inside height that a floor slab takes off at the top,
//   holes may have deep = how far in the glass sits (what lies behind it is only drawn from near), flush = the floor runs through the opening and
//   flat = in the core the window is only laid on the wall, windowIn() has to know it too
//   ends = the inner face stops short of the corners by the thickness of the other walls, inside = false: nobody ever sees the inner face
//   loose, tear = material, { size: [long, , high], share } of the pieces that hang in the edge of a breach (bricks; SPLINTER for wooden walls)
export function wall(m, side, at, a0, a1, z0, z1, { mat = MAT.white, lining = MAT.plasterIn, core = MAT.brickCore, reveal = mat, t = T, holes = [], low = 0, ends = [t, t], inside = true, loose, tear, rebar = 0 } = {}) {
    return on(m, side, at, 0, 0, () => {
        const cut = holes.map((o) => ({ s0: o.a, t0: Math.max(z0, o.z), s1: o.a + o.w, t1: Math.min(z1, o.z + o.h), deep: Math.min(t, o.deep ?? t), low: o.z > z0 - 0.01 && !o.flush, high: o.z + o.h < z1 + 0.01, flat: o.flat })), P = (s, v, k = 0) => [s, -k, v], Q = (s, v) => [s, -t, v];
        const jambs = (o, k0, k1) => { for (const [A, B, n, there] of [[[o.s0, o.t0], [o.s1, o.t0], [0, 0, 1], o.low], [[o.s0, o.t1], [o.s1, o.t1], [0, 0, -1], o.high], [[o.s0, o.t0], [o.s0, o.t1], [1, 0, 0], true], [[o.s1, o.t0], [o.s1, o.t1], [-1, 0, 0], true]]) if (there) m.poly([P(...A, k0), P(...B, k0), P(...B, k1), P(...A, k1)], n, reveal); };
        const torn = breachIn(m, [a0, z0, a1, z1], P, { keep: cut });
        const shell = (open) => sheetOf(m, [a0, z0, a1, z1], [...open, ...torn], P, [0, 1, 0], mat);
        near(m, z0, () => {
            if (cut.some((o) => o.flat)) { m.core(() => shell(cut.filter((o) => !o.flat))); m.detail(() => shell(cut)); }
            else shell(cut);
            for (const o of cut) { if (o.flat) m.detail(() => jambs(o, 0, o.deep)); else jambs(o, 0, o.deep); }
        });
        if (inside) inner(m, () => { for (const o of cut) if (o.deep < t) jambs(o, o.deep, t); });
        if (inside) inner(m, () => m.texels(2, () => sheetOf(m, [a0 + ends[0], z0, a1 - ends[1], z1 - low], [...cut, ...torn], Q, [0, -1, 0], lining)));
        torn.forEach((r) => m.detail(() => tornEdge(m, r, (s, v, k) => [s, -k * t, v], core, { loose: loose ?? core, rebar, ...tear })));
    });
}
MAT.brickCore = M.paint('brick:4', { kind: 'masonry', surface: 'none', grain: 0.3, edge: 0.7 });
// Style of storeys() for wooden walls: studs and splintered boards in the edge of a breach.
export const SPLINTER = { core: MAT.oak, loose: MAT.board, tear: { size: [4.4, 0, 1.1], share: 0.45 } };
// Thin wall inside of a structure, seen from both sides, with doorways [{ a, w, h }]. axis = its direction, c = the middle of its thickness.
export function partition(m, axis, c, a0, a1, z0, z1, { t = SIZE.thin, mat = MAT.plasterIn, doors = [] } = {}) {
    const side = axis === 'x' ? '+y' : '+x', holes = doors.map((o) => ({ s0: o.a - (o.w ?? 7.6) / 2, t0: z0, s1: o.a + (o.w ?? 7.6) / 2, t1: z0 + (o.h ?? 16.8) }));
    return on(m, side, c + t / 2, 0, 0, () => {
        const torn = breachIn(m, [a0, z0, a1, z1], (s, v) => [s, 0, v]), all = [...holes, ...torn];
        m.texels(2, () => {
            sheetOf(m, [a0, z0, a1, z1], all, (s, v) => [s, 0, v], [0, 1, 0], mat);
            sheetOf(m, [a0, z0, a1, z1], all, (s, v) => [s, -t, v], [0, -1, 0], mat);
            for (const { s0, s1, t1 } of holes) { m.poly([[s0, 0, z0], [s0, -t, z0], [s0, -t, t1], [s0, 0, t1]], [1, 0, 0], MAT.trim); m.poly([[s1, 0, z0], [s1, -t, z0], [s1, -t, t1], [s1, 0, t1]], [-1, 0, 0], MAT.trim); }
            if (m.damaged) m.poly([[a0, 0, z1], [a1, 0, z1], [a1, -t, z1], [a0, -t, z1]], [0, 0, 1], mat);
        });
        torn.forEach((r) => tornEdge(m, r, (s, v, k) => [s, -k * t, v], MAT.brickCore, { size: [1.9, 0.9, 0.9], share: 0.4 }));
    });
}
// Floor of a storey: its upper side lies at z. In the damaged state it is torn like the walls, with reinforcement in the edge.
export function floor(m, [x0, y0, x1, y1], z, { mat = MAT.lino, t = SLAB, under = MAT.plasterIn, core = MAT.slab, rebar = core === MAT.slab ? 0.9 : 0, holes = [] } = {}) {
    const cut = holes.map(([a, b, c, d]) => ({ s0: a, t0: b, s1: c, t1: d })), torn = breachIn(m, [x0, y0, x1, y1], (s, v) => [s, v, z], { keep: cut }), all = [...cut, ...torn];
    m.texels(2, () => {
        sheetOf(m, [x0, y0, x1, y1], all, (s, v) => [s, v, z], [0, 0, 1], mat);
        if (under) sheetOf(m, [x0, y0, x1, y1], all, (s, v) => [s, v, z - t], [0, 0, -1], under);
        for (const { s0, t0, s1, t1 } of cut) for (const [A, B, n] of [[[s0, t0], [s1, t0], [0, 1, 0]], [[s0, t1], [s1, t1], [0, -1, 0]], [[s0, t0], [s0, t1], [1, 0, 0]], [[s1, t0], [s1, t1], [-1, 0, 0]]]) m.poly([[...A, z], [...B, z], [...B, z - t], [...A, z - t]], n, core);
    });
    torn.forEach((r) => m.detail(() => tornEdge(m, r, (s, v, k) => [s, v, z - k * t], core, { share: rebar ? 0 : 0.7, size: [3, 1, 0.5], loose: MAT.oak, rebar })));
    return m;
}

// ---------------------------------------------------------------- windows
// Cloth in folds between x0 and x1, hanging from z1 to z0 at depth y.
export function curtain(m, x0, x1, z0, z1, y, mat = cloth('white:5.6'), folds = Math.max(2, Math.round((x1 - x0) / 1.1))) {
    const row = (z, k) => Array.from({ length: folds * 2 + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / (folds * 2), y + (i & 1 ? 0.22 : -0.22) * k, z]);
    return m.skin([row(z0, 1.2), row(z1, 0.7)], mat, { closed: false, crease: 20 });
}
export const CURTAINS = ['white:5.8', 'cream:5.4', 'red:4', 'sand:5', 'teal:4.4', 'white:5.4', 'gold:4.6'];
// What one sees right behind the glass: curtains, a blind, a plant on the board. `lit` = drawn curtains with the light behind them.
function behind(m, w, h, y, { look, lit, colour }, d) {
    const cloths = cloth(colour ?? d.pick(CURTAINS));
    if (lit) {
        if (look === 'blind' || d.chance(0.35)) { m.poly([[-0.4, y, h * 0.12], [w + 0.4, y, h * 0.12], [w + 0.4, y, h + 0.5], [-0.4, y, h + 0.5]], [0, 1, 0], LIT); m.box(-0.4, y - 0.06, h * 0.12 - 0.25, w + 0.4, y + 0.1, h * 0.12, MAT.trim); return; }
        const open = d(0.02, 0.3) * w;
        curtain(m, -0.6, (w - open) / 2, -0.4, h + 0.5, y, d.chance(0.5) ? LIT : WARM);
        curtain(m, (w + open) / 2, w + 0.6, -0.4, h + 0.5, y, d.chance(0.7) ? LIT : WARM);
        return;
    }
    const kind = look ?? d.pick(['curtain', 'curtain', 'net', 'blind', 'plant', 'curtain', 'open']);
    if (kind === 'curtain') { const k = d(0.2, 0.34) * w; curtain(m, -0.6, k, -0.6, h + 0.5, y, cloths); curtain(m, w - k * d(0.8, 1.15), w + 0.6, -0.6, h + 0.5, y, cloths); }
    else if (kind === 'net') curtain(m, -0.4, w + 0.4, h * 0.42, h + 0.5, y, cloth('white:6'));
    else if (kind === 'blind' || kind === 'slats') { const low = h * d(0.35, 0.7); m.poly([[-0.4, y, low], [w + 0.4, y, low], [w + 0.4, y, h + 0.5], [-0.4, y, h + 0.5]], [0, 1, 0], kind === 'slats' ? louvre('white:5.4', 0.5) : cloth(colour ?? 'cream:5.4')); m.box(-0.4, y - 0.06, low - 0.25, w + 0.4, y + 0.1, low, MAT.trim); }
    else if (kind === 'plant') { const x = d(0.25, 0.75) * w; m.cyl(x, -1.7, 0, 1.1, 0.45, 0.6, MAT.potClay, { n: 7 }); blossoms(m, x, -1.7, 1.1, 0.9, 2, d.pick(['red:4.6', 'white:6', 'blossom:4.6']), d); }
}
MAT.potClay = M.paint('terracotta:4.4', { kind: 'masonry', surface: 'none', edge: 0.7 });
// Window in an opening w x h whose lower left corner is the origin of the frame (see on()); the wall face is y = 0.
//   mat = frame, bars = panes across and up, depth = glass behind the wall, lit, look = curtain net blind slats plant open, colour of the cloth
//   ledge = sill outside (or null), head = lintel arch trim hood none, headMat, shutters = material, box = flowers, guard = railing in front
//   port = name of a part for the glass, which the game takes away when it breaks; flat = as in wall(): in the core the pane lies on the wall
//   pane = what one sees in the glass below the fine level, where the source draws a room of its own behind it (look: 'open')
export function windowIn(m, w, h, { t = T, free = 99, mat = MAT.trim, bars = [2, 2], depth = SIZE.glass, lit = false, look, colour, ledge = MAT.light, head = 'lintel', headMat = ledge ?? MAT.light, shutters, box = false, guard, port, frost = false, seed = 0, flat = false, pane: view } = {}) {
    const d = dice(m, `window ${seed} ${m.frame.map((v) => Math.round(v * 4)).join()}`), y = -depth, f = SIZE.frame, now = m.now, [nx, ny] = bars, small = w < 6;
    m.detail(() => {
        frame(m, 0, 0, w, h, f, y - 0.1, y + 0.36, mat, 'lrtb', true);
        for (let i = 1; i < nx; i++) { const x = (w * i) / nx, k = i * 2 === nx || nx === 3 ? 0.3 : SIZE.bar / 2; m.box(x - k, y - 0.1, f, x + k, y + 0.34, h - f, mat); }
        for (let j = 1; j < ny; j++) { const z = ny === 2 ? h * 0.68 : (h * j) / ny; m.box(f, y - 0.1, z - 0.14, w - f, y + 0.3, z + 0.14, mat); }
    });
    // Sashes inside the frame, the handle.
    const cells = Array.from({ length: nx }, (_, i) => [i ? (w * i) / nx + 0.3 : f, i < nx - 1 ? (w * (i + 1)) / nx - 0.3 : w - f]);
    m.fine(() => {
        for (const [a, b] of cells) frame(m, a, f, b, h - f, 0.34, y - 0.1, y + 0.2, mat, 'lrtb', true);
        if (!frost && nx > 1) m.box(w / 2 - 0.7, y + 0.2, h * 0.42, w / 2 - 0.5, y + 0.5, h * 0.42 + 0.9, MAT.zinc);
    });
    // The glass.
    const mirror = dice(m, `mirror ${seed} ${m.frame.map((v) => Math.round(v * 4)).join()}`).pick([0, 1, 0, 3, 0, 2, 0]);
    if (port) m.part(port, { parent: m.parts[now].name, pivot: [w / 2, y, h / 2], casts: false });
    const pane = frost ? FROST : view ?? (lit && !m.damaged ? LIT : PANE), laid = (q, mat) => m.poly([[0, q, 0], [w, q, 0], [w, q, h], [0, q, h]], [0, 1, 0], mat), deep = flat ? (fn) => m.detail(fn) : (fn) => fn();
    if (flat) m.core(() => laid(port ? 0.2 : 0.1, pane));
    deep(() => m.texels(4, () => m.level(
        () => laid(y, pane),
        () => m.poly([[f, y, f], [w - f, y, f], [w - f, y, h - f], [f, y, h - f]], [0, 1, 0], frost ? FROST : clear(mirror, lit ? 0.3 : 0.5)),
    )));
    m.now = now;
    // Below the fine level, and in a damaged house away from its breaches, a dark box stands for the room, for the moment in which the glass is gone.
    if (port && flat) m.core(() => laid(0.1, MAT.void));
    if (port) deep(() => (m.damaged && !nearBreach(m, [-8, -24, w + 8, 0], -8, h + 8) ? (_, fn) => fn() : plain)(m, () => { const q = y - 3.4; m.poly([[0, q, 0], [w, q, 0], [w, q, h], [0, q, h]], [0, 1, 0], MAT.void); m.poly([[0, y, 0], [w, y, 0], [w, q, 0], [0, q, 0]], [0, 0, 1], MAT.dark); for (const [x, s] of [[0, 1], [w, -1]]) m.poly([[x, y, 0], [x, q, 0], [x, q, h], [x, y, h]], [s, 0, 0], MAT.dark); }));
    if (!frost && !m.damaged) m.fine(() => behind(m, w, h, -t - 0.26, { look, lit, colour }, d));
    if (lit) m.point('window', small ? w * 0.3 : w / 2, small ? 0 : 0.6, h * 0.55);
    // What the mason has done around it.
    if (ledge) m.detail(() => m.extrude('x', [[y + 0.2, 0.05], [0.85, -0.16], [0.85, -0.62], [0, -0.62]], -0.6, w + 0.6, ledge));
    if (head === 'lintel') m.detail(() => m.box(-1, -0.2, h, w + 1, 0.16, h + 1.9, headMat));
    else if (head === 'trim' || head === 'hood') {
        m.detail(() => { m.box(-1.1, -0.1, -0.2, -0.06, 0.26, h, headMat); m.box(w + 0.06, -0.1, -0.2, w + 1.1, 0.26, h, headMat); m.box(-1.1, -0.1, h + 0.06, w + 1.1, 0.3, h + 1.2, headMat); });
        if (head === 'hood') m.detail(() => { m.extrude('x', [[-0.1, h + 1.2], [1.2, h + 1.5], [1.2, h + 1.9], [-0.1, h + 2.3]], -1.8, w + 1.8, headMat); });
    }
    else if (head === 'arch') m.detail(() => {
        const n = 7, r = w * 0.72, c = Math.sqrt(r * r - (w * w) / 4), q = Math.asin(w / 2 / r), at = (R, i) => { const a = q * (1 - (2 * i) / n); return [w / 2 - R * Math.sin(a) * 1.0, h - c + R * Math.cos(a)]; };
        for (let i = 0; i < n; i++) m.extrude('y', [at(r, i), at(r, i + 0.94), at(r + 1.9, i + 0.94), at(r + 1.9, i)], -0.1, i === 3 ? 0.42 : 0.2, headMat);
    });
    const leaf = Math.min(nx > 2 ? w / 4 : w / 2, free - 0.8);
    if (shutters && !small && leaf > 2) m.detail(() => { for (const s of [0, 1]) shutter(m, s, w, h, leaf, shutters, m.damaged && d.chance(0.35)); });
    if (box) flowerBox(m, 0, w, -0.62, { d });
    if (guard) m.detail(() => { bar(m, [0.05, -0.3, 8], [w - 0.05, -0.3, 8], 0.16, guard); for (let i = 1; i < 9; i++) m.rod([(w * i) / 9, -0.3, 1], [(w * i) / 9, -0.3, 8], 0.09, guard, { n: 4 }); bar(m, [0.05, -0.3, 1], [w - 0.05, -0.3, 1], 0.12, guard); });
    return m;
}
// Open shutter flat on the wall beside a window, s = 0 left, 1 right; torn = hangs on one hinge.
function shutter(m, s, w, h, wide, mat, torn) {
    m.push();
    if (s) m.move(w, 0, 0).scale(-1, 1, 1);
    if (torn) m.move(-0.4, 0, 0).rotY(-0.16).move(0.4, 0, 0);
    m.core(() => m.poly([[-0.4 - wide, 0.12, -0.1], [-0.4, 0.12, -0.1], [-0.4, 0.12, h + 0.1], [-0.4 - wide, 0.12, h + 0.1]], [0, 1, 0], mat));
    m.detail(() => m.box(-0.4 - wide, 0.12, -0.1, -0.4, 0.5, h + 0.1, mat));
    m.fine(() => {
        for (const [a, b] of [[-0.1, 0.8], [h / 2 - 0.4, h / 2 + 0.4], [h - 0.7, h + 0.1]]) m.box(-0.4 - wide, 0.5, a, -0.4, 0.7, b, mat);
        for (const x of [-0.4 - wide, -1]) m.box(x, 0.5, 0, x + 0.6, 0.62, h, mat);
        for (const z of [h * 0.12, h * 0.88]) m.box(-1.6, 0.6, z - 0.16, 0, 0.8, z + 0.16, MAT.iron);
        m.box(-0.7 - wide, 0, 1.2, -0.5 - wide, 0.9, 1.6, MAT.iron);
    });
    m.pop();
}
// Box with flowers under a window, on two brackets.
export function flowerBox(m, x0, x1, z, { d = dice(m, `box ${x0} ${z}`), mat = MAT.oak, colour } = {}) {
    return m.detail(() => {
        m.box(x0 + 0.2, 0.9, z - 1.5, x1 - 0.2, 2.6, z, mat, { top: MAT.earth });
        for (const x of [x0 + 1.2, x1 - 1.6]) m.extrude('x', [[0, z - 1.5], [2.4, z - 1.5], [0, z - 3]], x, x + 0.3, MAT.iron);
        const n = Math.max(3, Math.round((x1 - x0) / 1.7)), c = colour ?? d.pick(['red:4.8', 'blossom:4.8', 'gold:5', 'white:6']);
        for (let i = 0; i < n; i++) blossoms(m, x0 + 0.9 + ((x1 - x0 - 1.8) * i) / (n - 1), 1.75, z, 0.95, 1.7, c, d);
    });
}

// ---------------------------------------------------------------- doors
const leafKinds = {
    // House door: three fields, a small pane, letter slot.
    panel(m, w, h, mat, d) {
        m.detail(() => { for (const [a, b] of [[1, 5.4], [6.4, 9.4]]) m.box(1, 0.4, a, w - 1, 0.56, b, mat, { bevel: 0.1 }); });
        m.detail(() => m.box(1.4, 0.38, 10.8, w - 1.4, 0.5, h - 1.4, MAT.trim, { front: PANE }));
        m.fine(() => { m.box(w / 2 - 0.12, 0.4, 10.8, w / 2 + 0.12, 0.62, h - 1.4, MAT.trim); m.box(1.4, 0.4, 13, w - 1.4, 0.62, 13.24, MAT.trim); m.box(w / 2 - 1.3, 0.4, 9.7, w / 2 + 1.3, 0.62, 10.3, MAT.brass); m.box(0.2, 0.4, 0.1, w - 0.2, 0.5, 0.9, MAT.brass); });
    },
    // Glass in a wooden frame.
    glazed(m, w, h, mat) {
        m.detail(() => m.box(1.2, 0.36, 4.4, w - 1.2, 0.46, h - 1.2, MAT.trim, { front: PANE }));
        m.detail(() => { m.box(1.2, 0.4, 1, w - 1.2, 0.56, 3.6, mat, { bevel: 0.1 }); m.box(w / 2 - 0.12, 0.4, 4.4, w / 2 + 0.12, 0.58, h - 1.2, mat); for (const z of [8.4, 12]) m.box(1.2, 0.4, z - 0.12, w - 1.2, 0.58, z + 0.12, mat); });
    },
    // Whole pane in a thin metal frame: shops, offices.
    glass(m, w, h, mat) { m.detail(() => m.box(0.7, 0.34, 1.2, w - 0.7, 0.44, h - 0.7, mat, { front: PANE })); m.fine(() => m.box(0.7, 0.4, 7.6, w - 0.7, 0.55, 9, mat)); },
    // Boards on a Z of planks with long iron hinges.
    plank(m, w, h) {
        m.detail(() => { for (const z of [2, h - 3.4]) m.box(0.3, 0.4, z, w - 0.3, 0.7, z + 1.4, MAT.oak); m.beam([1, 0.55, 3.4], [w - 1, 0.55, h - 3.4], 0.3, 1.3, MAT.oak); });
        m.fine(() => { for (const z of [2.7, h - 2.7]) m.box(0, 0.7, z - 0.2, w * 0.7, 0.8, z + 0.2, MAT.iron); });
    },
    // Steel door of a technical structure: pressed fields, kick plate, small wired window, closer.
    steel(m, w, h, mat) {
        m.detail(() => { m.box(0.9, 0.4, 2.2, w - 0.9, 0.52, 7.4, mat); m.box(w / 2 - 1.1, 0.4, 11, w / 2 + 1.1, 0.5, 14.4, MAT.steelDark, { front: PANE }); });
        m.fine(() => { m.box(0.2, 0.4, 0.1, w - 0.2, 0.5, 1.7, MAT.zinc); m.box(0.8, 0.4, h - 1.4, 3.2, 0.9, h - 0.6, MAT.zinc); for (const z of [2.6, h - 3]) for (const x of [1.3, w - 1.3]) m.box(x - 0.12, 0.5, z, x + 0.12, 0.62, z + 0.24, MAT.zinc); });
    },
    // Heavy door of a bunker: thick plate, bars, wheel.
    armour(m, w, h, mat) {
        m.detail(() => { frame(m, 0.4, 0.4, w - 0.4, h - 0.4, 0.8, 0.4, 0.7, mat); for (const z of [4, h - 4]) m.box(0.6, 0.4, z - 0.4, w - 0.6, 0.9, z + 0.4, mat); });
        m.detail(() => m.push().move(w / 2, 0.4, 8.6).rotX(-TAU / 4).round(1.5, (n) => { m.cyl(0, 0, 0, 0.7, 0.3, 0.3, MAT.zinc, { n: 6 }); m.torus(0, 0, 0.8, 1.4, 0.16, MAT.zinc, { n, k: 4 }); }).pop());
        m.fine(() => { for (let z = 1.2; z < h - 0.6; z += 1.9) for (const x of [0.8, w - 0.8]) m.box(x - 0.14, 0.7, z, x + 0.14, 0.84, z + 0.28, MAT.zinc); });
    },
};
export const DOORS = Object.keys(leafKinds);
// Opening a door of this size needs in the wall: [width, height].
export const doorHole = ({ w = SIZE.door[0], h = SIZE.door[1], double = false, transom = 0 } = {}) => [(double ? Math.max(w, SIZE.double[0]) : w) + 1.28, h + 0.64 + transom];
// Door in an opening of doorHole() with its lower left corner at the origin of the frame, z = 0 is the floor inside. Its leaves are the
// parts door<n> (door<n>b), closed at rest, turning inwards on the hinge; way<n> and door are set here.
//   kind = panel glazed glass plank steel armour, mat, frame = material, double, transom = height of a pane above, hinge = 'l' or 'r'
//   lamp = colour of the lamp above (false = none), canopy = slab gable sheet glass cloth, canopyMat, floor = height of the floor above the ground (found out from the yards drawn before)
//   stoop = false, or { wide, deep, rail, mat, side }: landing and steps down to the ground
//   ceiling = height of the room behind it, as long as the real one is not drawn
//   entrance = false: a door high up or inside that soldiers do not use, it does not move and sets no points
const inHall = (m, p) => { const [x, y, z] = m.at3(p); return bookOf(m).halls.some(([x0, y0, x1, y1, z0]) => x > x0 && x < x1 && y > y0 && y < y1 && z > z0 - 1 && z < z0 + 40); };
export function doorIn(m, { w = SIZE.door[0], h = SIZE.door[1], kind = 'panel', mat = wood('red:3.6'), frame: trim = MAT.trim, double = false, transom = 0, hinge = 'l', light = 'warm', canopy, canopyMat, floor: given, stoop = {}, t = T, surround, lobby = 'always', mark, entrance = true, gone = false, sill = MAT.light, ceiling = 20 } = {}) {
    const book = bookOf(m), n = entrance ? book.doors++ : -1, now = m.now, group = m.parts[now].name, [W, H] = doorHole({ w, h, double, transom }), high = given ?? above(m, [W / 2, 10, 0]), back = -t + 0.5, x0 = 0.72, x1 = W - 0.72, face = back + 0.4;
    if (!gone) {
        m.texels(4, () => m.detail(() => {
            frame(m, 0, 0, W, H, 0.64, -t, face + 0.3, trim, 'lrt', true);
            if (transom) { m.box(x0, back, h, x1, face + 0.2, h + 0.5, trim); m.poly([[x0, back + 0.1, h + 0.5], [x1, back + 0.1, h + 0.5], [x1, back + 0.1, H - 0.64], [x0, back + 0.1, H - 0.64]], [0, 1, 0], light ? LIT : PANE); }
            m.box(0.1, -t + 0.1, -0.3, W - 0.1, 0.5, 0.14, sill);
        }));
        if (transom) m.core(() => m.poly([[0, back, h], [W, back, h], [W, back, H], [0, back, H]], [0, 1, 0], PANE));
        if (surround) m.detail(() => { m.box(-1.5, -0.1, 0, -0.06, 0.4, H, surround); m.box(W + 0.06, -0.1, 0, W + 1.5, 0.4, H, surround); m.box(-1.8, -0.1, H + 0.06, W + 1.8, 0.5, H + 1.9, surround); });
    }
    const leaf = (name, x, wide, dir) => {
        if (entrance) m.part(name, { parent: group, pivot: [x, back, 0.08], open: { axis: [0, 0, 1], angle: -dir * 1.62 } });
        if (!gone) m.push().move(x, back, 0.08).scale(dir, 1, 1).texels(4, () => {
            m.box(0, 0, 0, wide, 0.4, h - 0.1, mat);
            leafKinds[kind](m, wide, h - 0.1, mat);
            m.detail(() => { m.box(wide - 1.1, 0.4, 8, wide - 0.6, 0.6, 9.2, MAT.zinc); m.box(wide - 1.6, 0.6, 8.7, wide - 0.6, 0.85, 8.95, MAT.zinc); });
            m.fine(() => { for (const z of [2, h / 2, h - 2.4]) m.cyl(0.02, 0.42, z, z + 0.9, 0.13, 0.13, MAT.zinc, { n: 6 }); });
        }).pop();
        m.now = now;
    };
    if (double) { leaf(`door${n}`, x0, (x1 - x0) / 2 - 0.03, 1); leaf(`door${n}b`, x1, (x1 - x0) / 2 - 0.03, -1); }
    else if (hinge === 'l') leaf(`door${n}`, x0, x1 - x0, 1);
    else leaf(`door${n}`, x1, x1 - x0, -1);
    const mid = W / 2;
    // The room behind, as long as the real one is not drawn.
    if (lobby && !gone && !inHall(m, [mid, -t - 8, 4])) (lobby === 'always' ? (fn) => fn() : (fn) => plain(m, fn))(() => m.texels(2, () => {
        const a = -2.6, b = W + 2.6, q = -t - 17, top = ceiling;
        m.poly([[a, -t, 0], [b, -t, 0], [b, q, 0], [a, q, 0]], [0, 0, 1], MAT.lino);
        m.poly([[a, q, 0], [b, q, 0], [b, q, top], [a, q, top]], [0, 1, 0], MAT.plasterIn);
        for (const [x, s] of [[a, 1], [b, -1]]) m.poly([[x, -t, 0], [x, q, 0], [x, q, top], [x, -t, top]], [s, 0, 0], MAT.plasterIn);
        for (const [p, r] of [[a, 0], [W, b]]) m.poly([[p, -t, 0], [r, -t, 0], [r, -t, top], [p, -t, top]], [0, -1, 0], MAT.plasterIn);
        m.poly([[a, -t, top], [b, -t, top], [b, q, top], [a, q, top]], [0, 0, -1], MAT.plasterIn);
        m.detail(() => m.box(mid - 3.6, q, 0, mid + 3.6, q + 0.3, 16.6, MAT.oak, { skip: '-y' }));
    }));
    // Down to the ground.
    let reach = 0;
    if (high > 0.7 && stoop) reach = stairsDown(m, mid, high, { wide: Math.max(W + 2.4, 11.2), ...stoop });
    else if (stoop && !gone) m.detail(() => m.box(mid - W / 2 - 0.6, 0, -high, mid + W / 2 + 0.6, 4.8, -high + 0.35, MAT.light));
    if (canopy && !gone) canopyOver(m, mid, W, H, { kind: canopy, mat: canopyMat });
    if (light && !gone) wallLamp(m, mid, H + (canopy ? 1.2 : 2.4), { colour: light, under: Boolean(canopy) });
    if (mark && !gone) m.fine(() => m.box(W + 1.2, 0, 11.4, W + 3.4, 0.14, 12.8, mark));
    if (!entrance) return m;
    const side = stoop?.side ?? 'y';
    const out = side === 'y' ? [mid, reach + 9.6] : [mid + (side === '+' ? 1 : -1) * (reach + 9.6), (stoop.deep ?? 9.6) / 2];
    m.point(`way${n}`, ...out, -high).point(`way${n}`, mid, 3.6, 0).point(`way${n}`, mid, -t / 2, 0.06).point(`way${n}`, mid, -t - 12.8, 0);
    m.point('door', mid, -t / 2, 0.06);
    book.entries.push({ frame: m.frame, mid, W, H, high, deep: stoop?.deep ?? 9.6, wide: high > 0.7 && stoop ? Math.max(W + 2.4, stoop.wide ?? 11.2) + (stoop.cheeks ? 3.2 : 0) : 0, side });
    return m;
}
// Landing before a door at y = 0 and steps down to the ground `high` below it. Returns how far the last step reaches out.
//   wide, deep = size of the landing, side = 'y' straight away from the wall, '+' or '-' along it, rail = material of railings (default: from 0.6 m on)
export function stairsDown(m, mid, high, { wide = 11.2, deep = 9.6, mat = MAT.light, foot = MAT.foot, rail, side = 'y', cheeks = false } = {}) {
    const n = Math.max(1, Math.round(high / SIZE.rise)), rise = high / n, run = SIZE.run, x0 = mid - wide / 2, x1 = mid + wide / 2, z = -high, rails = rail === undefined ? high > 4.8 ? MAT.steelDark : null : rail;
    m.texels(4, () => {
        m.box(x0, 0, z, x1, deep, 0, foot, { top: mat });
        m.fine(() => { m.box(x0 - 0.2, 0.1, -0.5, x1 + 0.2, deep + 0.2, 0.08, mat); });
        for (let i = 1; i < n; i++) {
            const h = -i * rise;
            if (side === 'y') { m.box(x0, deep + (i - 1) * run, z, x1, deep + i * run, h, foot, { top: mat, skip: '-y' }); m.fine(() => m.box(x0 - 0.1, deep + i * run - 1, h - 0.3, x1 + 0.1, deep + i * run + 0.16, h + 0.08, mat)); }
            else { const s = side === '+' ? 1 : -1, a = s > 0 ? x1 : x0; m.box(a + s * (i - 1) * run, 0, z, a + s * i * run, deep, h, foot, { top: mat }); }
        }
        if (cheeks && side === 'y') for (const x of [x0 - 1.6, x1]) m.extrude('x', [[0, z], [0, 1.4], [deep, 1.4], [deep + (n - 1) * run + 1.6, z + 1.6], [deep + (n - 1) * run + 1.6, z]], x, x + 1.6, mat);
    });
    const reach = (side === 'y' ? deep : wide / 2) + (n - 1) * run;
    if (rails) m.detail(() => {
        const h = SIZE.rail, end = (n - 1) * run;
        for (const x of side === 'y' ? [x0 + 0.5, x1 - 0.5] : []) {
            bar(m, [x, deep - 0.6, 0], [x, deep - 0.6, h], 0.2, rails); bar(m, [x, 0.4, h], [x, deep - 0.6, h], 0.2, rails); bar(m, [x, 0.4, h / 2], [x, deep - 0.6, h / 2], 0.12, rails);
            bar(m, [x, deep - 0.6, h], [x, deep + end - 0.4, h - high + rise], 0.2, rails); bar(m, [x, deep - 0.6, h / 2], [x, deep + end - 0.4, h / 2 - high + rise], 0.12, rails); bar(m, [x, deep + end - 0.4, -high + rise * 0.5], [x, deep + end - 0.4, h - high + rise], 0.2, rails);
            m.fine(() => { m.rod([x, 0, h], [x, 0.4, h], 0.36, rails, { n: 7 }); });
        }
        if (side !== 'y') {
            const s = side === '+' ? 1 : -1, a = s > 0 ? x1 : x0, b = s > 0 ? x0 : x1, y = deep - 0.5;
            bar(m, [b, y, 0], [b, y, h], 0.2, rails); bar(m, [b, y, h], [a, y, h], 0.2, rails); bar(m, [b, y, h / 2], [a, y, h / 2], 0.12, rails); bar(m, [b, y, h], [b, 0.2, h], 0.2, rails); bar(m, [b, y, h / 2], [b, 0.2, h / 2], 0.12, rails);
            bar(m, [a, y, 0], [a, y, h], 0.2, rails); bar(m, [a, y, h], [a + s * end, y, h - high + rise], 0.2, rails); bar(m, [a, y, h / 2], [a + s * end, y, h / 2 - high + rise], 0.12, rails); bar(m, [a + s * end, y, -high + rise * 0.5], [a + s * end, y, h - high + rise], 0.2, rails);
        }
    });
    return reach;
}
// Roof over a door: slab = concrete on two tie rods, gable = tiles on timber brackets, sheet = steel on consoles, glass, cloth = awning.
export function canopyOver(m, mid, W, H, { kind = 'slab', mat, out = 8, wide = W + 6 } = {}) {
    const x0 = mid - wide / 2, x1 = mid + wide / 2, z = H + 3;
    if (kind === 'gable') {
        const h = 4.2, roof = mat ?? MAT.tiles, e = wide / 2 + 0.8;
        m.extrude('y', [[mid, z + h], [mid + e, z], [mid + e, z + 0.8], [mid, z + h + 0.9], [mid - e, z + 0.8], [mid - e, z]], -0.1, out, roof, { end: MAT.trim });
        m.detail(() => {
            m.extrude('y', [[x0, z], [x1, z], [mid, z + h]], 0.4, 1, MAT.trim); m.box(mid - 0.5, -0.1, z + h + 0.5, mid + 0.5, out + 0.1, z + h + 1.3, roof);
            for (const x of [x0 + 0.6, x1 - 1.4]) { m.box(x, -0.2, z - 5.4, x + 0.8, 0.8, z, MAT.oak); m.box(x + 0.1, -0.1, z - 0.8, x + 0.7, out - 0.6, z, MAT.oak); m.beam([x + 0.4, 0.5, z - 5], [x + 0.4, out - 1.6, z - 0.5], 0.4, 0.7, MAT.oak); }
        });
    }
    else if (kind === 'cloth') {
        const c = mat ?? TEAM; m.extrude('x', [[-0.1, z + 1], [out, z - 2.4], [out, z - 3.6], [out - 0.15, z - 3.6], [out - 0.15, z - 2.7], [-0.1, z + 0.7]], x0, x1, c);
        m.detail(() => { for (const x of [x0 + 0.3, x1 - 0.3]) bar(m, [x, 0.1, z - 5], [x, out - 0.4, z - 2.8], 0.16, MAT.steelDark); });
    }
    else {
        const c = mat ?? (kind === 'slab' ? MAT.light : kind === 'glass' ? FROST : TEAM), thick = kind === 'slab' ? 1 : 0.5;
        m.box(x0, -0.1, z, x1, out, z + thick, kind === 'glass' ? MAT.steelDark : c, { top: kind === 'slab' ? MAT.felt : c, front: kind === 'slab' ? c : undefined });
        m.detail(() => {
            if (kind === 'slab') { ring(m, [x0, -3, x1, out], z + thick, 0.5, 0.15, 0.7, MAT.zinc, { gaps: ['-y'] }); for (const x of [x0 + 1, x1 - 1]) { bar(m, [x, 0.1, z + 6], [x, out - 1.2, z + thick], 0.16, MAT.steelDark); m.box(x - 0.6, -0.12, z + 5.4, x + 0.6, 0.2, z + 6.8, MAT.steelDark); } }
            else { for (const x of [x0 + 0.8, mid, x1 - 0.8]) { m.box(x - 0.2, 0, z - 0.7, x + 0.2, out, z, MAT.steelDark); m.extrude('x', [[0, z - 0.7], [out * 0.8, z - 0.7], [0, z - 4]], x - 0.12, x + 0.12, MAT.steelDark); } m.box(x0, out, z - 0.7, x1, out + 0.2, z + thick + 0.2, MAT.steelDark); }
        });
    }
    return m;
}

// ---------------------------------------------------------------- gates
// Gate in an opening w x h with its lower left corner at the origin. kind = sectional (rises), roller (rises), tilt (swings up under the ceiling, for halls with
// a deck close above it), slide (moves along the wall), swing (two leaves, parts gate<n> and gate<n>b). name = of the part, default gate0, gate1 ...; animations of the game are added by the source.
export function gateIn(m, w, h, { kind = 'sectional', mat = TEAM, trim = MAT.steelDark, t = T, name, windows = true, light = 'warm', posts = true, floor: given, room = 18 } = {}) {
    const high = given ?? above(m, [w / 2, 4, 0]), n = bookOf(m).gates++, now = m.now, group = m.parts[now].name, part = name ?? `gate${n}`, y = kind === 'slide' ? 0.5 : kind === 'swing' ? -t + 0.4 : -t - 0.7;
    m.detail(() => {
        frame(m, -0.8, 0, w + 0.8, h + 0.8, 0.9, -0.1, 0.4, trim, 'lrt'); m.box(-0.8, -0.1, h + 0.8, w + 0.8, 0.4, h + 1, trim, { skip: '-y -z' });
        if (posts) for (const x of [-2.6, w + 2.6]) post(m, x, 2.4, -high - 0.2, 7.2 - high, 0.7, MAT.warn);
        if (kind === 'slide') m.box(-w - 2, 0, h + 0.8, w + 2, 1.4, h + 2, trim);
        else if (kind === 'roller') m.box(-0.6, 0, h + 0.2, w + 0.6, 2.2, h + 3, trim, { skip: '-y' });
    });
    const panel = (id, x, wide, move) => {
        m.part(id, { parent: group, ...move });
        m.push().move(x, y, 0);
        const rows = kind === 'sectional' ? Math.max(2, Math.round(h / 5)) : 1, p = h / rows;
        if (kind === 'roller') m.box(0, 0, 0.3, wide, 0.4, h, louvre('steel:4.6', 1.2));
        else if (kind === 'tilt') { m.box(0, 0, 0.3, wide, 0.4, h, mat); m.detail(() => { frame(m, 0, 0.36, wide, h, 0.8, 0.4, 0.75, trim); for (const q of [1, 2]) m.box((wide * q) / 3 - 0.4, 0.4, 1.1, (wide * q) / 3 + 0.4, 0.7, h - 0.8, trim, { skip: '-y -z +z' }); }); }
        else for (let i = 0; i < rows; i++) {
            const glass = windows && i === Math.floor(rows * 0.6);
            m.box(0, 0, i * p + (i ? 0.1 : 0.3), wide, 0.6, (i + 1) * p - (i + 1 === rows ? 0.1 : 0), mat, { bevel: 0.1 });
            m.detail(() => { const k = Math.max(2, Math.round(wide / 7)), q = wide / k; for (let c = 0; c < k; c++) m.box(c * q + 0.7, 0.6, i * p + p * 0.2, (c + 1) * q - 0.7, 0.72, (i + 0.82) * p, mat, glass ? { front: PANE } : {}); });
        }
        if (kind === 'slide' || kind === 'swing') m.detail(() => { frame(m, 0, 0, wide, h, 1, 0.6, 1, trim); m.beam([0.8, 0.8, 0.8], [wide - 0.8, 0.8, h / 2], 0.8, 0.3, trim); m.box(1, 0.6, h / 2 - 0.4, wide - 1, 1, h / 2 + 0.4, trim); });
        m.detail(() => { m.box(0.1, -0.12, 0, wide - 0.1, kind === 'tilt' ? 0.9 : 0.72, 0.4, MAT.rubber); m.box(wide / 2 - 0.9, 0.7, 2.6, wide / 2 + 0.9, 1, 3, MAT.zinc); });
        m.pop();
        m.now = now;
    };
    if (kind === 'swing') { panel(part, 0.1, w / 2 - 0.15, { pivot: [0, y, 0], open: { axis: [0, 0, 1], angle: -1.62 } }); m.push().move(w, 0, 0).scale(-1, 1, 1); panel(`${part}b`, 0.1, w / 2 - 0.15, { pivot: [0, y, 0], open: { axis: [0, 0, 1], angle: -1.62 } }); m.pop(); }
    else panel(part, 0, w, kind === 'tilt' ? { pivot: [w / 2, y, h - 0.4], open: { axis: [1, 0, 0], angle: -1.5 } } : { pivot: [w / 2, y, 0], open: { way: kind === 'slide' ? [w + 0.6, 0, 0] : [0, 0, h - 1.6] } });
    if (room && !inHall(m, [w / 2, -t - 8, 4])) plain(m, () => m.texels(1.5, () => {
        const q = -t - room, a = -1, b = w + 1, top = h + 1;
        m.poly([[a, -t, 0], [b, -t, 0], [b, q, 0], [a, q, 0]], [0, 0, 1], MAT.slab); m.poly([[a, q, 0], [b, q, 0], [b, q, top], [a, q, top]], [0, 1, 0], MAT.dark);
        for (const [x, s] of [[a, 1], [b, -1]]) m.poly([[x, -t, 0], [x, q, 0], [x, q, top], [x, -t, top]], [s, 0, 0], MAT.dark);
        m.poly([[a, -t, top], [b, -t, top], [b, q, top], [a, q, top]], [0, 0, -1], MAT.dark);
    }));
    if (light) for (const x of [w * 0.2, w * 0.8]) wallLamp(m, x, h + 4, { colour: light, reach: 2.4 });
    return m;
}
MAT.warn = M.hazard({ pitch: 2.4 });

// ---------------------------------------------------------------- storeys
export const STYLE = {
    t: T, margin: 2.4, ports: 2, lit: 0.36, inside: 'home', floorIn: null, lining: MAT.plasterIn, core: undefined, loose: undefined, tear: undefined, foot: MAT.foot, footOut: 0.4, under: 2.4, column: MAT.slab, band: null, corner: null, drift: true, garage: {},
    window: { w: SIZE.window[0], h: SIZE.window[1], sill: SIZE.sill }, door: {},
};
const KINDS = 'w W o l v b s h p P'.split(' ');
// Letters of a plan: w window, W wide window, o small high window, l lit window, v window down to the floor with a railing, b door to a balcony,
// s shop window, h loophole, p P window that surely is a firing port, d door, D double door, g garage, . nothing.
function openingOf(letter, mid, slot, z, high, st, ground) {
    const v = st.window, room = slot - 2;
    if (letter === '.') return null;
    if (letter === 'd' || letter === 'D') { const o = { ...st.door, double: letter === 'D' || st.door.double }, [w, h] = doorHole(o); return { letter, door: o, w, h, a: mid - w / 2, z }; }
    if (letter === 'g') { const w = Math.min(room, st.garage.w ?? 24), h = st.garage.h ?? 18; return { letter, gate: st.garage, w, h, a: mid - w / 2, z }; }
    if (!KINDS.includes(letter)) throw new Error(`a plan has no letter "${letter}": ${KINDS.join(' ')} d D g .`);
    const size = { w: [Math.min(v.w, room), v.h, v.sill], W: [Math.min(room, v.w * 1.75), v.h, v.sill], o: [4.8, 5.6, v.sill + v.h - 5.6], v: [Math.min(v.w, room), v.sill + v.h - 0.8, 0.8], b: [Math.min(8.8, room), v.sill + v.h - 0.2, 0.2], s: [Math.min(room, st.shopWide ?? 99), high - 8, 2.4], h: [Math.min(room, 10), 2.6, 10.2] };
    const [w, h, sill] = size[{ l: 'w', p: 'w', P: 'W' }[letter] ?? letter];
    return { letter, w, h, a: mid - w / 2, z: z + sill, port: 'wWlpPh'.includes(letter), must: 'pPh'.includes(letter), sill };
}
// Walls, windows, doors and rooms of a structure.
//   rect   = outer faces of the walls [x0, y0, x1, y1]; z0 = floor of the lowest storey; levels = heights from floor to floor, e.g. [24, 24]
//   skin   = material of the walls, or one per storey
//   plan   = { S: ['w w D w', 'w w w w'], E: ..., N: ..., W: ... }: per side one text per storey from the lowest, one letter per bay (see above). In place
//            of a text a list [['w', 14], ['D', 40, { ... }]] sets the middle of every opening on its own, with settings of windowIn() or doorIn().
//            Sides that are missing are plain walls; `null` leaves the wall away (where another wing stands).
//   style  = window { w h sill bars head shutters box mat ... }, door { kind mat canopy ... }, garage { w h kind mat }, lit (share of lit windows), ports (per side: a number or { S: 3, E: 1, ... }, at most 10 in all),
//            inside = home barracks office hall empty, lining, floorIn, foot (material of the base, null = none), band (ledge between storeys), corner (quoins),
//            t (thickness of the walls), under (how deep the base goes into the ground), core loose tear (edges of breaches, see wall(); ...SPLINTER),
//            column (what stands in the corners and shows where a wall is torn away)
// Returns { top, rect, z0, levels, openings }.
export function storeys(m, rect, z0, levels, skin, plan, style = {}) {
    const st = { ...STYLE, ...style, window: { ...STYLE.window, ...style.window }, door: { ...STYLE.door, ...style.door }, garage: { ...STYLE.garage, ...style.garage } }, [x0, y0, x1, y1] = rect, at = {}, d = dice(m, `storeys ${rect.join()} ${z0}`);
    // One text or one list of cells stands for all storeys, a list of them for one after the other.
    const isCell = (c) => Array.isArray(c) && typeof c[0] === 'string' && typeof c[1] === 'number';
    for (const [key, rows] of Object.entries(plan)) at[sideOf(key)] = rows === null ? null : typeof rows === 'string' || isCell(rows[0]) ? [rows] : rows;
    const list = SIDES.filter((s) => at[s] !== null).map((side) => ({ side, rows: at[side] ?? ['.'], span: spanOf(side, rect) })), openings = [];
    let z = z0;
    // First where everything is, then which windows are ports: the best ones are in the middle of the lower storeys.
    levels.forEach((high, level) => {
        for (const { side, rows, span: [a0, a1] } of list) {
            const row = rows[Math.min(level, rows.length - 1)], cells = typeof row === 'string' ? [...row.replaceAll(' ', '')] : row, slot = (a1 - a0 - st.margin * 2) / Math.max(1, cells.length);
            cells.forEach((cell, i) => {
                const [letter, mid, more] = typeof cell === 'string' ? [cell, a0 + st.margin + (i + 0.5) * slot] : cell, own = more && 'dD'.includes(letter) ? { ...st, door: { ...st.door, ...more } } : more && letter === 'g' ? { ...st, garage: { ...st.garage, ...more } } : more ? { ...st, window: { ...st.window, ...more } } : st;
                const o = openingOf(letter, mid, typeof cell === 'string' ? slot : 99, z, high, own, level === 0);
                if (o) openings.push({ ...o, side, level, mid, more: more ?? {}, st: own, rank: Math.abs(mid - (a0 + a1) / 2) + level * 14 });
            });
        }
        z += high;
    });
    if (st.ports) for (const { side } of list) {
        const L = LETTER[side], book = (bookOf(m).ports[L] ??= []), can = openings.filter((o) => o.side === side && o.port).sort((a, b) => a.rank - b.rank), must = can.filter((o) => o.must).length, taken = [...can.filter((o) => o.must), ...can.filter((o) => !o.must)].slice(0, Math.max(must, Math.min(typeof st.ports === 'object' ? st.ports[L] ?? 0 : st.ports, 10 - Object.values(bookOf(m).ports).flat().length)));
        for (const o of taken) { o.name = `pane${L}${book.length}`; book.push(o); onWall(m, side, rect, o.a + o.w / 2, o.z, () => m.point(`port${L}`, 0, 0, o.letter === 'h' ? o.h / 2 : 2.8)); }
    }
    z = z0;
    levels.forEach((high, level) => {
        const top = z + high, mat = Array.isArray(skin) ? skin[Math.min(level, skin.length - 1)] : skin;
        for (const { side, span: [a0, a1] } of list) {
            const holes = openings.filter((o) => o.side === side && o.level === level), face = edgeOf(side, rect);
            // What lies in the middle of a breach is gone with the wall around it, what it only touches stays.
            for (const o of holes) { on(m, side, face, o.a, o.z, () => { o.gone = !o.door && !o.gate && isTorn(m, o.w / 2, 0, o.h / 2); }); o.free = Math.min(o.a - a0, a1 - o.a - o.w, ...holes.filter((q) => q !== o && q.z < o.z + o.h && q.z + q.h > o.z).map((q) => (q.a > o.a ? q.a - o.a - o.w : o.a - q.a - q.w) / 2)); }
            wall(m, side, face, a0, a1, z, top, { mat, holes: holes.filter((o) => !o.gone).map((o) => (o.door || o.gate || o.letter === 'h' ? o : { ...o, deep: (o.st.window.depth ?? SIZE.glass) + 0.08, flat: true })), t: st.t, low: SLAB, lining: st.lining, core: st.core, loose: st.loose, tear: st.tear, reveal: st.reveal ?? mat });
            holes.forEach((o, i) => on(m, side, face, o.a, o.z, () => {
                if (o.door) doorIn(m, { ceiling: Math.min(20, high - SLAB), floor: level === 0 ? undefined : 0, stoop: level === 0 ? undefined : false, lobby: st.inside ? true : 'always', ...o.door, ...o.more, t: st.t });
                else if (o.gate) gateIn(m, o.w, o.h, { floor: level === 0 ? undefined : 0, ...o.gate, ...o.more, t: st.t });
                else fill(m, o, st, d, i);
            }));
        }
        inner(m, () => rooms(m, rect, z, high, openings.filter((o) => o.level === level), st, level, levels.length));
        if (st.band && level) m.detail(() => ring(m, rect, z - 0.9, 1.4, 0.5, 0.2, st.band, { drop: 0.25, inside: false }));
        z = top;
    });
    if (m.damaged) m.detail(() => { for (const [x, y] of [[x0, y0], [x1 - 2.6, y0], [x0, y1 - 2.6], [x1 - 2.6, y1 - 2.6]]) m.box(x + 0.12, y + 0.12, z0, x + 2.48, y + 2.48, z, st.column); });
    if (st.corner) quoins(m, rect, z0, z, st.corner);
    if (st.foot && z0 < 12) base(m, rect, z0, { mat: st.foot, out: st.footOut, under: st.under, gaps: list.length < 4 ? SIDES.filter((s) => at[s] === null) : [], holes: openings.filter((o) => o.gate && o.level === 0) });
    if (st.drift && z0 < 12) for (const { side, span: [a0, a1] } of list) onWall(m, side, rect, (a0 + a1) / 2, 0, () => { m.point('drift', 0, 1, 0); });
    return { top: z, rect, z0, levels, openings };
}
function fill(m, o, st, d, i) {
    const { side, sill, more, letter, w, h } = o, v = o.st.window, lit = letter === 'l' || (letter !== 'h' && d.chance(st.lit)), port = o.name;
    o.frame = m.frame;
    if (o.gone) { if (port) { const now = m.now; m.part(port, { parent: m.parts[now].name, pivot: [w / 2, -SIZE.glass, h / 2], casts: false }); m.now = now; } return; }
    const wide = Math.max(1, Math.round(w / 4.8)), base = { lit, port, flat: true, t: st.t, free: o.free, seed: i + o.level * 17, look: st.look, ...v, ...more };
    if (letter === 'h') loophole(m, w, h, { port, mat: more.mat ?? st.slitMat });
    else if (letter === 's') windowIn(m, w, h, { ...base, bars: [Math.max(1, Math.round(w / 12)), 1], head: 'none', shutters: null, box: false, look: 'goods' });
    else if (letter === 'o') windowIn(m, w, h, { ...base, bars: [1, 1], frost: !lit, shutters: null, box: false });
    else if (letter === 'v' || letter === 'b') { windowIn(m, w, h, { ...base, bars: [2, 3], ledge: null, box: false, guard: letter === 'v' && (o.level || o.st.guard) ? MAT.iron : undefined }); if (letter === 'b') balcony(m, w / 2, -0.2, { wide: more.wide ?? w + 9, deep: more.deep ?? 7.2, rail: more.rail }); }
    else windowIn(m, w, h, { ...base, bars: v.bars ?? [wide, 2], box: v.box === true || (v.box > 0 && d.chance(v.box)) });
}
// Slit in a thick wall, with a splayed steel frame.
function loophole(m, w, h, { port, mat = MAT.steelDark } = {}) {
    const now = m.now;
    m.detail(() => { m.extrude('x', [[0, 0], [0.5, -0.6], [0.5, -1], [0, -1]], -0.8, w + 0.8, mat); m.extrude('x', [[0, h], [0.9, h + 0.3], [0.9, h + 0.7], [0, h + 1]], -0.8, w + 0.8, mat); for (const x of [-0.8, w]) m.box(x, 0, -0.6, x + 0.8, 0.5, h + 0.6, mat); });
    if (port) m.part(port, { parent: m.parts[now].name, pivot: [w / 2, -1.6, h / 2], casts: false });
    m.box(0, -2, 0, w, -1.7, h * 0.3, mat);
    m.now = now;
    m.poly([[0, -2.2, 0], [w, -2.2, 0], [w, -2.2, h], [0, -2.2, h]], [0, 1, 0], MAT.void);
}
// Balcony on consoles in the frame of its door; mid = its middle, z = its floor.
export function balcony(m, mid, z, { wide = 18, deep = 7.2, rail = MAT.iron, slab = MAT.light } = {}) {
    const x0 = mid - wide / 2, x1 = mid + wide / 2;
    m.box(x0, 0, z - 1.4, x1, deep, z, slab);
    m.detail(() => { for (const x of [x0 + 1.6, x1 - 2.8]) m.extrude('x', [[0, z - 1.4], [deep * 0.7, z - 1.4], [0, z - 5.4]], x, x + 1.2, slab); });
    return railing(m, [[x0 + 0.4, 0], [x0 + 0.4, deep - 0.4], [x1 - 0.4, deep - 0.4], [x1 - 0.4, 0]], z, { mat: rail, bars: 1.2 });
}
// Railing along points [x, y] at height z: posts every 1.5 m, handrail, middle rail and foot board, or upright bars every `bars` units.
// skip = [first, last]: no post at that end, because another railing has one there.
export function railing(m, pts, z, { h = SIZE.rail, mat = MAT.steelDark, bars = 0, every = 12, foot = true, closed = false, skip = [] } = {}) {
    return m.detail(() => {
        const P = closed ? [...pts, pts[0]] : pts;
        for (let i = 0; i + 1 < P.length; i++) {
            const [a, b] = [P[i], P[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / every)), at = (t, q) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z + q], za = a[2] ?? 0, zb = b[2] ?? 0, put = (t, q) => { const p = at(t, q); p[2] += za + (zb - za) * t; return p; };
            // Below the fine level a painted sheet.
            m.with('until', Math.min(m.until, 1), () => m.texels(4, () => m.poly([put(0, 0), put(1, 0), put(1, h + 0.2), put(0, h + 0.2)], [b[1] - a[1], a[0] - b[0], 0], rails(mat, every, bars, foot), [[0, 0], [l, 0], [l, h + 0.2], [0, h + 0.2]], [l, h + 0.2])));
            m.fine(() => {
                bar(m, put(0, h), put(1, h), 0.2, mat);
                if (bars) { bar(m, put(0, 0.8), put(1, 0.8), 0.14, mat); const k = Math.max(2, Math.round(l / bars)); for (let j = 1; j < k; j++) m.rod(put(j / k, 0.8), put(j / k, h), 0.1, mat, { n: 4 }); }
                else { bar(m, put(0, h * 0.52), put(1, h * 0.52), 0.13, mat); if (foot) m.beam(put(0, 0.6), put(1, 0.6), 0.12, 1.1, mat); }
                for (let j = i && !closed ? 1 : 0; j <= n; j++) { if ((closed && j === n) || (skip[0] && !i && !j) || (skip[1] && i === P.length - 2 && j === n)) continue; bar(m, put(j / n, 0), put(j / n, h), 0.18, mat); const [x, y, q] = put(j / n, 0); if (za === zb) m.box(x - 0.45, y - 0.45, q, x + 0.45, y + 0.45, q + 0.12, mat, { skip: '-z' }); }
            });
        }
    });
}
// Base of a house: from under the ground up to the floor, a little proud of the walls.
export function base(m, rect, z, { mat = MAT.foot, out = 0.4, under = 2.4, gaps = [], holes = [] } = {}) {
    const [x0, y0, x1, y1] = rect;
    return m.texels(4, () => {
        if (!holes.length) return ring(m, rect, -under, z + under, out, 0.4, mat, { drop: 0.3, inside: false, gaps });
        // With gates: pieces between them, mitred at the corners of the house.
        for (const side of SIDES.filter((s) => !gaps.includes(s))) onWall(m, side, rect, 0, 0, () => {
            const [a0, a1] = spanOf(side, rect), cut = holes.filter((o) => o.side === side).map((o) => [o.a - 0.8, o.a + o.w + 0.8]).sort((a, b) => a[0] - b[0]), low = z - 0.3, back = 0.4; let from = a0 - out;
            for (const [p, q] of [...cut, [a1 + out, 0]]) {
                if (p > from) {
                    const b = from < a0 ? a0 + back : from, e = p > a1 ? a1 - back : p;
                    m.poly([[from, out, -under], [p, out, -under], [p, out, low], [from, out, low]], [0, 1, 0], mat); m.poly([[from, out, low], [p, out, low], [e, -back, z], [b, -back, z]], [0, 0.3, 1], mat);
                    for (const [k, s] of [[from, -1], [p, 1]]) if (k >= a0 && k <= a1) m.poly([[k, -back, -under], [k, out, -under], [k, out, low], [k, -back, z]], [s, 0, 0], mat);
                }
                from = q;
            }
        });
        return m;
    });
}
// Flat pillar on a wall, in its frame: gives the front depth and an even rhythm. Torn away with the wall.
export function pilaster(m, x, z0, z1, { wide = 2.8, out = 0.7, mat = MAT.white, foot = 0, head = 0 } = {}) {
    const k = Math.max(1, Math.round((z1 - z0) / 5)), torn = Array.from({ length: k }, (_, i) => isTorn(m, x, 0, z0 + ((i + 0.5) * (z1 - z0)) / k, 2)), n = torn.includes(true) ? k : 1, p = (z1 - z0) / n;
    for (let i = 0; i < n; i++) if (n === 1 || !torn[i]) m.box(x - wide / 2, -0.1, z0 + i * p, x + wide / 2, out, z0 + (i + 1) * p, mat, { skip: '-y' });
    return m.detail(() => { if (foot && !isTorn(m, x, 0, z0, 2)) m.box(x - wide / 2 - 0.2, -0.1, z0 - 0.1, x + wide / 2 + 0.2, out + 0.2, z0 + foot, MAT.light, { skip: '-y' }); if (head && !isTorn(m, x, 0, z1, 2)) m.box(x - wide / 2 - 0.3, -0.1, z1 - head, x + wide / 2 + 0.3, out + 0.3, z1, MAT.light, { skip: '-y' }); });
}
// The same as a pier around the corners of a house: rect as in storeys(), corners = 'NW NE SW SE'.
export function piers(m, [x0, y0, x1, y1], z0, z1, { wide = 2.2, out = 0.7, mat = MAT.white, foot = 1.4, corners = 'NW NE SW SE' } = {}) {
    for (const c of corners.split(' ')) {
        const s = c[1] === 'W' ? -1 : 1, t = c[0] === 'N' ? -1 : 1, x = s < 0 ? x0 : x1, y = t < 0 ? y0 : y1, box = (a, b, k, q, w = wide) => m.box(Math.min(x + s * k, x - s * w), Math.min(y + t * k, y - t * w), a, Math.max(x + s * k, x - s * w), Math.max(y + t * k, y - t * w), b, q);
        const n = Math.max(1, Math.round((z1 - z0) / 5)), torn = Array.from({ length: n }, (_, i) => isTorn(m, x, y, z0 + ((i + 0.5) * (z1 - z0)) / n, 2)), k = torn.includes(true) ? n : 1;
        for (let i = 0; i < k; i++) if (k === 1 || !torn[i]) box(z0 + ((z1 - z0) * i) / k, z0 + ((z1 - z0) * (i + 1)) / k, out, mat);
        if (foot && !torn[0]) m.detail(() => box(z0 - 0.1, z0 + foot, out + 0.2, MAT.light, wide + 0.2));
    }
    return m;
}
// Corner stones, long and short in turn.
export function quoins(m, [x0, y0, x1, y1], z0, z1, mat = MAT.light, { high = 2.8, out = 0.3 } = {}) {
    const n = Math.max(1, Math.round((z1 - z0) / high)), p = (z1 - z0) / n;
    for (const [x, y, s, t] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) m.detail(() => {
        for (let i = 0; i < n; i++) { const a = i & 1 ? 3.6 : 2, b = i & 1 ? 2 : 3.6, z = z0 + i * p; if (isTorn(m, x, y, z + p / 2)) continue; m.box(x - s * out, y - t * out, z, x + s * a, y + t * b, z + p, mat); }
    });
    return m;
}

// ---------------------------------------------------------------- rooms
// Floor, inner walls and furniture of one storey, laid out so that no wall meets a window. In a damaged house only the entrance and what the breaches
// open are furnished.
export function rooms(m, rect, z, high, openings, st, level, count) {
    const t = st.t, [x0, y0, x1, y1] = [rect[0] + t, rect[1] + t, rect[2] - t, rect[3] - t], top = z + high - SLAB, along = x1 - x0 >= y1 - y0 ? 'x' : 'y', look = { home: MAT.parquet, barracks: MAT.lino, office: MAT.lino, hall: MAT.slab, empty: MAT.slab }[st.inside] ?? MAT.parquet;
    const timber = st.inside === 'home' ? { core: MAT.board } : {};
    floor(m, [x0, y0, x1, y1], z, { mat: st.floorIn ?? look, ...timber, ...(level ? {} : { under: null }) });
    if (level === count - 1) bookOf(m).attics.push([...rect, z + high]);
    if (level === count - 1) floor(m, [x0, y0, x1, y1], z + high - 0.12, { mat: st.inside === 'home' ? MAT.board : MAT.slab, t: SLAB - 0.12, ...timber });
    if (st.inside === 'empty' || st.inside === null) return;
    if (typeof st.inside === 'function') { st.inside(m, { rect: [x0, y0, x1, y1], z, top, level, openings }); return; }
    const [A0, A1, B0, B1] = along === 'x' ? [x0, x1, y0, y1] : [y0, y1, x0, x1], [low, up, first, last] = along === 'x' ? ['-y', '+y', '-x', '+x'] : ['-x', '+x', '-y', '+y'];
    const free = (sides, c, d = 1.4) => !openings.some((o) => sides.includes(o.side) && c > o.a - d && c < o.a + o.w + d);
    // The long wall in the middle, moved out of the way of windows in the gable walls.
    const spine = B1 - B0 > 34 ? [0, 2, -2, 4, -4, 6, -6, 8, -8].map((k) => (B0 + B1) / 2 + k).find((c) => free([first, last], c)) : undefined;
    const halves = spine === undefined ? [{ b0: B0, b1: B1, sides: [low, up], face: up }] : [{ b0: spine + 0.5, b1: B1, sides: [up], face: up }, { b0: B0, b1: spine - 0.5, sides: [low], face: low }], list = [];
    const doorways = [];
    for (const half of halves) {
        const spots = openings.filter((o) => half.sides.includes(o.side)).map((o) => o.mid).sort((a, b) => a - b), cuts = [];
        let from = A0;
        for (let i = 0; i + 1 < spots.length; i++) for (const k of [0.5, 0.4, 0.6]) { const c = spots[i] + (spots[i + 1] - spots[i]) * k; if (c - from >= (st.room ?? 15) && A1 - c >= 13 && free(half.sides, c)) { cuts.push(c); from = c; break; } }
        const ends = [A0, ...cuts, A1];
        for (const c of cuts) partition(m, along === 'x' ? 'y' : 'x', c, half.b0, half.b1, z, top, { mat: st.lining });
        for (let i = 0; i + 1 < ends.length; i++) {
            const a0 = ends[i] + (i ? 0.5 : 0), a1 = ends[i + 1] - (i + 2 < ends.length ? 0.5 : 0), own = openings.filter((o) => half.sides.includes(o.side) && o.mid > a0 && o.mid < a1), ends2 = [i ? null : first, i + 2 < ends.length ? null : last], entry = own.find((o) => o.door) ?? openings.find((o) => o.door && ends2.includes(o.side) && o.mid > half.b0 && o.mid < half.b1);
            list.push({ rect: along === 'x' ? [a0, half.b0, a1, half.b1] : [half.b0, a0, half.b1, a1], z, top, face: entry?.side ?? own[0]?.side ?? half.face, windows: own.filter((o) => !o.door), entry, level, count });
            if (spine !== undefined) doorways.push((a0 + a1) / 2);
        }
    }
    if (spine !== undefined) partition(m, along, spine, A0, A1, z, top, { mat: st.lining, doors: doorways.filter((c, i) => doorways.findIndex((q) => Math.abs(q - c) < 9) === i).map((a) => ({ a })) });
    list.forEach((room, i) => { if (!m.damaged || room.entry || nearBreach(m, room.rect, z, top)) furnish(m, room, st.inside, dice(m, `room ${level} ${i} ${rect.join()}`), i); });
}

// ---------------------------------------------------------------- soldiers in the house
// Part `garrison`: sandbags on the window boards and boards with a gap to shoot through at every port, sandbags beside the doors. The game shows it when
// somebody is inside. structure() calls it at the end when the source has not done it. doors = true, false, or for how many of the doors, door0 first.
export function garrison(m, { doors = true, boards = true } = {}) {
    const book = bookOf(m), ports = Object.values(book.ports).flat(), now = m.now;
    if (book.garrisoned || (!ports.length && !book.entries.length)) return m;
    book.garrisoned = true;
    const d = dice(m, 'garrison'), [B1, B2] = [MAT.board, planks('wood:3.6')];
    m.part('garrison', { parent: m.parts[m.home]?.name ?? null, pivot: [0, 0, 0], casts: false });
    m.detail(() => {
        for (const o of ports) onPort(m, o, () => {
            const { w, h, letter } = o;
            if (letter === 'h' || o.gone) return;
            const n = Math.max(1, Math.round(w / 4.8)), l = w / n;
            for (let r = 0; r < 2; r++) for (let i = 0; i < n - (r & 1); i++) bag(m, (i + 0.5 + (r & 1) * 0.5) * l, -2.3, r * 1.16, d(-0.08, 0.08), { l: l * 1.02 });
            if (boards) for (const z of h > 9 ? [h * 0.6, h * 0.82] : [h * 0.8]) { const s = d(-0.05, 0.05); m.push().move(w / 2, -0.5, z).rotY(s); m.box(-w / 2 - 0.1, 0, -0.9, w / 2 + 0.1, 0.4, 0.9, d.pick([B1, B2])); m.pop(); }
        });
        if (doors) for (const { frame: f, mid, W, high, deep, side, wide } of doors === true ? book.entries : book.entries.slice(0, doors)) {
            m.push(); m.frame = f;
            const free = W / 2 + 1.6;
            for (const s of side === 'y' ? [1, -1] : [side === '+' ? -1 : 1]) for (let r = 0; r < 5; r++) for (let i = 0; i < 2 - (r > 3 ? 1 : 0); i++) bag(m, mid + s * (Math.max(free, wide / 2 + 0.4) + 2.4 + (i + (r & 1) * 0.5) * 4.9), high > 0.7 ? 3 : 2.4, -high + r * 1.16 - 0.1, d(-0.07, 0.07));
            m.pop();
        }
    });
    m.now = now;
    return m;
}
const onPort = (m, o, fn) => { m.push(); m.frame = o.frame; fn(); m.pop(); };
// A firing port that is not a window of storeys(): in the frame of the wall, at height z, facing its side.
export function port(m, side, x, z, { w = 8, h = 6 } = {}) { const L = LETTER[sideOf(side)], book = (bookOf(m).ports[L] ??= []); book.push({ letter: 'h', w, h, frame: m.frame }); return m.point(`port${L}`, x, 0, z); }
