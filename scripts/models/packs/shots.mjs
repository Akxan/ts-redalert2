// What is fired, dropped and blown off. Shots fly along +X around their middle, the bomb of the silo stands upright.
// Part `flame` = fire behind a rocket that is running (hide it while it lies on its ramp); point `trail` = where its smoke begins.
// Debris (D…, PIECE, TIRE, GASTANK) lies around z = 0, its middle.
import { G } from '../lib/gear.mjs';
import { A, BODY, H, M, NOSE, R, RING, S, TAU, circle, rocket, small } from '../lib/rockets.mjs';
import { hash } from '../lib/noise.mjs';

/** One pack for all of it, see build.mjs. */
export const together = true;

const RIGHT = Math.PI / 2, { abs, atan2, cos, hypot, sin } = Math, FIRE = M.light('fire'), FLAME = M.light('flame'), HOT = M.light('hot');
const shot = (build) => ({ kind: 'projectile', build: (m) => { m.part('body'); build(m); } });

// Fire in two shapes that take turns, bright inside: from x backwards, l long
function flame(m, x, r, l) {
    m.part('flame', { parent: 'body', pivot: [x, 0, 0] });
    for (const [i, k, w] of [[0, 1, 1], [1, 0.8, 1.12]]) {
        m.part(`flame${i}`, { parent: 'flame', pivot: [x, 0, 0] });
        A.turned(m, [[x - l * k, 0.05], [x - l * k * 0.6, r * 0.7 * w], [x - l * k * 0.22, r * w], [x, r * 0.72]], FIRE, { n: 7, open: true, bottom: null, bands: [FIRE, FLAME, HOT] });
    }
    m.now = 0;
    return m.anim('flicker', { kind: 'frames', parts: ['flame0', 'flame1'], seconds: 0.12 }).point('trail', x - l * 0.6, 0, 0).point('exhaust', x, 0, 0);
}
// Slender missile of the length 2 l: body, seeker, wings in the middle, fins at the tail
const missile = (l, r, { body = BODY.white, band = H, nose = NOSE, seeker = S.glassDark, wing = S.steelDark, burn = 1 } = {}) => shot((m) => {
    rocket(m, [[-l, r * 0.8], [-l * 0.92, r], [-l * 0.34, r], [-l * 0.18, r], [l * 0.56, r], [l * 0.84, r * 0.72], [l * 0.95, r * 0.36], [l, 0]], [S.gun, body, band, body, nose, nose, seeker], {
        n: 8, jet: r * 0.66, duct: [-l * 0.8, l * 0.4, r * 0.98], straps: [[-l * 0.86, r, S.gun, l * 0.08], [l * 0.55, r, S.gun, l * 0.06]],
        rings: [[-l * 0.98, -l * 0.7, r * 0.8, -l * 1.04, -l * 0.84, r * 2.7, wing, { t: r * 0.12 }], [l * 0.02, l * 0.3, r * 0.8, -l * 0.02, l * 0.12, r * 2.2, wing, { t: r * 0.12 }]],
    });
    flame(m, -l - r * 0.5, r * 0.8, r * 5 * burn);
});
const torpedo = (m) => {
    const l = 8.6, r = 1.7;
    rocket(m, [[-l * 0.86, r * 0.4], [-l * 0.56, r], [-l * 0.2, r], [-l * 0.02, r], [l * 0.6, r], [l * 0.84, r * 0.82], [l, r * 0.2], [l + 0.1, 0]], [S.gun, BODY.grey, H, BODY.grey, S.copper, S.copper, S.copper], {
        n: 10, straps: [[-l * 0.52, r, S.gun, 0.6], [l * 0.6, r, S.gun, 0.5]], hatch: [[l * 0.3, r, 0]], rings: [[-l * 0.9, -l * 0.6, r * 0.5, -l * 0.94, -l * 0.76, r * 1.5, S.steelDark, { turn: 0, t: 0.16 }]],
    });
    for (const [i, x] of [[0, -l * 0.92], [1, -l]]) {
        m.part(`screw${i}`, { parent: 'body', pivot: [x, 0, 0] });
        A.turned(m, [[x - 0.35, 0.3], [x + 0.35, 0.5]], S.brass, { n: 6 });
        for (let k = 0; k < 4; k++) { m.push().rotX((k * TAU) / 4 + i * 0.7); m.poly([[x + 0.3, -0.3, 0.3], [x - 0.3, 0.3, 0.3], [x - 0.24, 0.5, 1.5], [x + 0.24, -0.4, 1.5]], [1, 0.6, 0], S.brass); m.pop(); }
        m.now = 0;
        m.anim(`screw${i}`, { kind: 'spin', part: `screw${i}`, axis: [1, 0, 0], turnsPerSecond: i ? -4 : 4 });
    }
    m.point('trail', -l - 0.6, 0, 0);
};
// Fat bomb of the airship: grinning mouth, band of the player, tail in a ring, fuse in the nose
const GRIN = M.make((o, s, t, w, h, X, Y, Z) => {
    const mouth = Z + 0.3 + (X - 4) * 0.28, teeth = abs(M.mod(X, 0.9) - 0.45) * 1.6;
    if (hypot(X - 4.4, Z - 1.4) < 0.62) M.set(o, hypot(X - 4.5, Z - 1.4) < 0.3 ? 'ink:3' : 'white:6');
    else if (X < 6.6 && X > 2.4 && abs(mouth) < 0.85) M.set(o, abs(mouth) > 0.7 - teeth * 0.5 ? 'white:6' : 'brick:1.6');
    else M.set(o, 'red:4');
}, { edge: 0.3, kind: 'metal', place: true });
const bomb = (m) => {
    rocket(m, [[-6.4, 0.9], [-3.4, 2.7], [-0.4, 3.4], [1.2, 3.4], [2.2, 3.4], [5.4, 2.6], [7.4, 1.2], [8, 0.5], [8.1, 0]], [S.gun, S.steelDark, H, S.steelDark, GRIN, GRIN, S.brass, S.brass], {
        n: 12, straps: [[0, 3.4, S.gun, 0.6], [1.5, 3.4, S.yellow, 0.5]], rings: [[-9, -4.4, 0.8, -9.4, -6, 3.3, H, { t: 0.2 }], [-8.6, -5, 0.8, -8.8, -6, 3.2, S.steelDark, { t: 0.18, turn: 0 }]],
    });
    m.oneSided(() => A.turned(m, [[-9.4, 3.1], [-9.4, 3.4], [-6.8, 3.4], [-6.8, 3.1], [-9.4, 3.1]], S.steelDark, { n: 12, ...RING }));
    small(m, () => { m.rod([7.8, 0, 0], [9, 0, 0], 0.34, S.brass, { n: 6 }); for (const x of [-1.4, 2]) m.torus(x, 0, 3.7, 0.55, 0.16, S.steelLight, { n: 7, k: 3 }); G.studs(m, [-2.6, 0, 3], [-0.9, 0, 3.4], 3, [0, 0, 1], 0.26); });
    m.point('trail', -9, 0, 0);
};

