// Mobile yard of the violet side in the scale of life: 8.6 x 4.2 x 3.8 m, 45 t on belts, class of a heavy artillery tractor, a crew of four.
// The folded yard lies under five hoods of steel that slide over one another on rails, as on wagons for coils of sheet metal; lit seals keep the dust out of the gaps. The two in the
// middle are pushed apart and the arm on the left shoulder lifts out what is needed. The head is cast like a diving bell: two portholes behind shutters, a loudspeaker that hums. A diesel
// with two fans at the stern feeds a copper bus along the ridge and three aerials. One knows it as a caterpillar: round eyes, ribs that glow in the gaps, scales over the belts, feelers.
// Order: hull, scales, hoods, what lies below them, head, jaws, arm, generator, what the crew has put on the deck, the whole.
import { circle } from '../lib/Model.mjs';
import { doorway, eased, glazed, lining, opening, sheets } from '../lib/coach.mjs';
import { G, M, S, facing, lod, onto, small, tiny } from '../lib/gear.mjs';
import { TAU, add, norm, scale } from '../lib/math.mjs';
import { bent, breach, scar } from '../lib/wreck.mjs';

const RIGHT = TAU / 4, RING = { open: true, bottom: null };
const TRACK = { x0: -32.2, x1: 27.4, y: 13.5, w: 5.2, h: 10.2 }, SIDE = 10.4, EDGE = 16.8, SHELF = 11.6, DECK = 12.4, STERN = -33.4;
const SHELL = M.paint('white:4.5', { surface: 'sheet' }), PLUM = M.paint('violet:1.7', { kind: 'metal', surface: 'cast', edge: 0.8 }), DARK = M.paint('gun:3.4', { surface: 'plate' }), TREAD = M.paint('gun:4.2', { surface: 'tread' });
const COPPER = M.paint('copper:5.6', { kind: 'metal', gloss: 1, surface: 'none', edge: 0.9 }), GLAZE = M.paint('violet:3.4', { kind: 'none', gloss: 1, surface: 'none', edge: 0.6 }), ROOM = M.paint('violet:3', { surface: 'none' }), GLOW = M.light('plasma');
const WINDING = M.make((o, s, t) => { const v = M.mod(t, 0.42); M.set(o, v < 0.1 ? 'copper:2.6' : v < 0.22 ? 'copper:7' : 'copper:5.4'); }, { edge: 0.2, kind: 'metal', gloss: 1, surface: 'none' });
const RUBBER = M.paint('violet:3.6', { surface: 'rubber', kind: 'none', edge: 0.3 });
const isWreck = (m) => m.state === 'wreck';
// What glows goes out with the generator.
const glow = (m) => (isWreck(m) ? S.gloom : GLOW);

// ---------------------------------------------------------------- hull
function hull(m) {
    m.part('body', { parent: null });
    m.extrude('y', [[-31.6, 6.8], [-29, 4], [21, 4], [26.8, 7.6], [26.8, SHELF], [-31.6, SHELF]], -SIDE, SIDE, DARK);
    m.box(STERN, -EDGE, SHELF - 0.12, 21.4, EDGE, DECK, DARK, { top: TREAD });
    m.both((s) => {
        G.fender(m, { x0: 21.3, x1: 25, y0: SIDE - 0.2, y1: EDGE, z: DECK - 0.1, front: 4.6, rear: 0, drop: 3.8, ribs: 2, brackets: 0, mat: S.team });
        if (!m.damaged || s > 0) G.mudFlap(m, STERN + 0.3, 13.6, SHELF, 5, 3.4);
        scales(m, s);
        // The way of the crew: up a ladder, along the deck behind a rail, through the door
        G.ladder(m, '+y', 17.2, EDGE + 0.62, 2.4, 3.4, 10, { off: 0.5 });
        small(m, () => { for (const x of [20.6, 12.6]) m.rod([x, EDGE - 0.4, DECK], [x, EDGE - 0.4, DECK + 7.4], 0.17, S.brass, { n: 5 }); });
        if (!m.damaged || s > 0) G.handrail(m, [[20.6, EDGE - 0.4, DECK + 7.4], [20.6, SIDE + 0.4, DECK + 7.4]], { mat: S.brass, r: 0.16, posts: 0 });
        G.headlamp(m, 24.2, 13.7, DECK + 1.95, 1.05, { mat: S.brass, broken: m.damaged && s < 0 });
        G.towHook(m, 26.8, 8.8, 9.6);
        G.tailLamp(m, STERN, 14.2, DECK - 0.5, { w: 2.4, h: 0.9 });
        m.point('dust', -28, 13.5, 0.3).point('trail', -20, 13.5, 0).point('tow', 28.4, 8.8, 9.6).point('door', 17.2, 21.4, 0);
    });
    G.numberPlate(m, '+x', 26.8, 0, 9.7, 'C-01', { h: 1.2 });
    G.numberPlate(m, '-x', -31.6, -6.4, 9.6, 'C-01', { h: 1.1 });
    G.towHook(m, -31.6, 0, 8.4, { side: '-x' });
    m.point('tow', -32.6, 0, 8.4);
    G.track(m, { ...TRACK, wheels: 6, r: 3.15, teeth: 11, pitch: 2, lift: [0.5, 0.3], returns: 2, carry: 0.9, horns: 0, arms: false, disc: 'gun:4.6', dish: 'flat', skirted: isWreck(m) ? null : [-28, 24], ...(isWreck(m) ? { lost: ['L'], shed: ['L', 'R'] } : m.damaged && { shed: ['L2'] }) });
    m.part('body');
}
// Plates before the belts, hung on hinges, each one over the next like scales. Two of them have been shot away, a third one hangs askew.
function scales(m, s) {
    const n = 7, step = 8.35, first = 20.4, plan = [[-5.1, 0], [5.1, 0], [5.1, -3.2], [4.4, -5.2], [2.4, -6.8], [-2.4, -6.8], [-4.4, -5.2], [-5.1, -3.2]], coarse = [[-5.1, 0], [5.1, 0], [5.1, -3.8], [2.8, -6.8], [-2.8, -6.8], [-5.1, -3.8]];
    m.core(() => m.box(first - 6.5 * step, EDGE, DECK - 5.6, first + 5, EDGE + 0.3, DECK - 0.3, SHELL));
    for (let i = 0; i < n; i++) {
        const isGone = m.damaged && (s > 0 ? i === 4 : i === 2) || (isWreck(m) && (i + (s > 0 ? 0 : 1)) % 3 === 0), mat = i % 3 === 1 ? S.team : SHELL, sags = m.damaged && s < 0 && i === 3;
        m.push().move(first - i * step, EDGE, DECK - 0.3);
        tiny(m, () => { for (const x of [-3, 3]) m.box(x - 0.8, -0.1, -0.5, x + 0.8, 0.75, 0.1, S.fitting); });
        if (!isGone) {
            m.rotZ(-0.055).rotX(0.07);
            if (sags) m.move(3, 0, 0).rotY(0.3).move(-3, 0, 0);
            m.detail(() => m.level(() => m.extrude('y', coarse, 0, 0.3, mat), () => m.extrude('y', plan, 0, 0.3, mat, { bevel: 0.09 })));
            G.studs(m, [-3, 0.3, -0.8], [3, 0.3, -0.8], 2, [0, 1, 0], 0.17);
            // Hole by which it is lifted
            tiny(m, () => m.poly(circle(0, -5.6, 0.36, 7).map(([a, b]) => [a, 0.37, b]), [0, 1, 0], S.gloom));
            if (i === 5) scar(m, '+y', 0.6, 0.3, -3, 3, 0.4);
        }
        m.pop();
    }
}

