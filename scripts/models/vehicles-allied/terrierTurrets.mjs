// The four turrets of the Terrier, drawn around the middle of their ring with z = 0 on its race: rockets, twin guns with their gunner, a crane for repairs and a discharger.
// Only one of them is ever seen; the game chooses it by the soldier who has got in.
import { M, S, facing, lod, small, tiny } from '../lib/gear.mjs';
import { A, U } from '../lib/allied.mjs';
import { launcher, sign, sitter } from './fittings.mjs';

const RIGHT = Math.PI / 2, RING = { open: true, bottom: null }, FOOT = 4.6;
const SPARK = M.light('tesla');
const isWreck = (m) => m.state === 'wreck';
// Turned body along X from x0 on: [[radius, way], …]
const turned = (m, x0, y, z, rows, mat, opt) => m.push().move(x0, y, z).rotY(RIGHT).lathe(0, 0, rows, mat, opt).pop();
const foot = (m, mat = A.armourDark) => { m.core(() => m.cyl(0, 0, 0, 0.6, FOOT, FOOT, mat, { n: 9, bottom: null })); small(m, () => m.round(FOOT, (n) => m.lathe(0, 0, [[FOOT, 0], [FOOT, 0.45], [FOOT - 0.25, 0.62], [0, 0.62]], mat, { n, bottom: null }))); U.boltRing(m, 0, 0, 0.6, FOOT - 0.6, 10, 0.14); };