// Missile of the silo, 86 high: three stages with trusses between them, checks for the cameras, sign of radiation, four engines
const SIGN = M.make((o, s, t, w, h, X, Y, Z) => {
    const u = Y, v = Z - 10, r = hypot(u, v), a = M.mod(atan2(v, u) / TAU + 0.25, 1 / 3) * 3;
    if (r < 5.4 && X > 0) M.set(o, r > 4.7 || r < 0.9 || (r > 1.6 && a < 0.5) ? 'ink:3' : 'gold:5.2');
    else BODY.white.shade(o, s, t, w, h, X, Y, Z, 5);
}, { edge: 0.4, kind: 'metal', place: true });
const CHECKS = M.make((o, s, t, w, h, X, Y, Z) => { const q = M.mod(atan2(Y, X) / TAU, 1) * 8; M.set(o, (Math.floor(q) + Math.floor((Z + 40) / 5.4)) & 1 ? 'ink:5' : 'white:5.4'); }, { edge: 0.4, kind: 'metal', place: true });
function warhead(m, up) {
    const now = m.push();
    if (!up) now.rotX(Math.PI);
    m.lathe(0, 0, [[6.8, -38], [8.4, -35], [8.6, -24], [8.6, -9]], S.gun, { n: 14, open: true, bottom: S.dark, bands: [S.gun, CHECKS, BODY.white] });
    m.lathe(0, 0, [[8.6, -9], [8.6, -4], [8.6, 18]], H, { n: 14, ...RING, bands: [H, SIGN] });
    m.lathe(0, 0, [[8.6, 18], [7, 21], [7, 27], [5, 34], [2.6, 40], [0, 43]], NOSE, { n: 14, ...RING, bands: [BODY.grey, H, NOSE, NOSE, S.steelLight] });
    for (let i = 0; i < 4; i++) { m.push().rotZ((i * TAU) / 4 + TAU / 8); m.loft([[[6.4, -0.6, -38], [7.6, -0.6, -18], [7.6, 0.6, -18], [6.4, 0.6, -38]], [[15.4, -0.3, -43], [15.4, -0.3, -33], [15.4, 0.3, -33], [15.4, 0.3, -43]]], H, { crease: 1 }); m.detail(() => m.box(14.8, -0.7, -43.4, 16, 0.7, -32.6, S.steelDark, { bevel: 0.2 })); m.pop(); }
    small(m, () => {
        for (const z of [-24, -9, 18]) m.lathe(0, 0, [[8.5, z - 0.8], [9.1, z - 0.6], [9.1, z + 0.6], [8.5, z + 0.8]], S.steelDark, { n: 14, ...RING });
        m.lathe(0, 0, [[8.55, -3.9], [8.8, -3.9], [8.8, -2.9], [8.55, -2.9]], S.yellow, { n: 14, ...RING });
        for (const a of [0.4, 0.4 + Math.PI]) { m.push().rotZ(a + RIGHT); m.box(8.3, -0.8, -34, 9.3, 0.8, 16, S.steelDark, { bevel: 0.3 }); for (const z of [-30, -18, 0, 12]) m.box(8.2, -1.2, z, 9.6, 1.2, z + 0.8, S.pipe); m.pop(); }
        for (const [z, a] of [[-15, 0.9], [-15, 4], [24, 0.2]]) { m.push().rotZ(a); const r = z > 20 ? 6.9 : 8.5; m.box(r - 0.3, -1.6, z - 2, r + 0.3, 1.6, z + 2, S.steelLight, { bevel: 0.2 }); m.box(r + 0.2, 0.6, z - 0.4, r + 0.6, 1.1, z + 0.4, S.black); m.pop(); }
        for (const a of [0.8, 2.4, 3.9, 5.5]) { m.push().move(cos(a) * 3.4, sin(a) * 3.4, -38); m.lathe(0, 0, [[1.9, -3.6], [2.45, -5], [2.6, -5], [2, -3.4], [1.2, -1], [1.4, 0.4]], S.burnt, { n: 8, ...RING }); m.poly(circle(0, 0, 1.95, 8).map(([x, y]) => [x, y, -3.6]), [0, 0, -1], up ? FLAME : S.dark); m.pop(); }
    });
    m.pop();
    if (!up) return;
    m.part('flame', { parent: 'body', pivot: [0, 0, -42] });
    for (const [i, k] of [[0, 1], [1, 0.82]]) { m.part(`flame${i}`, { parent: 'flame', pivot: [0, 0, -42] }); m.lathe(0, 0, [[0.1, -42 - 44 * k], [4.4, -42 - 26 * k], [6.8, -42 - 9 * k], [5.6, -42]], FIRE, { n: 7, ...RING, bands: [FIRE, FLAME, HOT] }); }
    m.now = 0;
    m.anim('flicker', { kind: 'frames', parts: ['flame0', 'flame1'], seconds: 0.12 }).point('trail', 0, 0, -66).point('exhaust', 0, 0, -43);
}

