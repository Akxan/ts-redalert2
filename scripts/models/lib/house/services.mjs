// What keeps a house running: pipes with flanges, valves and saddles, ducts, air conditioners, fans, vents, transformers, switch boxes, cable trays, lamps,
// aerials, dishes, tanks, generators. Everything stands on feet or hangs on brackets.
import { FROST, LIT, M, MAT, SIZE, TAU, TEAM, add, bar, bookOf, clamp, cross, dice, frame, hash, lamp, length, lerp, louvre, mesh, norm, on, once, plate, post, scale, seg, segCoarse, stand, sub, tube } from './base.mjs';
import { bolts, sign } from './small.mjs';

// Pipe through points [x, y, z] with mitred bends, flanges every `flanges` units and at the ends (0 = none), saddles down to height `ground` every
// `saddles` units (0 = none), valve = place 0..1 of a hand wheel.
export function pipe(m, points, r, { mat = MAT.steel, flanges = 24, saddles = 16, ground = 0, valve, ends = true, n, bend = 0 } = {}) {
    const turned = (soft) => (bend ? points.flatMap((p, i) => { if (!i || i === points.length - 1) return [p]; const a = norm(sub(points[i - 1], p)), b = norm(sub(points[i + 1], p)); return [add(p, scale(a, bend)), ...(soft ? [add(p, scale(add(a, b), bend * 0.3))] : []), add(p, scale(b, bend))]; }) : points);
    m.core(() => m.pipe(points, r, mat, { n: n ?? (r > 1.6 ? 6 : 4) }));
    m.detail(() => m.level(() => m.pipe(turned(false), r, mat, { n: n ?? Math.max(6, segCoarse(r)) }), () => m.pipe(turned(true), r, mat, { n: n ?? Math.max(6, seg(r)) })));
    const flange = (p, d) => m.along(p, add(p, d), () => { m.round(r * 1.45, (k) => m.cyl(0, 0, -0.35, 0.35, r * 1.45 + 0.1, r * 1.45 + 0.1, mat, { n: Math.max(6, k) })); if (r > 0.7) m.fine(() => { const k = Math.max(4, Math.round(r * 4)); for (let i = 0; i < k; i++) { const a = (TAU * (i + 0.5)) / k; m.cyl((r * 1.22 + 0.1) * Math.cos(a), (r * 1.22 + 0.1) * Math.sin(a), -0.55, 0.55, 0.16, 0.16, MAT.zinc, { n: 4 }); } }); });
    m.detail(() => points.slice(1).forEach((b, i) => {
        const a = points[i], d = sub(b, a), l = length(d), u = norm(d), level = Math.abs(u[2]) < 0.3;
        if (flanges) { if (ends && i === 0) flange(add(a, scale(u, 0.4)), u); if (ends && i === points.length - 2) flange(sub(b, scale(u, 0.4)), u); const k = Math.floor(l / flanges); for (let j = 1; j <= k; j++) if (j * flanges < l - 3) flange(add(a, scale(u, j * flanges)), u); }
        if (saddles && level) { const k = Math.max(1, Math.round(l / saddles)); for (let j = 0; j < k; j++) { const p = add(a, scale(u, ((j + 0.5) / k) * l)), low = p[2] - r - ground; if (low > 0.05) stand(m, p[0], p[1], ground, Math.atan2(u[1], u[0]) / (TAU / 4), () => { m.box(-0.5, -r * 1.2, low - 0.4, 0.5, r * 1.2, low + r * 0.5, MAT.steelDark); if (low > 0.6) { m.box(-0.35, -0.35, 0.2, 0.35, 0.35, low - 0.3, MAT.steelDark); m.box(-0.9, -0.9, 0, 0.9, 0.9, 0.24, MAT.steelDark); } }); } }
        if (valve !== undefined && i === Math.floor(valve * (points.length - 1))) { const p = add(a, scale(u, l * (valve * (points.length - 1) - i || 0.5))); m.along(p, add(p, u), () => m.round(r * 1.5, (k) => m.lathe(0, 0, [[r * 1.1, -r * 1.6], [r * 1.5, 0], [r * 1.1, r * 1.6]], mat, { n: Math.max(6, k) }))); for (const s of [-1.6, 1.6]) flange(add(p, scale(u, s * r)), u); m.push().move(...p); m.cyl(0, 0, r, r + 2.4, 0.3, 0.2, MAT.zinc, { n: 6 }); m.torus(0, 0, r + 2.4, 1.1, 0.16, plate('red:4.4'), { n: 10, k: 4 }); for (const q of [0, TAU / 4]) m.push().rotZ(q).box(-1.1, -0.1, r + 2.3, 1.1, 0.1, r + 2.5, plate('red:4.4')).pop(); m.pop(); }
    }));
    return m;
}
// Air duct w x h through points (its middle), with frames every 8 units and feet down to `ground`.
export function duct(m, points, w = 4, h = 3.2, { mat = MAT.zinc, ground = 0, feet = 14 } = {}) {
    points.slice(1).forEach((b, i) => {
        const a = points[i], u = norm(sub(b, a)), l = length(sub(b, a)), half = (p, q) => (Math.abs(norm(sub(q, p))[2]) > 0.5 !== Math.abs(u[2]) > 0.5 ? h : w) / 2, A = i ? add(a, scale(u, half(points[i - 1], a))) : a, B = i < points.length - 2 ? add(b, scale(u, half(b, points[i + 2]))) : b;
        m.beam(A, B, w, h, mat);
        m.detail(() => m.along(A, B, (L) => { for (let z = 0.2; z < L; z += 8) m.box(-w / 2 - 0.25, -h / 2 - 0.25, z, w / 2 + 0.25, h / 2 + 0.25, z + 0.35, mat); m.box(-w / 2 - 0.25, -h / 2 - 0.25, L - 0.5, w / 2 + 0.25, h / 2 + 0.25, L - 0.15, mat); }));
        if (feet && Math.abs(u[2]) < 0.3) m.detail(() => { const k = Math.max(1, Math.round(l / feet)); for (let j = 0; j < k; j++) { const p = add(a, scale(u, ((j + 0.5) / k) * l)), low = p[2] - h / 2; if (low - ground > 0.3) stand(m, p[0], p[1], ground, Math.atan2(u[1], u[0]) / (TAU / 4), () => { for (const s of [-1, 1]) m.box(-0.2, (s * w) / 2 - 0.2, 0, 0.2, (s * w) / 2 + 0.2, low - ground, MAT.steelDark); m.box(-0.25, -w / 2 - 0.3, low - ground - 0.35, 0.25, w / 2 + 0.3, low - ground, MAT.steelDark); }); } });
    });
    return m;
}
// Fan blades under a guard, flat at (x, y, z), radius r. part = name of a part that turns (add the animation: { kind: 'spin', part, axis: [0, 0, 1], turnsPerSecond }).
export function rotor(m, x, y, z, r, { part, blades = 5, mat = MAT.steelDark, guard = true } = {}) {
    const now = m.now, group = m.parts[now].name;
    m.round(r, (n) => m.cyl(x, y, z - 0.1, z + 0.08, r, r, MAT.void, { n }));
    if (part) m.part(part, { parent: group, pivot: [x, y, z + 0.3], casts: false });
    m.detail(() => { for (let i = 0; i < blades; i++) { const a = (TAU * i) / blades; m.push().move(x, y, z + 0.3).rotZ(a); m.poly([[0.3, -0.25, 0], [r * 0.9, -r * 0.2, -0.12], [r * 0.9, r * 0.2, 0.3], [0.3, 0.25, 0.1]], [0, 0, 1], mat); m.pop(); } m.cyl(x, y, z, z + 0.6, r * 0.2, r * 0.16, mat, { n: 7 }); });
    m.now = now;
    if (guard) m.fine(() => { for (const q of [0.55, 1]) m.torus(x, y, z + 0.75, r * q, 0.07, MAT.zinc, { n: 11, k: 3 }); for (let i = 0; i < 4; i++) { const a = (TAU * i) / 8; m.rod([x - r * Math.cos(a), y - r * Math.sin(a), z + 0.8], [x + r * Math.cos(a), y + r * Math.sin(a), z + 0.8], 0.07, MAT.zinc, { n: 3 }); } });
    return m;
}
// Air conditioner or heat pump on feet: w x d x h, fan on top (kind 'top') or in the front (+y, 'front').
export function aircon(m, x, y, z, { w = 9.6, d = 6.4, h = 7.2, turn = 0, kind = 'top', mat = plate('white:5'), part, hose = true } = {}) {
    return stand(m, x, y, z, turn, () => {
        m.box(-w / 2, -d / 2, 0.8, w / 2, d / 2, h, mat, { bevel: 0.2 });
        m.detail(() => {
            for (const s of [-1, 1]) m.box(s * w * 0.36 - 0.5, -d / 2 - 0.3, 0, s * w * 0.36 + 0.5, d / 2 + 0.3, 0.8, MAT.steelDark);
            m.box(-w / 2 + 0.6, d / 2, 1.6, w / 2 - (kind === 'front' ? w * 0.55 : 0.6), d / 2 + 0.12, h - 1.2, louvre('steel:4.4', 0.6));
            for (const s of [-1, 1]) m.box((s * w) / 2 - 0.06, -d / 2 + 0.7, 1.6, (s * w) / 2 + 0.06, d / 2 - 0.7, h - 1.2, louvre('steel:4.4', 0.6));
            if (hose) { tube(m, [[w / 2 - 1.2, -d / 2 - 0.05, 2.4], [w / 2 - 1.2, -d / 2 - 1.2, 2.4], [w / 2 - 1.2, -d / 2 - 1.4, 0.3], [w / 2 - 1.2, -d / 2 - 1.4, 0]], 0.32, MAT.black); tube(m, [[w / 2 - 2, -d / 2 - 0.05, 2.6], [w / 2 - 2, -d / 2 - 1, 2.6], [w / 2 - 2, -d / 2 - 1.1, 0]], 0.2, MAT.copper); }
        });
        if (kind === 'top') { const n = w > d * 1.5 ? 2 : 1, r = Math.min(d, w / n) * 0.4; for (let i = 0; i < n; i++) { const cx = (i - (n - 1) / 2) * (w / n); m.detail(() => m.round(r, (k) => m.lathe(cx, 0, [[r + 0.35, h], [r + 0.2, h + 0.7], [r, h + 0.7], [r, h + 0.05]], MAT.steelDark, { n: k, open: true, bottom: null }))); rotor(m, cx, 0, h + 0.05, r, { part: part && (i ? `${part}${i + 1}` : part) }); } }
        else { const r = Math.min(h, w * 0.5) * 0.38; m.push().move(-w / 2 + (w * 3) / 4 - 0.4 + (w > 8 ? 0 : 0), d / 2, 0.8 + (h - 0.8) / 2).rotX(-TAU / 4); m.detail(() => m.round(r, (k) => m.lathe(0, 0, [[r + 0.35, 0], [r + 0.25, 0.4], [r, 0.4], [r, 0.02]], MAT.steelDark, { n: k, open: true, bottom: null }))); rotor(m, 0, 0, 0.04, r); m.pop(); }
        m.fine(() => { m.box(-w / 2 + 0.5, d / 2 + 0.05, h - 1, -w / 2 + 2.6, d / 2 + 0.1, h - 0.4, plate('team:4.4')); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.cyl(i * (w / 2 - 0.6), j * (d / 2 - 0.6), h, h + 0.12, 0.16, 0.16, MAT.zinc, { n: 6 }); });
    });
}
// Openings for air and smoke on a roof: pipe (bent over), cowl (rain hat), turbine (round, turns by wind: part), mushroom, louvre (box), stack (tall flue
// with guys). Sets the point named `point` at its mouth.
export function vent(m, x, y, z, { kind = 'cowl', r = 1.4, h = 6, mat = MAT.zinc, point = 'vent', turn = 0, part } = {}) {
    const foot = () => m.detail(() => m.round(r, (n) => m.lathe(x, y, [[r + 1, z], [r + 0.9, z + 0.25], [r + 0.1, z + 1.2]], MAT.zinc, { n, bottom: null, open: true })));
    if (kind === 'pipe') { stand(m, x, y, z, turn, () => m.round(r, (n) => m.pipe([[0, 0, 0], [0, 0, h - r * 1.4], [0, r * 0.7, h - r * 0.3], [0, r * 2, h - r * 0.3], [0, r * 2.7, h - r * 1.2]], r, mat, { n: Math.max(6, n) }))); foot(); stand(m, x, y, z, turn, () => m.point(point, 0, r * 3, h - r * 2)); }
    else if (kind === 'turbine') { const now = m.now, g = m.parts[now].name; post(m, x, y, z, z + h * 0.5, r * 0.8, mat); foot(); if (part) m.part(part, { parent: g, pivot: [x, y, z + h * 0.5] }); m.round(r, (n) => m.lathe(x, y, [[r * 0.8, z + h * 0.5], [r * 1.35, z + h * 0.68], [r * 1.3, z + h * 0.84], [r * 0.5, z + h], [0, z + h + 0.1]], once('turbine', () => M.ribbed('steel:5.4', { pitch: 0.8, depth: 0.5, sheet: 99 })), { n: Math.max(8, n), smooth: true })); m.now = now; m.point(point, x, y, z + h + 1); }
    else if (kind === 'louvre') { m.box(x - r, y - r, z, x + r, y + r, z + h, mat, { front: louvre('steel:4', 0.8), side: louvre('steel:4', 0.8), back: louvre('steel:4', 0.8), top: mat }); m.detail(() => m.box(x - r - 0.5, y - r - 0.5, z + h, x + r + 0.5, y + r + 0.5, z + h + 0.5, mat, { bevel: 0.2 })); m.point(point, x, y, z + h + 1.4); }
    else if (kind === 'stack') { m.round(r, (n) => m.lathe(x, y, [[r, z], [r, z + h], [r + 0.2, z + h], [r + 0.2, z + h + 0.5], [r * 0.8, z + h + 0.5], [r * 0.8, z + h - 1]], mat, { n: Math.max(8, n), top: MAT.void })); foot(); m.detail(() => { for (let q = z + 12; q < z + h; q += 12) m.round(r, (n) => m.cyl(x, y, q, q + 0.3, r + 0.16, r + 0.16, mat, { n: Math.max(8, n) })); if (h > 20) for (let i = 0; i < 3; i++) { const a = (TAU * (i + 0.25)) / 3; m.rod([x + r * Math.cos(a), y + r * Math.sin(a), z + h * 0.7], [x + h * 0.28 * Math.cos(a), y + h * 0.28 * Math.sin(a), z], 0.08, MAT.zinc, { n: 3 }); } }); m.point(point, x, y, z + h + 1); }
    else { post(m, x, y, z, z + h - 1.4, r, mat); foot(); m.detail(() => { for (let i = 0; i < 3; i++) { const a = (TAU * i) / 3 + 0.4; m.beam([x + r * 0.9 * Math.cos(a), y + r * 0.9 * Math.sin(a), z + h - 1.8], [x + r * 1.1 * Math.cos(a), y + r * 1.1 * Math.sin(a), z + h - 0.4], 0.3, 0.12, mat); } m.round(r * 1.7, (n) => m.lathe(x, y, kind === 'mushroom' ? [[r * 1.8, z + h - 1.2], [r * 1.8, z + h - 0.4], [r * 0.9, z + h + 0.3], [0, z + h + 0.5]] : [[r * 1.6, z + h - 0.7], [0.1, z + h + 0.5]], mat, { n: Math.max(8, n), smooth: kind === 'mushroom' })); }); m.point(point, x, y, z + h + 1); }
    return m;
}
// Transformer with radiators, insulators and conservator, on rails over a pan. w along x.
export function transformer(m, x, y, z, { w = 12, d = 7, h = 10, turn = 0, mat = plate('steel:4.2') } = {}) {
    return stand(m, x, y, z, turn, () => {
        m.box(-w / 2 - 2, -d / 2 - 2.6, 0, w / 2 + 2, d / 2 + 2.6, 0.8, MAT.foot); m.box(-w / 2, -d / 2, 1.6, w / 2, d / 2, h, mat, { bevel: 0.2 });
        m.detail(() => {
            for (const s of [-1, 1]) { m.box(-w / 2 + 0.6, s * d * 0.3 - 0.5, 0.8, w / 2 - 0.6, s * d * 0.3 + 0.5, 1.6, MAT.steelDark); const n = Math.round(w / 1.1); m.level(() => m.box(-w / 2 + 0.6, s > 0 ? d / 2 : -d / 2 - 2, 2.4, w / 2 - 0.6, s > 0 ? d / 2 + 2 : -d / 2, h - 1, louvre('steel:4', 1)), () => { for (let i = 0; i < n; i++) { const a = -w / 2 + 0.7 + ((w - 1.4) * i) / (n - 1); m.box(a - 0.14, s > 0 ? d / 2 : -d / 2 - 2, 2.4, a + 0.14, s > 0 ? d / 2 + 2 : -d / 2, h - 1, mat); } for (const q of [2.8, h - 1.4]) m.box(-w / 2 + 0.6, s > 0 ? d / 2 : -d / 2 - 0.8, q - 0.3, w / 2 - 0.6, s > 0 ? d / 2 + 0.8 : -d / 2, q + 0.3, mat); }); }
            for (let i = 0; i < 3; i++) insulator(m, (i - 1) * w * 0.27, -d * 0.18, h, 3.4);
            for (let i = 0; i < 3; i++) insulator(m, (i - 1) * w * 0.18, d * 0.24, h, 1.8);
            m.box(w * 0.3, -0.3, h, w * 0.3 + 0.6, 0.3, h + 2.4, mat); m.push().move(w * 0.3 + 0.3, -d * 0.4, h + 3.2).rotX(-TAU / 4); m.round(1.2, (n) => m.cyl(0, 0, 0, d * 0.8, 1.2, 1.2, mat, { n })); m.pop();
        });
    });
}
export const insulator = (m, x, y, z, h, { mat = plate('brick:3.4', { gloss: 0.5 }), r = 0.6 } = {}) => { const n = Math.max(2, Math.round(h / 1.15)); m.level(() => m.lathe(x, y, [[r, z], [r * 0.6, z + h + 0.4]], mat, { n: 5, bottom: null }), () => m.lathe(x, y, Array.from({ length: n }, (_, i) => [[r * 1.1, z + (i * h) / n], [r * 0.55, z + ((i + 0.55) * h) / n]]).flat().concat([[r * 0.5, z + h]]), mat, { n: r > 0.8 ? 7 : 5, open: true, bottom: null, smooth: false })); return m.fine(() => m.cyl(x, y, z + h, z + h + 0.5, 0.2, 0.2, MAT.brass, { n: 5, bottom: null })); };
// Switch box on a wall or on its own feet (in the frame of a wall, x = middle): doors, handles, warning sign, conduit down (or up) to height `to`.
export function switchbox(m, x, z, { w = 5, h = 7, d = 1.8, mat = plate('steel:4.6'), to, doors = Math.max(1, Math.round(w / 4)) } = {}) {
    m.box(x - w / 2, 0, z, x + w / 2, d, z + h, mat, { skip: '-y' });
    return m.detail(() => {
        for (let i = 0; i < doors; i++) { const a = x - w / 2 + (w * i) / doors; m.box(a + 0.25, d, z + 0.3, a + w / doors - 0.25, d + 0.14, z + h - 0.4, mat); m.box(a + w / doors - 0.9, d + 0.14, z + h * 0.45, a + w / doors - 0.6, d + 0.4, z + h * 0.45 + 0.9, MAT.black); }
        m.extrude('x', [[-0.1, z + h], [d + 0.5, z + h], [d + 0.5, z + h + 0.15], [-0.1, z + h + 0.6]], x - w / 2 - 0.2, x + w / 2 + 0.2, mat);
        m.fine(() => m.poly([[x - w / 2 + 0.8, d + 0.24, z + h * 0.62], [x - w / 2 + 2.2, d + 0.24, z + h * 0.62], [x - w / 2 + 1.5, d + 0.24, z + h * 0.62 + 1.3]], [0, 1, 0], plate('gold:4.8')));
        if (to !== undefined) for (const s of [-0.6, 0.6]) tube(m, to < z ? [[x + s, d * 0.5, z], [x + s, d * 0.5, to]] : [[x + s, d * 0.5, z + h], [x + s, d * 0.5, to]], 0.24, MAT.zinc);
    });
}
// Cable tray with cables between points, on brackets or posts down to `ground`.
export function tray(m, points, { w = 2.4, ground, mat = MAT.zinc, cables = 3 } = {}) {
    return m.detail(() => points.slice(1).forEach((b, i) => {
        const a = points[i]; m.along(a, b, (l) => {
            m.push().rotZ(Math.abs(sub(b, a)[2]) > 0.9 * length(sub(b, a)) ? 0 : 0);
            m.box(-w / 2, -0.1, 0, w / 2, 0, l, mat); for (const s of [-1, 1]) m.box((s * w) / 2 - 0.08, 0, 0, (s * w) / 2 + 0.08, 0.6, l, mat);
            for (let c = 0; c < cables; c++) { const q = (c - (cables - 1) / 2) * (w / (cables + 0.6)); m.level(() => m.box(q - 0.2, 0, 0, q + 0.2, 0.35, l, MAT.black), () => m.rod([q, 0.24, 0], [q, 0.24, l], 0.22, [MAT.black, plate('ink:6'), plate('team:3.4')][c % 3], { n: 5 })); }
            m.pop();
        });
        if (ground !== undefined) { const l = length(sub(b, a)), k = Math.max(1, Math.round(l / 16)); for (let j = 0; j < k; j++) { const p = lerp(a, b, (j + 0.5) / k); m.box(p[0] - 0.3, p[1] - 0.3, ground, p[0] + 0.3, p[1] + 0.3, p[2] - 0.1, MAT.steelDark); m.box(p[0] - 0.9, p[1] - 0.9, ground, p[0] + 0.9, p[1] + 0.9, ground + 0.24, MAT.steelDark); } }
    }));
}

