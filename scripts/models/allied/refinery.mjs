// GAREFN, ore refinery of the Allies, 20 x 15 m. A miner backs into the dock and tips its load into the trough; a belt of steel pans carries it up into the crusher,
// a bucket elevator lifts it into the bin on the roof. From there it falls through a chute into the ball mill on the north side, runs as golden mud into the
// basin with the rake, is kept in the white tank and melted in the glass hall, whose bars wait on pallets for the lorry. Fumes: scrubber and stack, gas: flare.
import { H, M, MAT, TAU, TEAM } from '../lib/house.mjs';
import { G } from '../lib/gear.mjs';
import { hash, noise3 } from '../lib/noise.mjs';
import { frames as pictures } from './common.mjs';

// Yard and floors, the houses, the bin (middle, rim), elevator, mill (x0, x1, y, z, r), tank, basin, flare, scrubber, stack.
const YARD = 0.8, FLOOR = 1.2, EAVES = 38, DECK = 46, RIM = 76, LAB = [5, 37, 43, 80], HALL = [43, 37, 80, 80], DOCK = [80, 33, 118, 87], CABIN = [99, 87, 118, 100], PORTAL = [40, 80, 40.8];
const BIN = [98, 60, 15.5, 19.5], LIFT = [104, 26.4], MILL = [50, 78, 17, 17.6, 9.8], TANK = [18, 101, 12.4], BASIN = [54.4, 103, 14], FLARE = [111.4, 9.4], SCRUB = [25, 20.6], STACK = [9.6, 12.4];
const metal = H.plate('steel:5.6'), pale = H.plate('white:5.4'), blue = H.plate('steel:4'), dark = MAT.steelDark, white = H.plaster('white:5.6'), concrete = H.concrete('stone:5.7'), decking = H.concrete('stone:5'), cladding = H.sheet('cloth:4.6'), frames = H.plate('gun:4.2'), copper = MAT.copper, gas = H.plate('gold:4.6');
const PANS = H.sheet('gun:4.6', 1, 2.4), REDSHEET = H.sheet('team:4.4', 0, 2.4), ROOF = H.sheet('steel:5', 0, 2);
// Ore as the miners bring it, bars as they leave.
const ORE = M.make((o, s, t, w, h, X, Y, Z) => { const n = noise3(X * 1.7, Y * 1.7, Z * 1.7); M.set(o, n > 0.66 ? 'gold:6' : n > 0.4 ? 'gold:4.6' : 'gold:3.2'); }, { edge: 0.6, kind: 'none', surface: 'stone', place: true });
const BAR = M.paint('gold:5.2', { kind: 'none', surface: 'none', gloss: 0.6, edge: 1 });
const stripe = H.plaster('team:4.2');

export const refinery = H.structure(4, 3, (m) => {
    H.breach(m, 57, 80, 24, 12.5);
    m.group('base');
    ground(m);
    m.group('hall', 0.08);
    lab(m);
    hall(m);
    m.group('dock', 0.3);
    dock(m);
    belt(m);
    canopy(m);
    bin(m);
    lift(m);
    cabin(m);
    m.group('silos', 0.45);
    tank(m);
    basin(m);
    m.group('plant', 0.55);
    mill(m);
    fumes(m);
    m.group('flare', 0.65);
    flare(m);
    m.group('yard', 0.7);
    yard(m);
}, { garrison: false, budget: 'works' });

// ---------------------------------------------------------------- ground
// Concrete on which the tracks of the miners have left their marks.
const LANES = M.make((o, s, t, w, h, X, Y, Z, seed) => {
    MAT.slab.shade(o, s, t, w, h, X, Y, Z, seed);
    const q = Math.min(Math.abs(Y - 49.4), Math.abs(Y - 70.6)), n = noise3(X * 0.16, Y * 0.8, 3);
    if (q < 4.4) { o.tone -= n * 1.1; if (M.mod(X, 1.8) < 0.5 && n > 0.42) o.tone -= 0.8; }
    if (X < 126 && noise3(X * 0.5, Y * 0.5, 8) > 0.5 + (X - 119) * 0.05) M.set(o, 'gold:3.6');
}, { kind: 'masonry', surface: 'concrete', edge: 0.6, place: true });
function ground(m) {
    H.yard(m, [1, 1, 119, 119], YARD);
    const z = 0.4, [x0, x1] = [118.7, 159.4];
    H.yard(m, [x0, 30, x1, 90], z, { field: 20, mat: LANES });
    m.detail(() => {
        // Plate of the weighbridge, lines that lead the miners back, an arrow.
        for (const [a, b, c, d] of [[122, 42.4, 157, 43], [122, 77, 157, 77.6], [122, 43, 122.6, 77], [156.4, 43, 157, 77]]) m.poly([[a, b, z + 0.1], [c, b, z + 0.1], [c, d, z + 0.1], [a, d, z + 0.1]], [0, 0, 1], MAT.zinc);
        for (const y of [38.4, 81]) for (let x = 122; x < 156; x += 7) H.marking(m, x, y, x + 4.4, y + 0.8, z, 'gold:5');
        m.poly([[151, 58.8], [143, 58.8], [143, 56.4], [138, 60], [143, 63.6], [143, 61.2], [151, 61.2]].map(([x, y]) => [x, y, z + 0.1]), [0, 0, 1], H.once('arrow', () => M.flat('white:5.4', { kind: 'masonry', surface: 'concrete', edge: 0 })));
    });
    m.point('dock', 140, 60, z);
}

// ---------------------------------------------------------------- laboratory
// Beam of concrete around the top of a house with the stripe of the owner.
const crownBeam = (m, rect, z, h = 3.4) => { H.ring(m, rect, z - h, h + 0.6, 1.1, 1, concrete); H.ring(m, rect, z - h + 0.9, 1.7, 1.24, 0, stripe, { inside: false }); };
function lab(m) {
    const ribbon = { w: 15, h: 10, sill: 7.6, bars: [3, 1] }, look = (i) => ({ ...ribbon, look: ['blind', 'plant', 'open', 'slats'][i] });
    const a = H.storeys(m, LAB, FLOOR, [23, 23], white, {
        S: [[['w', 17.6, look(0)], ['d', 35.4, { kind: 'glass', mat: TEAM, canopy: 'glass', transom: 3 }]], [['w', 14.4, look(1)], ['w', 33.4, look(2)]]],
        W: [[['w', 48, look(3)], ['w', 68.4, look(1)]], [['w', 48, look(2)], ['w', 68.4, look(0)]]],
        N: [[['o', 14], ['o', 34]], [['w', 14.4, look(3)], ['w', 33.4, look(2)]]],
        E: ['.', '.'],
    }, { inside: benches, ports: 0, lit: 0.4, window: { mat: frames }, foot: concrete, band: concrete });
    H.flatRoof(m, LAB, a.top, { parapet: 4.4, mat: white, cover: MAT.gravel, drains: [['W', 58.4]], hatch: [11.4, 72.6] });
    H.ring(m, LAB, a.top + 1, 2, 0.16, 0, stripe, { inside: false });
    // Two coolers, the chimneys of the fume cupboards, light for the stairs.
    for (const [i, x] of [15, 33].entries()) { H.aircon(m, x, 46.6, a.top, { w: 13, d: 10, h: 8.4, part: `cooler${i}` }); m.anim(`cooler${i}`, { kind: 'spin', part: `cooler${i}`, axis: [0, 0, 1], turnsPerSecond: i ? -0.8 : 1.1 }); }
    for (const x of [27, 31.4, 35.8]) H.vent(m, x, 73, a.top, { r: 1.1, h: 9, kind: 'cowl', point: x === 31.4 ? 'steam' : 'vent' });
    H.skylight(m, 26, 60, a.top, 14, 8, { kind: 'dome' });
    H.windsock(m, 7.6, 76.8, a.top + 4.9, { h: 13, turn: 2.6 });
}
// Benches with flasks in front of the windows, coats at the door, stairs along the wall in the middle.
const LIQUID = ['teal:5', 'red:4.4', 'gold:5', 'field:4.6', 'blossom:4.6', 'violet:4.4'].map((c) => H.plate(c, { kind: 'none', surface: 'glass', gloss: 0.6 }));
function benches(m, { rect: [x0, y0, x1, y1], z, top, level, openings }) {
    const mid = 57.6, steel = H.plate('steel:6'), item = {
        flask: (x, y, d) => m.lathe(x, y, [[1.1, 7.2], [1.1, 7.6], [0.34, 9.2], [0.34, 10], [0.46, 10.1]], d.pick(LIQUID), { n: 8, bottom: null }),
        bottle: (x, y, d) => m.lathe(x, y, [[0.6, 7.2], [0.6, 9], [0.26, 9.5], [0.26, 10.1]], d.pick(LIQUID), { n: 7, bottom: null }),
        rack: (x, y, d) => { m.box(x - 1.6, y - 0.4, 7.2, x + 1.6, y + 0.4, 7.7, MAT.oak); for (let i = 0; i < 5; i++) m.cyl(x - 1.3 + i * 0.65, y, 7.6, 9.3, 0.22, 0.22, d.pick(LIQUID), { n: 5, bottom: null }); },
        scope: (x, y) => { m.box(x - 0.9, y - 1.2, 7.2, x + 0.9, y + 0.8, 7.6, MAT.black); m.beam([x, y - 0.8, 7.6], [x, y - 0.8, 10], 0.5, 0.6, H.plate('white:5.8')); m.rod([x, y + 0.2, 8.4], [x, y - 0.4, 11], 0.36, MAT.black, { n: 6 }); },
        scale: (x, y) => { m.box(x - 1.3, y - 1, 7.2, x + 1.3, y + 1, 8, H.plate('white:5.8')); m.cyl(x, y, 8, 8.2, 0.9, 0.9, MAT.chrome, { n: 9 }); G.nugget(m, x, y, 8.5, 0.7, 4, ORE); },
        screen: (x, y) => { m.box(x - 0.2, y - 0.3, 7.2, x + 0.2, y, 8.4, MAT.black); m.box(x - 1.9, y - 0.2, 8.3, x + 1.9, y + 0.1, 11, MAT.black, { back: H.lamp('blue') }); },
    };
    H.partition(m, 'x', mid, x0, x1 - 14, z, top, { doors: [{ a: 20 }] });
    for (const [i, o] of openings.entries()) if (!o.door && o.w > 6) H.onWall(m, o.side, LAB, o.mid, z, () => {
        const d = H.dice(m, `bench ${level} ${i}`), w = o.w / 2 + 1, e = 'WE'.includes(o.side) ? 0.13 : 0; m.box(-w, -8.6 - e, 0.6 + e, w, -3.2, 6.6 - e, H.plate('white:5.6')); m.box(-w - 0.2, -9 - e, 6.6 - e, w + 0.2, -2.8, 7.2 - e, MAT.black);
        for (let k = 0; k < 5; k++) item[k === 2 ? d.pick(['scope', 'scale', 'screen']) : d.pick(['flask', 'bottle', 'rack', 'flask'])](-w + ((k + 0.5) * w * 2) / 5, d(-7.2, -4.6), d);
        m.cyl(d(-3, 3), -12, 0, 5, 1.3, 1.3, steel, { n: 8, top: MAT.black }); H.pendant(m, 0, -9, top - z, { colour: 'white', drop: 3.4 });
    });
    if (!level) { H.onWall(m, 'S', LAB, 35.4, z, () => { m.box(-3.4, -8, 0, 3.4, -3, 0.12, MAT.rubber); }); m.fine(() => { H.stand(m, x1 - 6.9, 70.4, z, 2, () => { H.flight(m, 0, 0, 0, 11, { wide: 6.6, side: -1 }); m.box(-6.8, 17.8, 9.4, 6.8, 24.8, 10.94, MAT.oak); }); H.flight(m, x1 - 6.8, 52.6, z + 11, 11, { wide: 6.6, open: true }); }); }
}

