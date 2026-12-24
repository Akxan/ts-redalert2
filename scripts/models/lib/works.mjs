// Parts of machines that build and lift: jacks, booms of lattice, hooks on ropes.
import { G, M, S, lod, small, tiny } from './gear.mjs';
import { TAU } from './math.mjs';

const RING = { open: true, bottom: null }, { mod } = M;

/**
 * Jack that takes the weight off the tyres: a cylinder on an arm that comes out of the frame. Its foot hangs above the ground; it is the part `name` and goes down when it is
 * opened. z = lower end of the cylinder, high = its length, arm = length of the arm, hold = height of its lower edge, deck = where the hose ends. 10 / 70 / 170
 */
export function jack(m, name, x, y, { z = 6.6, high = 7.6, r = 1.2, arm = 6.2, hold = z + 1.8, deck = z + 5.1, mat = S.armour, cap = S.redPaint } = {}) {
    const home = m.now, s = Math.sign(y), top = z + high;
    lod(m, () => m.cyl(x, y, z, top + 0.2, r - 0.05, r - 0.05, mat, { n: 5 }), () => m.cyl(x, y, z, top + 0.2, r, r, mat, { n: 7, bottom: S.gloom }), () => m.lathe(x, y, [[r, z], [r, top], [r * 0.75, top + 0.3]], mat, { n: 11, bottom: S.gloom }));
    small(m, () => {
        m.box(x - r * 1.12, y - s * arm, hold, x + r * 1.12, y, hold + 2, S.fitting);
        m.fine(() => m.lathe(x, y, [[r, z + 0.9], [r + 0.3, z + 0.96], [r + 0.3, z + 1.5], [r, z + 1.56]], S.fitting, { n: 11, ...RING }));
        m.round(0.8, (n) => m.lathe(x, y, [[r * 0.72, top + 0.25], [r * 0.58, top + 0.75]], cap, { n, bottom: null }));
        m.fine(() => G.hose(m, [[x - r * 0.92, y, top - 0.8], [x - r * 1.7, y - s * 0.6, top - 0.5], [x - r * 2, y - s * 1.8, top - 1.4], [x - r * 2, y - s * 2.4, deck]], 0.14));
    });
    m.part(name, { parent: m.parts[home].name, pivot: [x, y, z - 0.6], open: { way: [0, 0, 1.5 - z] } });
    m.detail(() => {
        // So long that it still ends in the cylinder when the foot stands on the ground
        m.round(0.7, (n) => m.lathe(x, y, [[r * 0.6, z - 0.7], [r * 0.6, Math.min(top - 0.6, z * 2 - 1)]], S.bright, { n, ...RING }));
        m.level(() => m.lathe(x, y, [[2, z - 1.4], [0.7, z - 0.6]], S.fitting, { n: 6, open: true }), () => m.lathe(x, y, [[1.8, z - 1.45], [2.05, z - 1.3], [2.05, z - 1.05], [1, z - 0.75], [r * 0.6, z - 0.2]], S.fitting, { n: 11, open: true }));
    });
    m.now = home;
    return m;
}

/**
 * Boom of lattice from the origin of the present frame along +X: w wide, h high, l long, its foot and its tip run together to the shares foot and tip. 40 / 120 / 450
 */
export function boom(m, l, { w = 3, h = 3, foot = 0.4, tip = 0.5, ends = 0.16, panels = 9, r = 0.28, mat = S.yellow, colour = 'gold:4.2' } = {}) {
    const slim = (x, first) => { const t = x / l; return t < ends ? first + ((1 - first) * t) / ends : t > 1 - ends ? tip + ((1 - tip) * (1 - t)) / ends : 1; };
    const at = (x, [u, v]) => [x, (u * w * slim(x, 1)) / 2, (v * h * slim(x, foot)) / 2], CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]], kinks = [0, l * ends, l * (1 - ends), l];
    const lacing = M.make((o, s, t, wide, high) => { const u = mod((s / wide) * panels, 2), v = u < 1 ? u : 2 - u; if (Math.abs(t / high - v) < Math.max(0.09, (o.px / high) * 0.8) || mod((s / wide) * panels, 1) < (o.px / wide) * panels * 0.8) M.set(o, colour, 0.86); else o.index = 0; }, { cut: true, edge: 0, kind: 'metal', surface: 'none' });
    const chords = (n, R) => { for (const c of CORNERS) for (let i = 0; i < 3; i++) m.rod(at(kinks[i], c), at(kinks[i + 1], c), R, mat, { n, ...RING }); };
    const cards = () => CORNERS.forEach((c, i) => { const d = CORNERS[(i + 1) % 4], n = [0, (c[0] + d[0]) / 2, (c[1] + d[1]) / 2]; for (const [a, b] of [[0, 1], [1, 2], [2, 3]].map((q) => q.map((k) => kinks[k]))) m.poly([at(a, c), at(b, c), at(b, d), at(a, d)], n, lacing, [[a, 0], [b, 0], [b, h], [a, h]], [l, h]); });
    m.core(() => { chords(3, r * 1.2); });
    return m.detail(() => m.level(() => { chords(3, r * 1.1); cards(); }, () => m.oneSided(() => {
        chords(6, r);
        const station = (i) => (l * i) / panels, bar = (a, b) => m.rod(a, b, r * 0.55, mat, { n: 4, ...RING });
        for (let i = 0; i < panels; i++) CORNERS.forEach((c, k) => { const d = CORNERS[(k + 1) % 4], [p, q] = (i + k) & 1 ? [c, d] : [d, c]; bar(at(station(i), p), at(station(i + 1), q)); });
        for (let i = 1; i < panels; i++) for (const k of [1, 3]) bar(at(station(i), CORNERS[k]), at(station(i), CORNERS[(k + 1) % 4]));
    })));
}

