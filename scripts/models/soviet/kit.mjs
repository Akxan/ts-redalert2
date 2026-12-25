// What the structures of the Soviet side share: surfaces, brick halls with real windows, roofs, boilers, coils, signs.
import { circle } from '../lib/Model.mjs';
import { facing } from '../lib/kit.mjs';
import { TAU, clamp, lerp } from '../lib/math.mjs';
import { hash } from '../lib/noise.mjs';
import { K, M, S, arcs as bolts, crane, lattice, oct, onion, pylon, star, vault } from '../lib/parts.mjs';

export { K, M, S, TAU, circle, crane, facing, hash, lattice, oct, onion, pylon, star };

// ---------------------------------------------------------------- surfaces
export const brick = M.brick('brick:3.1', { mortar: 0.78 });
export const stone = M.concrete('stone:4.7', { px: 16, py: 10 });
export const stoneDark = M.concrete('stone:2.9', { px: 14, py: 9 });
export const stoneLight = M.concrete('cream:4.7', { px: 16, py: 12, kind: 'masonry' });
export const iron = M.steel('gun:4.4', { px: 13, py: 10 });
export const ironDark = M.steel('gun:2.9', { px: 12, py: 9 });
export const cream = M.steel('cream:5', { px: 14, py: 11, seam: 0.62 });
export const sheet = M.ribbed('steel:3', { pitch: 4 });
export const copper = M.paint('copper:4.6', { grain: 0.2 });
const winding = M.ribbed('copper:4.4', { pitch: 1.5, dir: 1, depth: 0.42, sheet: 400 });
const ceramic = M.paint('brick:2.4', { kind: 'none' });
export const brass = M.paint('gold:3.6');
export const teamCloth = M.cloth('team:4.4', { fold: 0.07 });
const chromeTones = [[0.3, 3.2], [0.42, 2.2], [0.5, 1.2], [0.62, 5.2], [0.8, 6.4], [1.01, 7]];
// Polished ball: dark ground below, the horizon as a line, bright sky above.
export const chrome = M.make((o, s, t, w, h) => M.set(o, `steel:${chromeTones.find(([to]) => t / h < to)[1]}`), { edge: 0 });
const inStar = (x, y, r) => {
    const k = TAU / 5, a = Math.abs(M.mod(Math.atan2(x, y) + k / 2, k) - k / 2), q = Math.hypot(x, y), px = q * Math.cos(a), py = q * Math.sin(a), ix = 0.42 * Math.cos(k / 2), iy = 0.42 * Math.sin(k / 2);
    return (px / r - 1) * iy - (py / r) * (ix - 1) < 0;
};
// A base surface with a star in its middle; up = where the middle lies, r = share of the shorter side.
export const starOn = (base, colour = 'gold:5', { r = 0.36, up = 0.5 } = {}) => M.make((o, s, t, w, h, X, Y, Z, seed) => { base.shade(o, s, t, w, h, X, Y, Z, seed); if (inStar(s - w / 2, t - h * up, Math.min(w, h) * r)) M.set(o, colour); }, { kind: base.kind });
// Black and yellow trefoil on a round plate.
export const trefoil = M.make((o, s, t, w, h) => {
    const x = s - w / 2, y = t - h / 2, r = Math.hypot(x, y) / (Math.min(w, h) / 2), leaf = Math.cos(3 * (Math.atan2(y, x) - TAU / 4)) > 0;
    M.set(o, r > 0.92 || r < 0.2 || (r > 0.32 && r < 0.8 && leaf) ? 'ink:4' : 'gold:5');
}, { kind: 'metal' });
// Swirl of two tones of the player's colour, for domes and caps.
export const teamSwirl = (n = 8, twist = 0.05) => M.swirl(M.paint('team:4.6'), M.paint('team:3.1'), n, twist);
const pane = (q, lit = 0) => M.make((o, s, t, w, h) => M.pane(o, 'glass:2.7', s, t, w, h, q, lit), { edge: 0 });
const PANES = { sound: pane(0.2), weak: pane(0.7), lamp: pane(0, 1), dying: pane(0.5, 1) };
const glazed = new Map();
// The same pane with painted glazing bars.
const glazing = (key, columns, rows) => { const id = `${key}${columns}${rows}`; if (!glazed.has(id)) glazed.set(id, M.make((o, s, t, w, h, ...rest) => { const u = M.mod(s, w / columns), v = M.mod(t, h / rows); if ((u < 0.5 && s > 0.5) || (v < 0.5 && t > 0.5)) M.set(o, 'cream:4.6'); else PANES[key].shade(o, s, t, w, h, ...rest); }, { edge: 0 })); return glazed.get(id); };
const paneFor = (i, j, lit, columns, rows) => { const q = hash(i * 7 + 3, j * 5 + 1, 9); return glazing(q < lit * 0.6 ? 'lamp' : q < lit ? 'dying' : hash(i, j, 4) < 0.4 ? 'sound' : 'weak', columns, rows); };
export const shed = M.glass('glass:2.8', { px: 7, py: 7, frame: 'steel:2.2' });