// ---------------------------------------------------------------- light
// Lamp post h high (40 to 64) with one or two arms; turn = quarter turns of the arm (+y).
export function streetLamp(m, x, y, { z = 0, h = 44, turn = 0, arms = 1, reach = 8, mat = MAT.steelDark, colour = 'white' } = {}) {
    return stand(m, x, y, z, turn, () => {
        m.round(1, (n) => m.lathe(0, 0, [[1.3, 0], [1.3, 0.6], [0.95, 0.9], [0.95, 6.4], [0.7, 7], [0.42, h]], mat, { n: Math.max(6, n) }));
        for (let i = 0; i < arms; i++) { const s = i ? -1 : 1; m.detail(() => tube(m, [[0, 0, h - 4], [0, s * 0.6, h - 1.4], [0, s * reach * 0.4, h], [0, s * reach, h + 0.4]], 0.3, mat)); m.box(-0.9, s > 0 ? reach - 1 : -reach - 3, h - 0.1, 0.9, s > 0 ? reach + 3 : -reach + 1, h + 0.8, mat, { bevel: 0.3, bottom: lamp(colour) }); m.detail(() => m.box(-0.7, s > 0 ? reach - 0.4 : -reach - 2.6, h - 0.4, 0.7, s > 0 ? reach + 2.6 : -reach + 0.4, h - 0.1, lamp(colour))); m.point('lamp', 0, s * (reach + 1), h - 1); }
        m.fine(() => { m.box(-0.5, 0.86, 2, 0.5, 1.02, 5, mat); bolts(m, 0, 0, 0.6, 1.1, 4); });
    });
}
// Floodlight on a bracket at (x, y, z), shining to +y of its frame and down by `tilt` radians.
export function floodlight(m, x, y, z, { turn = 0, tilt = 0.5, size = 1, colour = 'white', mat = MAT.steelDark, point = true } = {}) {
    return stand(m, x, y, z, turn, () => m.detail(() => {
        const s = size; for (const q of [-1, 1]) m.box(q * 1.5 * s - 0.12, -0.3, 0, q * 1.5 * s + 0.12, 0.3, 1.8 * s, mat); m.box(-1.6 * s, -0.4, 0, 1.6 * s, 0.4, 0.24, mat);
        m.push().move(0, 0, 1.6 * s).rotX(-tilt); m.box(-1.35 * s, -0.7 * s, -1 * s, 1.35 * s, 0.5 * s, 1 * s, mat, { bevel: 0.2 }); m.box(-1.2 * s, 0.5 * s, -0.85 * s, 1.2 * s, 0.6 * s, 0.85 * s, lamp(colour)); m.extrude('x', [[0.5 * s, 1 * s], [1.6 * s, 1.15 * s], [1.6 * s, 1.27 * s], [0.4 * s, 1.15 * s]], -1.4 * s, 1.4 * s, mat);
        m.fine(() => { for (const q of [-0.8, -0.4, 0, 0.4, 0.8]) m.box(q * 1.2 * s - 0.06, -1.1 * s, -0.8 * s, q * 1.2 * s + 0.06, -0.7 * s, 0.8 * s, mat); });
        if (point) m.point('lamp', 0, 2 * s, -0.4); m.pop();
    }));
}