const shell = (m) => {
    rocket(m, [[-3.8, 1.1], [-3.4, 1.3], [-2, 1.3], [-1.3, 1.3], [0.6, 1.3], [2.8, 0.84], [4.2, 0.2], [4.4, 0]], [S.gun, S.steelDark, S.copper, S.steelDark, H, S.steelLight, S.steelLight], { n: 9 });
    m.part('flame', { parent: 'body', pivot: [-3.8, 0, 0] }); A.turned(m, [[-10.4, 0.05], [-6, 0.6], [-3.7, 0.9]], FLAME, { n: 6, open: true, bottom: null, bands: [FLAME, HOT] }); m.now = 0;
    m.point('trail', -4, 0, 0);
};
const canister = (m) => {
    rocket(m, [[-3.4, 1.9], [-3, 2.5], [-0.8, 2.5], [0.8, 2.5], [2.8, 2.5], [3.2, 2], [3.6, 0]], [S.gun, BODY.olive, S.yellow, BODY.olive, S.gun, S.gun], { n: 10, straps: [[-2.7, 2.5, S.gun, 0.4], [2.5, 2.5, S.gun, 0.4]] });
    small(m, () => { m.push().rotY(RIGHT); m.lathe(0, 0, [[0.7, 3.2], [0.7, 4.2], [0.4, 4.5]], S.steelLight, { n: 6 }); m.pop(); m.pipe([[4, 0, 0.4], [3.6, 0, 2.2], [1.6, 0, 3], [-1, 0, 3]], 0.18, S.pipe, { n: 4 }); m.torus(4, 1, 0.2, 0.5, 0.12, S.chrome, { n: 7, k: 3 }); });
    m.point('trail', -3.4, 0, 0).anim('tumble', { kind: 'spin', part: 'body', axis: [0, 1, 0], turnsPerSecond: 2.4 });
};
const discus = (m) => {
    m.lathe(0, 0, [[1, -1.4], [2.9, -0.7], [3.8, -0.2], [3.8, 0.3], [2.9, 0.8], [1.3, 1.4], [0, 1.5]], S.gun, { n: 14, open: true, bottom: M.light('hot'), bands: [S.steelDark, S.gun, H, S.gun, S.steelDark, S.red] });
    small(m, () => { for (let i = 0; i < 7; i++) m.push().rotZ((i * TAU) / 7).box(1.8, -0.18, 0.7, 3.4, 0.18, 1.1, S.steelLight).pop(); m.torus(0, 0, 1.3, 1.2, 0.2, S.brass, { n: 9, k: 3 }); });
    m.point('trail', 0, 0, 0).anim('turn', { kind: 'spin', part: 'body', axis: [0, 0, 1], turnsPerSecond: 3 });
};
// Ball of light: bright heart, arcs that turn around it in three planes
const pulse = (r, inner, outer, n = 5) => shot((m) => {
    m.ball(0, 0, 0, r * 0.56, inner, { n: 9, rows: 6 });
    [[0, 0], [1.1, 0.4], [-0.9, 1.3]].forEach(([ax, ay], i) => {
        m.part(`arc${i}`, { parent: 'body', pivot: [0, 0, 0] }); m.push().rotX(ax).rotY(ay);
        for (let k = 0; k < n; k++) { const a = (k * TAU) / n + i, at = (q, d, z) => [cos(a + q) * d, sin(a + q) * d, z]; m.poly([at(0, r * 0.5, -0.4), at(0.3, r * 0.5, 0.4), at(0.55, r * 0.92, 0.3), at(0.4, r * 0.95, -0.2)], [0, 0, 1], outer); m.poly([at(0.4, r * 0.95, -0.2), at(0.55, r * 0.9, 0.3), at(1.1, r * (k & 1 ? 1.3 : 1.05), 0)], [0, 0, 1], outer); }
        m.pop(); m.now = 0; m.anim(`arc${i}`, { kind: 'spin', part: `arc${i}`, axis: [[0, 0, 1], [0, 1, 0], [1, 0, 0]][i], turnsPerSecond: [1.4, -1, 1.8][i] });
    });
    m.point('trail', 0, 0, 0);
});