// ---------------------------------------------------------------- walls
const WALL = (side, [x0, y0, x1, y1]) => ({ '+x': [x1, y0, y1], '-x': [x0, y0, y1], '+y': [y1, x0, x1], '-y': [y0, x0, x1] })[side];
const SIDES = ['+x', '-x', '+y', '-y'];
// Frame of the wall `side` of a house: x = distance along the wall from its start, y out of it, z up.
const onWall = (m, side, box, z, fn) => { const [at, a0] = WALL(side, box); return facing(m, side, ...(side[1] === 'x' ? [at, a0] : [a0, at]), z, fn); };
// Strip that sticks out of all four walls of a house.
export function girdle(m, [x0, y0, x1, y1], z, h, out, mat) {
    m.box(x0 - out, y1, z, x1 + out, y1 + out, z + h, mat).box(x0 - out, y0 - out, z, x1 + out, y0, z + h, mat);
    return m.box(x1, y0, z, x1 + out, y1, z + h, mat).box(x0 - out, y0, z, x0, y1, z + h, mat);
}
// Brick house in a frame of concrete: foot, piers between the bays, crown, a real window in every bay.
// blind = { '+x': true | [bays without a window] }, extra = { '+x': [more openings, as in K.facade] }
export function hall(m, box, z0, z1, { bay = 15, win = { w: 7.5, h: 10, z: 7 }, rows = 1, floor = 14, blind = {}, extra = {}, mat = brick, frame = S.cream, pier = stone, wide = 3, deep = 1.2, foot = 3, crown = 3.4, lit = 0.3, top = S.roofDark, sides = SIDES } = {}) {
    const [x0, y0, x1, y1] = box, wall = M.bands(mat, [[0, foot, stoneDark], [-crown, 0, pier]]), column = M.bands(pier, [[-1.6, 0, stoneLight]]);
    m.box(x0, y0, z0, x1, y1, z1, wall, { top, skip: sides.join(' ') });
    sides.forEach((side, k) => {
        const [at, a0, a1] = WALL(side, box), n = Math.max(1, Math.round((a1 - a0) / bay)), p = (a1 - a0) / n, open = [...(extra[side] ?? [])];
        for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
            if (blind[side] === true || blind[side]?.includes(i + r * 100) || (r === 0 && blind[side]?.includes(i))) continue;
            open.push({ a: a0 + (i + 0.5) * p - win.w / 2, z: z0 + win.z + r * floor, w: win.w, h: win.h, frame, sill: false, fill: paneFor(i + r * 3, k, lit, win.w > 5 ? 2 : 1, win.h > 9 ? 3 : 2), bars: [1, 1] });
        }
        K.facade(m, side, at, a0, a1, z0, z1, wall, open);
        const panes = open.filter((o) => o.sill !== true);
        m.detail(() => onWall(m, side, box, 0, () => {
            const mirrored = m.at3([1, 0, 0])[side[1] === 'x' ? 1 : 0] < m.at3([0, 0, 0])[side[1] === 'x' ? 1 : 0];
            for (const { a, z, w } of panes) { const q = mirrored ? a1 - a - w : a - a0; m.box(q - 0.6, 0, z - 0.9, q + w + 0.6, 0.8, z, frame); }
            if (wide) for (let i = 0; i <= n; i++) m.box(i * p - wide / 2, 0, z0, i * p + wide / 2, deep, z1 - crown, column);
        }));
    });
    return m;
}
// Battlements along a wall top from a to b.
export function teeth(m, a, b, z, { mat = stone, gap = 7, w = 3.6, d = 2.6, h = 3.2 } = {}) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / gap), along = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]), [u, v] = along ? [w / 2, d / 2] : [d / 2, w / 2];
    for (let i = 0; i <= n; i++) { const x = a[0] + ((b[0] - a[0]) * i) / n, y = a[1] + ((b[1] - a[1]) * i) / n; m.box(x - u, y - v, z, x + u, y + v, z + h, mat); }
    return m;
}
// Lamp under a hood on a wall; `later` keeps its place for finish().
export function wallLamp(m, side, x, y, z) {
    facing(m, side, x, y, z, () => {
        m.detail(() => m.beam([0, 0, 0], [0, 2.4, 1], 0.5, 0.5, S.pipeDark));
        m.box(-1, 1.4, 0.7, 1, 3.4, 1.3, S.steelDark, { bevel: 0.3 });
        m.box(-0.7, 1.7, 0.2, 0.7, 3.1, 0.7, S.warm);
        later(m, 'lamp', 0, 2.4, 0);
    });
    return m;
}
// Points of one name must lie on one part. later() collects them while the shapes are drawn, finish() writes them all.
export function later(m, name, x, y, z) { (m.spots ??= []).push([name, m.at3([x, y, z])]); return m; }
export function finish(m, { fire = [], holes = [] } = {}) {
    for (const [name, p] of m.spots ?? []) m.point(name, ...p);
    for (const p of fire) m.point('fire', ...p);
    for (const h of holes) m.hole(...h);
    return m;
}
// Lamp post and spotlight of the kit, whose points wait for finish() like all others.
const deferred = (m, fn) => { m.point = (name, ...p) => later(m, name, ...p); fn(); delete m.point; return m; };
export const lampPost = (m, x, y, z, ...rest) => {
    const lean = m.damaged ? (hash(x, y, 7) - 0.5) * 0.7 : 0;
    m.push().move(x, y, z).rotX(lean).rotY(lean * 0.6);
    deferred(m, () => m.detail(() => K.lamp(m, 0, 0, 0, ...rest)));
    return m.pop();
};
export const spotlight = (m, ...args) => deferred(m, () => K.spotlight(m, ...args));
// Clutter of the kit that a weak device leaves out.
const small = (name) => (m, ...args) => m.detail(() => K[name](m, ...args));
export const drums = small('drums'), vent = small('vent'), aircon = small('aircon'), tank = small('tank'), dish = small('dish');
const starOutline = (r, k = 0.42) => Array.from({ length: 10 }, (_, i) => { const a = TAU / 4 + (i * Math.PI) / 5, q = i & 1 ? r * k : r; return [q * Math.cos(a), q * Math.sin(a)]; });
// Star lying in the plane y = d of a wall frame, its rim reaching back to y0. Five kites and ten strips.
function raisedStar(m, r, y0, d, mat) {
    const p = starOutline(r);
    for (let i = 0; i < 10; i += 2) m.poly([[0, d, 0], ...[(i + 9) % 10, i, i + 1].map((k) => [p[k][0], d, p[k][1]])], [0, 1, 0], mat);
    for (let i = 0; i < 10; i++) { const [a, b] = p[i], [e, f] = p[(i + 1) % 10]; m.poly([[a, y0, b], [e, y0, f], [e, d, f], [a, d, b]], [f - b, 0, a - e], mat); }
    return m;
}
// Star on a wall, raised by d.
export const wallStar = (m, side, x, y, z, r, mat = S.houseLight, d = 0.8) => facing(m, side, x, y, z, () => raisedStar(m, r, 0, d, mat));
// Round plate with a star on a wall.
export const medal = (m, side, x, y, z, r, plate = stoneDark, mat = S.houseLight) => facing(m, side, x, y, z, () => { m.push().rotX(-TAU / 4).cyl(0, 0, 0, 0.8, r, r * 0.94, plate, { n: 14 }).pop(); raisedStar(m, r * 0.8, 0.8, 1.5, mat); });
// Banner hanging from a rod in front of a wall; its lower end moves in the wind.
export function banner(m, side, x, y, z, w, h, { emblem = 'gold:5' } = {}) {
    return facing(m, side, x, y, z, () => {
        const cloth = emblem ? starOn(teamCloth, emblem, { r: 0.38, up: 0.62 }) : teamCloth, foot = m.at3([0, 0, 0])[2], before = m.wind;
        m.detail(() => { m.beam([-w / 2 - 0.9, 1.3, 0], [w / 2 + 0.9, 1.3, 0], 0.6, 0.6, brass); for (const s of [-1, 1]) m.box(s * w * 0.4 - 0.3, 0, -0.3, s * w * 0.4 + 0.3, 1.3, 0.3, S.pipeDark); });
        m.sway((a, b, c) => clamp((foot - c) / h) ** 2 * 0.3);
        const col = (z1) => [-0.5, -0.25, 0, 0.25, 0.5].map((q, i) => [q * w, 1.3 + (i & 1 ? 0.35 : 0), z1]);
        m.skin([col(-h), col(0)], cloth, { closed: false, crease: 60, flip: true });
        m.wind = before;
    });
}
// Flagstaff with a flag in the colour of the player and a star on top.
export function flagstaff(m, x, y, z, h, w = 14, high = 8, yaw = TAU / 8) {
    m.rod([x, y, z], [x, y, z + h], 0.65, S.steelLight, { n: 6 });
    m.cyl(x, y, z, z + 1.4, 1.6, 1.2, stoneDark, { n: 6 });
    star(m, x, y, z + h + 1.6, 1.9, brass, yaw);
    m.push().move(x, y, z + h - 0.6).rotZ(yaw).flag(0.4, 0, 0, w, high, starOn(teamCloth, 'gold:5', { r: 0.34 }), { steps: 7 }).pop();
    return m;
}
// Horn loudspeakers around a mast, one per direction.
export function speakers(m, x, y, z, dirs = [0.4, 2.6, 4.6], r = 2) {
    return m.detail(() => { for (const a of dirs) { const c = Math.cos(a), s = Math.sin(a), at = (q, up = 0) => [x + c * q, y + s * q, z + up]; m.rod(at(0.6), at(2.2, 0.3), 0.6, S.steelDark, { n: 5 }); m.rod(at(2.2, 0.3), at(5, 0.7), 0.6, S.steelLight, { r1: r, n: 8, open: true, bottom: null }); m.along(at(3.6, 0.5), at(4.6, 0.7), () => m.poly(circle(0, 0, r * 0.66, 8).map(([p, q]) => [p, q, 0]), [0, 0, 1], S.dark)); } });
}