// ---------------------------------------------------------------- aerials
// kind = whip, yagi (television), mast (lattice with guys when higher than 48), panel (three sectors); h = height.
export function antenna(m, x, y, z, { kind = 'whip', h = 24, turn = 0, beacon = false, mat = MAT.galvanised, guys = h > 44 } = {}) {
    if (kind === 'mast') { m.detail(() => m.mast(x, y, z, z + h, 3.2, 2, mat, { r: 0.26, bays: Math.round(h / 5) })); m.core(() => m.box(x - 1, y - 1, z, x + 1, y + 1, z + h, mat)); m.box(x - 2.4, y - 2.4, z, x + 2.4, y + 2.4, z + 0.5, MAT.foot); m.detail(() => { m.box(x - 1.2, y - 1.2, z + h - 0.1, x + 1.2, y + 1.2, z + h + 0.2, mat); bar(m, [x, y, z + h], [x, y, z + h + 8], 0.18, mat); }); if (beacon) { m.ball(x, y, z + h + 8.4, 0.6, lamp('red'), { n: 7, rows: 4 }); m.point('beacon', x, y, z + h + 9); } }
    else m.detail(() => stand(m, x, y, z, turn, () => {
        m.box(-1, -1, 0, 1, 1, 0.3, MAT.steelDark); bar(m, [0, 0, 0], [0, 0, h], 0.22, mat);
        if (kind === 'whip') { m.cyl(0, 0, 0.3, 1.8, 0.4, 0.3, MAT.black, { n: 7 }); m.rod([0, 0, h], [0, 0, h * 1.5], 0.12, MAT.black, { n: 4, r1: 0.05 }); }
        else if (kind === 'yagi') { const rods = (n) => { for (const [q, l] of [[h - 1, 7], [h - 6, 5]]) for (let i = 0; i < n; i++) { const t = i / (n - 1), a = -l * 0.35 + l * 1.3 * t, k = 2.2 - t; m.rod([-k, a, q], [k, a, q], 0.07, mat, { n: 3 }); } }; for (const [q, l] of [[h - 1, 7], [h - 6, 5]]) m.rod([0, -l * 0.4, q], [0, l, q], 0.12, mat, { n: 4 }); m.level(() => rods(4), () => rods(7)); m.fine(() => m.pipe([[0.24, 0, h - 1.4], [0.3, 0, h * 0.5], [0.3, 0, 0.3]], 0.08, MAT.black, { n: 4 })); }
        else if (kind === 'panel') { for (let i = 0; i < 3; i++) { m.push().rotZ((TAU * i) / 3); m.box(-1, 1.2, h - 9, 1, 2, h - 0.4, plate('white:6'), { bevel: 0.2 }); for (const q of [h - 7.6, h - 2]) m.box(-0.2, 0, q, 0.2, 1.2, q + 0.4, mat); m.pop(); } }
        if (beacon) { m.ball(0, 0, h + 0.4, 0.55, lamp('red'), { n: 7, rows: 4 }); m.point('beacon', 0, 0, h + 1); }
    }));
    if (guys) m.detail(() => { for (let i = 0; i < 3; i++) { const a = (TAU * (i + 0.25)) / 3, R = h * 0.42; m.rod([x, y, z + h * 0.8], [x + R * Math.cos(a), y + R * Math.sin(a), z], 0.07, MAT.zinc, { n: 3 }); m.box(x + R * Math.cos(a) - 0.6, y + R * Math.sin(a) - 0.6, z, x + R * Math.cos(a) + 0.6, y + R * Math.sin(a) + 0.6, z + 0.5, MAT.foot); } });
    return m;
}
// Dish of radius r on a tube, looking to +y of its frame and up by `up` radians. part = name of a part that turns around the tube.
export function dish(m, x, y, z, { r = 4, h = 5, turn = 0, up = 0.6, mat = plate('white:5.6'), part, wall: onWall = false } = {}) {
    const now = m.now, g = m.parts[now].name;
    if (!onWall) { post(m, x, y, z, z + h, 0.4, MAT.galvanised); m.detail(() => { m.box(x - 1.4, y - 1.4, z, x + 1.4, y + 1.4, z + 0.3, MAT.steelDark); bolts(m, x, y, z + 0.3, 1.5, 4); }); }
    if (part) m.part(part, { parent: g, pivot: [x, y, z + h] });
    stand(m, x, y, z + h, turn, () => {
        m.push().rotX(-(TAU / 4 - up)).move(0, 0, 0.8);
        const P = (k) => Array.from({ length: k + 1 }, (_, i) => [(r * (i + 0.25)) / (k + 0.25), 0.28 * r * ((i + 0.25) / (k + 0.25)) ** 2]);
        m.level(() => { m.lathe(0, 0, P(2), mat, { n: 10, open: true, bottom: null, smooth: true }); }, () => { m.lathe(0, 0, P(4), mat, { n: Math.max(14, seg(r)), open: true, bottom: null, smooth: true }); m.torus(0, 0, 0.28 * r, r, 0.12, mat, { n: Math.max(14, seg(r)), k: 4 }); });
        m.detail(() => { m.cyl(0, 0, -0.7, 0.2, 0.9, 0.7, MAT.steelDark, { n: 8 }); for (let i = 0; i < 3; i++) { const a = (TAU * i) / 3; m.rod([r * 0.86 * Math.cos(a), r * 0.86 * Math.sin(a), 0.22 * r], [0, 0, r * 0.8], 0.09, MAT.zinc, { n: 3 }); } m.cyl(0, 0, r * 0.74, r * 0.9, 0.4, 0.3, MAT.steelDark, { n: 7 }); });
        m.pop();
    });
    m.now = now;
    return m;
}

