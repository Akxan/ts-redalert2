// Heavy tank of the red side in the scale of life: 6.3 x 3.4 x 2.5 m, cast dome, 125 mm gun, five wheels on each side. Units of 12.5 cm.
// Order: running gear, hull, turret, gun, then what is cut into the hull. What a fight leaves of it stands where the thing itself is drawn.
import { G, M, S, facing, lod, onCasting, onto, oval, shell, slope, small, tiny, upon } from '../lib/gear.mjs';
import { circle } from '../lib/Model.mjs';
import { add, lerp, norm, scale, sub } from '../lib/math.mjs';
import { bent, breach, scar, tongue } from '../lib/wreck.mjs';

const RIGHT = Math.PI / 2, RING = { open: true, bottom: null };
const DECK = 12.6, SHELF = 10.8, SIDE = 8.1, EDGE = 13.4, MIDDLE = 0.6, AXIS = 15.4, ROOF = 18.95;
const NOSE = [22.9, 8.2], BROW = [16, DECK], TAIL = [-21.5, 12], WAIST = [-7, DECK];
// The dome: height, half length, half width, middle, outline (2 = ellipse)
const DOME = [[12.9, 9.4, 8.8, 0.6, 2.1], [13.6, 10.8, 9.9, 0.6, 2.1], [14.8, 11.9, 10.8, 0.6, 2.1], [16.1, 11.3, 10.3, 0.5, 2.1], [17.3, 9.7, 9, 0.3, 2.1], [18.2, 7.8, 7.5, 0, 2.1], [18.7, 6.2, 6.3, -0.2, 2.1]];
const rect = (x0, y0, x1, y1) => (k) => [[x0 - k, y0 - k], [x1 + k, y0 - k], [x1 + k, y1 + k], [x0 - k, y1 + k]];

// Darker than the plates in front, or the drums would be the brightest thing of the whole tank from behind.
const DRUM = M.paint('team:3.5');
const isWreck = (m) => m.state === 'wreck';