// ---------------------------------------------------------------- hoods
const BASE = 12.9, WIDE = 14.4, HIGH = 17.2, LIFT = 0.35, SHEET = 0.5;
// Section of a hood of the size k, moved outwards by d: from the right foot over the ridge to the left one
const arch = (x, k, d, n) => Array.from({ length: n + 1 }, (_, i) => { const t = (Math.PI * i) / n, c = Math.cos(t), y = Math.sign(c) * Math.abs(c) ** 0.8, z = Math.sin(t) ** 0.8; return [x, (WIDE * k + d) * y, BASE + (HIGH * k + d) * z]; });
const onArch = (x, k, t) => { const [c, q] = [Math.cos(t), Math.sin(t)]; return { p: [x, WIDE * k * Math.sign(c) * Math.abs(c) ** 0.8, BASE + HIGH * k * q ** 0.8], n: norm([0, (Math.sign(c) * Math.abs(c) ** 1.2) / WIDE, q ** 1.2 / HIGH]) }; };
/** The hoods from the front: where they begin and end, their size, at which ends the hoop with its seal shows, way = how far one is pushed when the yard is opened. */
const HOODS = [{ rear: 5, front: 12.6, k: 0.8, ends: [1] }, { rear: -2, front: 7, k: 0.9, ends: [1], way: 5.2 }, { rear: -10.4, front: -0.6, k: 1, ends: [1, -1], way: -7.4 }, { rear: -18, front: -9, k: 0.9, ends: [-1] }, { rear: -24, front: -16.6, k: 0.8, ends: [-1] }];
function hoods(m) {
    HOODS.forEach((hood, i) => {
        const { way, k } = hood, mat = i & 1 ? S.team : SHELL, top = BASE + HIGH * k;
        if (way) m.part(`hood${i}`, { parent: 'body', pivot: [(hood.rear + hood.front) / 2, 0, BASE], open: { way: [way, 0, 0] } });
        bent(m, isWreck(m) ? 0.9 : m.damaged ? 0.25 : 0, () => m.oneSided(() => lod(m, () => plain(m, hood, mat), () => shell(m, hood, mat, 8), () => shell(m, hood, mat, 18, true))), { seed: i, size: 8 });
        small(m, () => m.skin([arch(hood.rear, k, -SHEET, 8), arch(hood.front, k, -SHEET, 8)], ROOM, { closed: false, flip: true }));
        for (const d of hood.ends) {
            const x = (d > 0 ? hood.front : hood.rear) - d * 0.5;
            for (const t of [0.1, 0.4, 0.75, 1.15, 1.99, 2.39, 2.74, 3.04]) { const { p, n } = onArch(x, k, t); G.bolts(m, [add(p, scale(n, LIFT - 0.02))], n, 0.17, S.brass); }
            // Shoe with its roller on the rail
            m.both(() => { m.detail(() => m.box(x - 0.8, WIDE * k - 0.3, DECK + 0.4, x + 0.8, WIDE * k + 0.9, BASE + 1, PLUM)); tiny(m, () => m.push().move(x, WIDE * k + 0.86, DECK + 0.95).rotX(-RIGHT).lathe(0, 0, [[0.42, 0], [0, 0.16]], S.bright, { n: 8, ...RING }).pop()); });
        }
        bus(m, hood, top, i);
        if (i === 2) { emblem(m); wounds(m); }
        if (way) m.part('body');
    });
    // Rails, one pair for each size; walls that close the first and the last hood
    m.both(() => m.detail(() => { for (const [k, x0, x1] of [[1, -19.6, 0.6], [0.9, -24, 13]]) m.box(x0, WIDE * k + 0.1, DECK - 0.3, x1, WIDE * k + 0.6, DECK + 0.45, S.fitting, { top: S.bright }); }));
    for (const [x, d] of [[12.5, 1], [-23.9, -1]]) { const wall = (n) => () => m.poly(arch(x, 0.79, 0, n), [d, 0, 0], PLUM); lod(m, wall(6), wall(10), wall(20)); }
}
// For weak devices: the sheet, and the gap to the next hood closed
function plain(m, { rear, front, k, ends }, mat) {
    m.skin([arch(rear, k, 0.2, 6), arch(front, k, 0.2, 6)], mat, { closed: false, crease: 40 });
    for (const d of ends) { const x = d > 0 ? front : rear, rows = [arch(x, k, 0.2, 6), arch(x + d * 0.5, k - 0.1, 0, 6)]; m.skin(d > 0 ? rows : rows.reverse(), glow(m), { closed: false }); }
}
// Sheet of a hood between its hoops, and from each hoop the lit seal down to the hood below
function shell(m, { rear, front, k, ends }, mat, n, isNear) {
    const wide = 1, rows = [], mats = [], add1 = (x, d, own) => { if (rows.length) mats.push(own); rows.push(arch(x, k, d, n)); }, [atRear, atFront] = [ends.includes(-1), ends.includes(1)];
    if (atRear) { add1(rear, -SHEET); add1(rear, LIFT, PLUM); add1(rear + wide, LIFT, PLUM); add1(rear + wide + 0.08, 0, PLUM); } else add1(rear, 0);
    if (atFront) { add1(front - wide - 0.08, 0, mat); add1(front - wide, LIFT, PLUM); add1(front, LIFT, PLUM); add1(front, -SHEET, PLUM); } else add1(front, 0, mat);
    m.skin(rows, mat, { closed: false, crease: 25, mats: (r) => mats[r] });
    for (const d of ends) {
        // A tube of rubber that lets the light through, dark where it is thick
        const x = d > 0 ? front : rear, at = (out, share) => arch(x + d * out, k - 0.1 * share, share < 1 ? -SHEET * (1 - share) : 0.1, n), seal = isNear ? [at(-0.1, 0), at(0.42, 0.34), at(0.62, 1)] : [at(-0.1, 0), at(0.55, 1)];
        m.skin(d > 0 ? seal : seal.reverse(), glow(m), { closed: false, crease: 80, mats: (r) => (!isNear || (d > 0 ? r : 1 - r) === 1 ? glow(m) : RUBBER) });
    }
}
// Copper tube on insulators along the ridge; at its end a spring slides on the tube of the next hood.
function bus(m, { rear, front, k }, top, i) {
    const z = top + 1.45, x0 = rear + (i > 2 ? 0.6 : 1), x1 = front - (i < 2 ? 0.6 : 1), isTorn = m.damaged && i === 3;
    m.detail(() => {
        if (isTorn) m.rod([x0, 0, z], [x1 - 3, 0.8, z - 1.1], 0.34, COPPER, { n: 5 }); else m.round(0.6, (n) => m.rod([x0, 0, z], [x1, 0, z], 0.34, COPPER, { n: n + 1 }));
        for (const x of i < 2 ? [x1 - 1.2] : i > 2 ? [x0 + 1.2] : [x0 + 1.2, x1 - 1.2]) m.oneSided(() => m.level(() => m.lathe(x, 0, [[0.75, top - 0.1], [0.5, z - 0.2]], GLAZE, { n: 6, ...RING }), () => m.lathe(x, 0, [[0.6, top - 0.1], [0.9, top + 0.26], [0.42, top + 0.5], [0.72, top + 0.84], [0.36, z - 0.2]], GLAZE, { n: 8, ...RING })));
    });
    const d = i < 2 ? 1 : -1, end = i < 2 ? x1 : x0;
    if (i !== 2) tiny(m, () => { m.rod([end - d * 0.4, 0, z], [end + d * 1.1, 0, z - 1.55], 0.16, COPPER, { n: 4 }); m.box(end + d * 1.1 - 0.4, -0.3, z - 1.75, end + d * 1.1 + 0.4, 0.3, z - 1.5, S.brass); });
}
// The sign the crew has painted: from the cocoon comes a butterfly.
const SIGN = M.make((o, s, t, w, h) => {
    const x = Math.abs(s / w - 0.5) * 2, y = (t / h - 0.5) * 2, r = Math.hypot(x, y), blot = (cx, cy, a, b, turn) => { const [u, v] = [x - cx, y - cy], c = Math.cos(turn), q = Math.sin(turn); return Math.hypot((u * c + v * q) / a, (v * c - u * q) / b); };
    const upper = blot(0.42, 0.26, 0.42, 0.27, 0.6), lower = blot(0.31, -0.3, 0.3, 0.24, -0.7);
    if (r > 0.9) return M.set(o, 'violet:2.2');
    if (x < 0.05 && y > -0.42 && y < 0.36) return M.set(o, 'ink:3');
    if (Math.abs(x - (y - 0.3) * 0.5) < 0.035 && y > 0.32 && y < 0.72) return M.set(o, 'ink:4');
    if (blot(0.52, 0.34, 0.12, 0.12, 0) < 1 || blot(0.34, -0.36, 0.09, 0.09, 0) < 1) return M.set(o, 'orange:5.4');
    if (Math.min(upper, lower) < 1) return M.set(o, Math.min(upper, lower) > 0.78 ? 'violet:1.8' : 'violet:4.8');
    return M.set(o, 'white:6.4');
}, { edge: 0, kind: 'none', surface: 'none' });
function emblem(m) {
    const ring = (n) => circle(-5.5, 21, 3, n), outline = Object.assign(ring(18), { coarse: ring(10) });
    m.both((s) => { if (!m.damaged || s < 0) onto(m, '+y', 0, WIDE, 0, () => glazed(m, outline, { low: -6, high: 1, seal: S.brass, wide: 0.22, up: 0.1, deep: 0.02, near: SIGN, far: SIGN, broken: false, density: 9 })); });
}
function wounds(m) {
    const { p, n } = onArch(-5.2, 1, 0.72);
    breach(m, p, n, 3, { mat: SHELL, seed: 3, sink: 0.6, thick: 0.9, shards: 6 });
    if (isWreck(m)) { const q = onArch(-4, 1, 2.2); breach(m, q.p, q.n, 2.2, { mat: SHELL, seed: 6, sink: 0.5, shards: 5 }); }
}
// The heart of the yard in its cradle; one sees it only when the hoods are pushed apart.
function cargo(m) {
    m.detail(() => {
        m.box(-9, -8, DECK - 0.05, 4.6, 8, DECK + 0.6, DARK);
        m.push().move(-2.4, 0, 18.6).rotY(RIGHT);
        m.lathe(0, 0, [[1.6, -5.6], [3.6, -4.2], [4.6, -1.6], [4.6, 1.6], [3.6, 4.2], [1.6, 5.6]], S.brass, { n: 9, bands: [S.brass, PLUM, glow(m), PLUM, S.brass], smooth: true });
        m.pop();
        for (const x of [-6, 1.2]) m.extrude('x', [[-5.4, DECK + 0.5], [5.4, DECK + 0.5], [4.6, 17], [3, 15.4], [-3, 15.4], [-4.6, 17]], x - 0.5, x + 0.5, S.team);
    });
}