// ---------------------------------------------------------------- roofs
// Saw-tooth roof with glazing that looks towards the end of the axis. team = teeth in the colour of the player
export function saw(m, axis, a0, a1, b0, b1, z, h, n, { mat = sheet, team = [], end = brick, ribs = 9, glazing = shed } = {}) {
    const p = (a1 - a0) / n, P = (a, b, c) => (axis === 'y' ? [a, b, c] : [b, a, c]);
    for (let i = 0; i < n; i++) {
        const a = a0 + i * p, cover = team.includes(i) ? S.house : mat;
        m.extrude(axis, [[a, z], [a + p, z], [a + p, z + h], [a + p - 2.2, z + h]], b0, b1, cover, { sides: [cover, glazing, S.steelDark, cover], end });
        m.detail(() => {
            const count = Math.max(2, Math.round((b1 - b0) / ribs)), step = (b1 - b0) / count;
            for (let k = 0; k <= count; k++) { const b = clamp(b0 + k * step, b0 + 0.3, b1 - 0.3); m.beam(P(a + 0.6, b, z + 0.5), P(a + p - 2.2, b, z + h + 0.3), 0.7, 0.7, cover); }
            m.box(...P(a + p, b0, z + h * 0.5), ...P(a + p + 0.6, b1, z + h * 0.5 + 0.5), S.steelDark);
            m.box(...P(a + p - 2.6, b0 - 0.5, z + h - 0.2), ...P(a + p + 0.8, b1 + 0.5, z + h + 0.7), S.steelDark);
        });
    }
    return m;
}
// Arched roof with raised hoops; team = hoops in the colour of the player (wide ones), end = glass or brick of the two ends.
export function arched(m, axis, a0, a1, b0, b1, z, h, { mat = sheet, end = shed, hoops = 6, team = [], n = 10, wide = 3 } = {}) {
    vault(m, axis, a0, a1, b0, b1, z, h, mat, { n, end });
    const ring = (at, w, up, cover) => vault(m, axis, a0 - up, a1 + up, at - w / 2, at + w / 2, z, h + up, cover, { n, end: cover });
    m.detail(() => { for (let i = 0; i <= hoops; i++) ring(lerp([b0 + 0.6], [b1 - 0.6], i / hoops)[0], 0.8, 0.45, S.steelDark); });
    for (const at of team) ring(at, wide, 0.9, S.house);
    return m;
}
// Raised lantern along a ridge with louvres on its sides.
export function lantern(m, x0, y0, x1, y1, z, h, { roof = S.house, wall = S.louvreDark } = {}) {
    m.box(x0, y0, z, x1, y1, z + h, wall, { top: S.steelDark });
    return m.gable(x0, y0, x1, y1, z + h, Math.min(x1 - x0, y1 - y0) * 0.32, x1 - x0 > y1 - y0 ? 'x' : 'y', roof, S.steelDark, 1, 0.8);
}