// ---------------------------------------------------------------- smelter
// What one sees of the furnace through the glass from far away.
const GLOW = M.make((o, s, t, w, h) => {
    const u = s / w - 0.46, v = t / h, d = Math.hypot(u * 1.5, (v - 0.36) * 1.25);
    M.pane(o, 'glass:2', s, t, w, h, 0.2);
    if (o.broken) return;
    if (Math.abs(u) < 0.05 && v > 0.16 && v < 0.4) o.index = GLOWS.hot;
    else if (d < 0.13 || (Math.abs(u) < 0.2 && v > 0.1 && v < 0.17)) o.index = GLOWS.hot;
    else if (d < 0.24 && !(Math.floor(s / 0.4) + Math.floor(t / 0.4) & 1 && d > 0.19)) o.index = GLOWS.fire;
    else if (d < 0.52) M.set(o, 'orange:3', 1.35 - d * 1.5);
    else if (Math.abs(v - 0.86) < 0.025 && Math.abs(u) < 0.36) o.index = M.LAMP.warm;
}, { edge: 0, surface: 'glass' });
const GLOWS = { hot: null, fire: null };
for (const name of Object.keys(GLOWS)) { const o = {}; M.light(name).shade(o); GLOWS[name] = o.index; }
const HOTPANE = M.make((o, s, t, w, h) => { M.pane(o, 'glass:3', s, t, w, h, 0.2); if (!o.broken && t < h * 0.62) M.set(o, 'orange:4.4', 1.25 - (t / h) * 0.7); }, { edge: 0, surface: 'glass' });
function hall(m) {
    H.storeys(m, HALL, FLOOR, [EAVES - FLOOR], cladding, {
        S: [[['w', 55.6, { w: 18.4, h: 28.6, sill: 1.6, bars: [4, 5], look: 'open', pane: GLOW, head: 'none' }], ['g', 73.2, { w: 12, h: 17.6, kind: 'sectional', mat: TEAM, light: null }]]],
        N: [[['w', 60, { w: 12, h: 8, sill: 22, bars: [3, 1], look: 'open' }]]], E: null, W: null,
    }, { inside: smelter, ports: 0, lit: 0, window: { mat: frames }, reveal: concrete, foot: concrete });
    H.onWall(m, 'S', HALL, 0, 0, () => { for (const a of [44.5, 66, 80]) H.pilaster(m, a, FLOOR, EAVES - 3.4, { mat: concrete, wide: 2.4, out: 0.9, foot: 1.4 }); });
    crownBeam(m, HALL, EAVES);
    H.on(m, 'S', HALL[3], 0, 0, () => { H.sign(m, 46.4, 34.4, 64.8, 38, 'GOLD WORKS', { y: 1.24, ground: 'team:3.6', ink: 'gold:5.4' }); H.wallLamp(m, 73.2, 24.6, { reach: 3, colour: 'white', size: 1.2 }); });
    H.gable(m, HALL, EAVES, { axis: 'x', h: 11, over: 2.6, end: 0, mat: ROOF, wall: cladding, trim: concrete, window: null, ends: ['b'], course: 99, step: 0.1, pipes: { S: [66], N: [78.6] } });
    m.point('window', 55.6, HALL[3] - 0.6, 12);
    lantern(m);
}
// Raised part of the roof through which the heat leaves: panes in frames, some of them stand open, ventilators on the ridge.
function lantern(m) {
    const [x0, x1, y0, y1, z0, z1] = [48.6, 75, 51.7, 65.3, 44.4, 53.6], mid = (y0 + y1) / 2, n = 5, p = (x1 - x0) / n;
    for (const s of [-1, 1]) { const y = s > 0 ? y1 : y0; m.poly([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, s, 0], HOTPANE); }
    for (const [x, s] of [[x0, -1], [x1, 1]]) m.poly([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, mid, z1 + 3.2], [x, y0, z1]], [s, 0, 0], cladding);
    m.extrude('x', [[y0 - 2, z1 - 0.8], [mid, z1 + 3.2], [y1 + 2, z1 - 0.8], [y1 + 2, z1 + 0.1], [mid, z1 + 4.1], [y0 - 2, z1 + 0.1]], x0 - 1.4, x1 + 1.4, ROOF, { end: TEAM });
    m.detail(() => {
        for (const side of ['S', 'N']) H.on(m, side, side === 'S' ? y1 : y0, 0, 0, () => {
            m.box(x0 - 0.3, -0.1, z0 + 1.6, x1 + 0.3, 0.7, z0 + 2.4, frames, { skip: '-y' }); m.box(x0 - 0.3, -0.1, z1 - 0.9, x1 + 0.3, 0.6, z1, frames, { skip: '-y' });
            for (let i = 0; i <= n; i++) m.box(x0 + i * p - 0.35, -0.1, z0 + 2.4, x0 + i * p + 0.35, 0.5, z1 - 0.9, frames, { skip: '-y -z +z' });
            m.fine(() => { for (const i of side === 'S' ? [1, 2, 4] : [0, 3]) { m.push().move(x0 + (i + 0.5) * p, 0.5, z1 - 1).rotX(0.5); m.box(-p / 2 + 0.5, 0, -5.4, p / 2 - 0.5, 0.24, 0, frames, { front: HOTPANE }); m.pop(); } });
        });
    });
    for (const [i, x] of [54, 61.8, 69.6].entries()) { m.detail(() => H.vent(m, x, mid, z1 + 3.6, { kind: 'turbine', r: 1.7, h: 5.4, point: 'steam', part: `cups${i}` })); m.anim(`cups${i}`, { kind: 'spin', part: `cups${i}`, axis: [0, 0, 1], turnsPerSecond: [0.5, 0.62, 0.44][i] }); }
}
// Melting shop: furnace on its stage below a hood, a ladle on the crane, the wheel on which the bars cool, the door of the vault in the wall to the laboratory.
const HOT = M.light('hot'), FIRE = M.light('fire'), tiles = H.concrete('brick:3.4');
function smelter(m, { rect: [x0, y0, x1, y1], z, top }) {
    const X = 56, F = 50, W = 68.4, c = z + 13;
    for (const [a, b] of [[HALL[0], x0 + 0.1], [x1 - 0.1, HALL[2] - 0.12]]) m.box(a, y0 + 0.1, z - 1, b, y1 - 0.1, z + 0.8, MAT.foot);
    m.box(X - 9, y0, z - 0.1, X + 9, F + 7.4, z + 7, MAT.foot, { top: MAT.slab });
    m.round(6, (n) => m.lathe(X, F, [[6.4, z + 6.9], [6.4, z + 8], [5.8, z + 8], [5.8, z + 17], [6.3, z + 17], [6.3, z + 18.6], [4.4, z + 18.6], [4, z + 16.8]], blue, { n, bands: [dark, dark, blue, dark, dark, tiles, tiles], top: HOT, bottom: null }));
    m.push().move(X, F + 5.4, z + 17).rotX(-0.24); m.box(-1.5, 0, -0.6, 1.5, 4, 0.4, tiles, { top: HOT }); m.pop();
    m.loft([[2, top + 0.2], [2, z + 27], [6.6, z + 23.4]].map(([r, q]) => [[X - r, F - r, q], [X + r, F - r, q], [X + r, F + r, q], [X - r, F + r, q]]), metal, { crease: 1, caps: false });
    H.stairsUp(m, 'S', F + 7.4, X + 6, z, z + 7, { wide: 5, rail: H.SAFETY }); H.railing(m, [[X - 8.8, F + 7], [X - 4, F + 7]], z + 7, { mat: H.SAFETY });
    // Crane with the ladle, which hangs in its bail.
    H.girder(m, [HALL[0], F + 11.6, top - 3], [HALL[2], F + 11.6, top - 3], { w: 2, h: 3.2, mat: H.SAFETY }); m.box(X - 2.4, F + 10, top - 6, X + 2.4, F + 13.2, top - 4.5, dark);
    for (const s of [-0.5, 0.5]) m.rod([X + s, F + 11.6, top - 6], [X + s, F + 11.6, c + 9], 0.14, MAT.black, { n: 3 });
    m.box(X - 3.2, F + 11.2, c + 8.2, X + 3.2, F + 12, c + 9.2, H.SAFETY); for (const s of [-1, 1]) m.beam([X + s * 3, F + 11.6, c + 8.4], [X + s * 3, F + 11.6, c + 1], 0.5, 0.5, dark);
    m.lathe(X, F + 11.6, [[2, c - 3], [2.7, c + 3], [2.2, c + 3], [2.1, c + 1.6]], dark, { n: 10, top: HOT });
    // The wheel with ten moulds: what was poured last still glows.
    const now = m.now, home = m.parts[now].name, w = z + 4;
    m.lathe(X, W, [[3, z], [1.4, z + 1], [1.4, z + 3.6]], dark, { n: 9 });
    m.part('caster', { parent: home, pivot: [X, W, w], casts: false });
    m.lathe(X, W, [[1.6, w - 0.4], [7.2, w - 0.4], [7.2, w], [1.6, w]], blue, { n: 20, bottom: null, open: true }); m.cyl(X, W, w - 0.4, w + 1.4, 1.6, 1, dark, { n: 9 });
    for (let i = 0; i < 10; i++) m.push().move(X, W, w).rotZ((TAU * i) / 10).box(3, -1.2, -0.1, 6.8, 1.2, 1, dark, { top: MAT.black }).box(3.3, -0.9, 0.9, 6.5, 0.9, 1.1, i < 2 ? HOT : i < 5 ? FIRE : BAR).pop();
    m.now = now; m.anim('mixer0', { kind: 'spin', part: 'caster', axis: [0, 0, 1], turnsPerSecond: 0.05 });
    vault(m, 66, z + 8.4);
    for (const x of [51, 63]) H.pendant(m, x, 72, top, { colour: 'white', drop: 5 });
    H.stand(m, 73, 60, z, 0, () => { H.pallet(m, 0, 0); bars(m, 0, 0, 1.12, { layers: 2 }); });
}
// Round door of the vault on the wall of the laboratory.
function vault(m, y, z) {
    H.on(m, 'E', LAB[2], y, z, () => {
        m.box(-8.4, 0, -8.6, 8.4, 0.8, 8.6, dark, { bevel: 0.3 }); m.push().rotX(-TAU / 4);
        m.lathe(0, 0, [[7.4, 0.7], [7.4, 1.6], [6.8, 1.6], [6.6, 1.2], [6.2, 2.4], [2.4, 2.4], [2.2, 3]], MAT.zinc, { n: 22, bottom: null, bands: [dark, dark, MAT.black, metal, metal, dark] });
        for (let i = 0; i < 12; i++) { const a = (TAU * i) / 12; m.cyl(5 * Math.cos(a), 5 * Math.sin(a), 2.3, 2.8, 0.5, 0.5, MAT.brass, { n: 6, bottom: null }); }
        for (let i = 0; i < 5; i++) { const a = (TAU * i) / 5; m.rod([0, 0, 3.6], [2.8 * Math.cos(a), 2.8 * Math.sin(a), 3.6], 0.2, MAT.brass, { n: 5 }); m.ball(2.9 * Math.cos(a), 2.9 * Math.sin(a), 3.6, 0.42, MAT.brass, { n: 6, rows: 3 }); } m.torus(0, 0, 3.6, 2.2, 0.18, MAT.brass, { n: 14, k: 4 }); m.cyl(0, 0, 2.9, 4, 0.6, 0.5, MAT.brass, { n: 8, bottom: null });
        m.pop(); m.box(-9.4, 0, -5, -6.8, 2, -2, dark); m.box(-9.4, 0, 2, -6.8, 2, 5, dark);
    });
}
// Bars of gold on a pallet, laid crosswise; l x w = the space they fill.
const LAYER = H.once('bars', () => M.make((o, s, t, w, h) => { BAR.shade(o, s, t, w, h, 0, 0, 0, 0); const p = w / Math.round(w / 1.5); if (M.mod(s, p) < o.px || M.mod(s, p) > p - o.px * 0.6) o.tone -= 1.8; else if (M.mod(s, p) < o.px * 2) o.tone += 0.9; }, { kind: 'none', surface: 'none', gloss: 0.6, edge: 1 }));
function bars(m, x, y, z, { layers = 4, top = 0 } = {}) {
    const h = 1.15, one = (cx, cy, q, l, w, along) => { const r = (k, up) => [[-l * k, -w * k], [l * k, -w * k], [l * k, w * k], [-l * k, w * k]].map(([a, b]) => (along ? [cx + a / 2, cy + b / 2, up] : [cx - b / 2, cy + a / 2, up])); m.loft([r(0.98, q), r(0.8, q + h - 0.06)], BAR, { crease: 1, start: null }); };
    m.level(() => { for (let i = 0; i < layers; i++) m.box(x - 4.5 + i * 0.1, y - 3 + i * 0.1, z + i * h, x + 4.5 - i * 0.1, y + 3 - i * 0.1, z + (i + 1) * h - 0.14, LAYER, { top: i === layers - 1 ? LAYER : undefined }); }, () => { for (let i = 0; i < layers; i++) { const [n, k] = i & 1 ? [6, 2] : [3, 4]; for (let a = 0; a < n; a++) for (let b = 0; b < k; b++) one(x - 4.5 + ((a + 0.5) * 9) / n, y - 3 + ((b + 0.5) * 6) / k, z + i * h, i & 1 ? 2.9 : 2.9, 1.44, !(i & 1)); } });
    if (top) m.detail(() => { for (let a = 0; a < top; a++) one(x - 3 + a * 3, y - 0.8 + a * 0.5, z + layers * h, 2.9, 1.44, a % 2 === 0); });
}

