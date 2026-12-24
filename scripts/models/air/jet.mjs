// What jets and other planes have in common: canopies of glass, cockpits below them, fans, nozzles, landing gear, propellers.
import { TAU, add, lerp, pointBy } from '../lib/math.mjs';
import { lod, small, tiny } from '../lib/gear.mjs';
import { M, RIGHT, RING, S, Wing, onPart, opening } from './kit.mjs';
import { smallTyre } from './fittings.mjs';
import { asBlade, spin } from './rotor.mjs';

const { PI, abs, cos, max, min, sin } = Math;
Object.assign(S, { frame: M.paint('steel:3', { edge: 0.6, surface: 'none' }), legWhite: M.paint('white:5', { surface: 'none' }) });
// Clear glass of a canopy: the sky as two long streaks on its upper side, a breath of it above the sills. s runs over it from the right sill to the left one.
const ORDER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
S.bubble = M.make((o, s, t, w, h) => { const a = s / w, q = t / h, streak = (at, half) => 1 - abs(a - at - 0.025 * sin(q * 9)) / half, v = max(0, 0.8 * min(1, 1.6 * streak(0.3, 0.075)), 0.6 * min(1, 1.6 * streak(0.64, 0.035)), 0.5 * streak(0.07, 0.05), 0.5 * streak(0.93, 0.05)), i = Math.floor(s / o.px) & 3, j = Math.floor(t / o.px) & 3; if (v > (ORDER[j * 4 + i] + 0.5) / 16) M.set(o, 'glass:6', 0.95); else o.index = 0; }, { cut: true, edge: 0, kind: 'none', surface: 'glass' });

/**
 * Canopy: a hull of glass, painted from afar, clear from near. hoops = [[x, width, angle where it ends], …] frames around it, rails = lines [[x, z], …] on both flanks.
 * 50 / 150 / 330
 */
export function bubble(m, hull, { hoops = [], rails = [], broken = false, mat = S.frame, high = 0.16, w = 0.5, from, to, n = [6, 12, 16] } = {}) {
    const arc = [-0.35, PI + 0.35];
    m.level(() => hull.draw(m, broken ? S.shards : S.cabGlass, { from, to, n, arc }), () => m.oneSided(() => hull.draw(m, S.bubble, { from, to, n, arc })));
    for (const [x, wide = w, a = 0] of hoops) hull.cowl(m, x - wide / 2, x + wide / 2, a, PI - a, high, mat, { n: [6, n[1], n[2]], low: -0.14 });
    for (const line of rails) m.both(() => small(m, () => m.level(() => m.pipe(hull.line(line, 'y', 3).map(([p]) => p), w * 0.5, mat, { n: 4, open: true }), () => m.pipe(hull.line(line, 'y', 2).map(([p]) => p), w * 0.5, mat, { n: 5, open: true }))));
    return m;
}
/** Room below a canopy, from near: opens the back of a body over the corners [x, y] and lines it down to the height z. 0 / 0 / 60 */
export function pit(m, hull, corners, z, { mat = S.inside, r = 0.8, deep = 1.5 } = {}) {
    const piece = hull.piece(corners, { side: 'z', r, n: 2 }), rim = piece.P.map((q) => pointBy(piece.F, [q[0], q[1], piece.high(q)]));
    opening(m, piece, { deep });
    return tiny(m, () => m.oneSided(() => { const low = rim.map((p) => [p[0], p[1], z]); m.skin([low, rim], mat, { crease: 20 }); m.poly(low, [0, 0, 1], mat); }));
}
/** Fan of an engine that looks along X, its middle in the origin: darkness, blades, cone. 0 / 30 / 14 per blade */
export function fan(m, r, { blades = 14, hub = 0.34, mat = S.alloy, cone = S.fitting, deep = 0.9 } = {}) {
    m.push().rotY(RIGHT);
    small(m, () => m.round(r, (n) => m.lathe(0, 0, [[r, -deep]], S.cavity, { n, bottom: null })));
    small(m, () => m.round(r * hub, (n) => m.lathe(0, 0, [[r * hub, -deep], [r * hub * 0.9, 0], [r * hub * 0.5, r * 0.3], [0, r * 0.42]], cone, { n, smooth: true, ...RING })));
    tiny(m, () => m.oneSided(() => { for (let i = 0; i < blades; i++) { const a = (TAU * i) / blades, at = (q, da, z) => [r * q * cos(a + da), r * q * sin(a + da), z], w = TAU / blades; m.skin([[at(hub * 0.95, -w * 0.4, -deep * 0.8), at(hub * 0.95, w * 0.5, -0.1)], [at(0.98, -w * 0.45, -deep * 0.35), at(0.98, w * 0.4, -0.02)]], mat, { closed: false }); } }));
    return m.pop();
}
/** Nozzle that opens to the rear at x = 0 and reaches `l` ahead: petals that overlap, hot inside, a cone in its depth. r = at its mouth, r1 = at its root. 40 / 90 / 330 */
export function nozzle(m, { r, r1 = r * 1.15, l = r * 1.6, petals = 12, mat = S.soot, inner = S.hot, cone = true, deep = l * 0.9 } = {}) {
    m.push().rotY(RIGHT);
    const folded = (q, z, d) => Array.from({ length: petals * 2 }, (_, i) => { const a = (PI * i) / petals, k = q + (i % 2 ? d : 0); return [k * cos(a), k * sin(a), z]; });
    lod(m, () => m.lathe(0, 0, [[r, 0], [r1, l]], mat, { n: 8, open: true, bottom: S.cavity }), () => m.lathe(0, 0, [[r, 0], [(r + r1) / 2 + r * 0.02, l * 0.5], [r1, l]], mat, { n: 12, ...RING }), () => m.skin([folded(r, 0, r * 0.05), folded((r + r1) / 2 + r * 0.02, l * 0.5, r * 0.05), folded(r1, l, 0)], mat, { crease: 20 }));
    small(m, () => m.round(r, (n) => { m.lathe(0, 0, [[r * 0.8, deep], [r * 0.9, deep * 0.3], [r * 0.995, 0]].map(([q, z]) => [q, z]).reverse(), inner, { n: n + 2, ...RING }); m.lathe(0, 0, [[r * 0.8, deep * 0.98]], S.cavity, { n: n + 2, open: true }); }));
    if (cone) tiny(m, () => m.lathe(0, 0, [[0, deep * 0.1], [r * 0.34, deep * 0.7], [r * 0.4, deep]], inner, { n: 12, smooth: true, ...RING }));
    return m.pop();
}