// ---------------------------------------------------------------- head
// Rings of the casting: [x, half width, height of the middle, half height]
const HEAD = [[12.8, 8.8, 17.6, 7.8], [14, 9.5, 17.5, 8.3], [20.6, 9.8, 17.3, 8.5], [25.4, 9.1, 16.8, 7.9], [28.8, 7.3, 15.9, 6.4], [31.2, 4.6, 15, 4.2]];
const girth = ([x, a, z, b], n) => Array.from({ length: n }, (_, i) => { const t = (TAU * i) / n, c = Math.cos(t), q = Math.sin(t); return [x, a * Math.sign(c) * Math.abs(c) ** 0.72, z + b * Math.sign(q) * Math.abs(q) ** 0.72]; });
const DOOR = eased([[14.6, 13.3], [19.8, 13.3], [19.8, 23.2], [14.6, 23.2]], [0.8, 0.8, 2, 2], 3), PEEP = Object.assign(circle(17.2, 20, 1.2, 12), { coarse: circle(17.2, 20, 1.2, 8) });
function head(m) {
    // Between the rings of the casting one more each from near, on a curve through its neighbours
    const finer = HEAD.flatMap((row, i) => (i && i < HEAD.length - 1 ? [row, ...(i < HEAD.length - 2 ? [row.map((v, k) => (9 * (v + HEAD[i + 1][k]) - HEAD[i - 1][k] - HEAD[i + 2][k]) / 16)] : [])] : [row]));
    sheets(m, () => lod(m, () => m.skin(HEAD.filter((_, i) => i !== 1).map((r) => girth(r, 8)), SHELL), () => m.skin(HEAD.map((r) => girth(r, 10)), SHELL, { crease: 45 }), () => m.skin(finer.map((r) => girth(r, 24)), SHELL, { crease: 50 })));
    m.both((s) => eye(m, s));
    roof(m);
    m.both((s) => door(m, s));
    lining(m, ROOM);
    mouth(m);
    m[m.damaged ? 'detail' : 'fine'](() => m.oneSided(() => inside(m)));
}
const EYE = [27.2, 6.9, 19], GAZE = norm([0.82, 0.53, 0.2]), LENS = 2.9;
// What one sees of a lens from afar: the lit ring behind the glass, a piece of the sky in it.
const IRIS = M.make((o, s, t, w, h) => { const x = s / w - 0.5, y = t / h - 0.5, r = Math.hypot(x, y) * 2; if (r > 0.6 && r < 0.78) return void (o.index = M.GLOW.plasma); M.set(o, Math.abs(x + y * 0.6 - 0.12) < 0.06 && y > 0 ? 'white:5' : r < 0.6 ? 'violet:1.4' : 'violet:2.6'); }, { edge: 0, surface: 'glass', kind: 'none' });
function eye(m, s) {
    const isBlind = isWreck(m) || (m.damaged && s < 0), ring = (n, r = LENS) => circle(0, 0, r, n);
    facing(m, EYE, GAZE, () => {
        opening(m, Object.assign(ring(16, LENS + 0.3), { coarse: ring(10, LENS + 0.3) }), { low: -6, high: 5, t: 0.5, mat: S.gloom });
        const collar = (n, rows, bands) => m.lathe(0, 0, rows, PLUM, { n, ...RING, bands });
        lod(m, () => m.lathe(0, 0, [[3.8, -4], [3.8, 0.5], [LENS, 0.9]], PLUM, { n: 8, bottom: null, top: isBlind ? S.gloom : IRIS }), () => collar(10, [[3.9, -4.4], [3.8, 0.4], [3.4, 0.95], [LENS, 0.95], [LENS, 0.1]], [PLUM, S.brass, S.brass, S.gloom]), () => collar(22, [[4, -4.4], [3.8, 0.2], [3.7, 0.7], [3.4, 0.98], [LENS, 0.98], [LENS, -1.6]], [PLUM, S.brass, S.brass, S.brass, S.gloom]));
        G.boltRing(m, 0, 0, 0.98, 3.16, 10, 0.17, S.bright);
        // Behind the glass a ring of light, then the room of the crew
        if (!isBlind) m.oneSided(() => m.detail(() => m.level(() => m.dome(0, 0, 0.5, LENS, 0.9, IRIS, { n: 12, rows: 1 }), () => {
            m.lathe(0, 0, [[LENS, -1.6], [LENS - 0.55, -1.5]], glow(m), { n: 22, ...RING });
            m.texels(4, () => m.dome(0, 0, 0.5, LENS, 1.1, PORTHOLE, { n: 20, rows: 2 }));
        })));
        shutter(m, s);
    });
}
const PORTHOLE = M.make((o, s, t, w, h) => { const u = M.mod(s / w + 0.06, 1), v = t / h; if ((u > 0.3 && u < 0.44 && v > 0.2 && v < 0.62) || (u > 0.47 && u < 0.5 && v > 0.25 && v < 0.5)) M.set(o, 'white:5.6', 0.95); else if (v < 0.14) M.set(o, 'violet:4.6'); else o.index = 0; }, { cut: true, edge: 0, surface: 'glass' });
// Half a ball of armour above the glass that turns down over it; at rest it hangs as low as the lid of somebody who is tired.
function shutter(m, s) {
    const R = 4.05, from = 1.36, to = 2.46, torn = m.damaged && s < 0, point = (r, f, a) => [-r * Math.cos(f), r * Math.sin(f) * Math.sin(a), -r * Math.sin(f) * Math.cos(a)];
    const at = (n) => Array.from({ length: n + 1 }, (_, i) => 0.36 + ((Math.PI - 0.72) * i) / n), ring = (a, n) => [...at(n).map((f) => point(R, f, a)), ...at(n).reverse().map((f) => point(R - 0.34, f, a))];
    m.part(s > 0 ? 'shutterR' : 'shutterL', { parent: 'body', pivot: [0, 0, 0], open: { axis: [1, 0, 0], angle: 1.1 } });
    if (torn) m.push().rotX(-0.35).rotZ(0.16);
    const draw = (steps, n) => m.loft(Array.from({ length: steps + 1 }, (_, i) => ring(from + ((to - from) * i) / steps, n)), S.team, { crease: 35 });
    lod(m, () => draw(1, 3), () => draw(2, 4), () => draw(5, 8));
    tiny(m, () => { for (const x of [-1, 1]) m.push().move(x * (R - 0.55), 0, 0).rotY(x * RIGHT).lathe(0, 0, [[0.62, -0.2], [0.55, 0.5], [0.3, 0.62]], S.brass, { n: 7, bottom: null }).pop(); });
    if (torn) m.pop();
    m.part('body');
}
// Oval door with a wheel that draws its bolts, a porthole in it.
function door(m, s) {
    const isAjar = m.damaged && s < 0;
    onto(m, '+y', 0, 9.7, 0, () => doorway(m, s > 0 ? 'doorR' : 'doorL', DOOR, { hinge: 19.7, low: -4, high: 1.5, angle: 1.35, ajar: isAjar ? 0.8 : 0, edge: PLUM, card: ROOM, gap: 0.16 }, () => {
        glazed(m, PEEP, { low: -4, high: 2, seal: S.brass, wide: 0.34, up: 0.12 });
        tiny(m, () => { m.push().move(17.2, 16.4, 0.5); m.torus(0, 0, 0, 0.95, 0.12, S.brass, { n: 11, k: 4 }); for (const a of [0, RIGHT]) m.push().rotZ(a + 0.5).box(-0.95, -0.08, -0.06, 0.95, 0.08, 0.06, S.brass).pop(); m.lathe(0, 0, [[0.2, -0.7], [0.24, 0.1], [0, 0.16]], S.brass, { n: 7, ...RING }); m.pop(); });
        tiny(m, () => { for (const z of [14.8, 21.4]) m.box(18.9, z - 0.36, -0.7, 20.5, z + 0.36, 0.2, PLUM); });
    }));
    G.handle(m, [13.7, 9.4, 15.4], [13.7, 9.4, 20.4], [0, 0.6, 0], S.brass, 0.13);
}
function roof(m) {
    const z = 26;
    m.box(14.2, -4.2, z - 0.9, 21.8, 4.2, z, S.team, { bevel: 0.24 });
    G.hatch(m, 16.9, 1.3, z, 2.2, { name: 'hatch0', mat: SHELL, rim: S.brass, inside: 'room', deep: 0.6, ajar: m.damaged ? 1.6 : 0 });
    G.beacon(m, 15.4, -2.9, z, 0.62, { light: 'plasma', glass: 'violet:4', seconds: 1.6 });
    // Periscope as on a boat, with a hood over its glass
    small(m, () => {
        m.round(0.9, (n) => m.lathe(20.4, -2, [[1.1, z - 0.05], [1, z + 0.4], [0.62, z + 0.5], [0.62, z + 3]], S.brass, { n: n + 2, bottom: null }));
        m.box(19.6, -2.7, z + 2.7, 21.2, -1.3, z + 4.1, S.brass, { bevel: 0.14 });
        m.poly([[21.27, -2.5, z + 2.95], [21.27, -1.5, z + 2.95], [21.27, -1.5, z + 3.85], [21.27, -2.5, z + 3.85]], [1, 0, 0], S.optic);
    });
    // Rods at whose lit ends the driver sees how wide he is
    m.both((s) => { if (m.damaged && s < 0) return; const way = [[24.8, 3.4, 24.3], [25.7, 4, 26.6], [27.6, 5, 28], [29.6, 5.8, 28.3]]; small(m, () => { m.level(() => m.pipe([way[0], way[2], way[3]], 0.18, S.brass, { n: 3 }), () => m.pipe(way, 0.14, S.brass, { n: 5, r1: 0.09 })); m.level(() => m.ball(...way[3], 0.5, glow(m), { n: 5, rows: 3 }), () => m.ball(...way[3], 0.44, glow(m), { n: 7, rows: 5 })); }); });
}
// Loudspeaker at the tip of the nose: it hums while the thing drives.
function mouth(m) {
    onto(m, '+x', 31.2, 0, 15, () => {
        lod(m, () => m.lathe(0, 0, [[4.7, -0.4], [4.4, 0.6]], S.brass, { n: 8, bottom: null, top: S.gloom }), () => m.lathe(0, 0, [[4.9, -0.8], [4.7, 0.5], [3.5, 0.6], [1.2, -0.9]], S.brass, { n: 12, bottom: null, top: S.brass, bands: [S.brass, S.brass, S.gloom] }), () => {
            m.lathe(0, 0, [[5, -1], [4.9, 0.1], [4.6, 0.55], [3.8, 0.6], [3.6, 0.3], [1.2, -1.1]], S.brass, { n: 24, bottom: null, top: S.gloom, bands: [S.brass, S.brass, S.brass, S.brass, S.gloom], smooth: true });
            m.lathe(0, 0, [[1.1, -1.1], [0.9, -0.4], [0, -0.2]], S.brass, { n: 12, ...RING });
        });
        small(m, () => { for (const v of [-2.4, -1.2, 0, 1.2, 2.4]) { const w = Math.sqrt(3.75 ** 2 - v * v); m.level(() => m.beam([-w, v, 0.36], [w, v, 0.36], 0.24, 0.2, S.brass), () => m.rod([-w, v, 0.4], [w, v, 0.4], 0.13, S.brass, { n: 6 })); } });
    });
}
// Two seats between the lenses, a bench of levers and dials before them, all in violet light.
function inside(m) {
    m.box(13.4, -8.6, 12.4, 28.4, 8.6, 12.9, S.gloom);
    m.both(() => { m.box(18.4, 2.4, 12.8, 22.4, 6.2, 15, S.leather, { bevel: 0.3 }); m.box(17.6, 2.4, 15.2, 18.6, 6.2, 20.4, S.leather, { bevel: 0.3 }); m.rod([24.2, 6.2, 12.9], [23.8, 6, 16.4], 0.12, S.bright, { n: 4 }); });
    m.box(25.4, -6.2, 12.9, 27.2, 6.2, 15.4, PLUM, { bevel: 0.2 });
    m.push().move(25.2, 0, 15.2); G.dashboard(m, 0, 0, 0, { w: 7.4, h: 1.7, mat: S.brass }); m.pop();
    m.box(17, -5.4, 24.4, 23, -5, 24.9, glow(m)); m.box(17, 5, 24.4, 23, 5.4, 24.9, glow(m));
}