// ---------------------------------------------------------------- dock
function dock(m) {
    const [x0, y0, x1, y1] = DOCK, t = 3, top = DECK - 2, inside = H.concrete('stone:4.2'), [p0, p1, p2] = PORTAL, [w, h] = H.doorHole();
    H.base(m, DOCK, YARD + 2, { gaps: ['+x', '-x'], mat: MAT.foot, holes: [] });
    H.wall(m, 'E', x1, y0, y1, YARD, top, { mat: white, t, inside: false, reveal: concrete, holes: [{ a: p0, z: YARD, w: p1 - p0, h: p2 - YARD, flush: true }] });
    H.wall(m, 'N', y0, x0, x1, YARD, top, { mat: white, t, inside: false });
    H.wall(m, 'W', x0, y0, y1, YARD, top, { mat: white, t, inside: false });
    H.wall(m, 'S', y1, x0, x1, YARD, top, { mat: white, t, lining: inside, holes: [{ a: 81.2, z: YARD, w, h, flush: true }] });
    H.on(m, 'S', y1, 81.2, YARD, () => H.doorIn(m, { kind: 'steel', mat: TEAM, stoop: false, lobby: false, canopy: 'sheet', canopyMat: pale, entrance: false }));
    // Its walls and its ceiling inside, the lamps on it.
    m.texels(2, () => {
        const X = x0 + t, A = y0 + t, B = y1 - t;
        m.poly([[X, A, YARD], [X, B, YARD], [X, B, top], [X, A, top]], [1, 0, 0], inside); m.poly([[X, A, YARD], [x1 - t, A, YARD], [x1 - t, A, top], [X, A, top]], [0, 1, 0], inside); H.plain(m, () => m.poly([[X, B, YARD], [x1 - t, B, YARD], [x1 - t, B, top], [X, B, top]], [0, -1, 0], inside));
        m.poly([[X, A, top], [x1, A, top], [x1, B, top], [X, B, top]], [0, 0, -1], inside);
    });
    m.detail(() => { for (const y of [44, 76]) m.box(90, y - 1, top - 1.4, 113, y + 1, top - 0.1, dark, { bottom: H.lamp('white') }); });
    m.point('lamp', 111, 44, top - 2.4);
    crownBeam(m, DOCK, DECK, 4.6);
    m.texels(1.5, () => H.floor(m, DOCK, DECK + 0.1, { mat: decking, t: 0.1, under: null, rebar: 0 }));
    H.piers(m, DOCK, YARD, DECK - 4.6, { mat: concrete, wide: 3, out: 0.8, corners: 'NE SE NW' });
    // Frame of the gate: steel with stripes as high as a miner may hit it, the height on the beam, lamps that let one in.
    H.on(m, 'E', x1, 0, 0, () => {
        for (const [a, b] of [[p0 - 2.6, p0], [p1, p1 + 2.6]]) { m.box(a, -0.2, YARD, b, 1.4, 17, MAT.warn); m.box(a + 0.2, -0.2, 16.9, b - 0.2, 1, p2 + 1.4, concrete); }
        m.box(p0 - 2.4, -0.2, p2 + 0.1, p1 + 2.4, 1, p2 + 1.5, MAT.warn);
        m.detail(() => { m.box(82.8, 0, 22, 86.4, 1.6, 31, frames, { bevel: 0.3 }); for (const [z, c] of [[28, null], [24.4, 'green']]) { m.push().move(84.6, 1.6, z).rotX(-TAU / 4); m.cyl(0, 0, -0.1, 0.2, 1.3, 1.3, c ? H.lamp(c) : MAT.black, { n: 9 }); m.lathe(0, 0, [[1.5, 0], [1.5, 1.6]], frames, { n: 7, from: TAU / 2, to: TAU, open: true, bottom: null }); m.pop(); } });
        H.sign(m, 33.8, 24, 38.8, 31, 'MAX|5 M', { ground: 'white:5.8', ink: 'red:4', y: 0.1 });
    });
    H.railing(m, [[79.6, 45.4], [79.6, 32.2], [118.8, 32.2], [118.8, 87.8], [79.6, 87.8], [79.6, 72]], DECK + 0.6, { mat: H.SAFETY });
}
// Belt of pans in its trough, the hood of the crusher at its upper end.
const A = [113.6, 60, 3.2], B = [89, 60, 21.4];
function belt(m) {
    const wide = 12.6, k = (B[2] - A[2]) / (B[0] - A[0]), at = (x) => A[2] + (x - A[0]) * k;
    m.along(A, B, (l) => {
        m.box(-wide, -0.7, 0, wide, 0.3, l, dark, { front: PANS });
        for (const s of [-1, 1]) m.box(s * wide, -2.6, -0.6, s * (wide + 0.7), 2.4, l, H.SAFETY);
        m.detail(() => { for (const z of [0, l]) m.push().move(0, -1, z).rotY(TAU / 4).round(1.6, (n) => m.cyl(0, 0, -wide + 0.4, wide - 0.4, 1.5, 1.5, metal, { n: Math.max(8, n) })).pop(); });
        m.fine(() => { for (let z = 3; z < l - 2; z += 3.4) m.rod([-wide, -1.6, z], [wide, -1.6, z], 0.7, metal, { n: 7 }); });
    });
    // Trough: sloping plates beside the lower half, a striped beam where the tail of the miner stops.
    for (const s of [-1, 1]) {
        const y0 = 60 + s * (wide + 0.4), y1 = 60 + s * 18.6, P = [[114.6, y0, 4.6], [98, y0, at(98) + 2], [98, y1, at(98) + 6.4], [114.6, y1, 11.6]];
        m.poly(P, [0, -s, 1], metal);
        m.detail(() => { m.beam(P[3], P[2], 0.8, 0.8, H.SAFETY); m.beam(P[0], P[3], 0.6, 0.6, H.SAFETY); m.beam(P[1], P[2], 0.6, 0.6, H.SAFETY); for (const [p, x] of [[P[3], 114.6], [P[2], 98]]) m.box(x - 0.5, y1 - 0.5, YARD, x + 0.5, y1 + 0.5, p[2], blue); });
        for (const x of [104, 94]) m.box(x - 0.8, 60 + s * wide - 0.8, YARD, x + 0.8, 60 + s * wide + 0.8, at(x) - 2, blue);
    }
    m.box(114.4, 45.6, YARD - 0.1, 116.4, 74.4, 4.4, MAT.warn);
    // Hood with a curtain of rubber, below it the jaws of the crusher with their fly wheel.
    const [x0, x1, y0, y1] = [83.1, 91, 45.4, 74.6];
    m.box(x0, y0, 14, x1, y1, 35, blue, { bevel: 1.4, skip: '+x' });
    H.on(m, 'E', x1, 0, 0, () => { m.box(y0 + 0.2, -0.5, 27.4, y1 - 0.2, 0, 33.4, blue); for (const [a, b] of [[y0 + 0.1, y0 + 2], [y1 - 2, y1 - 0.1]]) m.box(a, -0.5, 14.2, b, -0.1, 27.5, blue); m.box(y0 + 1.9, -0.5, 14.1, y1 - 1.9, -0.2, 18.6, blue); m.poly([[y0 + 2, -2, 18], [y1 - 2, -2, 18], [y1 - 2, -2, 28], [y0 + 2, -2, 28]], [0, 1, 0], MAT.void); m.detail(() => { const n = 11, p = (y1 - y0 - 4) / n; for (let i = 0; i < n; i++) m.box(y0 + 2 + i * p + 0.1, -0.7 - (i % 2) * 0.2, 21.4 + hash(i, 3, 3) * 0.8, y0 + 2 + (i + 1) * p - 0.1, -0.5 - (i % 2) * 0.2, 27.5, MAT.rubber); H.sign(m, 53, 28.4, 67, 32.4, 'CRUSHER', { ground: 'gold:5', ink: 'ink:4', y: 0.05 }); }); });
    m.box(x0, 47, YARD - 0.1, 95, 73, 13, H.plate('teal:4'), { bevel: 0.8 });
    // Ore: what lies in the trough and what the pans carry.
    const lie = (u, d) => [A[0] + 0.6 + (B[0] - A[0]) * d, 60 + u * 12.4 * (1 - d * d * 1.6), A[2] - 0.2 + (B[2] - A[2]) * d + Math.max(0.1, 5.4 * (1 - d / 0.62) * Math.max(0, 1 - u * u) ** 0.5 + (noise3(u * 4, d * 14, 6) - 0.5) * 1.6)];
    const slide = (n, k) => m.skin(Array.from({ length: k + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => lie((2 * i) / n - 1, (j / k) * 0.62))), ORE, { closed: false, crease: 5 });
    m.oneSided(() => m.level(() => slide(6, 4), () => slide(14, 10)));
    m.detail(() => { for (let i = 0; i < 15; i++) { const d = 0.05 + hash(i, 1, 5) * (i < 9 ? 0.5 : 0.85), [a, b, c] = lie((hash(i, 2, 5) - 0.5) * 1.5, Math.min(d, 0.6)), up = Math.max(0, d - 0.6), lump = (flat) => () => G.nugget(m, a + (B[0] - A[0]) * up, b, c + (B[2] - A[2]) * up + 0.2, 0.9 + hash(i, 3, 5), i + 5, ORE, flat); m.level(lump(true), lump(false)); } });
}
// Heap of ore on a plane: rx, ry = half axes, square = it fills a rectangle.
function heap(m, x, y, z, rx, ry, h, { lumps = 16, seed = 1, square = false, size = 1.2 } = {}) {
    const top = (u, v) => (square ? h * Math.max(0, 1 - Math.hypot(u, v) * 0.86) + 0.2 : h * Math.max(0, 1 - (u * u + v * v)) ** 0.7) + (noise3(u * rx * 0.3 + seed, v * ry * 0.3, seed) - 0.5) * 1.6;
    const field = (n, k) => m.skin(Array.from({ length: k + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => { let u = (2 * i) / n - 1, v = (2 * j) / k - 1; if (!square) { const a = u * Math.sqrt(1 - (v * v) / 2), b = v * Math.sqrt(1 - (u * u) / 2); u = a; v = b; } return [x + u * rx, y + v * ry, z + (square || Math.hypot(u, v) < 0.98 ? top(u, v) : -0.2)]; })), ORE, { closed: false, crease: 5 });
    m.oneSided(() => m.level(() => field(6, 6), () => field(12, 12)));
    return m.fine(() => { for (let i = 0; i < lumps; i++) { const a = hash(i, 1, seed) * TAU, r = Math.sqrt(hash(i, 2, seed)) * 0.86, u = r * Math.cos(a), v = r * Math.sin(a); G.nugget(m, x + u * rx, y + v * ry, z + top(u, v), size * (0.5 + hash(i, 3, seed) * 0.8), i + seed * 13, ORE); } });
}
// Roof over the tail of the miner, on beams that hang on rods.
function canopy(m) {
    const [x0, x1, y0, y1, z0, z1] = [118.4, 134.4, 36.6, 83.4, 47.4, 44.2], z = (x) => z0 + ((z1 - z0) * (x - x0)) / (x1 - x0);
    m.extrude('y', [[x0, z0], [x1, z1], [x1, z1 + 0.7], [x0, z0 + 0.7]], y0, y1, REDSHEET, { end: TEAM });
    m.box(x1 - 0.1, y0 - 0.4, z1 - 1.4, x1 + 0.9, y1 + 0.4, z1 + 1.8, pale);
    m.detail(() => {
        for (const y of [38, 52.6, 67.4, 82]) {
            m.beam([x0 - 0.4, y, z0 - 0.7], [x1, y, z1 - 0.7], 0.7, 1.4, pale);
            m.box(116.6, y - 0.7, DECK + 0.4, 118, y + 0.7, DECK + 10, pale); H.bar(m, [117.3, y, DECK + 9.4], [131.4, y, z(131.4) + 0.6], 0.3, pale); H.bar(m, [116.8, y, DECK + 9.4], [111, y, DECK + 0.4], 0.3, pale);
        }
        for (const y of [45.3, 74.7]) m.box(123, y - 7.4, z(124) - 1.9, 125, y + 7.4, z(124) - 1, dark, { bottom: H.lamp('white') });
    });
    H.on(m, 'E', x1 + 0.9, 0, 0, () => H.sign(m, 48, z1 - 1.2, 72, z1 + 2.6, 'ORE REFINERY', { ground: 'team:3.6' }));
    m.point('lamp', 124, 45, z(124) - 3);
    for (const [i, y] of [y0 + 1.2, y1 - 1.2].entries()) H.beacon(m, `GAREFNL${i + 1}`, x1 + 0.3, y, z1 + 1.8, { r: 0.9, seconds: 1.2, offset: i * 0.5, colour: 'amber' });
}