/**
 * Leg of a landing gear, drawn on the part that is present: wheels of the radius r at (x, y), its strut up to `top`. twin = distance of two wheels from the leg, tandem = of
 * two axles; brace = [x, y, z] where its side stay ends; link = 1 or -1: scissors in front or behind; door = { at: distance to the side, l, h, mat }. 60 / 190 / 460
 */
export function leg(m, { x, y = 0, r, w = r * 0.3, top, twin = 0, tandem = 0, side = 1, thick = r * 0.24, brace, link = -1, door, mat = S.legWhite, disc, nuts = 5, n = 14 }) {
    const axle = [x, y, r], out = twin || (tandem ? w * 1.5 : 0), foot = twin || !side ? axle : add(axle, [0, -side * (w + thick * 0.9), 0]), half = lerp(foot, top, 0.44);
    for (const dx of tandem ? [-tandem, tandem] : [0]) for (const s of out ? [-1, 1] : [0]) smallTyre(m, [x + dx, y + s * out, r], w, { disc, n, nuts });
    if (out) small(m, () => { for (const dx of tandem ? [-tandem, tandem] : [0]) m.rod([x + dx, y - out + w * 0.4, r], [x + dx, y + out - w * 0.4, r], thick * 0.6, mat, { n: 6, ...RING }); });
    else if (side) small(m, () => m.rod(add(axle, [0, -side * w * 0.6, 0]), add(foot, [0, -side * thick * 0.6, 0]), thick * 0.6, mat, { n: 6 }));
    if (tandem) m.beam([x - tandem, y, r], [x + tandem, y, r], thick * 1.2, thick * 1.4, mat);
    m.level(() => m.rod(foot, half, thick * 0.62, S.chrome, { n: 4, ...RING }), () => m.rod(foot, half, thick * 0.62, S.chrome, { n: 8, ...RING }));
    lod(m, () => m.rod(half, top, thick, mat, { n: 4 }), () => m.rod(half, top, thick, mat, { n: 6 }), () => m.rod(half, top, thick, mat, { n: 10 }));
    small(m, () => {
        // Scissors that keep the wheel straight
        const low = lerp(foot, half, 0.18), high = lerp(half, top, 0.14), knee = add(lerp(low, high, 0.5), [link * r * 0.62, 0, 0]);
        for (const [a, b] of [[low, knee], [knee, high]]) m.beam(a, b, thick * 0.9, thick * 0.4, mat);
        tiny(m, () => m.along(half, top, (l) => m.lathe(0, 0, [[thick * 1.25, 0], [thick * 1.25, l * 0.08]], mat, { n: 10 })));
        if (brace) { m.level(() => m.rod(lerp(half, top, 0.4), brace, thick * 0.55, mat, { n: 4, ...RING }), () => m.rod(lerp(half, top, 0.4), brace, thick * 0.55, mat, { n: 7 })); tiny(m, () => m.rod(lerp(lerp(half, top, 0.4), brace, 0.5), brace, thick * 0.72, S.alloy, { n: 7 })); }
    });
    tiny(m, () => {
        // Hose of the brakes
        const back = (p, d) => add(p, [-link * d, 0, 0]);
        m.pipe([back(foot, thick * 0.6), back(lerp(foot, half, 0.6), thick * 1.7), back(lerp(half, top, 0.3), thick * 1.3), back(lerp(half, top, 0.9), thick * 1.1)], thick * 0.17, S.hose, { n: 4, open: true });
    });
    if (door) small(m, () => {
        const { at, l, h, z = top[2], dx = 0, mat: paint } = door, dy = y + at;
        m.box(x + dx - l / 2, dy - 0.12, z - h, x + dx + l / 2, dy + 0.12, z, paint, { back: S.inside });
        tiny(m, () => { for (const q of [0.3, 0.7]) m.rod(lerp(half, top, q), [x + dx, dy, lerp(half, top, q)[2]], thick * 0.24, S.alloy, { n: 5, ...RING }); });
    });
    return m;
}
/** The part `gear` and its movement: `up` = how far it goes into the body. */
export function gearPart(m, up, fn) {
    onPart(m, 'gear', { pivot: [0, 0, 0] }, () => fn(m));
    return m.anim('gear', { kind: 'slide', part: 'gear', way: [0, 0, up], seconds: 4 });
}