// ---------------------------------------------------------------- machines
const rungs = M.make((o, s, t, w) => { if (s < 0.7 || s > w - 0.7 || M.mod(t, 3) < 1) M.set(o, 'steel:4.6', s < 0.7 ? 1.1 : 0.9); else o.index = 0; }, { cut: true, edge: 0, kind: 'metal' });
// Ladder on a wall for any height: the rungs are painted, stiles and cage are real. 50 and 20 per hoop
export function climb(m, side, x, y, z0, z1, { cage = z1 - z0 > 24, w = 3.4 } = {}) {
    return m.detail(() => facing(m, side, x, y, 0, () => {
        const top = z1 + 2.6;
        m.poly([[0, 1.1, z0], [w, 1.1, z0], [w, 1.1, top], [0, 1.1, top]], [0, 1, 0], rungs, [[0, 0], [w, 0], [w, top - z0], [0, top - z0]], [w, top - z0]);
        for (const s of [0, w]) m.box(s - 0.4, 0.8, z0, s + 0.4, 1.4, top, S.pipe);
        if (!cage) return;
        const n = Math.max(2, Math.round((z1 - z0 - 10) / 7)), bow = [[-0.6, 1], [-0.8, 3.2], [w / 2, 4.6], [w + 0.8, 3.2], [w + 0.6, 1]];
        for (let i = 0; i <= n; i++) { const z = z0 + 10 + ((top - z0 - 11) * i) / n; for (let k = 1; k < bow.length; k++) m.poly([[...bow[k - 1], z], [...bow[k], z], [...bow[k], z + 1], [...bow[k - 1], z + 1]], undefined, S.pipe); }
        for (const [a, b] of bow.slice(1, 4)) m.box(a - 0.3, b - 0.3, z0 + 10, a + 0.3, b + 0.3, top, S.pipe);
    }));
}
// Chimney with a point for its smoke. `stump` = share of the height that is left of it in the damaged state.
export function chimney(m, x, y, z0, z1, r, { ladder, cage, stump = 1, smoke = true, ...opt } = {}) {
    if (m.damaged && stump < 1) {
        const top = z0 + (z1 - z0) * stump, jag = Array.from({ length: 9 }, (_, i) => { const a = (TAU * i) / 9; return [x + r * 0.9 * Math.cos(a), y + r * 0.9 * Math.sin(a), top + hash(i, 5, x) * 7 - 1]; });
        const ring = (k, up) => jag.map(([a, b]) => [x + (a - x) * k, y + (b - y) * k, up]);
        m.skin([ring(1.1, z0), ring(1, top - 2), jag], opt.mat);
        m.skin([jag, ring(0.7, top - 12)], M.paint('soot:2', { kind: 'none' }));
        m.poly(circle(x, y, r * 0.7, 9).map(([a, b]) => [a, b, top - 10]), [0, 0, 1], S.dark);
        if (smoke) later(m, 'chimney', x, y, top);
        m.detail(() => { for (let i = 0; i < 7; i++) { const a = hash(i, 1, y) * TAU, q = r + 2 + hash(i, 2, y) * 5, s = 1 + hash(i, 3, y); m.push().move(x + q * Math.cos(a), y + q * Math.sin(a), z0 + s * 0.6).rotZ(a * 3).rotX(a).box(-s * 1.4, -s, -s * 0.7, s * 1.4, s, s * 0.7, opt.mat).pop(); } });
        return m;
    }
    K.chimney(m, x, y, z0, z1, r, { n: 12, ...opt });
    if (smoke) later(m, 'chimney', x, y, z1 + 1);
    if (ladder) { const s = ladder[0] === '+' ? 1 : -1, wide = ladder[1] === 'x'; climb(m, ladder, wide ? x + s * r : x - 1.7, wide ? y - 1.7 : y + s * r, z0, z1 - 4, { cage }); }
    return m;
}
// Riveted boiler lying along `yaw`, beginning at (x, y, z = its axis). 200
export function boiler(m, x, y, z, r, len, { yaw = 0, mat = M.steel('gun:4', { px: 9, py: 8 }), band = S.house, hoops = 3, n = 12, dome = true, saddle = stoneDark, ground = 0 } = {}) {
    m.push().move(x, y, z).rotZ(yaw);
    for (const q of [0.2, 0.8]) m.box(len * q - 1.8, -r * 0.8, ground - z, len * q + 1.8, r * 0.8, -r * 0.55, saddle, { bevel: 0.5 });
    m.push().rotY(TAU / 4);
    m.lathe(0, 0, [[r * 0.5, -r * 0.34], [r * 0.86, -r * 0.18], [r, r * 0.1], [r, len * 0.36], [r, len * 0.64], [r, len - r * 0.1], [r * 0.86, len + r * 0.18], [r * 0.5, len + r * 0.34]], mat, { n, bands: [ironDark, ironDark, mat, band ?? mat, mat, ironDark, ironDark], top: ironDark, bottom: ironDark });
    m.detail(() => { for (let i = 0; i < hoops; i++) { const q = r * 0.1 + ((len - r * 0.2) * (i + 0.5)) / hoops; m.lathe(0, 0, [[r + 0.4, q - 0.6], [r + 0.4, q + 0.6], [r, q + 0.7]], S.steelDark, { n, open: true, bottom: null }); } });
    m.pop();
    if (dome) { m.cyl(len * 0.42, 0, r * 0.86, r * 1.5, r * 0.34, r * 0.34, ironDark, { n: 8 }); m.ball(len * 0.42, 0, r * 1.5, r * 0.34, brass, { n: 8, rows: 4 }); }
    m.detail(() => {
        for (let i = 0; i < 6; i++) { const a = (TAU * i) / 6; m.box(-r * 0.34 - 0.5, Math.cos(a) * r * 0.36 - 0.35, Math.sin(a) * r * 0.36 - 0.35, -r * 0.34, Math.cos(a) * r * 0.36 + 0.35, Math.sin(a) * r * 0.36 + 0.35, S.pipe); }
        m.rod([len * 0.7, 0, r * 0.9], [len * 0.7, 0, r + 1.6], 0.35, S.pipe, { n: 5 });
        m.ball(len * 0.7, 0, r + 2, 0.7, S.cream, { n: 6, rows: 4 });
    });
    return m.pop();
}
// Stack of copper windings between insulating discs around an iron core, r0 wide at the foot and r1 at the top. 96 per winding
export function coil(m, x, y, z0, z1, r0, r1, count, { n = 12, wire = winding, disc = ceramic, core = ironDark } = {}) {
    const k = (z1 - z0) / count;
    m.cyl(x, y, z0, z1, r0 * 0.5, r1 * 0.55, core, { n: 8 });
    for (let i = 0; i < count; i++) {
        const R = r0 + ((r1 - r0) * i) / Math.max(1, count - 1), z = z0 + i * k;
        m.lathe(x, y, [[R, z + k * 0.14], [R, z + k * 0.62], [R * 0.56, z + k * 0.74]], wire, { n, open: true, bottom: null });
        m.detail(() => m.lathe(x, y, [[R * 0.84, z + k * 0.8], [R * 0.84, z + k * 0.94], [R * 0.5, z + k * 1.02]], disc, { n, open: true, bottom: null }));
    }
    return m;
}
// Stack of ceramic discs, for high voltage. 80
export function insulator(m, x, y, z, h, r = 1.1, { discs = 3, n = 7, mat = ceramic } = {}) {
    const k = h / discs, p = [];
    for (let i = 0; i < discs; i++) p.push([r * 0.5, z + i * k], [r, z + (i + 0.45) * k], [r, z + (i + 0.62) * k]);
    p.push([r * 0.5, z + h]);
    return m.lathe(x, y, p, mat, { n, bottom: null, top: S.pipe });
}
// Transformer with cooling fins, oil tank and three insulators; returns the places of their heads. 200
export function transformer(m, x, y, z, w = 9, d = 9, h = 8, { mat = iron, band = S.house } = {}) {
    m.box(x, y, z, x + w, y + d, z + h, mat, { bevel: 0.6, top: ironDark });
    m.box(x - 0.3, y - 0.3, z + h * 0.66, x + w + 0.3, y + d + 0.3, z + h * 0.86, band);
    m.detail(() => {
        for (let q = 1.8; q < d - 0.8; q += 2.7) for (const [a, b] of [[x - 1.1, x], [x + w, x + w + 1.1]]) m.box(a, y + q - 0.35, z + 0.8, b, y + q + 0.35, z + h * 0.6, ironDark);
        m.rod([x + w * 0.2, y + d * 0.2, z + h + 1.4], [x + w * 0.8, y + d * 0.2, z + h + 1.4], 1.2, S.steel, { n: 7 });
    });
    const heads = [0.2, 0.5, 0.8].map((q) => [x + w * q, y + d * 0.68]);
    m.detail(() => heads.forEach(([a, b]) => insulator(m, a, b, z + h, 4.2, 1.1, { discs: 2, n: 6 })));
    return heads.map(([a, b]) => [a, b, z + h + 4.4]);
}
// Wire fence with concrete posts along points.
export function fence(m, pts, z, h = 6, { gap = 9, post = stone } = {}) {
    for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / gap)), at = (q) => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
        m.detail(() => {
            for (let k = i > 1 ? 1 : 0; k <= n; k++) { const [x, y] = at(k / n); m.box(x - 0.6, y - 0.6, z, x + 0.6, y + 0.6, z + h + 0.8, post); }
            m.poly([[...a, z + 0.4], [...b, z + 0.4], [...b, z + h], [...a, z + h]], undefined, S.mesh, [[0, 0], [l, 0], [l, h], [0, h]], [l, h]);
        });
    }
    return m;
}
// Heap of coal, ore or rubble.
export function heap(m, x, y, z, r, h, mat, seed = 1, n = 9) {
    const ring = (k, up) => Array.from({ length: n }, (_, i) => { const a = (TAU * i) / n, q = r * k * (0.8 + hash(i, up * 10, seed) * 0.4); return [x + Math.cos(a) * q, y + Math.sin(a) * q, z + h * up * (0.9 + hash(i, 7, seed) * 0.2)]; });
    return m.loft([ring(1, 0), ring(0.62, 0.5), ring(0.18, 1)], mat, { crease: 12 });
}
// Round eye that glows: red, green or violet lamps in a dark socket on a wall.