// ---------------------------------------------------------------- bin and elevator
function bin(m) {
    const [x, y, a, b] = BIN, low = 62, ring = (p, q, z) => [[x - p, y - q, z], [x + p, y - q, z], [x + p, y + q, z], [x - p, y + q, z]], rect = [x - a, y - b, x + a, y + b];
    m.loft([ring(3.4, 3.4, 50.6), ring(a, b, low)], metal, { crease: 1, caps: false }); m.loft([ring(a, b, low), ring(a, b, RIM)], pale, { crease: 1, caps: false });
    m.box(x - 3.4, y - 3.4, DECK, x + 3.4, y + 3.4, 50.7, dark);
    m.loft([ring(a - 0.6, b - 0.6, RIM), ring(a - 0.6, b - 0.6, RIM - 6)], metal, { crease: 1, caps: false });
    H.ring(m, rect, RIM - 1.4, 2, 0.8, 0.8, TEAM); H.ring(m, rect, low - 0.6, 1.4, 0.7, 0, blue, { inside: false });
    heap(m, x, y, RIM - 3.4, a - 0.7, b - 0.7, 8, { square: true, lumps: 26, seed: 7, size: 1.6 });
    for (const s of [-1, 1]) for (const t of [-1, 1]) H.column(m, x + s * (a - 1.4), y + t * (b - 1.4), DECK, low + 0.4, { size: 2.2, mat: blue });
    for (const s of [-1, 1]) { H.brace(m, [x + s * (a - 1.4), y - b + 1.4, DECK + 1], [x + s * (a - 1.4), y + b - 1.4, DECK + 1], 14); H.brace(m, [x - a + 1.4, y + s * (b - 1.4), DECK + 1], [x + a - 1.4, y + s * (b - 1.4), DECK + 1], 14); }
    m.detail(() => {
        for (const side of ['S', 'N', 'E', 'W']) H.onWall(m, side, rect, 0, 0, () => { const ns = 'SN'.includes(side), c = ns ? x : y, half = ns ? a : b; for (const q of ns ? [-0.52, 0.52] : [-0.6, 0.6]) m.box(c + q * half - 0.4, -0.1, low + 0.6, c + q * half + 0.4, 0.8, RIM - 1.3, blue, { skip: '-y -z +z' }); if (side !== 'N') { m.box(c - 5.4, -0.1, low + 1.8, c + 5.4, 0.3, RIM - 2.4, TEAM); H.star(m, c, low + 6.7, 4, H.plate('white:6'), { y: 0.3 }); } });
        H.stand(m, x + 3.4, y, DECK + 2.4, 0, () => { m.push().rotY(TAU / 4); H.handwheel(m, 0, 0, 2, 1.6); m.pop(); });
    });
}
function lift(m) {
    const [x, y] = LIFT, top = 98, deck = 83, arc = Array.from({ length: 7 }, (_, i) => { const a = (i * Math.PI) / 6; return [x + 6 * Math.cos(a), top - 6 + 6 * Math.sin(a)]; });
    m.box(x - 7.4, y - 6, YARD - 0.1, x + 7.4, y + 6, 2.4, MAT.foot);
    m.box(x - 6, y - 4.6, 2.3, x + 6, y + 4.6, 12, blue, { bevel: 1 });
    for (const s of [-1, 1]) m.box(x + s * 3.2 - 1.9, y - 3.4, 11.9, x + s * 3.2 + 1.9, y + 3.4, 87, metal);
    m.extrude('y', [[x - 6, 86], [x + 6, 86], ...arc], y - 4.4, y + 4.4, TEAM);
    m.detail(() => {
        for (let z = 24; z < 80; z += 12.4) m.box(x - 5.5, y - 3.8, z, x + 5.5, y + 3.8, z + 0.9, blue);
        // Rods to the tower and to the bin hold it upright.
        for (const s of [-1, 1]) { m.beam([x + s * 4, y + 3, DECK - 1], [x + s * 4, DOCK[1] + 0.3, DECK - 1], 0.8, 0.8, blue); m.beam([x + s * 4, y + 3, 68], [x + s * 4, BIN[1] - BIN[3] + 0.3, 68], 0.7, 0.7, blue); }
        // Inspection door, motor with its gear and the guard over the chain.
        H.on(m, 'N', y - 4.6, x, 0, () => { m.box(-2.4, -0.1, 4, 2.4, 0.4, 10, dark, { bevel: 0.1 }); m.box(1.4, 0.4, 6.6, 1.8, 0.9, 7.6, MAT.zinc); });
        m.push().move(x + 9.6, y, deck + 0.1); H.pump(m, 0, 0, 0, { turn: 1, r: 1.5, out: 0.4 }); m.pop();
        m.box(x + 5.9, y - 2, 88, x + 7.2, y + 2, 94, H.SAFETY, { bevel: 0.6 }); m.beam([x + 6.6, y, 88.4], [x + 8.6, y - 2, deck + 3], 0.9, 2.4, H.SAFETY);
    });
    H.platform(m, [x + 2.4, y - 9.4, x + 13, y + 4.6], deck, { legs: null, rails: ['N', 'E', 'S'], rail: H.SAFETY, mat: blue });
    m.detail(() => { for (const q of [y - 3, y + 3]) m.beam([x + 5, q, deck - 7], [x + 12, q, deck - 1.4], 0.7, 0.7, blue); });
    H.ladder(m, 'N', y - 3.4, x - 0.4, YARD, deck, { off: 2.2 });
    // Spout into the bin.
    H.hotDuct(m, [x - 1, y + 3.6, 90.6], [x - 1, 45.6, 80.6], 5, 4.4, { mat: metal, frames: 6 });
    H.beacon(m, 'GAREFNL4', x, y, top, { r: 0.9, seconds: 1.8 });
}