// ---------------------------------------------------------------- jaws
// Two arms before the nose that grip the modules of the yard from both sides and carry them where they belong.
function jaws(m) {
    const z0 = 6.3, z1 = 8.5, plan = [[27.4, 5], [28.2, 4.6], [30, 5.5], [32, 5.5], [33.4, 4.2], [34.2, 1.4], [35.2, 1], [35.8, 2.2], [35.6, 5], [34, 7.5], [30.8, 8.3], [27.6, 7]];
    m.both((s) => {
        m.box(26.6, 4.2, z0 - 0.9, 28.3, 7.4, z1 + 0.9, DARK, { bevel: 0.2 });
        m.part(s > 0 ? 'jawR' : 'jawL', { parent: 'body', pivot: [28.2, 5.9, (z0 + z1) / 2], open: { axis: [0, 0, 1], angle: 0.55 } });
        if (m.damaged && s > 0) m.push().move(28.2, 5.9, z1).rotY(0.14).rotZ(0.3).move(-28.2, -5.9, -z1);
        lod(m, () => m.extrude('z', plan.filter((_, i) => i % 2 === 0), z0, z1, SHELL), () => m.extrude('z', plan, z0, z1, SHELL), () => m.extrude('z', plan, z0, z1, SHELL, { bevel: 0.16 }));
        small(m, () => {
            m.round(0.9, (n) => m.cyl(28.2, 5.9, z0 - 0.5, z1 + 0.5, 0.75, 0.75, S.bright, { n: n + 1 }));
            m.prism([[34, 1.6], [34.6, 0.2], [35.6, 0.9], [35.8, 2.1]], z0 - 0.15, z1 + 0.15, S.bright);
            m.fine(() => { for (const x of [30.4, 31.6]) m.box(x, 5, z0 + 0.3, x + 0.6, 5.7, z1 - 0.3, S.brass); });
            m.box(30.2, 7.3, z1 - 0.05, 33, 8, z1 + 0.14, S.team);
        });
        G.piston(m, [26, 3.2, z1 + 0.9], [31, 6.9, z1 + 0.75], 0.5, { share: 0.4 });
        if (m.damaged && s > 0) m.pop();
        m.part('body');
    });
}