function hull(m) {
    m.part('body', { parent: null });
    m.extrude('y', [[-20.3, 3.5], [18.5, 3.5], NOSE, BROW, WAIST, TAIL, [-21.9, 4.9]], -SIDE, SIDE, S.armour, { sides: [S.armourDark, S.armourDark, S.armour, S.armour, S.armour, S.armour, S.armourDark] });
    // Race of the turret
    m.detail(() => m.level(() => m.lathe(MIDDLE, 0, [[10.2, DECK - 0.1], [9.2, DECK + 0.3]], S.fitting, { n: 16, ...RING }), () => m.lathe(MIDDLE, 0, [[10.2, DECK - 0.1], [10.1, DECK + 0.26], [9.2, DECK + 0.3]], S.fitting, { n: 28, ...RING })));
    if (isWreck(m)) m.poly(circle(MIDDLE, 0, 9.3, 20).map(([x, y]) => [x, y, DECK + 0.05]), [0, 0, 1], S.gloom);
    slope(m, BROW, NOSE, (l) => {
        scar(m, 'here', 4.6, 6.1, 0.27, 3, 0.4); scar(m, 'here', 6.4, -5, 0.27, 2.2, -0.5);
        G.plate(m, -0.1, -8.35, -0.4, l + 0.1, 8.35, 0.26, S.armour, { bevel: 0.14 });
        G.seam(m, [[-0.12, -8.2, 0.02], [-0.12, 8.2, 0.02]]);
        m.both((s) => {
            // Board that throws the water off, two sheets that meet in the middle, held by gussets
            m.prism([[2.75, 0], [1.05, 7.9], [0.8, 7.9], [2.5, 0]], 0.2, 1.5, S.armour);
            small(m, () => { for (const y of [1.6, 4.4, 7]) { const x = 2.5 - y * 0.215; m.extrude('y', [[x - 1.05, 0.24], [x + 0.02, 0.24], [x + 0.02, 1.3]], y - 0.06, y + 0.06, S.armour); } });
            G.weld(m, [2.78, 0, 0.27], [1.08, 7.9, 0.27]);
            // Hooks on the lower edge, opening upwards
            m.push().move(6.7, 5.6, 0.26).rotY(-RIGHT); G.towHook(m, 0, 0, 0); m.pop();
        });
        // Six spare links across, below two bars with bolts
        small(m, () => {
            m.push().move(7.85, -3.6, 0.27).rotZ(RIGHT);
            G.chain(m, [[0, 0.24], [m.damaged ? 4.8 : 7.2, 0.24]], 0, 4.6, { horns: 0 });
            for (const y of [1.05, 3.55]) { m.box(-0.45, y - 0.17, 0, 7.65, y + 0.17, 0.74, S.fitting, { bevel: 0.07 }); }
            m.pop();
        });
        G.bolts(m, [-3.86, 3.86].flatMap((y) => [4.3, 6.8].map((x) => [x, y, 1.01])), [0, 0, 1], 0.15);
    });
    G.seam(m, [[18.52, -8, 3.52], [18.52, 8, 3.52]]);
    m.both((s) => {
        G.seam(m, [[18.5, SIDE, 3.6], [22.9, SIDE, 8.2]]);
        // Lamps on pedestals that stand on the slanted plate
        const lamp = 19.5, foot = 10.62;
        small(m, () => m.extrude('y', [[lamp - 1.3, foot - 0.1], [lamp + 0.8, foot - 0.1], [lamp + 0.8, foot - 0.86], [lamp - 1.3, foot + 0.5 - 0.1]], 5.6, 7, S.armour));
        G.headlamp(m, lamp, 6.3, foot + 1.52, 0.8, { broken: m.damaged && (s < 0 || isWreck(m)) });
        // Side of the hull above the shelf, housing of the gear wheels at the rear
        G.seam(m, [[-21.4, SIDE + 0.02, 11.9], [-7, SIDE + 0.02, DECK - 0.05], [15.9, SIDE + 0.02, DECK - 0.05]]);
        small(m, () => m.push().move(-20.8, SIDE - 0.1, 5.7).rotX(-RIGHT) && m.round(2.2, (n) => m.lathe(0, 0, [[2.1, 0], [2, 0.4], [1.3, 0.7]], S.armourDark, { n, ...RING, bottom: S.armourDark })) && m.pop());
        shelf(m, s);
        stern(m, s);
    });
    if (!isWreck(m)) log(m, [-23.3, -5.7, 6.6], [-23.3, 5.7, 6.6], 0.95);
    engine(m);
}