// ---------------------------------------------------------------- cabin at the dock
// From here one man lets the miners in and drives the belt: desk with levers and screens below the windows, chair, mug, plan on the wall.
function cabin(m) {
    const [x0, y0, x1, y1] = CABIN, z = 12, top = 31, pane = { h: 10.4, sill: 6, look: 'open', head: 'none', ledge: null }, grey = H.plate('steel:4.6'), light = H.plate('white:5.6');
    m.box(x0 + 2, y0 - 0.2, YARD - 0.1, x1 - 1, y1 - 1.4, z - 1.4, concrete, { skip: '-y' });
    m.box(x0, y0 - 0.2, z - 1.5, x1, y1, z - 0.13, MAT.foot);
    H.storeys(m, CABIN, z, [top - z], white, { S: [[['w', 108.5, { w: 16, bars: [3, 1], ...pane }]]], E: [[['w', 93.6, { w: 10.4, bars: [2, 1], ...pane }]]], W: [[['d', 93.2, { kind: 'glazed', mat: TEAM, entrance: false, stoop: false, light: 'warm' }]]], N: null }, { inside: (_, { z: f }) => {
        m.box(101.4, 94.4, f, 115.5, 97.4, f + 5.2, grey); m.box(113, 89.6, f, 115.5, 94.5, f + 5.2, grey); m.box(101.2, 93.8, f + 5.2, 115.6, 97.5, f + 5.7, light); m.box(112.4, 89.5, f + 5.2, 115.6, 93.9, f + 5.7, light);
        for (const [x, c] of [[103.4, 'green'], [107, 'blue']]) { m.box(x - 0.2, 96.4, f + 5.6, x + 0.2, 96.8, f + 6.8, MAT.black); m.box(x - 1.6, 96.4, f + 6.6, x + 1.6, 96.9, f + 9, MAT.black, { back: H.lamp(c) }); }
        for (const [i, x] of [110.4, 111.6, 112.8].entries()) { m.box(x - 0.45, 94.6, f + 5.6, x + 0.45, 95.6, f + 6, MAT.black); m.rod([x, 95.1, f + 6], [x, 95.1 + (i - 1) * 0.5, f + 7.6], 0.13, MAT.chrome, { n: 5 }); m.ball(x, 95.1 + (i - 1) * 0.5, f + 7.7, 0.32, H.plate(['red:4.6', 'field:4.4', 'gold:5'][i]), { n: 6, rows: 4 }); }
        m.cyl(105.2, 94.6, f + 5.6, f + 6.5, 0.36, 0.36, H.plate('red:4.6'), { n: 8, top: MAT.earth }); m.box(108, 94.2, f + 5.65, 109.6, 95.4, f + 5.75, H.cloth('white:6.4'));
        m.cyl(107.4, 91.4, f + 0.2, f + 3.3, 0.3, 0.3, MAT.zinc, { n: 6 }); for (let i = 0; i < 5; i++) m.push().move(107.4, 91.4, f - 0.06).rotZ((TAU * i) / 5).box(0, -0.18, 0, 1.8, 0.18, 0.4, MAT.black).pop(); m.box(105.9, 89.9, f + 3.2, 108.9, 92.9, f + 3.9, MAT.black, { bevel: 0.25 }); m.box(106.1, 89.4, f + 4.4, 108.7, 89.9, f + 8.4, MAT.black, { bevel: 0.2 });
        m.box(104, y0 + 0.1, f + 7, 110.4, y0 + 0.3, f + 12, light); m.box(104.6, y0 + 0.3, f + 9, 109.4, y0 + 0.36, f + 9.3, H.plate('red:4.4')); m.box(107, y0 + 0.3, f + 7.8, 107.3, y0 + 0.36, f + 11.2, H.plate('red:4.4'));
        H.pendant(m, 108, 93.4, f + top - z - 2, { colour: 'warm', drop: 3 });
    }, ports: 0, lit: 0.4, window: { mat: frames }, foot: null, drift: false });
    m.rounded(x0 - 1, y0 - 0.1, top, x1 + 1, y1 + 1.4, top + 2, 1.6, TEAM, { edge: 0.6 });
    H.platform(m, [90.4, 88, 98.9, 97], z, { legs: [[91.4, 89], [91.4, 96]], ground: YARD, rails: ['W', 'N'], rail: H.SAFETY, mat: blue });
    H.stairsUp(m, 'S', 97, 94.7, YARD, z, { wide: 7.4, mat: blue, rail: H.SAFETY });
    H.aircon(m, 103.4, 91.4, top + 2, { w: 6, d: 4.6, h: 3.4, hose: false });
    H.antenna(m, 116, 90, top + 1.9, { h: 14 });
    // What the miner has brought, shown to its driver.
    H.on(m, 'E', x1, 93.6, 0, () => { H.sign(m, -5, 13.4, 5, 17.2, '07 T', { ink: 'gold:6', ground: 'ink:2.4', thick: 0.7, lit: false }); });
}