/** Vessel with bulging ends on the line a to b, bands = number of straps around it. 14 / 50 / 160 */
export function vessel(m, a, b, r, { mat = S.armour, strap = S.fitting, bands = 2, n = 14, ends = 0.22 } = {}) {
    const rows = (l, some) => [[0, 0], [r * 0.7, r * ends * 0.4], [r, r * ends * 1.4], [r, l - r * ends * 1.4], [r * 0.7, l - r * ends * 0.4], [0, l]].filter((_, i) => some || i !== 1 && i !== 4);
    m.along(a, b, (l) => {
        lod(m, () => m.cyl(0, 0, r * 0.1, l - r * 0.1, r, r, mat, { n: 6 }), () => m.lathe(0, 0, rows(l), mat, { n: n - 4, ...RING }), () => m.lathe(0, 0, rows(l, true), mat, { n, ...RING, smooth: true }));
        small(m, () => { for (let i = 0; i < bands; i++) { const z = (l * (i + 0.7)) / (bands + 0.4); m.level(() => m.lathe(0, 0, [[r + 0.08, z - 0.3], [r + 0.08, z + 0.3]], strap, { n: n - 4, ...RING }), () => m.lathe(0, 0, [[r, z - 0.3], [r + 0.12, z - 0.26], [r + 0.12, z + 0.26], [r, z + 0.3]], strap, { n, ...RING })); } });
    });
    return m;
}
/** Block with a hook, its rope comes from above; (x, y, z) = middle of its sheave. 12 / 50 / 170 */
export function hookBlock(m, x, y, z, { r = 0.9, mat = S.hazard } = {}) {
    lod(m, () => m.box(x - r, y - r * 0.6, z - r * 1.2, x + r, y + r * 0.6, z + r, mat), () => m.box(x - r, y - r * 0.62, z - r * 1.2, x + r, y + r * 0.62, z + r, mat), () => {
        for (const s of [-1, 1]) m.extrude('y', [[-r, -r * 1.2], [r, -r * 1.2], [r * 1.05, r * 0.4], [r * 0.5, r], [-r * 0.5, r], [-r * 1.05, r * 0.4]].map(([a, b]) => [x + a, z + b]), y + s * r * 0.4 - r * 0.22, y + s * r * 0.4 + r * 0.22, mat, { bevel: 0.04 });
        m.push().move(x, y, z).rotX(-TAU / 4).lathe(0, 0, [[r * 0.8, -r * 0.2], [r * 0.7, 0], [r * 0.8, r * 0.2]], S.bright, { n: 14 }).pop();
    });
    small(m, () => {
        m.round(0.6, (n) => m.lathe(x, y, [[r * 0.3, z - r * 1.6], [r * 0.45, z - r * 1.55], [r * 0.45, z - r * 1.15]], S.iron, { n, open: true }));
        const bent = [[0, 1.5], [0, 2.1], [0.62, 2.5], [0.5, 3.1], [-0.2, 3.2], [-0.6, 2.7]].map(([a, b]) => [x + a * r, y, z - b * r]);
        m.level(() => m.pipe([bent[0], bent[1], bent[3], bent[5]], r * 0.22, S.iron, { n: 3 }), () => m.pipe(bent, r * 0.2, S.iron, { n: 6 }));
    });
    tiny(m, () => m.rod([x, y - r * 0.7, z], [x, y + r * 0.7, z], r * 0.24, S.bright, { n: 6 }));
    return m;
}