// ---------------------------------------------------------------- rockets
const BACK = -5.4, MOUTH = 7.4, HALF = 2.25;
// Four tubes in a cradle around its middle, their mouths look to +X. A rocket waits in each.
function quiver(m, s) {
    m.core(() => m.box(BACK + 1, -HALF, -HALF, MOUTH - 1, HALF, HALF, S.team));
    small(m, () => {
        m.box(BACK + 1.6, -HALF, -HALF, MOUTH - 2, HALF, HALF, S.team, { bevel: 0.32 });
        for (const x of [BACK + 2.4, MOUTH - 3.4]) { const hoop = (bevel) => m.box(x, -HALF - 0.15, -HALF - 0.15, x + 0.7, HALF + 0.15, HALF + 0.15, A.armourDark, { bevel }); m.level(() => hoop(0), () => hoop(0.1)); }
        m.both(() => { for (const z of [-1.06, 1.06]) {
            const spent = m.damaged && s < 0 && z > 0, front = MOUTH - 2.1, long = MOUTH - front;
            m.level(() => {
                turned(m, BACK, 1.06, z, [[0.75, 0], [0.98, 0.3], [0.98, 1.8]], A.sheet, { n: 6, open: true, bottom: A.warning });
                turned(m, front, 1.06, z, [[0.98, 0], [0.98, long], [0.76, long], [0.74, 0.8]], A.sheet, { n: 6, ...RING, top: S.gloom });
                if (!spent) turned(m, MOUTH - 1.2, 1.06, z, [[0.66, 0], [0, 1.3]], S.redPaint, { n: 5, ...RING });
            }, () => {
                turned(m, BACK, 1.06, z, [[0.72, 0], [0.98, 0.3], [0.98, 1.8]], A.sheet, { n: 11, open: true, bottom: A.warning });
                turned(m, front, 1.06, z, [[0.9, 0], [0.98, 0.6], [0.98, long], [0.78, long], [0.76, 0.2]], A.sheet, { n: 10, ...RING, top: S.gloom });
                if (!spent) turned(m, MOUTH - 1.7, 1.06, z, [[0.64, 0], [0.62, 0.8], [0.3, 1.5], [0, 1.68]], A.ceramic, { n: 8, ...RING, bands: [A.ceramic, S.redPaint, S.optic], smooth: true });
            });
        } });
        m.box(-1.3, -0.5, HALF - 0.05, 1.5, 0.5, HALF + 0.3, A.sheet, { bevel: 0.08 });
    });
    U.handle(m, [-0.9, 0, HALF + 0.3], [1.1, 0, HALF + 0.3], [0, 0, 0.45]);
    U.studs(m, [BACK + 3.6, HALF, HALF - 0.6], [MOUTH - 4, HALF, HALF - 0.6], 6, [0, 1, 0]);
    sign(m, [0.8, HALF, -0.2], [0, 1, 0], 2.3, {});
    for (const z of [1.06, -1.06]) for (const y of [1.06, -1.06]) m.point('muzzle', MOUTH, y, z);
}
function rockets(m) {
    const side = [[-3.6, 0.55], [2.8, 0.55], [3.5, 2], [2.4, 5.2], [-2.4, 5.2], [-3.6, 4]], AXIS = 4.7;
    foot(m);
    m.core(() => m.extrude('y', side, -2, 2, A.armour));
    small(m, () => { m.extrude('y', side, -2, 2, A.armour, { bevel: 0.22 }); m.box(-1.7, -1.3, 5.1, 0.9, 1.3, 5.36, A.sheet, { bevel: 0.1 }); });
    // Window of the sights: a large eye for the day, one for the heat, the ray that guides the rockets
    facing(m, [2.95, 0, 3.6], [3.2, 0, 1.1], () => {
        small(m, () => m.box(-1.5, -1.25, -0.1, 1.5, 1.25, 0.35, A.armourDark, { bevel: 0.14 }));
        for (const [u, v, r, mat] of [[-0.5, 0, 0.8, S.optic], [0.85, 0.55, 0.42, S.warm], [0.85, -0.55, 0.36, S.optic]]) small(m, () => m.round(r + 0.4, (n) => m.lathe(u, v, [[r + 0.16, 0.3], [r + 0.12, 0.62], [r, 0.62], [r, 0.42]], S.fitting, { n: n + 1, open: true, bottom: null, top: mat })));
    });
    small(m, () => m.push().move(2.35, 0, 5.1).rotY(-0.08).box(0, -1.4, 0, 1.5, 1.4, 0.18, A.sheet, { bevel: 0.05 }).pop());
    U.handle(m, [-3.6, -1, 2.6], [-3.6, 1, 2.6], [-0.5, 0, 0]);
    m.part('barrel', { parent: 'turret', pivot: [-0.4, 0, AXIS] });
    m.both((s) => {
        small(m, () => m.push().move(-0.4, 1.9, AXIS).rotX(-RIGHT).lathe(0, 0, [[1.1, 0], [1.1, 0.8]], S.fitting, { n: 10, ...RING }).pop());
        m.push().move(-0.4, 4.75, AXIS);
        if (isWreck(m) && s < 0) m.rotX(0.24).rotY(0.3);
        quiver(m, s);
        m.pop();
    });
    m.part('turret');
    m.both(() => U.hose(m, [[-3.5, 1, 1.4], [-4.8, 1.6, 1.2], [-5.6, 3, 2.2], [-5.6, 4, 3.4], [-4.4, 4.6, 3.6]], 0.24));
}