// ---------------------------------------------------------------- debris: torn from machines, lies where it falls
const RAW = M.make((o, s, t, w, h, X, Y, Z) => { M.set(o, 'gun:3', 0.86 + hash(Math.floor(X * 1.4), Math.floor(Y * 1.4), Math.floor(Z)) * 0.34); if (hash(Math.floor(X), Math.floor(Y * 0.8), 3) > 0.72) M.set(o, 'brick:2.6'); M.wear(o, 1); }, { edge: 0.2, kind: 'metal' }), SOOT = M.paint('soot:2');
const torn = (points, seed, by) => points.flatMap(([x, y], i) => { const [a, b] = points[(i + 1) % points.length], l = hypot(a - x, b - y); return [[x, y], ...[0.3, 0.62].map((q, k) => { const d = (hash(i, k, seed) - 0.62) * by; return [x + (a - x) * q + ((b - y) / l) * d, y + (b - y) * q - ((a - x) / l) * d]; })]; });
// Plate with torn edges, bent along x: k = how much its end rises
function sheet(m, points, seed, mat, { back = RAW, t = 0.8, by = 1.8, bend = 0.03 } = {}) {
    const edge = torn(points, seed, by), z = (x) => x * x * bend, mid = [0, 0];
    const top = edge.map(([x, y]) => [x, y, z(x) + t / 2]), low = edge.map(([x, y]) => [x, y, z(x) - t / 2]);
    for (let i = 0; i < edge.length; i++) { const j = (i + 1) % edge.length; m.poly([[...mid, t / 2], top[i], top[j]], [0, 0, 1], mat); m.poly([[...mid, -t / 2], low[j], low[i]], [0, 0, -1], back); m.poly([low[i], low[j], top[j], top[i]], [top[j][1] - top[i][1], top[i][0] - top[j][0], 0], RAW); }
    return m;
}
const debris = (draw) => ({ kind: 'projectile', build(m) { m.part('body'); draw(m); } }), CREAM = M.steel('cream:5', { px: 6, py: 5, seam: 0.66 }), SOVIET = M.steel('olive:3.8', { px: 6, py: 5, seam: 0.66 });
const rock = (r, seed) => debris((m) => { const STONE = M.make((o, s, t, w, h, X, Y, Z) => { const q = hash(Math.floor(X / 2.2), Math.floor(Y / 2.2), Math.floor(Z / 2.2) + seed); if (q > 0.86) o.index = M.GLOW.fire; else M.set(o, 'gun:2.8', 0.8 + q * 0.5); }, { edge: 0 }), ring = (z, k) => Array.from({ length: 9 }, (_, i) => { const a = (i * TAU) / 9, q = r * k * (0.76 + hash(i, Math.round(z * 9), seed) * 0.44); return [cos(a) * q, sin(a) * q, z * r + (hash(i, Math.round(z * 5), seed + 4) - 0.5) * r * 0.24]; }); m.loft([ring(-0.86, 0.36), ring(-0.44, 0.84), ring(0.1, 1), ring(0.6, 0.74), ring(0.92, 0.3)], STONE, { crease: 1 }); });
const pieces = {
    PIECE: debris((m) => { sheet(m, [[-6, -4], [5.4, -4.4], [6.4, 1.6], [2, 4.6], [-5.6, 3.6]], 1, H, { bend: 0.04 }); small(m, () => { m.box(-3, -4.4, -1.4, -1.6, 3.6, -0.4, S.steelDark); G.studs(m, [-5, -2.8, 1.2], [-1, -3, 0.6], 3); }); G.hose(m, [[1, 2, -0.6], [4, 4, -0.8], [7.4, 4.6, 0.6]], 0.4, S.copper); small(m, () => m.rod([7.2, 4.56, 0.5], [8.2, 4.7, 1], 0.56, S.brass, { n: 6 })); }),
    TIRE: debris((m) => { for (const a of [RIGHT, -RIGHT]) { m.push().rotX(a).lathe(0, 0, [[3.9, 0], [3.9, 1.3], [2.6, 1.6], [2.4, 1.2], [1.1, 0.6], [0.9, 1.1], [0, 1.2]], S.tyreFloor, { n: 11, ...RING, bands: [S.tyreFloor, S.tyreWall, S.pipe, CREAM, S.steelDark, S.rust] }); small(m, () => { for (let i = 0; i < 11; i++) { m.push().rotZ((i * TAU) / 11).box(3.6, -0.75, 0.12, 4.4, 0.75, 1.36, S.tyreLug).pop(); if (i & 1) m.push().rotZ((i * TAU) / 10).box(1.4, -0.2, 0.7, 1.8, 0.2, 1.2, S.pipe).pop(); } }); m.pop(); } }),
    GASTANK: debris((m) => { A.turned(m, [[-5.6, 1.5], [-5, 2.7], [-1.4, 2.8], [1.4, 2.8], [5, 2.7], [5.6, 1.6]], S.rust, { n: 11, bands: [S.gun, S.rust, H, S.rust, S.gun], top: SOOT }); small(m, () => { for (const x of [-3.4, 3.4]) A.turned(m, [[x - 0.4, 2.7], [x - 0.4, 3.1], [x + 0.4, 3.1], [x + 0.4, 2.7]], S.gun, { n: 11, ...RING }); m.lathe(0, 0, [[0.9, 2.6], [0.9, 3.3], [0, 3.5]], S.brass, { n: 7, open: true, bottom: null }); m.push().move(5.5, 0.4, 0.4).rotY(0.5).box(0, -1.4, -0.12, 2.4, 1, 0.12, RAW).pop(); }); }),
    MTRS: rock(6, 2), MTRB: rock(10, 5),
    DPLATE: debris((m) => { sheet(m, [[-7, -3.4], [4, -4.6], [7.4, 0], [3, 4.4], [-6, 4]], 3, CREAM, { t: 1.3, bend: 0.016 }); G.studs(m, [-6, -2.6, 1.1], [2.6, -3.4, 0.8], 4); G.weld(m, [-5, 3, 1.1], [2, 3.2, 0.8]); small(m, () => m.box(-1.4, -1.4, 0.6, 2, 1, 1.3, S.steelDark, { bevel: 0.3 })); }),
    DARMOUR: debris((m) => { sheet(m, [[-6, -4], [5, -3.4], [6.4, 2], [1, 4.4], [-5, 3.4]], 7, SOVIET, { t: 1.4, bend: 0.02 }); G.studs(m, [-5, -2.8, 1.2], [3.6, -2.4, 0.9], 4); small(m, () => m.box(-4, 0, 0.6, -0.4, 2.4, 1.4, H, { bevel: 0.2 })); }),
    DSKIRT: debris((m) => { m.push().rotX(0.14); sheet(m, [[-5, -2.4], [5, -2.4], [4.4, 2.4], [-4.6, 2]], 4, H, { back: S.steelDark, bend: 0.05, by: 1.2 }); m.pop(); small(m, () => { for (const x of [-3, 3]) m.box(x - 0.6, 1.6, 0, x + 0.6, 2.8, 1, S.steelDark); }); }),
    DWHEEL: debris((m) => { m.oneSided(() => m.lathe(0, 0, [[2.5, -1.2], [3, -0.8], [3, 0.8], [2.5, 1.2], [1.9, 1.2], [1.7, 0.5], [0.8, 0.6], [0.8, 1.5]], S.rubber, { n: 12, bottom: S.steelDark, bands: [S.rubber, S.rubber, S.rubber, S.steelLight, S.steel, S.steel, S.steelDark] })); small(m, () => { for (let i = 0; i < 6; i++) m.push().rotZ((i * TAU) / 6).box(1.1, -0.25, 0.5, 1.6, 0.25, 0.86, S.pipe).pop(); m.rod([0, 0, -1], [0.4, 0.6, -3], 0.6, RAW, { n: 6 }); }); }),
    DLINKS: debris((m) => { for (let i = 0; i < 5; i++) { m.push().move(-5.4 + i * 2.7, sin(i * 2) * 0.3, sin(i * 1.3) * 0.9).rotY((i - 2) * 0.2).rotZ(sin(i) * 0.1); m.box(-1.25, -2.6, -0.35, 1.25, 2.6, 0.35, S.gun, { bevel: 0.2 }); small(m, () => { m.box(-0.3, -2.3, 0.3, 0.3, 2.3, 0.8, S.steelLight); for (const y of [-1.7, 1.7]) m.rod([1.2, y - 0.6, 0], [1.2, y + 0.6, 0], 0.34, S.pipe, { n: 5 }); m.extrude('y', [[-0.5, -0.3], [0.5, -0.3], [0, -1.5]], -0.3, 0.3, S.steelDark); }); m.pop(); } }),
    DHATCH: debris((m) => { m.lathe(0, 0, [[2.3, -0.4], [2.5, 0.1], [1.9, 0.6], [0, 0.8]], S.steel, { n: 11, open: true, bottom: S.canvas }); small(m, () => { m.box(-3.3, -0.8, -0.3, -2, 0.8, 0.3, RAW); m.pipe([[0.8, -0.8, 0.5], [0.8, -0.8, 1.2], [0.8, 0.8, 1.2], [0.8, 0.8, 0.5]], 0.22, S.pipe, { n: 4 }); m.torus(0, 0, -0.4, 2, 0.24, S.rubber, { n: 11, k: 3 }); }); }),
    DBARREL: debris((m) => { m.oneSided(() => A.turned(m, [[-7, 1.4], [-2, 1.4], [1.6, 1.2], [4.8, 1.1], [7, 1.1], [7, 0.6], [5, 0.5]], S.gun, { n: 9, bottom: RAW, top: S.dark, bands: [S.gun, S.jacket, S.gun, S.gun, S.steelLight, S.dark] })); small(m, () => { A.turned(m, [[4.8, 1.1], [5, 1.8], [6.8, 1.8], [7, 1.1]], S.brake, { n: 9, ...RING }); A.turned(m, [[-1.4, 1.4], [-1.2, 1.9], [1, 1.9], [1.2, 1.3]], S.steelDark, { n: 9, ...RING }); }); m.detail(() => m.poly([[-7, -1.3, 0.6], [-9, -0.6, 1.7], [-7, 0.6, 1.3]], [-0.3, 0, 1], RAW)); }),
    DENGINE: debris((m) => { m.box(-4.4, -2.4, -2.4, 3.6, 2.4, 1, S.gun, { bevel: 0.6 }); m.both(() => { m.extrude('x', [[0.6, 0.9], [2.6, 0.4], [3.4, 2.2], [1.8, 3]], -3.8, 3, S.steelDark); small(m, () => { for (let i = 0; i < 4; i++) m.pipe([[-3.2 + i * 1.8, 2.4, 1.2], [-3.2 + i * 1.8, 3.8, 1], [-3.2 + i * 1.8, 4, -0.4]], 0.36, S.rust, { n: 5 }); m.rod([-4, 4, -0.6], [3, 4, -0.4], 0.5, S.rust, { n: 6 }); }); }); small(m, () => { m.lathe(0, 0, [[1.6, 0.9], [1.8, 2.6], [0, 2.9]], S.copper, { n: 8, open: true, bottom: null }); m.push().move(3.6, 0, -0.6).rotY(RIGHT); m.lathe(0, 0, [[1.6, 0], [1.6, 0.6], [0.5, 0.7]], S.steelLight, { n: 9 }); m.pop(); G.hose(m, [[-3, 1, 1.6], [-5, 2, 2.4], [-6.4, 1, 0.6]], 0.3); }); }),
    DBLADE: debris((m) => { for (const [a, b, z0, z1, c] of [[-10, 2, 0, 0, S.blade], [2, 8, 0, 1.4, S.blade], [8, 11, 1.4, 2.8, S.yellow]]) m.loft([[[a, -1.1, z0 - 0.2], [a, 1.1, z0 - 0.1], [a, 1.1, z0 + 0.1], [a, -1.1, z0 + 0.3]], [[b, -1.1, z1 - 0.2], [b, 1.1, z1 - 0.1], [b, 1.1, z1 + 0.1], [b, -1.1, z1 + 0.3]]], c, { crease: 1 }); small(m, () => { m.box(-13, -0.7, -0.5, -9.6, 0.7, 0.6, S.steel, { bevel: 0.2 }); m.rod([-12.4, -1, 0], [-12.4, 1, 0], 0.4, S.pipe, { n: 6 }); }); }),
    DWING: debris((m) => { sheet(m, [[-7, -4], [6, -3], [4.6, 3], [-3, 4.6], [-6.4, 2]], 9, BODY.white, { bend: 0.024, by: 2.2 }); small(m, () => { m.box(-2, -3, 0.35, 1.6, 2.8, 0.55, H); for (const y of [-1.8, 1]) m.beam([-6, y, -0.4], [6.6, y * 0.6, 0.2], 0.4, 1.2, S.steelDark); for (const x of [-4, 0, 3.6]) m.beam([x, -3, -0.4], [x + 0.4, 3, -0.4], 0.3, 1, S.steelLight); }); }),
    DPIPE: debris((m) => { m.pipe([[-5, 0, 0], [0, 0, 0.6], [4, 1.6, 2]], 1, S.gun, { n: 8 }); small(m, () => { m.rod([-5.05, 0, -0.01], [-4.9, 0, 0.01], 0.7, S.dark, { n: 8 }); m.rod([3.9, 1.56, 1.96], [4.05, 1.62, 2.02], 0.7, S.dark, { n: 8 }); m.rod([-3.6, 0, 0.17], [-1, 0, 0.48], 1.4, S.shield, { n: 8 }); m.rod([0.6, 0.2, 0.8], [1.2, 0.44, 1], 1.35, S.steelDark, { n: 8 }); }); }),
};
const GEM = (tone) => M.make((o, s, t, w, h) => { M.set(o, tone, 0.8 + (t / h) * 0.5); if (Math.min(s, w - s) < 0.4) M.mul(o, 1.3); }, { gloss: 1, kind: 'none' });