// ---------------------------------------------------------------- arm on the left shoulder
const POST = [9.8, -14.6, 15.7], SHOULDER = [9.8, -14.6, 20.6], ELBOW = [-6.6, -15.3, 23.3], WRIST = [-20.6, -15.1, 19.8], CRADLE = 0.7, FOLD = -1.2;
function arm(m) {
    const box = (a, b, w, h, mat) => m.along(a, b, (l) => { const rings = [[0, 0.8], [l * 0.12, 1], [l * 0.7, 0.9], [l, 0.62]].map(([z, k]) => [[-w * k, -h * k, z], [w * k, -h * k, z], [w * k, h * k, z], [-w * k, h * k, z]]); lod(m, () => m.beam([0, 0, 0], [0, 0, l], w * 1.7, h * 1.7, mat), () => m.loft(rings, mat, { crease: 10 }), () => m.loft(rings.map((r) => r.flatMap(([x, y, z]) => { const [i, j] = [Math.sign(x), Math.sign(y)], c = 0.16, p = [x - i * c, y, z], q = [x, y - j * c, z]; return i * j > 0 ? [q, p] : [p, q]; })), mat, { crease: 10 })); });
    lod(m, () => m.cyl(9.8, -14.6, DECK, POST[2], 1.9, 1.8, DARK, { n: 6 }), () => m.lathe(9.8, -14.6, [[2.2, DECK], [2.2, 13], [1.7, 13.1], [1.7, POST[2]]], DARK, { n: 10, bottom: null }), () => m.lathe(9.8, -14.6, [[2.2, DECK], [2.2, 12.9], [1.75, 13.1], [1.7, 15.2], [2, 15.3], [2, POST[2]]], DARK, { n: 16, bottom: null }));
    G.boltRing(m, 9.8, -14.6, 12.9, 1.98, 8, 0.15);
    m.part('crane', { parent: 'body', pivot: POST, open: { axis: [0, 0, 1], angle: 1.2 } });
    m.round(2, (n) => m.lathe(9.8, -14.6, [[2, POST[2]], [2, 16.6], [1.5, 17]], PLUM, { n }));
    for (const y of [-15.9, -13.7]) m.detail(() => m.extrude('y', [[8.2, 16.4], [11.4, 16.4], [11.2, 19], [10.6, 21.4], [9, 21.4], [8.4, 19]], y, y + 0.4, PLUM));
    small(m, () => m.round(0.9, (n) => m.rod([9.8, -16.1, 20.6], [9.8, -13.1, 20.6], 0.5, S.brass, { n: n + 1 })));
    m.part('craneBoom', { parent: 'crane', pivot: SHOULDER, open: { axis: [0, 1, 0], angle: CRADLE } });
    box(SHOULDER, ELBOW, 1, 1.1, SHELL);
    G.piston(m, [8.4, -14.6, 17.6], [1.4, -14.95, 20.9], 0.62, { share: 0.36 });
    G.hose(m, [[8.6, -13.4, 21], [2, -13.7, 22.6], [-5.6, -14, 24.2], [-8.4, -14.2, 23.6]], 0.2, S.hose);
    small(m, () => { m.round(1.1, (n) => m.rod([-6.6, -16.6, 23.3], [-6.6, -13.9, 23.3], 0.95, S.team, { n: n + 2 })); m.round(0.5, (n) => m.rod([-6.6, -16.8, 23.3], [-6.6, -13.7, 23.3], 0.4, S.brass, { n: n + 1 })); });
    m.part('craneArm', { parent: 'craneBoom', pivot: ELBOW, open: { axis: [0, 1, 0], angle: FOLD } });
    box(ELBOW, WRIST, 0.75, 0.9, SHELL);
    G.piston(m, [-8, -15.2, 24.9], [-16.4, -15.1, 22.3], 0.46, { share: 0.45 });
    // Four fingers that hang from a pin, always plumb
    m.part('craneClaw', { parent: 'craneArm', pivot: WRIST, open: { axis: [0, 1, 0], angle: -CRADLE - FOLD } });
    const [x, y, z] = WRIST;
    small(m, () => m.rod([x, y - 1, z], [x, y + 1, z], 0.34, S.brass, { n: 6 }));
    lod(m, () => m.cyl(x, y, z - 5.4, z - 0.4, 0.8, 0.9, PLUM, { n: 5 }), () => m.lathe(x, y, [[0.5, z - 3], [1.1, z - 2.6], [1.1, z - 1.4], [0.5, z - 0.2]], PLUM, { n: 8 }), () => m.lathe(x, y, [[0.5, z - 3], [1.2, z - 2.7], [1.2, z - 2.1], [0.8, z - 2], [0.8, z - 1], [0.5, z - 0.2]], PLUM, { n: 14 }));
    const finger = [[0.7, 0.3], [1.5, -0.6], [1.6, -2], [0.3, -3.6], [0.1, -3.2], [1, -1.9], [0.9, -0.8]], coarse = [[0.7, 0.3], [1.6, -1.4], [0.2, -3.6], [0.8, -0.9]];
    m.detail(() => { for (let i = 0; i < 4; i++) { m.push().move(x, y, z - 2.6).rotZ(i * RIGHT + 0.6); m.level(() => m.extrude('y', coarse, -0.32, 0.32, S.brass), () => m.extrude('y', finger, -0.32, 0.32, S.brass)); m.pop(); } });
    m.part('body');
}