// ---------------------------------------------------------------- twin guns
// Wall of light armour around the gunner, lower in front of the guns and open behind: [x, y, height] of its corners.
const WALL = [[4.5, 1.7, 2.3], [2.5, 4.3, 3.6], [-2.4, 4.5, 3.3], [-4.1, 3.4, 2.4]];
function tubOf(m) {
    const all = [...WALL].reverse().map(([x, y, z]) => [x, -y, z]).concat(WALL), row = (d, h) => all.map(([x, y, z]) => [x * (1 - d / 4.5), y * (1 - d / 4.5), h ?? z]);
    const rows = [row(0, 0.5), row(0), row(0.36), row(0.36, 0.5)];
    m.oneSided(() => { m.skin(rows, S.team, { closed: false, crease: 5, mats: (r) => (r === 1 ? A.armourDark : r === 2 ? A.armour : S.team) }); for (const [i, n] of [[0, -1], [all.length - 1, 1]]) m.poly(rows.map((r) => r[i]), [-0.7, n * 0.7, 0], A.armourDark); });
}
function guns(m) {
    const AXIS = 3.9, dead = isWreck(m);
    small(m, () => m.round(FOOT, (n) => m.lathe(0, 0, [[FOOT, 0], [FOOT, 0.45], [FOOT - 0.25, 0.6], [2.7, 0.6], [2.6, 0.12]], A.armourDark, { n, bottom: null, open: true, top: S.gloom })));
    m.core(() => m.cyl(0, 0, 0, 0.6, FOOT, FOOT, A.armourDark, { n: 9, bottom: null }));
    tubOf(m);
    m.both((s) => {
        // Boxes of cartridges, chutes that lead them to the guns, bearings of the cradle
        small(m, () => { m.box(-1, 2.75, 0.6, 2.2, 3.9, 2.7, S.can, { bevel: 0.12 }); m.box(0.5, 2.2, 0.6, 1.9, 2.6, AXIS + 0.7, A.armourDark, { bevel: 0.1 }); });
        small(m, () => m.pipe([[0.6, 3.3, 2.6], [0.9, 3.2, 3.9], [1.6, 2.5, 4.5], [2, 1.7, 4.2]], 0.42, S.brass, { n: 4, open: true }));
        if (!(m.damaged && s > 0)) { m.push(); launcher(m, -2.6, 5, 2.4, { yaw: 1.1, up: 0.4 }); m.pop(); }
        U.weld(m, [2.52, 4.32, 0.6], [2.52, 4.32, 3.5]);
    });
    if (!dead) sitter(m, -1.5, 0, -2.4, { reach: [2.6, 5.6], hat: S.can, seen: true });
    m.part('barrel1', { parent: 'turret1', pivot: [1.2, 0, AXIS] });
    m.both(() => {
        m.core(() => m.box(-0.6, 0.8, AXIS - 0.5, 14, 1.7, AXIS + 0.4, S.iron));
        small(m, () => { m.box(-0.8, 0.75, AXIS - 0.75, 4.4, 1.85, AXIS + 0.6, S.iron, { bevel: 0.12 }); m.box(-0.2, 0.9, AXIS + 0.55, 3.6, 1.7, AXIS + 0.8, S.fitting, { bevel: 0.08 }); });
        U.handle(m, [-0.8, 1, AXIS + 0.3], [-0.8, 1, AXIS - 0.6], [-0.7, 0, 0], S.black, 0.15);
    });
    small(m, () => { m.box(3.9, -2.6, AXIS - 1.3, 4.3, 2.6, AXIS + 1.5, S.team, { bevel: 0.12 }); m.push().move(1.2, 0, AXIS).rotX(RIGHT).lathe(0, 0, [[0.5, -2.7], [0.5, 2.7]], S.bright, { n: 8, ...RING }).pop(); });
    // Ring to aim at whatever flies, on its foot between the guns
    tiny(m, () => { m.rod([2.8, 0, AXIS + 0.4], [2.8, 0, AXIS + 1.6], 0.1, S.fitting, { n: 4, ...RING }); m.push().move(2.8, 0, AXIS + 2.4).rotY(RIGHT).torus(0, 0, 0, 0.8, 0.07, S.fitting, { n: 14, k: 3 }).pop(); m.rod([2.8, -0.8, AXIS + 2.4], [2.8, 0.8, AXIS + 2.4], 0.04, S.fitting, { n: 3 }); m.rod([2.8, 0, AXIS + 1.6], [2.8, 0, AXIS + 3.2], 0.04, S.fitting, { n: 3 }); });
    m.part('tube1', { parent: 'barrel1', pivot: [4.3, 0, AXIS] });
    m.both((s) => {
        m.push().move(0, 1.3, 0); if (dead && s > 0) m.move(4.3, 0, AXIS).rotY(0.14).move(-4.3, 0, -AXIS);
        small(m, () => m.level(() => { turned(m, 4.2, 0, AXIS, [[0.58, 0], [0.58, 5.4]], S.shield, { n: 7, bottom: null }); turned(m, 9.5, 0, AXIS, [[0.3, 0], [0.27, 4.2], [0.5, 4.6], [0.5, 5.6]], S.iron, { n: 7, bottom: null, top: S.gloom }); }, () => {
            turned(m, 4.2, 0, AXIS, [[0.7, 0], [0.7, 0.4], [0.58, 0.5], [0.58, 5.2], [0.5, 5.4], [0.3, 5.45]], S.shield, { n: 13, ...RING, bands: [S.fitting, S.fitting, S.shield, S.fitting, S.fitting] });
            turned(m, 9.5, 0, AXIS, [[0.32, 0], [0.27, 4.1], [0.46, 4.35], [0.52, 5.6], [0.4, 5.6], [0.24, 4.6]], S.iron, { n: 10, open: true, bottom: null, top: S.gloom });
        }));
        m.pop();
    });
    m.both(() => m.point('muzzle1', 15.1, 1.3, AXIS));
    m.part('turret1');
}

