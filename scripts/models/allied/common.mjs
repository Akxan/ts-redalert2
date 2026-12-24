// Surfaces and groups of shapes that the Allied structures share: cream armour on blue-grey steel, large windows,
// broad stripes in the colour of the player.
import { K, M, S, facing } from '../lib/kit.mjs';
import { TAU } from '../lib/math.mjs';
import { lattice, pylon, vault } from '../lib/parts.mjs';

export const plate = M.steel('cream:5.2', { px: 20, py: 13, seam: 0.62 });
// Walls: stripe of the owner near the foot, dark strip under the roof.
export const wall = M.bands(plate, [[2, 5.4, S.house], [-3, -1.6, S.steelDark]]);
export const tallWall = M.bands(plate, [[2, 6.4, S.house], [-7, -3.4, S.house], [-1.8, -0.6, S.steelDark]]);
export const curtain = M.glass('glass:3.6', { px: 7, py: 8, frame: 'steel:2.4', lit: 0.12 });
export const shell = M.steel('steel:5.4', { px: 14, py: 13, seam: 0.66 });
export const deckPlate = M.steel('steel:3.4', { px: 20, py: 20 });
const ceramic = M.paint('brick:3', { kind: 'none' });
export const ribbedLight = M.ribbed('steel:5.2', { pitch: 5, depth: 0.24 });

// Window panes: each mirrors the sky a little differently, behind every sixth one the light is on.
const panes = Array.from({ length: 6 }, (_, i) => M.make((o, s, t, w, h) => M.pane(o, 'glass:3.2', s, t, w, h, (i + 0.5) / 6, 0.1), { edge: 0 }));
// Wall with real openings, see K.facade.
export const facade = (m, side, at, a0, a1, z0, z1, mat, openings) => K.facade(m, side, at, a0, a1, z0, z1, mat, openings.map((o) => ({ fill: panes[Math.floor(M.H(o.a, o.z, at) * panes.length)], ...o })));
// n openings of one size, spread evenly from a0 to a1, for K.facade.
export const row = (a0, a1, n, w, z, h, more) => Array.from({ length: n }, (_, i) => ({ a: n > 1 ? a0 + ((a1 - a0 - w) * i) / (n - 1) : (a0 + a1 - w) / 2, z, w, h, ...more }));