/**
 * Propeller that pulls along X with its hub in the origin: the part `name` with its spinner and on it the part `<name>Blades`. bands as in bladePaint. dir = 1: turns to the
 * right for who sits behind it. For four blades 90 / 330 / 560
 */
export function propeller(m, name, { r, blades = 4, chord = r * 0.17, dir = 1, first = 0.4, turns = 9, spinner = [r * 0.17, r * 0.34], paint, mat = S.alloy, lost = {} }) {
    const root = spinner[0] * 0.7, [q, l] = spinner;
    m.push().rotY(RIGHT);
    onPart(m, name, { pivot: [0, 0, 0] }, () => {
        const profile = [[q, -l * 0.3], [q, l * 0.1], [q * 0.86, l * 0.42], [q * 0.5, l * 0.82], [0, l]];
        lod(m, () => m.lathe(0, 0, [[q, -l * 0.3], [q * 0.9, l * 0.3], [0, l]], mat, { n: 6, open: true }), () => m.lathe(0, 0, profile, mat, { n: 10, smooth: true, open: true }), () => m.lathe(0, 0, profile, mat, { n: 16, smooth: true, open: true }));
        tiny(m, () => { for (let i = 0; i < blades; i++) m.push().rotZ(first + (TAU * i) / blades).along([root * 0.9, 0, 0], [q * 1.12, 0, 0], (k) => m.lathe(0, 0, [[chord * 0.3, 0], [chord * 0.27, k]], S.seal, { n: 8 })).pop(); });
    });
    const at = (u, c, twist) => [r * u, chord * c * 0.42, chord * c, 0, chord * (0.2 - 0.12 * u), -twist * dir], blade = new Wing([at(root / r, 0.42, 1.1), at(0.3, 0.86, 0.85), at(0.55, 1, 0.55), at(0.85, 0.86, 0.36), at(1, 0.5, 0.3)], { bend: 0.02, rough: [[r * 0.55], [r * 0.3, r * 0.7]] });
    onPart(m, `${name}Blades`, { parent: name, pivot: [0, 0, 0] }, () => { for (let i = 0; i < blades; i++) { m.push().rotZ(first + (TAU * i) / blades).mul(asBlade(dir)); blade.draw(m, paint, { to: (lost[i] ?? 1) * r, tip: !lost[i], plain: true }); m.pop(); } });
    spin(m, name, first, turns, dir, { count: blades, radius: r, width: chord, root: root / r, tip: 0.88 });
    return m.pop();
}