// Sheet above the belt with everything that lies on it.
function shelf(m, s) {
    const sheet = (x0, x1, more) => bent(m, isWreck(m) ? 0.5 : 0, () => G.fender(m, { x0, x1, y0: SIDE, y1: EDGE, z: SHELF, front: 4.6, rear: 2.4, drop: 2, mat: S.team, ...more }), { seed: s + 2 });
    if (!m.damaged) sheet(-20.6, 19.4);
    // Torn open: on the right in front of the tank's middle, on the left the flap in front is gone
    else if (s > 0) {
        sheet(-20.6, 2.6, { front: 0, brackets: 3, ribs: 4 }); sheet(11.4, 19.4, { rear: 0, brackets: 1, ribs: 1 });
        tongue(m, 2.6, 1, SIDE + 0.4, EDGE, SHELF, 3, [0.6, 2.6], S.team); tongue(m, 11.4, -1, SIDE + 0.3, EDGE, SHELF, 2.2, [0.4, 1.3], S.team, { seed: 4 });
    } else { sheet(-20.6, 19.4, { front: 0 }); tongue(m, 19.4, 1, SIDE, EDGE, SHELF, 2.6, [-1.2, 0.7], S.team, { seed: 7 }); }
    if (!m.damaged || s < 0) G.mudFlap(m, -22.9, 10.7, SHELF - 1.9, 4.6, 2.4);
    if (s > 0) {
        fuelCell(m, -20, -13.9); fuelCell(m, -13.3, -7.2);
        G.hose(m, [[-14.6, 9.6, SHELF + 2], [-13.6, 9.5, SHELF + 2.75], [-12.6, 9.6, SHELF + 2]], 0.14, S.hose);
        breach(m, [-10.3, 13, SHELF + 1.1], '+y', 1.15);
        G.stowage(m, 10.6, 8.9, SHELF, 17.4, 12.9, SHELF + 2, { lids: 1, ajar: [m.damaged ? 2 : 0] });
        G.tools(m, 'top', -5.6, 9.6, SHELF, ['jack'], {}); if (!m.damaged) G.tools(m, 'top', 1.4, 9.3, SHELF, ['shovel', 'axe', 'bar'], { gap: 1.25 });
    } else {
        louvres(m, -18, -12, 9.4, 13.9, SHELF, SHELF + 2);
        breach(m, [-15.6, 11.2, SHELF + 2], 'top', 1.4, { seed: 3 });
        G.stowage(m, -11.2, 8.9, SHELF, -3.4, 12.9, SHELF + 2, { lids: 2, ajar: isWreck(m) ? [2.2, 1.2] : [] });
        G.stowage(m, 12.2, 8.9, SHELF, 18, 12.9, SHELF + 1.8, { lids: 1, ajar: isWreck(m) ? [1.7] : [] });
        if (!m.damaged) G.tools(m, 'top', 2, 9.3, SHELF, ['sledge', 'saw', 'pick'], { gap: 1.3 });
    }
}
// Flat fuel tank with rounded edges, held by two straps, a cap on top.
function fuelCell(m, x0, x1, y0 = 8.7, y1 = 13, z = SHELF, h = 2.1) {
    const mat = S.armour;
    m.core(() => m.box(x0, y0, z, x1, y1, z + h, mat));
    small(m, () => {
        m.level(() => m.box(x0, y0, z, x1, y1, z + h, mat, { bevel: 0.4 }), () => m.rounded(x0, y0, z, x1, y1, z + h, 0.5, mat, { n: 2, edge: 0.42, steps: 2 }));
        for (const q of [0.2, 0.8]) { const x = x0 + (x1 - x0) * q; m.box(x - 0.2, y0 - 0.07, z, x + 0.2, y1 + 0.07, z + h + 0.07, S.fitting, { bevel: 0.07 }); m.fine(() => m.box(x - 0.32, y1 + 0.05, z + 0.55, x + 0.32, y1 + 0.24, z + 1.15, S.bright, { bevel: 0.05 })); }
        const x = (x0 + x1) / 2;
        m.round(0.5, (n) => m.lathe(x, y0 + 1.2, [[0.62, z + h - 0.02], [0.6, z + h + 0.16], [0.46, z + h + 0.18], [0.44, z + h + 0.36]], S.fitting, { n: n + 2, bottom: null }));
        m.fine(() => { m.box(x - 0.42, y0 + 1.12, z + h + 0.36, x + 0.42, y0 + 1.28, z + h + 0.46, S.bright); for (const y of [y0 + 2.3, y1 - 0.9]) m.extrude('x', [[y - 0.22, z + h], [y - 0.1, z + h + 0.09], [y + 0.1, z + h + 0.09], [y + 0.22, z + h]], x0 + 1.9, x1 - 1.9, mat); });
    });
}
// The engine blows out through the left shelf: a box whose outer side is a row of slats.
function louvres(m, x0, x1, y0, y1, z0, z1) {
    m.core(() => m.box(x0, y0, z0, x1, y1, z1, S.armour));
    const x = (x0 + x1) / 2, w = (x1 - x0) / 2, h = (z1 - z0) / 2, deep = 1.3;
    small(m, () => {
        m.box(x0, y0, z0, x1, y1 - deep, z1, S.armour, { bevel: 0.12 });
        onto(m, '+y', x, y1, z0 + h, () => {
            const plan = (k) => [[-w - k, -h - k], [w + k, -h - k], [w + k, h + k], [-w - k, h + k]];
            shell(m, plan, [[-0.05, -deep - 0.3], [0, -0.08], [-0.08, 0], [-0.26, 0], [-0.26, -deep + 0.1]], S.armour, { mats: (r) => (r === 3 ? S.gloom : S.armour), crease: 5 });
            m.poly(plan(-0.26).map(([a, b]) => [a, b, -deep + 0.1]), [0, 0, 1], S.gloom);
            for (let i = 0; i < 4; i++) { const v = -h + 0.36 + i * ((2 * h - 0.6) / 4), at = (k, d) => [[-w + 0.24, v + k, d], [w - 0.24, v + k, d]], [A, B] = at(0, -0.04), [C, D] = at(0.34, -0.62); m.poly([A, B, D, C], [0, 1, 1], S.fitting); m.poly([A, B, D, C], [0, -1, -1], S.gloom); m.fine(() => { const [E, F] = at(-0.09, -0.04); m.poly([A, B, F, E], [0, 0, 1], S.bright); }); }
        });
    });
    G.bolts(m, [[x0 + 0.4, y0 + 0.4, z1], [x1 - 0.4, y0 + 0.4, z1], [x0 + 0.4, y1 - deep - 0.4, z1], [x1 - 0.4, y1 - deep - 0.4, z1]]);
    m.point('exhaust', x, y1 + 0.4, z0 + h);
}
// Two drums across the stern on cradles, hooks, lamps.
function stern(m, s) {
    const X = -24.35, Z = 9.95, r = 2.32;
    // The left one burns first, the right one only gets its dents
    if (!isWreck(m) || s > 0) bent(m, isWreck(m) ? 0.8 : 0, () => G.fuelDrum(m, [X, 0.3, Z], [X, 7.3, Z], r, { mat: DRUM, straps: m.damaged ? 2 : 3 }), { size: 3 });
    if (s < 0 && !isWreck(m)) breach(m, [X - 1.4, 4.2, Z + 1.85], [-0.6, 0, 0.8], 0.95, { seed: 5 });
    small(m, () => {
        const arc = (q, n) => Array.from({ length: n + 1 }, (_, i) => { const a = -2.9 + (2.5 * i) / n; return [X + q * Math.cos(a), Z + q * Math.sin(a)]; });
        const cradle = (n) => [[-21.6, Z - 0.6], ...arc(r + 0.12, n).reverse(), ...arc(r + 0.62, n), [-21.8, Z - 3.2]];
        for (const y of [1.5, 6.1]) m.level(() => m.extrude('y', cradle(2), y - 0.2, y + 0.2, S.fitting), () => m.extrude('y', cradle(5), y - 0.2, y + 0.2, S.fitting));
    });
    G.towHook(m, -21.8, 7, 6.6, { side: '-x' });
    small(m, () => m.box(-22.7, 11.4, SHELF - 2.1, -22.4, 13, SHELF - 0.2, S.fitting));
    G.tailLamp(m, -22.7, 12.2, SHELF - 0.7);
    G.seam(m, [[-21.92, SIDE + 0.04, 5], [-21.56, SIDE + 0.04, 11.9]]);
}
// Trunk that helps out of the mud, on two straps.
function log(m, a, b, r) {
    const bark = M.make((o, s, t) => M.set(o, 'wood:4', 0.88 + (M.mod(s * 0.9 + Math.sin(t * 0.8), 1) < 0.3 ? 0 : 0.2)), { edge: 0.3, kind: 'wood', surface: 'none' }), rings = M.make((o, s, t, w, h) => M.set(o, M.mod(Math.hypot(s - w / 2, t - h / 2), 0.4) < 0.17 ? 'timber:3.4' : 'timber:5'), { edge: 0.4, kind: 'wood', surface: 'none' });
    m.round(r, (n) => m.rod(a, b, r, bark, { n: n + 2, top: rings, bottom: rings }));
    small(m, () => { for (const t of [0.2, 0.8]) { const p = lerp(a, b, t), d = scale(norm(sub(b, a)), 0.25); m.round(r, (n) => m.rod(sub(p, d), add(p, d), r + 0.09, S.strap, { n: n + 2, ...RING })); m.extrude('y', [[-21.6, p[2] - 0.2], [-21.6, p[2] + 0.5], [p[0], p[2] + 0.1], [p[0], p[2] - 0.1]], p[1] - 0.12, p[1] + 0.12, S.fitting); } });
}
// Deck of the engine: covers with hinges, the way in and out of the cooling air.
function engine(m) {
    slope(m, TAIL, WAIST, (l) => {
        G.plate(m, 5.8, -7.4, -0.05, 10.3, 0.2, 0.24, S.armour, { bevel: 0.1 });
        G.plate(m, 11, -7.4, -0.05, 14.2, 7.4, 0.24, S.armour, { bevel: 0.1 });
        G.engineGrille(m, 5.9, 1.1, 10.2, 7.2, 0, { across: 'y', pitch: 0.72, bars: 2, deep: 2 });
        G.engineGrille(m, 0.9, -7.2, 4.9, 1.6, 0, { across: 'y', pitch: 0.72, bars: 3, deep: 2 });
        G.fanGrille(m, 2.9, 4.8, 0, 2);
        small(m, () => {
            for (const y of [-6.2, -1]) m.box(10.1, y - 0.5, 0.2, 11.2, y + 0.5, 0.42, S.fitting, { bevel: 0.06 });
            m.round(0.8, (n) => m.lathe(8.2, -5.6, [[0.85, 0.2], [0.8, 0.44], [0.66, 0.46], [0.62, 0.6]], S.fitting, { n: n + 2, bottom: null }));
        });
        for (const x of [6.7, 9.4]) G.handle(m, [x, -4.1, 0.24], [x, -2.5, 0.24], [0, 0, 0.5], S.fitting, 0.1);
        for (const y of [-7.1, -0.1]) G.studs(m, [6.2, y, 0.24], [9.9, y, 0.24], 5);
        for (const x of [11.4, 13.8]) G.studs(m, [x, -7, 0.24], [x, 7, 0.24], 11);
        if (!m.damaged) G.towCable(m, [[0.7, 2.2, 0.16], [5.4, 0.6, 0.16], [5.3, -4, 0.16], [5.3, -7.2, 0.16], [3, -7.75, 0.16], [0.6, -7.7, 0.16]], { clamps: 4 });
        if (isWreck(m)) { breach(m, [12.6, 3.6, 0.24], 'top', 2.6, { seed: 2 }); breach(m, [8.2, -5, 0.24], 'top', 2, { seed: 8 }); }
    });
    // Torn from its clamps the rope hangs down over the side
    if (m.damaged) G.towCable(m, [[-19.6, 1.8, 12.3], [-16.4, -1, 12.5], [-13.6, -5.4, 12.6], [-11.7, -8.4, 13], [-11.6, -12.6, 11.4], [-11.6, -14, 10.2], [-11.8, -14.2, 5.4], [-12.6, -14.1, 3]]);
}