// ---------------------------------------------------------------- generator, aerials
function generator(m) {
    const [x0, x1, y1, z1] = [STERN, -24.6, 9.6, 22.4], plan = [[-y1, DECK], [y1, DECK], [y1, z1 - 1.4], [y1 - 1.4, z1], [1.4 - y1, z1], [-y1, z1 - 1.4]];
    lod(m, () => m.extrude('x', plan, x0, x1, PLUM), () => m.extrude('x', plan, x0, x1, PLUM), () => m.extrude('x', plan, x0, x1, PLUM, { bevel: 0.2 }));
    G.engineGrille(m, -31.6, -5.6, -27.4, 5.6, z1, { across: 'y', pitch: 0.84, bars: 2, deep: 1.6 });
    m.both((s) => {
        onto(m, '-x', x0, 4.5, 17.4, () => { m.oneSided(() => m.poly(circle(0, 0, 3.2, 12).map(([a, b]) => [a, b, 0.08]), [0, 0, 1], S.gloom)); });
        fan(m, x0, s);
        coil(m, s);
        onto(m, '+y', -29, y1, 0, () => {
            small(m, () => m.level(() => m.box(-2.4, 15.2, -0.05, 2.6, 20.4, 0.3, S.louvre), () => { m.box(-2.4, 15.2, -0.05, 2.6, 20.4, 0.14, PLUM, { bevel: 0.06 }); for (let i = 0; i < 4; i++) m.extrude('x', [[15.9 + i * 0.9, 0.1], [16.5 + i * 0.9, 0.1], [16, 0.42].map((v, k) => (k ? v : v + i * 0.9))], -1.9, 2.1, S.fitting); }));
        });
        feeler(m, -26.4, 6.6, z1, [-3, 2.2, 9.4], m.damaged && s < 0 ? 0.24 : 1);
    });
    feeler(m, -26, 0, z1, [-3.6, 0, 10.4], isWreck(m) ? 0.3 : 1);
    G.exhaust(m, [[-32.4, 8.4, 20.4], [-32.4, 9.8, 22.6], [-32.4, 9.8, 26.2]], 0.6, { shield: false });
    breach(m, [-28.4, -9.5, 18.4], [0, -1, 0.1], 1.9, { mat: PLUM, seed: 9 });
}
// Fan behind a guard of rods, in a ring that stands out of the wall
function fan(m, x, s) {
    const name = s > 0 ? 'fanR' : 'fanL';
    onto(m, '-x', x, 4.5, 17.4, () => {
        lod(m, () => m.lathe(0, 0, [[3.6, -0.1], [3.5, 1.1]], S.brass, { n: 8, bottom: null, top: S.gloom }), () => m.lathe(0, 0, [[3.7, -0.1], [3.6, 1.1], [3.2, 1.1], [3.2, 0]], S.brass, { n: 10, ...RING }), () => m.lathe(0, 0, [[4.1, -0.05], [4.05, 0.2], [3.7, 0.24], [3.62, 1.1], [3.2, 1.16], [3.2, 0]], S.brass, { n: 22, ...RING, bands: [S.brass, S.brass, S.brass, S.brass, S.gloom] }));
        G.boltRing(m, 0, 0, 0.18, 3.88, 7, 0.14);
        small(m, () => { m.level(() => m.beam([-3.3, 0, 1.05], [3.3, 0, 1.05], 0.3, 0.2, S.fitting), () => { for (const r of [1.1, 2.2]) m.lathe(0, 0, [[r + 0.08, 0.98], [r, 1.14], [r - 0.08, 0.98]], S.bright, { n: 16, ...RING }); for (const a of [0.4, 0.4 + TAU / 3, 0.4 - TAU / 3]) m.push().rotZ(a).box(0, -0.09, 0.86, 3.3, 0.09, 1.02, S.bright).pop(); }); });
        m.part(name, { parent: 'body', pivot: [0, 0, 0] });
        m.detail(() => { for (let i = 0; i < 6; i++) m.push().rotZ((i * TAU) / 6).poly([[0.4, -0.3, 0.55], [3.05, -0.8, 0.7], [3.05, 0.6, 0.3], [0.4, 0.3, 0.45]], [0, 0.4, 1], S.fitting).pop(); });
        small(m, () => m.round(0.7, (n) => m.lathe(0, 0, [[0.75, 0.2], [0.6, 0.78]], S.brass, { n: n + 2, bottom: null })));
    });
    m.part('body');
    m.anim(name, { kind: 'spin', part: name, axis: [-1, 0, 0], turnsPerSecond: 2 });
}
// Coil on the deck beside the generator, a cable to it
function coil(m, s) {
    const [x, y] = [-28.6, 12.7], top = 18.4;
    lod(m, () => m.cyl(x, y, DECK, top, 2, 2, WINDING, { n: 6 }), () => m.lathe(x, y, [[2.5, DECK], [2.5, 12.9], [2, 12.95], [2, 17.8], [2.5, 17.9], [2.5, top]], S.brass, { n: 8, bottom: null, bands: [S.brass, S.brass, WINDING, S.brass, S.brass] }), () => m.lathe(x, y, [[2.5, DECK], [2.5, 12.8], [2, 12.95], [2, 17.7], [2.5, 17.85], [2.5, 18.3], [2.4, top]], S.brass, { n: 18, bottom: null, bands: [S.brass, S.brass, WINDING, S.brass, S.brass, S.brass] }));
    small(m, () => m.level(() => m.lathe(x, y, [[0.8, top - 0.05], [0.4, top + 1.2]], GLAZE, { n: 6, bottom: null }), () => m.lathe(x, y, [[0.5, top - 0.05], [0.95, top + 0.24], [0.5, top + 0.5], [0.8, top + 0.8], [0.4, top + 1.1]], GLAZE, { n: 9, bottom: null, top: S.brass })));
    if (!m.damaged || s > 0) G.hose(m, [[x, y, top + 1.2], [x + 0.4, y - 1, top + 2.2], [x + 0.8, y - 3, top + 1.4], [x + 0.8, y - 3.8, top - 1]], 0.24, COPPER);
}
// Mast on an insulator that leans back, a lit ball in two rings at its tip; share = how much of it is left
function feeler(m, x, y, z, way, share) {
    const foot = [x, y, z], at = (t) => add(foot, scale(way, t)), l = Math.hypot(...way);
    small(m, () => {
        m.along(foot, at(0.22), (h) => m.level(() => m.lathe(0, 0, [[1, -0.2], [0.6, h]], GLAZE, { n: 7, bottom: null }), () => m.lathe(0, 0, [[0.6, -0.3], [1.1, 0.24], [0.5, 0.5], [0.95, 0.9], [0.45, 1.16], [0.8, 1.55], [0.4, h]], GLAZE, { n: 10, bottom: null })));
        m.round(0.6, (n) => m.rod(at(0.2), at(Math.max(0.3, share)), 0.3, S.brass, { n, r1: 0.3 - 0.14 * share }));
        if (share < 1) return;
        const tip = at(1 + 0.7 / l);
        m.level(() => m.ball(...tip, 0.85, glow(m), { n: 6, rows: 3 }), () => { m.ball(...tip, 0.7, glow(m), { n: 8, rows: 5 }); m.torus(...tip, 0.95, 0.12, S.brass, { n: 12, k: 3 }); });
    });
}