// ---------------------------------------------------------------- crane for repairs
function repairs(m) {
    const [a, b, c] = [[-0.6, -1.3, 3.2], [6.8, -1.3, 8.6], [13.6, -1.3, 4.6]], way = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t), dead = isWreck(m);
    small(m, () => m.round(FOOT, (n) => m.lathe(0, 0, [[FOOT, 0], [FOOT, 0.45], [FOOT - 0.25, 0.62], [0, 0.62]], A.armourDark, { n, bottom: null })));
    m.core(() => m.cyl(0, 0, 0, 0.6, FOOT, FOOT, A.armourDark, { n: 9, bottom: null }));
    // Place of the mechanic: he stands in the ring behind his levers
    small(m, () => m.round(2, (n) => m.lathe(-1, 1.9, [[2, 0.6], [1.95, 0.9], [1.75, 0.9], [1.7, 0.66]], A.rail, { n, open: true, bottom: null, top: S.gloom })));
    if (!dead) sitter(m, -1.2, 1.9, -2.3, { reach: [3, 5.2], hat: A.warning, coat: A.jacket, vest: S.team, seen: true });
    small(m, () => m.extrude('y', [[1, 0.6], [2.6, 0.6], [2.4, 2.4], [1.7, 3], [1, 2.6]], 0.9, 3.3, A.sheet, { bevel: 0.14 }));
    tiny(m, () => { for (const [y, k] of [[1.3, S.redPaint], [2.1, S.black], [2.9, S.black]]) U.lever(m, 1.5, y, 2.6, 0.9, { lean: 0.1 * y, knob: k }); });
    // Winch, chest of tools, gas for the torch
    small(m, () => { m.box(-3.9, -3.6, 0.6, -1.9, 0.2, 2.9, S.team, { bevel: 0.16 }); m.box(2, -3.9, 0.6, 3.7, -0.2, 2, A.sheet, { bevel: 0.12 }); });
    U.studs(m, [-3.92, -3.2, 2.3], [-3.92, -0.2, 2.3], 5, [-1, 0, 0]);
    for (const [y, mat] of [[1, A.ceramic], [2.7, S.redPaint]]) lod(m, () => m.box(-4.4, y - 0.7, 0.6, -3, y + 0.7, 4.4, mat), () => m.lathe(-3.7, y, [[0.8, 0.6], [0.8, 3.8], [0.3, 4.6]], mat, { n: 7, bottom: null }), () => { m.lathe(-3.7, y, [[0.8, 0.6], [0.8, 3.7], [0.66, 4.2], [0.28, 4.45], [0.28, 4.9]], mat, { n: 11, bottom: null, smooth: true, bands: [mat, mat, mat, S.brass] }); m.lathe(-3.7, y, [[0.85, 2.2], [0.85, 2.6]], S.strap, { n: 11, ...RING }); });
    // Column that carries the arm
    m.both((s) => small(m, () => m.extrude('y', [[-2.2, 0.6], [1, 0.6], [0.4, 3.9], [-1.4, 3.9]], -1.3 * s + 0.95, -1.3 * s + 1.45, A.armour, { bevel: 0.1 })));
    m.part('barrel2', { parent: 'turret2', pivot: a });
    m.core(() => { m.beam(a, b, 1.3, 1.6, A.rail); m.beam(b, c, 1.1, 1.3, A.rail); });
    small(m, () => {
        // Two booms of box section; their joints turn on pins
        for (const [p, q, w, h] of [[a, b, 1.3, 1.6], [b, c, 1.05, 1.25]]) { const l = Math.hypot(q[0] - p[0], q[2] - p[2]); m.push().move(...p).rotY(Math.atan2(p[2] - q[2], q[0] - p[0])); m.extrude('y', [[-0.6, -h * 0.36], [l * 0.5, -h * 0.62], [l + 0.4, -h * 0.34], [l + 0.4, h * 0.34], [l * 0.4, h * 0.5], [-0.6, h * 0.36]], -w / 2, w / 2, A.rail, { bevel: 0.1 }); m.pop(); }
        for (const [p, r, w] of [[a, 0.55, 1.45], [b, 0.62, 1.1], [c, 0.42, 0.95]]) m.round(r, (n) => m.push().move(...p).rotX(RIGHT).lathe(0, 0, [[r, -w], [r, w]], S.fitting, { n: Math.max(6, n) }).pop());
    });
    U.piston(m, [1.9, -1.3, 2.4], way(a, b, 0.62), 0.42); small(m, () => { const [p, q] = [[...way(a, b, 0.7)], [...way(b, c, 0.32)]].map(([x, y, z]) => [x, y, z + 1]); m.rod(p, way(p, q, 0.55), 0.34, S.fitting, { n: 6 }).rod(p, q, 0.2, S.bright, { n: 6 }); });
    m.both((s) => U.hose(m, [[-2, -1.3 * s + 0.6, 3.2], [0.8, -1.3 * s + 0.85, 5], [4.2, -1.3 * s + 0.85, 7.5], [6.9, -1.3 * s + 0.95, 9.9], [9.4, -1.3 * s + 0.75, 7.9], [12.6, -1.3 * s + 0.6, 5.9]], 0.17, S.hose));
    // Head with the torch and a pair of tongs, a lamp that lights the work
    small(m, () => { m.box(c[0] - 0.7, c[1] - 0.7, c[2] - 1.6, c[0] + 0.7, c[1] + 0.7, c[2] - 0.2, A.armourDark, { bevel: 0.14 }); for (const s of [-1, 1]) { m.beam([c[0] - 0.2, c[1] + s * 0.6, c[2] - 1.4], [c[0] + 0.5, c[1] + s * 1.2, c[2] - 2.6], 0.36, 0.5, S.fitting); m.beam([c[0] + 0.5, c[1] + s * 1.2, c[2] - 2.5], [c[0] + 1, c[1] + s * 0.35, c[2] - 3.7], 0.3, 0.42, S.bright); } });
    turned(m, c[0] + 0.5, c[1], c[2] - 0.8, [[0.26, 0], [0.26, 1.2], [0.14, 1.9]], S.brass, { n: 7, bottom: null });
    if (!dead) m.ball(c[0] + 2.45, c[1], c[2] - 0.8, 0.24, SPARK, { n: 6, rows: 3 });
    m.point('muzzle2', c[0] + 2.4, c[1], c[2] - 0.8);
    m.part('turret2');
}