// One slab of the armour hung in front of the dome, between two angles, flat outside.
function slab(m, a, b, mat) {
    const at = (t, k, z) => { const { p, n } = onCasting(DOME, t, 14.7), h = norm([n[0], n[1], 0]); return [p[0] + h[0] * k, p[1] + h[1] * k, z]; };
    const cut = [[-0.2, 14.2], [1.7, 14.05], [2.15, 14.4], [2.1, 16.2], [1.2, 17.05], [-1.2, 17.3]];
    m.level(() => m.loft([a, b].map((t) => cut.map(([k, z]) => at(t, k, z))), mat, { crease: 10 }), () => {
        const e = 0.012, inner = cut.map(([k, z], i) => [k + (i === 0 || i === 5 ? 0 : -0.09), z + (z < 15 ? 0.08 : -0.08)]);
        m.loft([[a, inner], [a + e, cut], [b - e, cut], [b, inner]].map(([t, list]) => list.map(([k, z]) => at(t, k, z))), mat, { crease: 10 });
    });
    const mid = (a + b) / 2, out = onCasting(DOME, mid, 14.7).n;
    G.bolts(m, [[a, 0.18], [b, -0.18]].flatMap(([t, d]) => [14.75, 15.9].map((z) => at(t + d * 0.42, 2.13, z))), [out[0], out[1], 0.04], 0.15);
    return { p: at(mid, 2.14, 15.3), n: [out[0], out[1], 0.03] };
}