// ---------------------------------------------------------------- tank and basin
// Letters that lie on the shell of a round thing: middle at the angle a, height z, h high, w wide.
function lettered(m, [x, y, r], a, z, w, h, text, ink, ground) {
    const n = 8, R = r + 0.08, row = (q) => Array.from({ length: n + 1 }, (_, i) => { const u = a + (0.5 - i / n) * (w / R); return [x + R * Math.cos(u), y + R * Math.sin(u), q]; });
    return m.texels(5, () => m.detail(() => m.skin([row(z - h / 2), row(z + h / 2)], H.writing(text, ink, ground, { border: false }).plain, { closed: false, flip: true })));
}
function tank(m) {
    const [x, y, r] = TANK, z0 = 2, top = 39, at = (a, R, z) => [x + R * Math.cos(a), y + R * Math.sin(a), z], torn = m.damaged, hole = { a: 1.02, z: 15.4, w: 11, h: 11 }, band = [27.4, 36.4], roof = [[r, top], [r * 0.72, top + 2.2], [r * 0.24, top + 3.4], [0, top + 3.5]];
    m.round(r, (n) => m.lathe(x, y, [[r + 1.2, YARD - 0.1], [r + 1.2, z0 - 0.4], [r + 0.9, z0], [r - 0.2, z0]], MAT.foot, { n, open: true, bottom: null }));
    if (torn) { H.tornShell(m, x, y, r, z0, band[0], pale, { ...hole, teeth: 4 }); m.round(r, (n) => m.lathe(x, y, [[r, band[0]], [r, band[1]], [r, top]], pale, { n, bands: [TEAM, pale], bottom: null, open: true })); }
    else m.round(r, (n) => m.lathe(x, y, [[r, z0], [r, band[0]], [r, band[1]], [r, top]], pale, { n, bands: [pale, TEAM, pale], bottom: null, open: true }));
    m.round(r, (n) => m.lathe(x, y, roof, metal, { n, bottom: null, open: true }));
    // Courses of plates, flange at the foot, edge of the roof.
    m.detail(() => {
        m.oneSided(() => { for (const z of [z0 + 0.5, 10, 18.6]) if (!torn || z < 9 || z > 21) m.round(r, (k) => m.lathe(x, y, [[r + (z < 3 ? 0.7 : 0.28), z - 0.4], [r + 0.05, z + 0.3]], z < 3 ? dark : pale, { n: k, open: true, bottom: null })); });
        m.round(r, (k) => m.lathe(x, y, [[r + 0.02, top - 1.1], [r + 0.7, top - 0.8], [r + 0.7, top + 0.1], [r - 0.6, top + 0.14]], metal, { n: k, open: true, bottom: null }));
        m.fine(() => { for (let i = 0; i < 16; i++) { const a = (TAU * i) / 16 + 0.1; m.push().move(x, y).rotZ(a).box(r - 0.1, -0.16, z0 - 0.02, r + 1, 0.16, z0 + 1.5, dark, { skip: '-x' }).pop(); } });
    });
    lettered(m, TANK, 0.98, 31.9, 17, 7.4, 'AU 79', 'white:6', 'team:4.2');
    // Stairs around it, railing on the roof, hatch, breather and the float that shows how full it is.
    const end = H.spiralStairs(m, x, y, r, YARD, top + 0.2, { from: 0.17, dir: 1, wide: 4.6, mat: blue, skip: torn ? [7.6, 14] : undefined });
    H.ringRailing(m, x, y, top + 0.1, r + 0.4, { gaps: [[end + 0.02, 5.4]] });
    m.detail(() => {
        const [a, b] = at(end + 0.25, r - 4.4); m.round(1.8, (n) => { m.cyl(a, b, top + 1.4, top + 3.2, 1.7, 1.7, metal, { n: Math.max(8, n), bottom: null }); m.cyl(a, b, top + 3.1, top + 3.7, 2.1, 2.1, dark, { n: Math.max(8, n) }); }); m.fine(() => { m.torus(a, b, top + 4.6, 1, 0.14, H.plate('red:4.4'), { n: 10, k: 4 }); m.cyl(a, b, top + 3.6, top + 4.7, 0.2, 0.2, MAT.zinc, { n: 5 }); });
        H.vent(m, x, y, top + 3.3, { kind: 'mushroom', r: 1.3, h: 4 });
        m.push().move(x, y).rotZ(-0.34); m.box(r + 0.3, -1, 4.4, r + 0.6, 1, 34.6, H.plate('white:6')); m.fine(() => { for (let i = 0; i < 15; i++) m.box(r + 0.55, -0.8, 5.4 + i * 2, r + 0.68, i % 5 ? 0 : 0.8, 5.7 + i * 2, MAT.black); });
        m.box(r + 0.6, -0.9, 21, r + 1, 0.9, 22, H.plate('red:4.6')); m.rod([r + 0.85, 0, 22], [r + 0.85, 0, top + 1.6], 0.07, MAT.black, { n: 3 }); m.rod([r + 0.85, 0, top + 1.6], [r - 3, 0, top + 2.2], 0.07, MAT.black, { n: 3 }); m.box(r - 0.2, -0.5, top, r + 1.2, 0.5, top + 2, dark); for (const z of [9, 27]) m.box(r - 0.1, -0.3, z, r + 0.4, 0.3, z + 0.5, dark); m.pop();
        // Manhole at the foot.
        m.push().move(x, y).rotZ(-0.95); m.push().move(r - 0.3, 0, 7).rotY(TAU / 4); m.round(2.4, (n) => m.lathe(0, 0, [[2, 0], [2, 1], [2.5, 1], [2.5, 1.7], [0, 1.7]], metal, { n: Math.max(9, n), bottom: null })); m.fine(() => { for (let i = 0; i < 8; i++) { const q = (TAU * i) / 8; m.cyl(2.15 * Math.cos(q), 2.15 * Math.sin(q), 1.6, 1.95, 0.2, 0.2, MAT.zinc, { n: 5, bottom: null }); } }); m.pop(); m.pop();
    });
    H.pipe(m, [at(-1.14, r - 0.3, 5), at(-1.14, r + 4.4, 5), [...at(-1.14, r + 4.4, 0).slice(0, 2), YARD - 0.4]], 0.9, { mat: metal, saddles: 0, flanges: 0, ends: false, valve: 0.3 });
    if (torn) { H.puddle(m, x + 11, y + 13.4, YARD, 8, { mat: MUD, n: 11 }); m.detail(() => { const c = at(hole.a, r + 0.25, 0); m.skin([[-3.4, 10], [-3.8, 6], [-4.4, 2.6], [-6, 0.9]].map(([w, z], i) => [1, 0.33, -0.33, -1].map((k) => [c[0] - Math.sin(hole.a) * w * k + Math.cos(hole.a) * i * 0.5, c[1] + Math.cos(hole.a) * w * k + Math.sin(hole.a) * i * 0.5, z + (Math.abs(k) < 0.5 ? 0.6 : 0)])), MUD, { closed: false, crease: 60, flip: true }); }); H.scraps(m, x + 17, y + 12, { z: YARD, r: 6, n: 3, mat: pale }); }
}
// Golden mud: streaks that the rake has drawn into it.
const MUD = M.make((o, s, t, w, h, X, Y) => { const dx = X - BASIN[0], dy = Y - BASIN[1], d = Math.hypot(dx, dy), a = Math.atan2(dy, dx), v = noise3(d * 0.8 + a * 1.4, d * 0.34, 7) * 0.7 + noise3(X * 0.6, Y * 0.6, 2) * 0.3; M.set(o, v > 0.6 ? 'gold:5.6' : v > 0.44 ? 'gold:4.6' : 'gold:3.6'); }, { edge: 0, kind: 'none', surface: 'none', gloss: 0.45, place: true });
const WATER = H.plate('teal:4.4', { kind: 'none', surface: 'glass', gloss: 0.7 });
function basin(m) {
    const [x, y, r] = BASIN, rim = 13.4, deck = 16, S = m.damaged, crack = 0.72;
    // Wall with the stripe, gutter behind it, the weir over which the clear water runs, mud.
    if (S) H.tornShell(m, x, y, r, 1.4, 10.2, concrete, { a: crack, z: 7, w: 6, h: 6.4, lip: concrete, dark: MUD, teeth: 2 });
    m.round(r, (n) => m.lathe(x, y, [[r + 1.2, YARD - 0.1], [r, 1.4], [r, 10.2], [r + 0.6, 10.3], [r + 0.6, rim], [r - 0.8, rim], [r - 0.8, 12]], concrete, { n, bands: [MAT.foot, concrete, concrete, stripe, concrete, dark], bottom: null, open: true }));
    m.round(r, (n) => { m.lathe(x, y, [[r - 0.7, 12.1], [r - 2.8, 12.1]], WATER, { n, open: true, bottom: null }); m.lathe(x, y, [[r - 2.8, 11.4], [r - 2.8, 12.7], [r - 3.1, 12.7], [r - 3.1, 11.4]], metal, { n, open: true, bottom: null }); });
    m.round(r, (n) => m.lathe(x, y, [[r - 3.05, 12], [0, 12]], MUD, { n, open: true, bottom: null }));
    // Bridge with the drive in its middle.
    const [x0, x1] = [x - r - 3.4, x + r + 3.6];
    H.platform(m, [x0, y - 2.9, x1, y + 2.9], deck, { legs: [[x0 + 1, y - 2], [x0 + 1, y + 2], [x1 - 1, y - 2], [x1 - 1, y + 2]], ground: YARD, rails: ['N', 'S', 'W'], rail: H.SAFETY, mat: blue, size: 1.4 });
    m.round(2.4, (n) => { m.lathe(x, y, [[2.7, 12], [2.7, deck - 1.2]], metal, { n: Math.max(9, n), open: true, bottom: null }); m.lathe(x, y, [[2.5, deck], [2.5, deck + 1.4], [1.8, deck + 2.2], [1.8, deck + 4.2]], blue, { n: Math.max(9, n), top: blue, bottom: null }); });
    m.detail(() => { m.cyl(x, y, deck + 4.1, deck + 7.8, 1.3, 1.3, H.once('motorUp', () => M.ribbed('teal:4', { pitch: 0.5, depth: 0.5, sheet: 99, dir: 1 })), { n: 10, bottom: null, top: dark }); m.lathe(x, y, [[1.5, deck + 7.7], [1.5, deck + 8.4], [0.6, deck + 8.9]], dark, { n: 10, bottom: null, top: dark }); m.box(x + 1.2, y - 0.6, deck + 5.2, x + 2, y + 0.6, deck + 6.8, dark); });
    // Arms that sweep the surface.
    const now = m.now;
    m.detail(() => {
        m.part('rake', { parent: m.parts[now].name, pivot: [x, y, 12], casts: false });
        for (const a of [0, TAU / 2]) { m.push().move(x, y, 12.1).rotZ(a + 0.9); m.box(2.4, -0.3, 1.1, 10.6, 0.3, 1.6, dark); m.beam([2.4, 0, 2.6], [8.4, 0, 1.6], 0.3, 0.3, dark); for (let i = 0; i < 5; i++) { m.push().move(3.6 + i * 1.7, 0).rotZ(0.7); m.box(-0.8, -0.1, 0.02, 0.8, 0.1, 1.2, H.SAFETY); m.pop(); } m.pop(); }
        m.now = now;
    });
    m.anim('rake', { kind: 'spin', part: 'rake', axis: [0, 0, 1], turnsPerSecond: 0.03 });
    H.ladder(m, 'E', x1 - 0.1, y, YARD, deck, { off: 1.4 });
    H.on(m, 'S', y + r, 0, 0, () => { m.detail(() => { m.box(x - 3.6, 0.1, 4.4, x + 3.6, 0.5, 7.8, dark, { front: MAT.black }); H.sign(m, x - 3.4, 4.6, x + 3.4, 7.6, 'NO SWIM', { y: 0.45, ground: 'white:5.8', ink: 'red:4' }); }); });
    // Pump: draws the mud from the bottom and lifts it over the path into the tank.
    const px = x - r - 4, py = y - 12, to = TANK[1] - 5.4;
    m.box(px - 2.6, py - 6, YARD - 0.1, px + 2.6, py + 5.4, 1.6, MAT.foot);
    H.pump(m, px, py, 1.5, { turn: 1, out: 4 });
    H.pipe(m, [[px, py + 3.4, 4.2], [px, py + 6.8, 4.2], [x - r + 1.9, py + 6.8, 4.2]], 0.8, { mat: metal, saddles: 0, flanges: 0 });
    H.pipe(m, [[px, py + 2.6, 7.6], [px, py + 2.6, 24.6], [px, to, 24.6], [TANK[0] + Math.sqrt(TANK[2] ** 2 - 5.4 ** 2) - 0.2, to, 24.6]], 0.8, { mat: metal, saddles: 0, flanges: 0, valve: 0.24 });
    if (S) H.puddle(m, x + 13, y + 12.4, YARD, 7, { mat: MUD, n: 10 });
}