// ---------------------------------------------------------------- discharger
// Ribs of an insulator that grows thinner from r0 to r1 over the length l.
const ribs = (r0, r1, l, n) => Array.from({ length: n * 2 + 1 }, (_, i) => { const t = i / (n * 2), r = r0 + (r1 - r0) * t; return [i % 2 ? r : r * 0.72, l * t]; });
function discharger(m) {
    const AXIS = 4.4;
    foot(m);
    m.both(() => {
        const yoke = [[-2.8, 0.6], [2.4, 0.6], [1.2, AXIS + 1.1], [-1.6, AXIS + 1.1]];
        m.core(() => m.extrude('y', yoke, 2.9, 3.8, S.team));
        small(m, () => m.extrude('y', yoke, 2.9, 3.8, S.team, { bevel: 0.22 }));
        small(m, () => m.push().move(-0.2, 3.7, AXIS - 0.4).rotX(-RIGHT).lathe(0, 0, [[1, 0], [0.9, 0.35]], S.fitting, { n: 9, bottom: null }).pop());
        // Condensers behind, each with its ceramic head, and the bars that join them
        { const y = 1.6; small(m, () => m.level(() => m.lathe(-3.5, y, [[1.05, 0.6], [1.05, 2.8], [0.4, 3.7]], A.sheet, { n: 7, bottom: null }), () => { m.lathe(-3.5, y, [[1.1, 0.6], [1.1, 2.6], [0.9, 2.85]], A.sheet, { n: 13, bottom: null }); m.lathe(-3.5, y, ribs(0.55, 0.36, 1.2, 3).map(([r, z]) => [r, z + 2.85]), A.ceramic, { n: 9, bottom: null }); })); }
        U.hose(m, [[-3.5, 1.6, 4], [-4.1, 1.5, 4.9], [-3.6, 1, 5.3], [-2.8, 0.7, 5.1]], 0.2, A.copper);
    });
    m.part('barrel3', { parent: 'turret3', pivot: [-0.2, 0, AXIS] });
    lod(m, () => turned(m, -3.2, 0, AXIS, [[1.6, 0], [2.3, 1], [2.3, 4], [0.9, 10], [1.4, 11.5], [0.8, 13.6]], A.armour, { n: 6 }),
        () => { turned(m, -3.2, 0, AXIS, [[1.2, 0], [2.1, 0.6], [2.3, 1.2], [2.3, 3.8], [1.9, 4.4]], A.armour, { n: 10 }); turned(m, 1.2, 0, AXIS, ribs(1.7, 1, 6, 4), A.ceramic, { n: 9, ...RING }); },
        () => { turned(m, -3.2, 0, AXIS, [[0.8, -0.1], [1.4, 0.1], [2.1, 0.6], [2.3, 1.2], [2.3, 1.7], [2.05, 1.8], [2.05, 2], [2.3, 2.1], [2.3, 2.6], [2.05, 2.7], [2.05, 2.9], [2.3, 3], [2.3, 3.8], [1.9, 4.4]], A.armour, { n: 18 }); turned(m, 1.2, 0, AXIS, ribs(1.75, 1, 6, 6), A.ceramic, { n: 15, ...RING }); });
    small(m, () => {
        // Winding between housing and insulator, ring of polished metal, electrode
        turned(m, 0.9, 0, AXIS, [[2, 0], [2, 0.9]], A.copper, { n: 12, bottom: null });
        m.push().move(7.6, 0, AXIS).rotY(RIGHT); m.level(() => m.torus(0, 0, 0, 1.5, 0.5, S.bright, { n: 9, k: 4 }), () => m.torus(0, 0, 0, 1.5, 0.5, S.bright, { n: 18, k: 7 })); m.pop();
        turned(m, 7, 0, AXIS, [[1.2, 0], [1.2, 0.5], [0.4, 0.7], [0.3, 2.6]], S.brass, { n: 9 });
        for (let i = 0; i < 3; i++) m.push().move(7.6, 0, AXIS).rotX((i * Math.PI * 2) / 3 + 0.5).pipe([[0.2, 0, 1.5], [1.6, 0, 1.6], [2.6, 0, 0.9]], 0.13, S.brass, { n: 5 }).pop();
    });
    m.ball(10, 0, AXIS, 0.75, isWreck(m) ? S.gloom : SPARK, { n: 8, rows: 5 });
    m.point('muzzle3', 10.8, 0, AXIS);
    m.part('turret3');
}

/** The ring at p with all four, and the animation by which the game chooses one. */
export function turrets(m, p) {
    const all = [rockets, guns, repairs, discharger], names = all.map((_, i) => `turret${i || ''}`);
    all.forEach((draw, i) => { m.push().move(...p); m.part(names[i], { parent: 'body', pivot: [0, 0, 0] }); draw(m); m.pop(); });
    m.part('body');
    m.anim('turretNo', { kind: 'frames', parts: names, seconds: 4 });
}