function turret(m) {
    m.part('turret', { parent: 'body', pivot: [MIDDLE, 0, DECK] });
    G.casting(m, DOME, S.castArmour, { n: 34 });
    const cast = (fn) => m.oneSided(() => m.surface('cast', fn));
    // Collars of the two hatches, poured with the dome
    cast(() => { for (const [y, r] of [[-3.3, 3.55], [3.4, 3.35]]) m.detail(() => m.level(() => m.lathe(-1.2, y, [[r + 0.3, 17.2], [r - 0.1, ROOF], [2.2, ROOF]], S.castArmour, { n: 12, ...RING }), () => m.lathe(-1.2, y, [[r + 0.4, 17.2], [r + 0.1, 18.6], [r - 0.15, ROOF], [2.2, ROOF]], S.castArmour, { n: 22, ...RING }))); });
    // Housing of the gun: a hood that grows out of the roof and the cheeks of the dome, inside it the dark. Rows: x, half width, half height
    const hood = (n, rows, mat, opt) => m.skin(rows.map(([x, w, h = w]) => oval(0, 0, w, h, 3, n, 0).map(([a, b]) => [x, a, 15.75 + b])), mat, { crease: 40, ...opt });
    cast(() => lod(m, () => { hood(8, [[6, 2.8, 2.6], [12.9, 2.8]], S.castArmour); m.poly(oval(0, 0, 2.8, 2.8, 3, 8, 0).map(([a, b]) => [12.9, a, 15.75 + b]), [1, 0, 0], S.gloom); }, () => hood(12, [[4.8, 4.5, 2.7], [8, 3.6, 2.95], [12.9, 2.68]], S.castArmour), () => hood(22, [[4.8, 4.7, 2.7], [7.2, 3.95, 2.97], [9.4, 3.25, 2.95], [11.4, 2.88, 2.85], [12.62, 2.76], [12.9, 2.54]], S.castArmour)));
    small(m, () => m.level(() => hood(12, [[12.9, 2.68], [12.9, 2.18], [10, 2.18]], S.gloom, { mats: (r) => (r ? S.gloom : S.castArmour) }), () => hood(22, [[12.9, 2.54], [12.86, 2.18], [10, 2.18]], S.gloom, { mats: (r) => (r ? S.gloom : S.castArmour) })));
    small(m, () => m.poly(oval(0, 0, 2.18, 2.18, 3, 12, 0).map(([a, b]) => [10, a, 15.75 + b]), [1, 0, 0], S.gloom));

    m.both((s) => {
        // Three slabs of armour in front on each side, with gaps
        const gone = (i) => m.damaged && (s > 0 ? i === 2 : isWreck(m) && i === 0), place = [[0.36, 0.67], [0.69, 0.99], [1.01, 1.3]].map(([a, b], i) => gone(i) || slab(m, a, b, S.team));
        facing(m, place[1].p, place[1].n, () => { G.marking(m, 'here', 0, 0, 0, 2.3); if (s > 0) scar(m, 'here', 0.7, -0.5, 0.02, 2.4, 0.5); else scar(m, 'here', -1, 0.6, 0.02, 1.6, -0.4); });
        if (!gone(2)) facing(m, place[2].p, place[2].n, () => G.marking(m, 'here', 0, 0, 0, 1.5, { text: '307' }));
        else { const { p, n } = onCasting(DOME, 1.17, 15.3); breach(m, p, n, 1.5, { mat: S.fitting, thick: 0.7, seed: 6 }); }
        // What hit the right cheek took the smoke launchers with it
        if (!gone(2)) G.smokeLaunchers(m, 1, 11.2, 15.5, { n: 4, yaw: 0.8, spread: 0.6, up: 0.55 });
        const rail = [1.95, 2.2, 2.45].map((t) => { const { p, n } = onCasting(DOME, t, 15.8); return { p: add(p, scale(n, 0.85)), n }; });
        if (!gone(2)) G.handrail(m, rail.map((q) => q.p), { posts: 3, up: scale(rail[1].n, -1) });
        for (const t of gone(2) ? [2.5] : [0.95, 2.5]) { const { p, n } = onCasting(DOME, t, 17.75); G.eye(m, ...p, n, 0.42); }
    });
    // Openings beside the gun: the machine gun on the right, the telescope on the left
    for (const [t, z, r] of [[0.265, 15, 0.42], [-0.265, 16, 0.5]]) { const { p, n } = onCasting(DOME, t, z); small(m, () => upon(m, p, norm([n[0], n[1] * 0.6, 0.12]), () => { m.level(() => m.lathe(0, 0, [[r + 0.45, -0.6], [r + 0.35, 0.4]], S.castArmour, { n: 7, bottom: null, top: t > 0 ? S.gloom : S.optic }), () => m.lathe(0, 0, [[r + 0.45, -0.7], [r + 0.38, 0.35], [r + 0.2, 0.45], [r, 0.45], [r * 0.9, -0.4]], S.castArmour, { n: 11, bottom: null, bands: [S.castArmour, S.castArmour, S.castArmour, S.gloom], top: t > 0 ? S.gloom : S.optic })); if (t > 0) m.rod([0, 0, -0.4], [0, 0, 0.95], 0.17, S.iron, { n: 6, top: S.gloom }); })); }

    // Commander left, loader right with the heavy machine gun on a ring
    G.hatch(m, -1.2, -3.3, ROOF, 2.15, { name: 'hatch0', blocks: 5, ajar: isWreck(m) ? 1.5 : 0 });
    G.hatch(m, -1.2, 3.4, ROOF, 2.05, { name: 'hatch1', inside: 'ladder', ajar: isWreck(m) ? 1.6 : m.damaged ? 1.75 : 0 });
    G.machineGun(m, -1.2, 3.4, ROOF, { ring: 2.75, yaw: isWreck(m) ? 0.8 : 0.06, up: isWreck(m) ? -0.3 : 0.04, high: 0.75 });
    G.sight(m, 4.1, -3.3, 18.2, { w: 1.7, d: 1.6, h: 1.35 });
    G.headlamp(m, 2.7, -1.1, ROOF + 1, 0.62, { guard: false, point: false });
    // Search light that the gunner uses, on a post right of the gun
    small(m, () => { m.lathe(9.2, 4.5, [[0.75, 15.4], [0.62, 16.3]], S.fitting, { n: 8, bottom: null }); });
    G.headlamp(m, 9.7, 4.5, 18.7, 1.3, { guard: false, point: false });
    // Ventilator, aerial, sockets
    small(m, () => m.round(1.3, (n) => m.lathe(-5.2, 0.1, [[1.15, 18.2], [1.15, 18.85], [1.5, 18.9], [1.4, 19.2], [0, 19.6]], S.castArmour, { n: n + 2, ...RING })));
    { const { p } = onCasting(DOME, 3.75, 17.7); small(m, () => m.lathe(p[0], p[1], [[0.85, p[2] - 0.8], [0.8, p[2] + 0.35], [0.4, p[2] + 0.4]], S.castArmour, { n: 9, bottom: null })); if (!isWreck(m)) G.aerial(m, p[0], p[1], p[2] + 0.4, m.damaged ? 9 : 19, { lean: m.damaged ? 0.3 : 0.04 }); }
    bustle(m);
    if (isWreck(m)) m.poly(circle(MIDDLE, 0, 9.2, 20).map(([x, y]) => [x, y, 12.95]), [0, 0, -1], S.gloom);
}
// Box behind the dome that follows its curve, on it a rolled canvas and the pipe through which the engine breathes under water.
function bustle(m) {
    const plan = [[-9.6, -6.6], [-13.4, -6.2], [-14.9, -4.6], [-14.9, 4.6], [-13.4, 6.2], [-9.6, 6.6], [-10.9, 3.4], [-11.4, 0], [-10.9, -3.4]];
    m.core(() => m.prism(plan, 14.2, 17.1, S.armour));
    small(m, () => {
        m.prism(plan, 14.2, 16.7, S.armour);
        m.prism(plan.map(([x, y]) => [x - 0.08, y * 1.015]), 16.55, 17.1, S.armour, { bevel: 0.12 });
        onto(m, '-x', -14.9, 0, 15.6, () => { for (const u of [-3, 0, 3]) { m.box(u - 0.2, 0.2, 0, u + 0.2, 1.2, 0.2, S.fitting); m.fine(() => m.box(u - 0.32, 0, 0, u + 0.32, 0.3, 0.16, S.bright)); } });
        for (const y of [-4, 4]) m.beam([-10.6, y, 13.7], [-14.6, y, 14.1], 0.4, 0.3, S.fitting);
    });
    G.marking(m, '-x', -14.9, 0, 15, 1.5, { text: '307', color: 'ink:4' });
    if (isWreck(m)) return;
    G.tarpaulin(m, [-12.3, -5.2, 18.05], [-12.3, 5.2, 18.05], 0.95, { straps: 3 });
    small(m, () => { m.round(0.7, (n) => m.rod([-14.1, -5.6, 17.8], [-14.1, 5, 17.8], 0.68, S.armourDark, { n: n + 3 })); for (const y of [-3.4, 3.4]) m.box(-14.95, y - 0.2, 17.05, -11.2, y + 0.2, 17.3, S.fitting); m.round(0.7, (n) => m.push().move(-14.1, 5, 17.8).rotX(-RIGHT).lathe(0, 0, [[0.62, -0.02], [0.8, 0.02], [0.8, 0.3], [0.6, 0.35]], S.fitting, { n: n + 3 }).pop()); });
}