// ---------------------------------------------------------------- vessels and engines
// Tank, standing (h = height) on a ring or legs, or lying (l = length along x) on two saddles. bands, manhole, gauge, ladder on standing ones above 2.5 m.
export function tank(m, x, y, z, { r = 6, h = 16, l, legs = 0, mat = plate('white:5.2'), band = TEAM, turn = 0, ladder: climb = true } = {}) {
    if (l) return stand(m, x, y, z, turn, () => {
        const c = r + 1.8 + legs; m.push().move(-l / 2, 0, c).rotY(TAU / 4); m.round(r, (n) => m.lathe(0, 0, [[r * 0.55, -r * 0.24], [r * 0.9, -r * 0.1], [r, r * 0.12], [r, l - r * 0.12], [r * 0.9, l + r * 0.1], [r * 0.55, l + r * 0.24]], mat, { n })); m.detail(() => { for (const q of [l * 0.25, l * 0.75]) m.round(r, (n) => m.cyl(0, 0, q - 0.5, q + 0.5, r + 0.12, r + 0.12, band, { n })); }); m.pop();
        for (const s of [-1, 1]) { m.box(s * l * 0.3 - 0.8, -r * 0.8, 0, s * l * 0.3 + 0.8, r * 0.8, legs + 1.8 + r * 0.42, MAT.foot); }
        m.detail(() => { post(m, 0, 0, c + r - 0.2, c + r + 1, 1.4, mat); m.round(1.7, (n) => m.cyl(0, 0, c + r + 1, c + r + 1.4, 1.8, 1.8, MAT.steelDark, { n })); bolts(m, 0, 0, c + r + 1.4, 1.5, 8); tube(m, [[l * 0.3, 0, c + r - 0.2], [l * 0.3, 0, c + r + 2.4], [l * 0.3, 1.2, c + r + 2.4]], 0.3, MAT.zinc); });
    });
    const low = z + legs;
    if (legs) for (let i = 0; i < 4; i++) { const a = (TAU * (i + 0.5)) / 4, q = r * 0.82; m.box(x + q * Math.cos(a) - 0.5, y + q * Math.sin(a) - 0.5, z, x + q * Math.cos(a) + 0.5, y + q * Math.sin(a) + 0.5, low + 1.4, MAT.steelDark); m.detail(() => m.box(x + q * Math.cos(a) - 1.1, y + q * Math.sin(a) - 1.1, z, x + q * Math.cos(a) + 1.1, y + q * Math.sin(a) + 1.1, z + 0.3, MAT.steelDark)); }
    else m.round(r, (n) => m.cyl(x, y, z, z + 0.8, r + 0.8, r + 0.8, MAT.foot, { n }));
    m.round(r, (n) => m.lathe(x, y, [[r, low + (legs ? 0 : 0.8)], [r, low + h - r * 0.2], [r * 0.82, low + h], [r * 0.3, low + h + r * 0.14]], mat, { n, smooth: false }));
    return m.detail(() => {
        m.round(r, (n) => { m.cyl(x, y, low + h * 0.62, low + h * 0.78, r + 0.06, r + 0.06, band, { n }); for (const q of [0.06, 0.34, 0.92]) m.cyl(x, y, low + h * q, low + h * q + 0.3, r + 0.14, r + 0.14, mat, { n }); });
        post(m, x, y, low + h, low + h + 1.4, 0.5, MAT.zinc);
        if (climb && h > 14) for (const s of [-1, 1]) { bar(m, [x + r + 0.9, y + s * 1.6, z], [x + r + 0.9, y + s * 1.6, low + h + 3], 0.16, MAT.galvanised); }
        if (climb && h > 14) for (let q = z + 2; q < low + h; q += SIZE.rung) m.rod([x + r + 0.9, y - 1.6, q], [x + r + 0.9, y + 1.6, q], 0.1, MAT.galvanised, { n: 4 });
        if (climb && h > 14) for (let q = z + 6; q < low + h; q += 12) for (const s of [-1, 1]) m.box(x + r - 0.2, y + s * 1.6 - 0.1, q, x + r + 0.9, y + s * 1.6 + 0.1, q + 0.3, MAT.galvanised);
    });
}
// Generator in a housing on a skid, with louvres, doors, exhaust. l along x.
export function generator(m, x, y, z, { l = 18, w = 7.6, h = 10, turn = 0, mat = TEAM } = {}) {
    return stand(m, x, y, z, turn, () => {
        m.box(-l / 2 - 0.6, -w / 2, 0, l / 2 + 0.6, w / 2, 1.2, MAT.steelDark); m.box(-l / 2, -w / 2 + 0.2, 1.2, l / 2, w / 2 - 0.2, h, mat, { bevel: 0.4 });
        m.detail(() => {
            for (const s of [-1, 1]) { const y0 = s * (w / 2 - 0.2); m.box(-l / 2 + 0.8, y0 - 0.1, 2.4, -l / 2 + 5, y0 + 0.1, h - 1.6, louvre('gun:4', 0.8)); for (let i = 0; i < 2; i++) { const a = -l / 2 + 6 + i * (l - 8) / 2; m.box(a, y0 - 0.12, 2, a + (l - 8) / 2 - 0.4, y0 + 0.12, h - 1.2, mat); m.box(a + 0.5, y0 - 0.3, h * 0.5, a + 0.8, y0 + 0.3, h * 0.5 + 1, MAT.black); } }
            m.box(l / 2 - 0.05, -w / 2 + 1.2, 2.6, l / 2 + 0.12, w / 2 - 1.2, h - 1.4, louvre('gun:4', 0.8));
            tube(m, [[l * 0.28, 0, h - 0.2], [l * 0.28, 0, h + 3], [l * 0.28 + 1.4, 0, h + 4]], 0.6, MAT.steelDark); m.point('smoke', l * 0.28 + 1.8, 0, h + 4.6);
            m.fine(() => { for (const s of [-1, 1]) m.push().move(s * l * 0.36, 0, h + 0.4).rotX(TAU / 4).torus(0, 0, 0, 0.5, 0.13, MAT.zinc, { n: 8, k: 4 }).pop(); });
        });
    });
}
// Meter boxes, telephone and gas on the wall of a house, in its frame.
export const meter = (m, x, z = 6, { mat = plate('steel:5') } = {}) => m.detail(() => { m.box(x - 1.6, -0.1, z, x + 1.6, 1, z + 4, mat, { bevel: 0.1 }); m.box(x - 1.1, 1, z + 1.8, x + 1.1, 1.06, z + 3.4, MAT.black); tube(m, [[x, 0.5, z], [x, 0.5, 0]], 0.2, MAT.zinc); });