export const models = {
    DMISL: shot((m) => { R.dread(m); flame(m, -17.2, 1.8, 13); }),
    DREDMISS: shot((m) => { R.dread(m); flame(m, -17.2, 1.8, 13); }),
    CMISL: shot((m) => { rocket(m, [[-10, 1.4], [-9, 1.8], [-2, 1.9], [0.4, 1.9], [6, 1.9], [9, 1.2], [10.6, 0]], [S.gun, BODY.grey, H, BODY.grey, M.paint('violet:4', { kind: 'metal' }), S.glassDark], { n: 10, jet: 1.1, duct: [-7, 5, 1.85], rings: [[-9.6, -6.6, 1.5, -10.6, -8.6, 4.4, S.steelDark, {}]] }); m.both(() => A.wing(m, [-2.4, 1, 1.4, 0], [-4.4, -2.4, 7.6, 0], { t: 0.6, tt: 0.3, mat: H })); flame(m, -11, 1.2, 8); }),
    DRAGON: missile(8, 1.3), MEDUSA: missile(10, 1.5, { body: BODY.grey, nose: S.dome, band: H }), MISLCHEM: missile(8, 1.6, { body: M.steel('leaf:3.6', { px: 4, py: 4, rivets: false }), band: S.hazard, nose: S.yellow }),
    '120MM': shot(shell), CANISTER: shot(canister), DISCUS: shot(discus), ZBOMB: shot(bomb), SUBT: shot(torpedo),
    NKMSLUP: shot((m) => warhead(m, true)), NKMSLDN: shot((m) => warhead(m, false)),
    TORPEDO: pulse(4.4, HOT, FIRE, 4), PULSBALL: pulse(5.4, M.light('hot'), M.light('tesla')),
    CRYSTAL4: debris((m) => { for (const [x, y, l, a, b, c] of [[0, 0, 9, 0, 0.1, 'teal:5'], [2, 1.4, 6, 0.5, 0.5, 'glass:5'], [-1.8, 1, 5, -0.6, 0.3, 'teal:4'], [0.4, -2, 5.4, 0.2, -0.6, 'glass:4']]) { m.push().move(x, y, 0).rotX(a).rotY(b); m.lathe(0, 0, [[0.8, -1], [1.5, l * 0.66], [0, l]], GEM(c), { n: 6, open: true }); m.pop(); } }),
    ...pieces,
};