// ---------------------------------------------------------------- mill, scrubber, stack
// Shell of the mill: rows of bolts hold the liners, two stripes show how fast it turns.
const SHELL = M.make((o, s, t, w, h, X, Y, Z, seed) => {
    const p = w / 12, q = h / 8, a = M.mod(s, p) - p / 2, b = M.mod(t, q) - q / 2, d = Math.hypot(a, b);
    pale.shade(o, s, t, w, h, X, Y, Z, seed);
    if (M.mod(s + (t / h) * w * 0.5, w / 2) < w * 0.05) M.set(o, 'team:4.2');
    if (d < 0.55) { o.tone += a + b < 0 ? 0.9 : -0.9; } else if (d < 0.8) o.tone -= 1.1;
}, { kind: 'metal', edge: 0.8 });
function mill(m) {
    const [x0, x1, y, z, r] = MILL, gear = [73.4, 77.6], along = (fn) => { m.push().move(0, y, z).rotY(TAU / 4); fn(); m.pop(); };
    // Bearings on their piers, a pit below.
    m.box(x0 - 8, y - 8, YARD - 0.1, x1 + 8, y + 8, 1.4, MAT.foot);
    for (const x of [x0 - 5, x1 + 5]) {
        m.box(x - 2.6, y - 6, 1.3, x + 2.6, y + 6, z - 4, MAT.foot, { bevel: 0.4 });
        m.extrude('x', [[y - 5.4, z - 4.1], [y + 5.4, z - 4.1], [y + 5.4, z - 2.6], [y + 4.4, z - 2.2], ...Array.from({ length: 7 }, (_, i) => { const a = (i * Math.PI) / 6; return [y + 4.4 * Math.cos(a), z + 0.4 + 4.4 * Math.sin(a)]; }), [y - 4.4, z - 2.2], [y - 5.4, z - 2.6]], x - 2, x + 2, blue, { crease: 40 });
        m.detail(() => { for (const s of [-1, 1]) m.cyl(x, y + s * 4.9, z - 2.7, z - 1.6, 0.4, 0.4, MAT.zinc, { n: 6 }); m.cyl(x, y, z + 4.7, z + 6.2, 0.7, 0.7, MAT.brass, { n: 7 }); });
    }
    const now = m.now;
    m.part('mill', { parent: m.parts[now].name, pivot: [0, y, z], casts: false });
    along(() => {
        m.round(r, (n) => m.lathe(0, 0, [[3, x0 - 8], [3, x0 - 2.2], [r, x0], [r, x1], [3, x1 + 2.2], [3, x1 + 8]], pale, { n, bands: [metal, blue, SHELL, blue, metal], bottom: MAT.void, top: MAT.void }));
        m.detail(() => {
            m.round(r, (n) => { for (const x of [x0 + 0.1, 63, x1 - 0.7]) m.lathe(0, 0, [[r - 0.1, x], [r + 0.7, x], [r + 0.7, x + 0.7], [r - 0.1, x + 0.7]], blue, { n, open: true, bottom: null }); });
            m.fine(() => { for (let i = 0; i < 12; i++) for (let k = 0; k < 8; k++) { const a = (TAU * (i + 0.5)) / 12, x = x0 + ((k + 0.5) * (x1 - x0)) / 8; if (x > gear[0] - 1.4 || Math.abs(x - 63.4) < 1) continue; m.push().rotZ(a).move(r - 0.1, 0, x).rotY(TAU / 4); m.cyl(0, 0, 0, 0.6, 0.62, 0.46, metal, { n: 6, bottom: null }); m.pop(); } for (let i = 0; i < 10; i++) for (const [x, s] of [[x0 - 1.4, -1], [x1 + 1.4, 1]]) { const a = (TAU * i) / 10; m.push().rotZ(a).move(5.4, 0, x + s * 0.1).box(-0.4, -0.4, -0.5, 0.4, 0.4, 0.5, MAT.zinc).pop(); } });
            // Lid through which the steel balls are filled in.
            m.push().rotZ(0.4).move(r - 0.2, 0, 57).box(0, -2.4, -2.4, 0.9, 2.4, 2.4, dark, { bevel: 0.2 }).pop();
        });
        // Screen drum at the end: what is still too coarse falls out of it.
        m.round(4.2, (n) => m.lathe(0, 0, [[4.4, x0 - 17], [4.4, x0 - 8.2], [2.8, x0 - 8]], H.once('screen', () => M.grille('steel:4.4', { pitch: 0.9, bar: 0.4 })), { n: Math.max(10, n), bands: [H.once('screen', () => M.grille('steel:4.4', { pitch: 0.9, bar: 0.4 })), blue], bottom: MAT.void, open: true }));
    });
    m.now = now; m.anim('mill', { kind: 'spin', part: 'mill', axis: [1, 0, 0], turnsPerSecond: 0.2 });
    // Guard over the gear ring, gear, coupling and motor on their block.
    along(() => m.round(r + 3, (n) => m.lathe(0, 0, [[r + 0.9, gear[0]], [r + 2.8, gear[0]], [r + 2.8, gear[1]], [r + 0.9, gear[1]]], H.SAFETY, { n, open: true, bottom: null })));
    const py = 5, lay = (a, b, r0, r1, mat, n = 9) => { m.push().move(a, py, 8.4).rotY(TAU / 4); m.round(r0, (k) => m.cyl(0, 0, 0, b - a, r0, r1, mat, { n: Math.max(n, k) })); m.pop(); };
    m.box(gear[0] + 0.1, 1.8, 4.6, gear[1] - 0.1, 9, 12.2, H.SAFETY, { bevel: 0.6 });
    m.box(50, 1.4, YARD - 0.1, 73, 8.6, 4.4, MAT.foot, { bevel: 0.3 });
    m.box(63.6, 2, 4.3, 71.4, 8, 11.6, blue, { bevel: 0.8 });
    lay(51.6, 60.2, 2.9, 2.9, H.once('motor', () => M.ribbed('teal:4', { pitch: 0.5, depth: 0.5, sheet: 99, dir: 1 })));
    m.detail(() => {
        lay(71.2, gear[0] + 0.3, 1, 1, metal); lay(60.1, 63.8, 1.6, 1.6, H.SAFETY); lay(50.8, 51.7, 2.4, 2.9, dark); m.box(53, 2.6, 4.3, 59, 7.4, 5.8, dark); m.box(54.4, 3.4, 11.1, 57.6, 6.6, 12.4, dark, { bevel: 0.2 });
        m.box(62.8, 1.8, 7.8, 72.2, 8.2, 8.3, blue); m.cyl(67.5, 5, 11.5, 12.8, 0.6, 0.6, MAT.brass, { n: 7 }); H.puddle(m, 61, 9.6, YARD, 2.2);
        for (const [a, b] of [[48.6, 1], [48.6, 9.4]]) m.box(a - 0.4, b - 0.4, YARD - 0.2, a + 0.4, b + 0.4, 9, H.SAFETY);
    });
    // Feed: chute from the tower into the box before the hollow axle.
    H.hotDuct(m, [89.6, DOCK[1] + 0.4, 38], [89.6, y + 3.4, 26.4], 4.6, 4.6, { mat: metal, frames: 5 });
    m.loft([[2.4, 2.4, 14.6], [3.8, 4.4, 20], [3.8, 4.4, 26.6]].map(([a, b, q]) => [[89.4 - a, y - b, q], [89.4 + a, y - b, q], [89.4 + a, y + b, q], [89.4 - a, y + b, q]]), metal, { crease: 1, end: blue });
    m.detail(() => { for (const a of [86.4, 92.4]) for (const b of [y - 3.8, y + 3.8]) m.box(a - 0.5, b - 0.5, YARD, a + 0.5, b + 0.5, 24, blue); for (const b of [y - 3.8, y + 3.8]) m.box(86, b - 0.4, 19.4, 92.8, b + 0.4, 20.4, blue); });
    // Sump under the screen, pump that lifts the slurry.
    m.box(x0 - 17.8, y - 6, YARD - 0.1, x0 - 8.2, y + 6, 9, concrete, { top: MUD }); m.detail(() => H.ring(m, [x0 - 17.8, y - 6, x0 - 8.2, y + 6], 8.8, 1.2, 0.2, 0.7, concrete));
    m.detail(() => { m.box(x0 - 18, y - 6.4, 22.8, x0 - 8.4, y + 6.4, 23.6, metal); for (const s of [-1, 1]) m.box(x0 - 18, y + s * 6 - 0.4, 9.8, x0 - 17.2, y + s * 6 + 0.4, 22.9, blue); });
}
// Scrubber: water rains through the fumes. Its pipe leads into the stack.
function fumes(m) {
    const [x, y] = SCRUB, [a, b] = STACK, r = 6, neck = 50.4;
    H.hotDuct(m, [52, HALL[1] + 0.4, 31], [52, 28.3, 31], 5.4, 5.4, { mat: metal, frames: 4 }); H.hotDuct(m, [54.9, 31, 31], [22, 31, 31], 5.7, 5.7, { mat: metal, frames: 6.4, bellows: [0.55] }); H.hotDuct(m, [x, 31, 31], [x, y + 3, 31], 6, 6, { mat: metal, frames: 9 });
    for (const q of [36.4, 47.4]) { H.column(m, q, 31, YARD, 27.8, { size: 1.8, mat: blue }); m.detail(() => m.box(q - 0.7, 27.6, 27.4, q + 0.7, 34.4, 28.1, blue)); }
    m.prism(Array.from({ length: 8 }, (_, i) => { const q = (TAU * (i + 0.5)) / 8; return [x + 8 * Math.cos(q), y + 8 * Math.sin(q)]; }), YARD - 0.1, 2, MAT.foot);
    m.round(r, (n) => m.lathe(x, y, [[r + 0.6, 1.9], [r, 3], [r, 17], [r, 21], [r, 40], [2.2, 46]], pale, { n, bands: [dark, pale, TEAM, pale, metal], bottom: null, open: true }));
    H.pipe(m, [[x, y, 45], [x, y, neck], [a + 3, b, neck]].map(([p, q, z]) => [p, q, z]), 2.2, { mat: metal, saddles: 0, flanges: 9 });
    H.ringPlatform(m, x, y, 26, r, r + 4.6, { hole: ['N', 5.2], mat: blue, brackets: 6 });
    H.ladder(m, 'N', y - r, x, YARD + 1.2, 26, { off: 2 });
    m.detail(() => {
        m.oneSided(() => { for (const z of [10, 21.4, 39.6]) m.round(r, (n) => m.lathe(x, y, [[r + 0.6, z - 0.4], [r + 0.6, z + 0.4], [r - 0.1, z + 0.4]], metal, { n, open: true, bottom: null })); });
        // Ring of water pipes with the nozzles, sight glass, hatch.
        for (const z of [33, 36.4]) { m.torus(x, y, z, r + 0.9, 0.34, H.plate('field:3.8'), { n: 16, k: 5 }); m.fine(() => { for (let i = 0; i < 8; i++) { const q = (TAU * i) / 8; m.push().move(x, y, z).rotZ(q).box(r - 0.1, -0.3, -0.3, r + 1, 0.3, 0.3, MAT.brass).pop(); } }); }
        m.rod([x + (r + 0.9) * 0.8, y + (r + 0.9) * 0.6, YARD], [x + (r + 0.9) * 0.8, y + (r + 0.9) * 0.6, 36.4], 0.36, H.plate('field:3.8'), { n: 6 });
        for (const [q, z, k, c] of [[0.35, 30.6, 1.3, H.lamp('amber')], [2.4, 30.6, 1.3, H.lamp('amber')], [2.7, 7, 2.2, pale]]) { m.push().move(x, y, z).rotZ(q).move(r - 0.3, 0).rotY(TAU / 4); m.round(k, (n) => m.lathe(0, 0, [[k, 0], [k, 1], [k * 0.7, 1]], dark, { n: Math.max(8, n), bottom: null, top: c })); m.pop(); }
    });
    H.stack(m, a, b, 2.4, 108, { r: 4.2, mat: pale, bands: [[70, 76, TEAM], [100.4, 106.4, TEAM]], foot: 1.6, door: 'E' });
    H.strakes(m, a, b, 4.2, 78, 100, { deep: 0.9, turns: 0.8 });
}
// Gas that is left over burns high above the yard.
function flare(m) {
    const [x, y] = FLARE, top = 95, z0 = 2.6;
    m.box(x - 5.4, y - 5.4, YARD - 0.1, x + 5.4, y + 5.4, z0, MAT.foot, { bevel: 0.3 });
    H.lattice(m, x, y, z0 - 0.1, top, 7.8, 2.6, { mat: pale, r: 0.4 });
    m.core(() => m.cyl(x, y, z0, top + 4, 0.9, 0.9, metal, { n: 4 }));
    m.detail(() => {
        m.round(0.9, (n) => m.lathe(x, y, [[0.9, z0], [0.9, top + 1], [1.3, top + 2], [1.3, top + 5]], metal, { n: Math.max(6, n), bottom: null, top: MAT.black }));
        m.round(2.6, (n) => m.lathe(x, y, [[1.8, top + 0.8], [2.5, top + 2.2], [2.8, top + 7], [2.5, top + 7], [2.2, top + 2.4]], TEAM, { n: Math.max(9, n), bands: [TEAM, TEAM, dark, dark], open: true, bottom: null }));
        m.box(x - 1.7, y - 1.7, top - 0.3, x + 1.7, y + 1.7, top + 0.1, pale);
        // Vessel that catches the water before it, valve, pipe out of the ground.
        const vx = x - 10.6; m.round(2.2, (n) => m.lathe(vx, y - 1, [[0.8, 5], [2.2, 6.4], [2.2, 14], [0.9, 15.6]], pale, { n: Math.max(9, n), bands: [metal, pale, metal], top: metal }));
        for (let i = 0; i < 3; i++) { const q = (TAU * i) / 3 + 0.5; m.beam([vx + 2 * Math.cos(q), y - 1 + 2 * Math.sin(q), YARD - 0.1], [vx + 2 * Math.cos(q), y - 1 + 2 * Math.sin(q), 8.4], 0.5, 0.5, dark); }
        H.pipe(m, [[vx + 2, y - 1, 11.4], [x - 5.8, y - 1, 11.4], [x - 5.8, y, 8], [x, y, 8]], 0.6, { mat: metal, saddles: 0, flanges: 0, valve: 0.2 }); H.pipe(m, [[vx - 2, y - 1, 9], [vx - 4.6, y - 1, 9], [vx - 4.6, y - 1, YARD - 0.3]], 0.6, { mat: metal, saddles: 0, flanges: 0 });
        H.gauge(m, vx, 12, { y: y + 1.2, r: 0.8 });
    });
    flame(m, 'GAREFNL3', x, y, top + 4.6);
    m.point('flame', x, y, top + 9);
}
// Four pictures of a flame that leans with the wind; inside it is nearly white.
function flame(m, name, x, y, z) {
    const tongue = (k, h, r, mat, n, rows) => { const w = [0, 0.9, -0.5, 0.4][k], ring = (t) => { const q = r * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) ** 0.8 * (1 + 0.16 * Math.sin(t * 9 + k * 2.1)) * (1 - t * 0.3), dx = -t * t * h * (0.34 + w * 0.08) + Math.sin(t * 6 + k * 1.7) * r * 0.24 * t, dy = Math.cos(t * 5 + k * 2.6) * r * 0.26 * t; return Array.from({ length: n }, (_, i) => { const a = (TAU * i) / n; return [x + dx + q * Math.cos(a), y + dy + q * Math.sin(a), z + t * h]; }); }; m.skin(Array.from({ length: rows + 1 }, (_, i) => ring(i / rows)), mat, { crease: 80 }); };
    pictures(m, name, 4, 0.36, (k) => { const h = [15, 17.6, 13.8, 16.4][k]; m.level(() => tongue(k, h, 2.7, FIRE, 5, 4), () => tongue(k, h, 2.7, FIRE, 9, 9)); m.level(() => tongue(k, h * 0.62, 1.75, HOT, 4, 3), () => tongue(k, h * 0.62, 1.75, HOT, 8, 6)); });
}