// ---------------------------------------------------------------- what stands on the deck
function deck(m) {
    // Reel with copper cable in its trestle
    const [x, y, z] = [9.4, 13.6, DECK + 2.95];
    m.push().move(x, y, z).rotX(-RIGHT);
    lod(m, () => m.cyl(0, 0, 0, 2.6, 2.4, 2.4, WINDING, { n: 7 }), () => m.lathe(0, 0, [[2.7, 0], [2.7, 0.3], [2.1, 0.32], [2.1, 2.3], [2.7, 2.32], [2.7, 2.6]], S.handle, { n: 9, bands: [S.handle, S.handle, WINDING, S.handle, S.handle] }), () => m.lathe(0, 0, [[2.7, 0], [2.7, 0.3], [2.1, 0.32], [2.1, 2.3], [2.7, 2.32], [2.7, 2.6]], S.handle, { n: 17, bands: [S.handle, S.handle, WINDING, S.handle, S.handle] }));
    small(m, () => m.round(0.6, (n) => m.lathe(0, 0, [[0.6, 2.55], [0.5, 2.95]], S.bright, { n: n + 1, bottom: null })));
    m.pop();
    small(m, () => { for (const d of [-1, 1]) m.beam([x + d * 2.4, y + 2.8, DECK], [x, y + 2.8, z + 0.2], 0.34, 0.24, S.fitting); });
    // A mulberry bush in a copper kettle: somebody aboard keeps silkworms
    if (m.damaged) return;
    const [a, b] = [3.2, 15.5];
    m.detail(() => m.level(() => m.lathe(a, b, [[0.9, DECK], [1.3, 13], [1.1, 14.3]], COPPER, { n: 8, bottom: null, top: S.gloom }), () => m.lathe(a, b, [[0.8, DECK], [1.25, 12.8], [1.35, 13.4], [1.05, 14.1], [1.2, 14.4], [1, 14.35], [0.95, 14]], COPPER, { n: 14, bottom: null, top: S.gloom, smooth: true })));
    small(m, () => m.rod([a, b, 14], [a + 0.1, b, 16.4], 0.16, S.handle, { n: 4 }));
    m.detail(() => m.level(() => m.ball(a, b, 16.8, 1.5, M.paint('leaf:4', { kind: 'none', surface: 'none' }), { n: 6, rows: 4, flat: 0.9 }), () => m.sheer(() => m.lump([a, b, 16.8], [1.6, 1.6, 1.4], () => {
        for (let i = 0; i < 26; i++) { const t = i * 2.4, h = ((i * 7) % 26) / 13 - 1, r = Math.sqrt(1 - h * h) * 1.25, p = [a + r * Math.cos(t), b + r * Math.sin(t), 16.8 + h * 1.15], u = [Math.cos(t + 1), Math.sin(t + 1), 0.3], v = [-Math.sin(t) * 0.5, Math.cos(t) * 0.5, 0.8]; m.poly([add(p, scale(v, -0.6)), add(p, scale(u, 0.36)), add(p, scale(v, 0.6)), add(p, scale(u, -0.36))], [Math.cos(t), Math.sin(t), h], i % 3 ? LEAF : LEAF_LIGHT); }
    }))));
}
const LEAF = M.paint('leaf:3.8', { kind: 'none', surface: 'none', edge: 0.4 }), LEAF_LIGHT = M.paint('leaf:5', { kind: 'none', surface: 'none', edge: 0.4 });