// Of parts that show in turn the first one stays while the animation stands still. This puts a mere knob at (x, y, z) in front
// of them, so that flashes, flames and sparks are gone as long as nothing happens.
export function resting(m, name, [x, y, z]) {
    const now = m.now, [, def] = m.anims.find(([id]) => id === name);
    m.part(`${name}Off`, { parent: m.parts[now].name, casts: false });
    m.box(x - 0.5, y - 0.5, z - 0.5, x + 0.5, y + 0.5, z + 0.5, S.steelDark);
    m.now = now;
    def.parts = [`${name}Off`, ...def.parts];
    return m;
}
// Electric arcs of lib/parts.mjs that vanish while their animation stands still.
export const arcs = (m, name, a, ...rest) => resting(bolts(m, name, a, ...rest), name, a);

// Welding arm that turns on a pillar with its foot at (x, y, z) and reaches 48 units along `yaw`. Its upper part is the part
// `name`; `spark` is the name of the animation of its sparks. 330
export function welder(m, name, x, y, z, yaw, spark) {
    const home = m.now;
    m.part(name, { parent: m.parts[home].name, pivot: [x, y, z] });
    m.push().move(x, y, z).rotZ(yaw);
    m.cyl(0, 0, 0, 2.4, 5, 5, S.steelDark, { n: 12 });
    m.box(-9, -4, 2.4, 4, 4, 9, S.house, { bevel: 0.8 });
    m.box(-14, -3.4, 2, -9, 3.4, 8, stoneDark, { bevel: 0.8 });
    m.extrude('y', [[0, 6], [4, 4.4], [27, 17], [27, 21], [23, 21.6], [-1, 10.4]], -1.9, 1.9, S.yellow, { bevel: 0.4 });
    m.extrude('y', [[24, 21], [27, 16.4], [46, 6], [48.4, 7], [48.4, 9.4], [28.4, 21]], -1.5, 1.5, S.yellow, { bevel: 0.4 });
    m.rod([3, 0, 4], [16, 0, 11.6], 1.1, S.steelLight, { n: 7 }).rod([14, 0, 10.4], [21, 0, 15], 0.7, S.pipe, { n: 6 });
    m.push().move(25.4, 0, 19).rotX(TAU / 4).cyl(0, 0, -2.6, 2.6, 2.3, 2.3, S.steelDark, { n: 10 }).pop();
    m.box(45.4, -2.4, 3, 50, 2.4, 8, S.steelDark, { bevel: 0.6 }).cyl(47.8, 0, -4, 3, 0.9, 1.3, brass, { n: 7 });
    m.detail(() => { m.pipe([[1, 2.4, 9], [12, 2.6, 16.4], [25, 2.4, 23.4], [38, 2, 15], [46, 1.6, 8]], 0.5, S.black, { n: 4 }); m.cyl(-3, 0, 9, 10.6, 2, 2, S.steelDark, { n: 8 }); m.box(1, 4, 3, 4, 4.6, 7.6, S.louvreDark); });
    const arm = m.now, parts = [];
    for (let i = 0; i < 3; i++) {
        m.now = arm;
        parts.push(`${name}Spark${i}`);
        m.part(parts[i], { parent: name, casts: false });
        m.ball(47.8, 0, -5, 1.5 + i * 0.3, M.light('hot'), { n: 6, rows: 4 });
        for (let k = 0; k < 7; k++) { const a = hash(k, i, 3) * TAU, r = 2 + hash(k, i, 5) * 7, up = hash(k, i, 6) * 7 - 4, at = (q, down) => [47.8 + Math.cos(a) * r * q, Math.sin(a) * r * q, -5 + up * q - down]; m.beam(at(0.5, 0), at(1, 1), 0.7, 0.7, M.light(k & 1 ? 'fire' : 'warm')); }
    }
    m.now = arm;
    resting(m.anim(spark, { kind: 'frames', parts, seconds: 0.4 }), spark, [47.8, 0, -4]);
    m.pop();
    m.now = home;
    return m;
}