function gun(m) {
    m.part('barrel', { parent: 'turret', pivot: [9.6, 0, AXIS] });
    G.gaiter(m, 13.9, 10.4, 0, AXIS, 2.9, 2.9, { folds: 4, grow: 1.34 });
    m.push().move(0, 0, AXIS).rotY(RIGHT);
    small(m, () => m.round(1.4, (n) => m.lathe(0, 0, [[1.5, 13.6], [1.66, 13.75], [1.66, 14.25], [1.3, 14.4], [1.2, 15]], S.castArmour, { n: n + 6, ...RING })));
    G.boltRing(m, 0, 0, 14.33, 1.44, 10, 0.12);
    m.pop();
    G.gunBarrel(m, 13.8, 39.6, 0, AXIS, 0.64, { root: 1.04, sleeve: 0.4, evacuator: 0.5, recoil: true });
}

export function rhino(m) {
    G.track((m.part('body', { parent: null }), m), { x0: -23.6, x1: 24, y: 10.56, w: 4.64, h: 9, wheels: [14.6, 6.2, -0.7, -7.6, -14.5], r: 3.24, teeth: 13, lift: [0.5, 0.2], ...(isWreck(m) ? { lost: ['L'], shed: ['L', 'R'], fallen: { L3: [-9, 21] } } : m.damaged && { shed: ['R1'] }) });
    if (isWreck(m)) {
        // The left belt has come off and lies beside the tank, its end thrown over itself
        m.part('trackL0');
        m.push().move(0, -16.6).rotZ(0.05);
        G.chain(m, [[27, 0.42], [14, 0.42], [2, 0.42], [-13, 0.42], [-17.6, 0.6], [-18.8, 1.5], [-17.4, 2.2], [-13, 1.6], [-8, 1.35], [-3, 1.35]], -2.3, 2.3);
        m.pop();
    }
    hull(m);
    turret(m);
    gun(m);
    m.part('body');
    // Hatch of the driver: it turns away to the left below the slabs of the turret
    G.hatch(m, 13.3, -4.1, DECK, [3.4, 4.4], { name: 'hatch2', yaw: Math.PI, swing: true, deep: 7.6, ajar: isWreck(m) ? 1.8 : 0 });
    for (const [y, a] of [[-3, 0.1], [-5.2, -0.35]]) G.periscope(m, 15.5, y, DECK, a);
    small(m, () => m.round(1.1, (n) => m.lathe(13.4, 4.6, [[1, DECK - 0.05], [1, DECK + 0.35], [1.25, DECK + 0.4], [1.2, DECK + 0.6], [0, DECK + 0.95]], S.armour, { n: n + 3, ...RING, smooth: true })));
    m.point('smoke', -14, 0, 12.6).point('fire', -13, -3, 12.4).point('fire', 3, 9, 12).point('wound', 10, 8, 11).point('wound', -10, -8, 11);
    m.both(() => m.point('tow', 22.4, 5.6, 9).point('dust', -21, 10.6, 0.2).point('trail', -16, 10.6, 0));
    m.both(() => m.point('tow', -22.4, 7, 6.6));
}