// Block with four walls that have real openings, and a flat roof with a parapet.
export function block(m, x0, y0, z0, x1, y1, z1, mat, { roof = S.roof, parapet = true, cap, ...openings } = {}) {
    m.box(x0, y0, z0, x1, y1, z1, mat, { top: roof, skip: '+x -x +y -y' });
    facade(m, '+x', x1, y0, y1, z0, z1, mat, openings['+x'] ?? []);
    facade(m, '-x', x0, y0, y1, z0, z1, mat, openings['-x'] ?? []);
    facade(m, '+y', y1, x0, x1, z0, z1, mat, openings['+y'] ?? []);
    facade(m, '-y', y0, x0, x1, z0, z1, mat, openings['-y'] ?? []);
    return parapet ? K.parapet(m, x0, y0, x1, y1, z1, 2.6, 1.6, S.concreteLight, cap) : m;
}
// Glazed front in a frame that stands `out` before the wall; the panes lie behind the mullions.
export function glazing(m, side, x, y, z, w, h, cols, rows, { out = 2, frame = S.steelDark, bar = S.white, glass = curtain } = {}) {
    return facing(m, side, x, y, z, () => {
        m.box(-1.2, 0, -1.2, w + 1.2, out, h + 1.2, frame, { bevel: 0.5 });
        m.poly([[0, out + 0.06, 0], [w, out + 0.06, 0], [w, out + 0.06, h], [0, out + 0.06, h]], [0, 1, 0], glass);
        m.detail(() => {
            for (let i = 0; i <= cols; i++) m.box((w * i) / cols - 0.4, out, -0.4, (w * i) / cols + 0.4, out + 1, h + 0.4, bar);
            for (let j = 0; j <= rows; j++) m.box(-0.4, out, (h * j) / rows - 0.35, w + 0.4, out + 0.8, (h * j) / rows + 0.35, bar);
        });
    });
}
// Slanted armour plate that leans on a wall.
export function buttress(m, side, x, y, z0, z1, w, out, mat = S.white, tip = 0.3) {
    return facing(m, side, x, y, z0, () => {
        m.extrude('x', [[0, 0], [out, 0], [out, (z1 - z0) * 0.18], [out * tip, z1 - z0], [0, z1 - z0]], 0, w, mat, { bevel: 0.5 });
        m.detail(() => m.extrude('x', [[out * 0.99, 1], [out + 0.5, 1], [out + 0.5, (z1 - z0) * 0.16], [out * 0.99, (z1 - z0) * 0.18]], w * 0.2, w * 0.8, S.house));
    });
}
// Canopy over a door or a gate, held by two struts.
export function canopy(m, side, x, y, z, w, out, mat = S.house) {
    return facing(m, side, x, y, z, () => {
        m.extrude('x', [[0, 0], [out, -1.4], [out, -0.4], [0, 1.4]], -1, w + 1, mat);
        m.detail(() => { for (const a of [0, w]) m.beam([a, 0, -4.4], [a, out * 0.8, -1], 0.5, 0.5, S.pipeDark); });
    });
}
// Warning lamp that goes on and off: a part of its own on a socket that stays.
export function beacon(m, name, x, y, z, { r = 1.2, mat = S.red, seconds = 1.6, on = 0.5, offset = 0 } = {}) {
    const now = m.now;
    m.cyl(x, y, z, z + 0.8, r * 1.1, r, S.steelDark, { n: 6 });
    m.ball(x, y, z + 0.8 + r * 0.4, r * 0.72, S.black, { n: 5, rows: 3 });
    m.part(name, { parent: m.parts[now].name, pivot: [x, y, z] });
    m.ball(x, y, z + 0.8 + r * 0.5, r, mat, { n: 6, rows: 4 });
    m.now = now;
    m.anim(name, { kind: 'blink', part: name, seconds, on, offset });
    return m.point('beacon', x, y, z + 1 + r);
}
// Gangway of gratings between two points at one height, with a railing on both sides. Runs along x or y.
export function gangway(m, a, b, w = 5, rail = S.yellow) {
    const along = a[0] === b[0], [x0, y0, z] = [Math.min(a[0], b[0]) - (along ? w / 2 : 0), Math.min(a[1], b[1]) - (along ? 0 : w / 2), a[2]], x1 = Math.max(a[0], b[0]) + (along ? w / 2 : 0), y1 = Math.max(a[1], b[1]) + (along ? 0 : w / 2);
    m.box(x0, y0, z - 0.8, x1, y1, z, S.grille, { front: S.steelDark, side: S.steelDark, back: S.steelDark });
    for (const s of [0.25, w - 0.25]) K.rail(m, along ? [[x0 + s, y0], [x0 + s, y1]] : [[x0, y0 + s], [x1, y0 + s]], z, 4, rail);
    return m;
}
// Transformer with cooling fins and insulators; wires: [[x, y, z], ...] = where its cables end.
export function transformer(m, x, y, z, { w = 9, d = 8, h = 8, wires = [], front = '+y' } = {}) {
    m.box(x, y, z, x + w, y + d, z + 1.2, S.concreteDark);
    m.box(x + 0.8, y + 0.8, z + 1.2, x + w - 0.8, y + d - 0.8, z + h, S.steel, { bevel: 0.8, top: S.steelDark });
    return m.detail(() => {
        facing(m, front, front[1] === 'y' ? x + 1.6 : front[0] === '+' ? x + w - 0.8 : x + 0.8, front[1] === 'y' ? (front[0] === '+' ? y + d - 0.8 : y + 0.8) : y + 1.6, z + 1.8, () => { const l = (front[1] === 'y' ? w : d) - 3.2; for (let i = 0; i < 4; i++) m.box((l * i) / 3 - 0.35, 0, 0, (l * i) / 3 + 0.35, 1.6, h - 3.4, S.steelDark); });
        [0.28, 0.72].forEach((q, i) => {
            m.lathe(x + w * q, y + d / 2, [[0.5, z + h], [1.1, z + h + 0.6], [0.5, z + h + 1.2], [1.1, z + h + 1.8], [0.5, z + h + 2.4], [0.3, z + h + 3.4]], ceramic, { n: 6 });
            if (wires[i]) m.cable([x + w * q, y + d / 2, z + h + 3.2], wires[i], 2, 0.35, S.black, { sway: 0.4 });
        });
    });
}
// Flag of the owner on a pole; yaw = where the cloth hangs in still air.
export function banner(m, x, y, z, h, { w = 15, tall = 9, yaw = 0 } = {}) {
    m.cyl(x, y, z, z + 1.4, 1.5, 1.1, S.steelDark, { n: 8 });
    m.rod([x, y, z + 1.4], [x, y, z + h], 0.6, S.white, { n: 6, r1: 0.45 });
    m.ball(x, y, z + h + 0.6, 0.9, S.yellow, { n: 6, rows: 4 });
    m.push().move(x, y, 0).rotZ(yaw).flag(0.5, 0, z + h - 0.6, w, tall, M.house({ px: 99, py: 99, kind: 'none', shade: 220 })).pop();
    return m.point('flag', x, y, z + h);
}
// Tower crane on a lattice mast. Its upper part turns, the trolley runs along the jib with the hook on a rope.
export function towerCrane(m, name, x, y, z, yaw, { h = 56, len = 50, post = 6, drop = 30, out = 0.8, load } = {}) {
    const top = z + h, now = m.now, home = m.parts[now].name, card = M.truss('gold:4');
    m.box(x - post, y - post, z, x + post, y + post, z + 2.4, S.concreteDark, { bevel: 0.6 });
    pylon(m, x, y, z + 2.4, top, post * 1.25, post, S.yellow, { card, frames: 4 });
    K.ladder(m, '-y', x - 1.4, y - post * 0.62, z + 2.4, top - 6, { cage: false, off: 0.4 });
    m.part(name, { parent: home, pivot: [x, y, top] });
    m.push().move(x, y, top).rotZ(yaw);
    m.cyl(0, 0, 0, 1.8, post * 0.95, post * 0.95, S.steelDark, { n: 10 });
    m.box(-3.6, -3.4, 1.8, 3.6, 3.4, 4.6, S.yellow, { bevel: 0.5 });
    m.box(0.6, 3.4, 1, 7.4, 8.6, 7.8, S.yellow, { bevel: 0.8, side: S.pane, front: S.pane });
    lattice(m, [3.6, 0, 6.4], [len, 0, 6.4], 3.4, S.yellow, { card });
    lattice(m, [-18, 0, 6], [-3.6, 0, 6], 3, S.yellow, { card });
    m.box(-21, -3.2, 0.6, -14, 3.2, 6.2, S.concreteDark, { bevel: 0.8 });
    m.mast(0, 0, 4.6, 19, 4.6, 1.6, S.yellow, { r: 0.45, bays: 2 });
    m.detail(() => {
        for (const [a, b] of [[len * 0.9, 8], [len * 0.5, 8], [-16, 7.4]]) m.beam([0, 0, 18.6], [a, 0, b], 0.4, 0.4, S.pipeDark);
        m.box(-12, -2.4, 7.4, -7, 2.4, 11, S.steelDark, { bevel: 0.4 });
    });
    m.ball(0, 0, 19.8, 1, S.red, { n: 6, rows: 4 });
    m.part(`${name}Hook`, { parent: name, pivot: [len * out, 0, 4.6] });
    m.move(len * out, 0, 4.4);
    m.box(-2.4, -2.4, -0.8, 2.4, 2.4, 0.6, S.steelDark);
    for (const s of [-0.9, 0.9]) m.beam([s, 0, 0], [s * 0.6, 0, -drop], 0.3, 0.3, S.black);
    m.box(-1.6, -1, -drop - 2.6, 1.6, 1, -drop, S.hazard);
    m.detail(() => m.pipe([[0, 0, -drop - 2.4], [0, 0, -drop - 4], [1.1, 0, -drop - 4.8], [0, 0, -drop - 5.6], [-1, 0, -drop - 4.8]], 0.4, S.steelDark, { n: 4 }));
    load?.(m.move(0, 0, -drop - 5));
    m.pop();
    m.now = now;
    return m;
}
// Way along the jib that the trolley of towerCrane() runs, for anim({ kind: 'slide' }).
export const alongJib = (yaw, l) => [Math.cos(yaw) * l, Math.sin(yaw) * l, 0];
// Fork lift truck, front = +X of the frame.
export function forklift(m, x, y, z, yaw, load) {
    m.push().move(x, y, z).rotZ(yaw);
    for (const [a, r] of [[-3.4, 1.4], [3, 1.6]]) for (const s of [-1, 1]) m.push().move(a, s * 2.4, r).rotX(-Math.PI / 2).cyl(0, 0, -0.7, 0.7, r, r, S.rubber, { n: 8 }).pop();
    m.box(-5.4, -2.2, 1.4, 3.4, 2.2, 4.6, S.yellow, { bevel: 0.7 });
    m.box(-5.8, -2.4, 1.6, -4, 2.4, 5.4, S.steelDark, { bevel: 0.6 });
    for (const a of [-2.8, 1.6]) for (const s of [-1.9, 1.9]) m.beam([a, s, 4.6], [a + 0.4, s, 10], 0.5, 0.5, S.black);
    m.box(-3, -2.3, 10, 2.4, 2.3, 10.5, S.steelDark);
    for (const s of [-1.3, 1.3]) { m.beam([4.2, s, 0.6], [4.2, s, 11], 0.7, 0.7, S.steelDark); m.box(4.2, s - 0.4, 0.5, 9, s + 0.4, 0.9, S.steelLight); }
    load?.(m);
    return m.pop();
}
// Container with ribbed sides and doors at the end that faces +X of the frame.
export function container(m, x, y, z, l, mat = S.house, yaw = 0) {
    m.push().move(x, y, z).rotZ(yaw);
    const side = M.ribbed(mat === S.house ? 'team:4.2' : 'steel:4.6', { pitch: 3, depth: 0.3 });
    m.box(0, 0, 0, l, 7, 7.4, side, { top: mat, side: mat, bottom: S.steelDark });
    m.detail(() => {
        for (const a of [0, l - 0.8]) for (const b of [-0.15, 6.35]) m.box(a, b, -0.05, a + 0.8, b + 0.8, 7.6, S.steelDark);
        for (const b of [1.2, 2.8, 4.2, 5.8]) m.box(l, b - 0.15, 0.4, l + 0.35, b + 0.15, 7, S.pipe);
    });
    return m.pop();
}
// Pictures that take turns: fn(k) draws one of them. Gives the animation `name`; while it is off none is shown.
export function frames(m, name, count, seconds, fn) {
    const now = m.now, parts = Array.from({ length: count }, (_, k) => {
        m.part(`${name}${k}`, { parent: m.parts[now].name, casts: false });
        fn(k);
        m.now = now;
        return `${name}${k}`;
    });
    return m.anim(name, { kind: 'frames', parts, seconds });
}
// Air conditioner whose fan always turns.
export function cooler(m, x, y, z, w = 10, d = 8, h = 5.4, turnsPerSecond = 1.1) {
    const name = `cooler${m.parts.filter((p) => p.name.startsWith('cooler')).length}`;
    m.detail(() => K.aircon(m, x, y, z, w, d, h, { turn: name }));
    return m.anim(name, { kind: 'spin', part: name, axis: [0, 0, 1], turnsPerSecond });
}
// Railing around a round platform.
export function ringRail(m, x, y, z, r, { n = 14, h = 4, mat = S.white } = {}) {
    return m.detail(() => {
        for (const q of [h, h * 0.55]) m.torus(x, y, z + q, r, 0.3, mat, { n, k: 3 });
        around(m, x, y, z, Math.round(n / 2), 0, () => m.box(r - 0.25, -0.25, 0, r + 0.25, 0.25, h, mat));
    });
}
// Arched roof of a hall between a0..a1 across and b0..b1 along the axis, with ribs in the colour of the owner. Both ends
// are glazed and lie back behind the outer ribs.
export function archedRoof(m, axis, a0, a1, b0, b1, z, h, { ribs = 3, n = 10 } = {}) {
    const mid = (a0 + a1) / 2, half = (a1 - a0) / 2, bow = (d) => Array.from({ length: n + 1 }, (_, i) => { const q = (Math.PI * i) / n; return [mid - Math.cos(q) * (half + d), z + Math.sin(q) * (h + d)]; });
    const bar = (a, b, c, d, e, f) => (axis === 'y' ? m.box(a, b, c, d, e, f, S.white) : m.box(b, a, c, e, d, f, S.white));
    vault(m, axis, a0, a1, b0 + 1.2, b1 - 1.2, z, h, shell, { n, end: M.glass('glass:3', { px: 8, py: 7, frame: 'steel:2.4', lit: 0.12 }) });
    for (const b of [b0, b1 - 2.8]) m.extrude(axis, [...bow(1), ...bow(-1.6).reverse()], b, b + 2.8, S.house, { crease: 40 });
    for (let i = 1; i <= ribs; i++) { const b = b0 + ((b1 - b0) * i) / (ribs + 1); vault(m, axis, a0 - 0.9, a1 + 0.9, b - 1.4, b + 1.4, z, h + 1, S.house, { n }); }
    return m.detail(() => {
        for (const b of [b0 + 0.6, b1 - 1.2]) {
            for (const q of [-0.62, -0.31, 0, 0.31, 0.62]) bar(mid + q * half - 0.4, b, z, mid + q * half + 0.4, b + 0.6, z + h * Math.sqrt(1 - q * q) - 0.6);
            bar(mid - half * 0.88, b, z + h * 0.42, mid + half * 0.88, b + 0.6, z + h * 0.42 + 0.8);
        }
    });
}
export const turn = (x, y, r, a) => [x + r * Math.cos(a), y + r * Math.sin(a)];
export const loop = (pts) => [...pts, pts[0]];
// Runs fn(i, angle) n times around (x, y, z), each time with X pointing outwards.
export function around(m, x, y, z, n, from, fn) {
    for (let i = 0; i < n; i++) { const a = from + (TAU * i) / n; m.push().move(x, y, z).rotZ(a); fn(i, a); m.pop(); }
    return m;
}
export { K, M, S, TAU, facing };