// ---------------------------------------------------------------- work
// While a miner tips its load: lumps ride up the belt, a stream falls out of the spout of the elevator into the bin.
function work(m) {
    const l = Math.hypot(A[0] - B[0], A[2] - B[2]);
    pictures(m, 'conveyor0', 4, 0.5, (k) => m.detail(() => m.along(A, B, () => { for (let i = 0; i < 10; i++) { const q = M.mod(i * 0.1 + k * 0.025 + hash(i, 1, 9) * 0.05, 1), u = (hash(i, 2, 9) - 0.5) * 20, lump = (flat) => () => G.nugget(m, u, 0.7, 2 + q * (l - 4), 1.7 + hash(i, 3, 9), i, ORE, flat); m.level(lump(true), lump(false)); } })));
    const [x, y, z] = [LIFT[0] - 1, 46, 79.8];
    pictures(m, 'pour0', 3, 0.3, (k) => m.detail(() => { for (let i = 0; i < 7; i++) { const t = (i + k / 3) / 7, d = t * 1.1, lump = (flat) => () => G.nugget(m, x + (hash(i, k, 2) - 0.5) * 2.4, y + d * 6, z - d * d * 9, 1.2 + hash(i, k, 4) * 0.8, i * 3 + k, ORE, flat); m.level(lump(true), lump('plain')); } }));
}

// ---------------------------------------------------------------- yard
function yard(m) {
    const z = YARD;
    work(m);
    // Bars waiting for the lorry; the warm ones on top belong to the cat.
    for (const [x, y, turn, layers, top] of [[74.6, 112.4, 0, 4, 0], [86, 112.2, 0.03, 3, 2]]) H.stand(m, x, y, z, turn, () => { H.pallet(m, 0, 0); bars(m, 0, 0, 1.12, { layers, top }); });
    H.cat(m, 74.2, 112.6, z + 1.12 + 4 * 1.15 - 0.06, { turn: 0.6 });
    H.forklift(m, 73.2, 94.6, z, { lift: 1.6, mat: H.SAFETY, load: () => { H.pallet(m, 0, 0, 0); bars(m, 0, 0, 1.12, { layers: 3 }); } });
    m.detail(() => { for (const [a, b, c, d] of [[68.4, 107.6, 91, 108], [68.4, 116.6, 91, 117], [68.4, 108, 68.8, 116.6], [80, 108, 80.4, 116.6], [90.6, 108, 91, 116.6]]) H.marking(m, a, b, c, d, z, 'gold:5.2'); H.marking(m, 66.8, 81.4, 67.4, 104, z, 'gold:5.2'); H.marking(m, 79.2, 90, 79.8, 104, z, 'gold:5.2'); });
    showcase(m, 27.4, 82.6, z);
    // Spare drum of a miner on its trestles, with what one needs to change the teeth.
    cutter(m, 109, 109.6, z);
    H.toolbox(m, 102.6, 113.6, z, { turn: 0.4 }); H.gasBottle(m, 101.4, 103, z, { c: 'teal:4' }); H.gasBottle(m, 103.5, 102.6, z, { c: 'red:4.2' });
    H.wheelbarrow(m, 86.4, 95.4, z, { turn: 2.2, load: ORE }); H.on(m, 'S', DOCK[3], 0, 0, () => H.tools(m, 87.6, z, { kinds: ['spade', 'broom'] }));
    H.hydrant(m, 116.6, 103, z); H.bin(m, 42.2, 83.4, z, { turn: 2 });
    H.streetLamp(m, 117, 116.6, { z, h: 42, turn: 3, reach: 7 }); H.streetLamp(m, 82.6, 3.4, { z, h: 42, turn: 0, reach: 7 });
    H.manhole(m, 72.4, 85.4, z); H.gully(m, 64, 84, z); H.gully(m, 104, 116, z);
    H.on(m, 'E', DOCK[2], 0, 0, () => H.camera(m, 35.4, 41, { yaw: 0.6, tilt: 0.5 }));
    m.point('fire', 60, 66, EAVES).point('fire', 98, 60, RIM).point('fire', 20, 60, 46);
}
// The first lump they have found, under glass.
function showcase(m, x, y, z) {
    m.box(x - 2.2, y - 2.2, z - 0.1, x + 2.2, y + 2.2, z + 0.7, MAT.foot); m.box(x - 1.7, y - 1.7, z + 0.6, x + 1.7, y + 1.7, z + 7, dark, { bevel: 0.2 });
    m.detail(() => {
        const t = z + 7; m.box(x - 2, y - 2, t - 0.1, x + 2, y + 2, t + 0.4, MAT.brass);
        for (const s of [-1, 1]) for (const k of [-1, 1]) m.box(x + s * 1.75 - 0.12, y + k * 1.75 - 0.12, t + 0.3, x + s * 1.75 + 0.12, y + k * 1.75 + 0.12, t + 4.4, MAT.brass);
        m.box(x - 1.95, y - 1.95, t + 4.3, x + 1.95, y + 1.95, t + 4.8, MAT.brass); m.cyl(x, y, t + 0.3, t + 0.9, 1.1, 1.1, H.cloth('red:3.8'), { n: 9 });
        G.nugget(m, x, y, t + 1.9, 1.35, 11, ORE); m.box(x - 0.5, y - 0.5, t + 4, x + 0.5, y + 0.5, t + 4.32, dark, { bottom: H.lamp('warm') });
        H.on(m, 'S', y + 1.7, x, 0, () => H.sign(m, -1.4, z + 3.4, 1.4, z + 5.4, 'NO 1', { ground: 'gold:4.8', ink: 'ink:3', thick: 0.2 }));
    });
}
// Drum with a spiral of teeth, as the miners carry it, l long.
function cutter(m, x, y, z, { l = 15, r = 2.5 } = {}) {
    const c = z + 6.6;
    for (const s of [-1, 1]) { const a = x + s * l * 0.4; for (const q of [-1, 1]) m.beam([a, y + q * 2.8, z - 0.1], [a, y + q * 0.6, c - 1], 0.7, 0.7, MAT.oak); m.box(a - 0.5, y - 2.2, c - 1.6, a + 0.5, y + 2.2, c - 0.8, MAT.oak); }
    m.push().move(x - l / 2, y, c).rotY(TAU / 4);
    m.round(r, (n) => m.lathe(0, 0, [[0.6, -2], [0.6, 0], [r * 0.72, 0.1], [r * 0.72, l - 0.1], [0.6, l], [0.6, l + 2]], metal, { n: Math.max(9, n), bands: [MAT.zinc, dark, metal, dark, MAT.zinc] }));
    m.detail(() => { for (const s of [0, TAU / 2]) m.skin(Array.from({ length: 19 }, (_, i) => { const a = s + (i / 18) * TAU * 1.5; return [r * 0.7, r * 1.02].map((R) => [R * Math.cos(a), R * Math.sin(a), 0.5 + (i / 18) * (l - 1)]); }), H.plate('gun:4.6'), { closed: false, crease: 60 }); m.fine(() => { for (const s of [0, TAU / 2]) for (let i = 0; i < 12; i++) { const a = s + ((i + 0.5) / 12) * TAU * 1.5; m.push().move(0, 0, 0.5 + ((i + 0.5) / 12) * (l - 1)).rotZ(a).move(r * 0.96, 0).rotY(TAU / 4); m.cyl(0, 0, 0, 1.1, 0.4, 0.08, i % 5 === 2 && s ? MAT.brass : MAT.zinc, { n: 5 }); m.pop(); } }); });
    m.pop();
}