/** Mobile yard of the violet side on its way to where it will be put up. */
export function chrysalis(m) {
    hull(m);
    cargo(m);
    hoods(m);
    head(m);
    jaws(m);
    generator(m);
    deck(m);
    arm(m);
    m.point('smoke', -29.4, 0, 23).point('fire', -29, 5, 22.6).point('fire', -5, 7, 28).point('fire', 18, -3, 26.2).point('wound', -5, 14, 21).point('wound', 20, -10, 18);
}
// Without the left belt it rests on that side.
export const CHRYSALIS_LIES = {
    body: { at: [0, 0, -1.3], turn: [0.05, 0.01, 0] }, crane: { turn: [0, 0, 0.5] }, craneBoom: { turn: [0, -0.24, 0] }, craneArm: { turn: [0, -0.2, 0] }, craneClaw: { turn: [0, 0.44, 0] },
    hood1: { at: [-1.4, 0.6, -0.9], turn: [0.03, 0.05, 0.02] }, hood2: { at: [0.6, -0.8, -1.6], turn: [-0.05, -0.04, 0.03] }, jawL: { turn: [0, 0.2, -0.3] }, doorR: { at: [0.6, 5.8, -11.6], turn: [-1.5, 0, 0.2] }, doorL: { turn: [0, 0, 0.3] },
};
