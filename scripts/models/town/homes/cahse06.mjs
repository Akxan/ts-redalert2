// CAHSE06, mobile home of 1974 that has come to rest on piers of blocks: 8.25 x 2.9 m of cream sheet with the orange stripes of its time. Tyres keep the
// roof quiet in the wind, a blue sheet covers the leak, the dish is as wide as a car. The owner mends motorcycles; his sofa stands on the deck, the dog sleeps before it.
import { H, M, MAT, TAU } from '../../lib/house.mjs';
import { DECK, dog, shrub } from './kit.mjs';
import { bikeWheel, motorbike } from './motorbike.mjs';
import { ALU, bowRoof, hubcap, panRoof, plankRail, raggedSheet, stripes, tyre, windowCooler } from './trailer.mjs';

// Plot 80 x 40. House, floor, eaves, height of the stripes; deck before the door.
const BODY = [5, 5.4, 71, 28.4], FLOOR = 6, EAVES = 25, LINE = 9.4, DOOR = 27.4, DECKS = [21, 51], DEEP = 11;
const [X0, Y0, X1, Y1] = BODY, MID = (Y0 + Y1) / 2;
const siding = (c) => M.ribbed(c, { dir: 1, pitch: 2.4, depth: 0.16, sheet: 40, surface: 'plate' }), CREAM = siding('cream:5.6'), ORANGE = siding('orange:4.3'), BROWN = siding('wood:2.8');
// Orange and brown stripes around the house that climb a step towards the living room.
const PAINT = { ...CREAM, place: true, shade: (o, ...at) => { const z = o.z - LINE - 6.4 * Math.min(1, Math.max(0, (39.6 - o.x) / 7)); (z > 0 && z < 2.2 ? ORANGE : z > 2.8 && z < 3.7 ? BROWN : CREAM).shade(o, ...at); } };
const SKIRT = H.sheet('stone:5.2', 0, 1.8), ROOF = H.sheet('white:5.2', 0, 4), TRIM = H.plate('orange:4.2'), LINING = H.planks('timber:3.6'), PANS = stripes('orange:5', 'white:6', 5.2), PLAID = 'brick:3.6', UNDER = H.planks('wood:3.2');
const WOOD = { core: MAT.pine, loose: ALU, tear: { size: [3.4, 0, 1], share: 0.35 } };

export const CAHSE06 = H.structure(2, 1, (m) => {
    H.breach(m, 65, Y1, 21, 11);
    m.group('home', 0);
    home(m); skirting(m);
    m.group('roof', 0.4);
    roof(m);
    m.group('yard', 0.6);
    deck(m); workshop(m); ends(m); behind(m);
}, { ruin, garrison: { doors: false } });

function home(m) {
    H.storeys(m, BODY, FLOOR, [EAVES - FLOOR], PAINT, {
        S: [[['p', 13.4, { w: 13.6, bars: [3, 1], lit: true }], ['d', DOOR, { kind: 'glazed', mat: H.wood('orange:3.8'), light: null, stoop: { side: '-', wide: 2 * (DOOR - DECKS[0]), deep: DEEP, mat: DECK, foot: UNDER, rail: null } }], ['p', 42], ['w', 62]]],
        N: [[['p', 14], ['o', 28], ['d', 41, { kind: 'panel', mat: H.wood('cream:5'), light: null, stoop: { side: '+', wide: 11, deep: 5, mat: MAT.light, foot: H.brick('stone:4.6'), rail: null } }], ['p', 62]]],
        E: [[['p', MID]]], W: [[['p', MID]]],
    }, { ...WOOD, t: 1.2, foot: null, lit: 0.3, inside: furniture, floorIn: MAT.lino, lining: LINING, column: MAT.pine, ports: { S: 0, E: 0, N: 0, W: 0 }, window: { w: 9.6, h: 8.4, sill: 7, bars: [2, 1], mat: ALU, ledge: null, head: 'trim', headMat: ALU, look: 'curtain' }, door: { frame: ALU } });
    H.on(m, 'S', Y1, 0, 0, () => { H.wallLamp(m, 33.4, FLOOR + 14.6, { reach: 1.6 }); if (m.damaged) return; windowCooler(m, 63.2, FLOOR + 7.2); for (const [x, z] of [[53.6, 21], [53.4, 17.8], [56, 19.4]]) hubcap(m, x, z); });
    m.box(X0 + 0.1, Y0 + 0.1, FLOOR - 1.4, X1 - 0.1, Y1 - 0.1, FLOOR, MAT.steelDark, { bottom: MAT.void, open: true });
}
// Sheets from the floor to the ground. One of them leans beside its place, so that one sees the pier, the beam and the wheel of the journey.
const GAP = [8, 17];
function skirting(m) {
    const [a, b] = GAP, top = FLOOR - 0.6, y = Y1 - 0.4;
    for (const [side, from, to, at] of [['S', X0 + 0.4, a, y], ['S', b, X1 - 0.4, y], ['E', Y0 + 0.4, y, X1 - 0.4], ['N', X0 + 0.4, X1 - 0.4, Y0 + 0.4], ['W', Y0 + 0.4, y, X0 + 0.4]]) H.on(m, side, at, 0, 0, () => { m.poly([[from, 0, -2], [to, 0, -2], [to, 0, top], [from, 0, top]], [0, 1, 0], SKIRT); m.detail(() => m.box(from, -0.1, top - 0.6, to, 0.2, top + 0.1, ALU)); });
    H.on(m, 'S', y, 0, 0, () => {
        const deep = -9;
        m.poly([[a, deep, -0.3], [b, deep, -0.3], [b, 0, -0.3], [a, 0, -0.3]], [0, 0, 1], MAT.earth); m.poly([[a, deep, -0.3], [b, deep, -0.3], [b, deep, top], [a, deep, top]], [0, 1, 0], MAT.void); m.poly([[a, deep, top], [b, deep, top], [b, 0, top], [a, 0, top]], [0, 0, -1], MAT.void);
        for (const [x, s] of [[a, 1], [b, -1]]) m.poly([[x, deep, -0.3], [x, 0, -0.3], [x, 0, top], [x, deep, top]], [s, 0, 0], MAT.void);
        m.detail(() => { m.box(a, -4.2, top - 1.2, b, -3.4, top, MAT.rust); m.box(9, -5, -0.4, 12.4, -2.4, top - 1.2, H.brick('stone:4.4')); if (m.damaged) return; m.push().move(18.4, 0.5, 0).rotX(0.12).rotY(0.05); m.box(0, 0, 0, 8.4, 0.25, top, SKIRT); m.pop(); });
        if (!m.damaged) { m.push().move(15, -3.4, 2.3).rotX(TAU / 4); tyre(m, 0, 0, -0.8); m.pop(); H.cat(m, 13.6, 1, 0, { turn: 2.6, c: 'white:5' }); }
    });
}
function furniture(m, { rect: [x0, y0, x1, y1], z, top }) {
    m.at(0, 0, z + 0.1, () => m.texels(2, () => {
        const wall = { mat: LINING }, high = top - z;
        H.partition(m, 'y', 32.6, y0, y0 + 9, 0, high, wall); H.partition(m, 'y', 51.6, y0, y1, 0, high, { ...wall, doors: [{ a: y0 + 12, w: 6.6 }] });
        H.put(m, 'sofa', 18, y0 + 0.2, 0, { w: 12, colour: 'gold:4' }); H.put(m, 'table', 16, y0 + 9, 0, { w: 6, l: 4 });
        // The set that is never switched off.
        m.box(x0 + 0.2, y0 + 8, 0, x0 + 3.6, y0 + 13.6, 4, MAT.oak); m.box(x0 + 0.2, y0 + 7.6, 4, x0 + 3.8, y0 + 14, 8.4, MAT.black); m.poly([[x0 + 3.9, y0 + 8.2, 4.6], [x0 + 3.9, y0 + 13.4, 4.6], [x0 + 3.9, y0 + 13.4, 7.8], [x0 + 3.9, y0 + 8.2, 7.8]], [1, 0, 0], H.lamp('cool'));
        H.put(m, 'kitchen', 51, y0 + 11, 1, { w: 12 }); H.put(m, 'table', 36.2, y1 - 8, 0, { w: 5.6, l: 6 });
        H.put(m, 'bed', 60, y0 + 0.3, 0, { wide: 10, colour: 'teal:4' }); H.put(m, 'cupboard', x1 - 0.2, y1 - 5, 1, { w: 8 });
    }));
}

function roof(m) {
    const { at } = bowRoof(m, BODY, EAVES, { mat: ROOF, wall: PAINT, trim: TRIM }), on = (x, y, fn) => { const [z, slope] = at(y); if (!H.isTorn(m, x, y, z, 2)) fn(z, slope); };
    H.vent(m, 55, 12, at(12)[0] - 0.2, { kind: 'turbine', r: 1.5, h: 5.4, part: 'vent' }); m.anim('CAHSE06_VENT', { kind: 'spin', part: 'vent', axis: [0, 0, 1], turnsPerSecond: 0.5 });
    H.vent(m, 34, 10.6, at(10.6)[0] - 0.2, { kind: 'stack', r: 0.9, h: 7, mat: MAT.zinc }); m.detail(() => m.lathe(34, 10.6, [[1.7, at(10.6)[0] + 7.1], [0.1, at(10.6)[0] + 8.3]], MAT.zinc, { n: 9 }));
    // Blue sheet over the leak, held by tyres.
    const x0 = 9, x1 = 25, rows = [7, 11, 15, 19.4, 23].map((y) => [x0, (x0 + x1) / 2, x1].map((x, i) => [x + (i - 1) * 0.4 * Math.sin(y), y, at(y)[0] + 0.25 + 0.12 * ((i + y) & 1)]));
    m.detail(() => m.skin(rows, H.canvas('glass:4.2'), { closed: false, crease: 60 }));
    for (const [x, y, r] of [[10.4, 9, 2.5], [22.6, 9.4, 2.7], [16, 20.6, 2.5], [41, 21, 2.6], [47, 12.6, 2.4], [66, 11, 2.6]]) on(x, y, (z, slope) => tyre(m, x, y, z + 0.1, { r, slope }));
}
// Deck of planks with its tin roof: sofa, beer crate, dog.
function deck(m) {
    const [a, b] = DECKS, c = 2 * DOOR - a, front = Y1 + DEEP, tin = [34, b + 0.4];
    m.box(c, Y1, -0.1, b, front, FLOOR, UNDER, { top: DECK });
    m.detail(() => { m.box(a - 0.3, front - 0.1, FLOOR - 1.3, b + 0.2, front + 0.45, FLOOR + 0.2, MAT.board); for (const x of [a + 0.7, 31, 41, b - 0.7]) m.box(x - 0.5, front - 0.2, -0.3, x + 0.5, front + 0.3, FLOOR - 1.2, MAT.board); });
    H.on(m, 'S', Y1, 0, 0, () => {
        const [from, to] = tin, bent = 43;
        panRoof(m, from, m.damaged ? bent : to, 22.9, { out: DEEP - 0.4, mat: PANS, ground: FLOOR, posts: m.damaged ? [from + 0.8] : [from + 0.8, to - 1.2] });
        // The blast has bent the last sheets down.
        if (m.damaged) m.sheer(() => m.poly([[bent, 8.6, 14.2], [to, 7.4, 12], [to, -0.1, 22.9], [bent, -0.1, 22.9]], [0, 1, 0.6], PANS));
    });
    plankRail(m, [[b - 0.6, Y1 + 0.6], [b - 0.6, Y1 + DEEP - 0.6], [a + 0.6, Y1 + DEEP - 0.6]], FLOOR);
    if (m.damaged) return;
    m.at(0, 0, FLOOR, () => { H.put(m, 'sofa', 45, Y1 + 0.3, 0, { w: 10.4, colour: PLAID }); dog(m, 45.6, 36, 0.05, { turn: 0.1 }); beer(m, 40.6, 36.8, 0.05); });
}
// Crate of bottles that serves as a table, a tin and an ashtray on it.
const beer = (m, x, y, z) => m.detail(() => {
    m.box(x - 1.6, y - 1.2, z, x + 1.6, y + 1.2, z + 2.4, H.plate('gold:4.8'), { bevel: 0.1, top: MAT.void }); m.fine(() => { for (let i = 0; i < 8; i++) m.cyl(x - 1.1 + (i % 4) * 0.74, y - 0.5 + (i > 3 ? 1 : 0), z + 1.6, z + 2.7, 0.24, 0.12, H.plate('wood:3', { gloss: 0.4 }), { n: 6 }); });
});
// The machine on its crate, the front wheel at the wall, tools, a tin for the oil.
function workshop(m) {
    if (m.damaged) { m.push().move(62, 36, 1.3).rotX(1.44); motorbike(m, 0, 0, 0, { c: 'red:4.2' }); m.pop(); H.debris(m, 66, 33, { r: 6, n: 8, mats: [ALU, MAT.pine] }); return; }
    motorbike(m, 60.6, 34.4, 0, { c: 'red:4.2', front: false });
    m.push().move(55.4, Y1 + 0.9, 2.5).rotX(-0.2); bikeWheel(m); m.pop();
    m.detail(() => { m.box(68.6, 32.4, 0, 72.2, 34.2, 1.7, H.plate('teal:3.8'), { bevel: 0.15, top: MAT.void }); m.push().move(70.4, 32.4, 1.7).rotX(0.5); m.box(-1.8, -0.2, 0, 1.8, 0, 1.5, H.plate('teal:3.8')); m.pop(); m.cyl(62, 38, 0, 0.7, 1.3, 1.5, MAT.zinc, { n: 9, top: MAT.black }); });
    // Two spanners on a rag.
    m.detail(() => m.box(65.6, 36.2, -0.1, 69, 38.6, 0.25, H.cloth('red:3.4'))); m.fine(() => { for (const [x, a] of [[66.5, 1.4], [68, 1.8]]) { m.push().move(x, 37.4, 0.22).rotZ(a); m.box(-0.8, -0.12, 0, 0.8, 0.12, 0.18, MAT.steel); m.box(0.7, -0.24, 0, 1.1, 0.24, 0.2, MAT.steel); m.pop(); } });
}
// To the east gas, a tractor's tyre with flowers and the pole of the dish; to the west the shaft that pulled the house here.
function ends(m) {
    m.box(71.4, 20.4, -0.3, 75.4, 28, 0.5, MAT.slab);
    m.detail(() => { for (const y of [22.4, 26]) { m.round(1.5, (n) => m.lathe(73.4, y, [[1.2, 0.4], [1.5, 1], [1.5, 8.2], [1, 9.2], [0.5, 9.5]], H.plate('white:5.6'), { n, smooth: true })); m.cyl(73.4, y, 9.2, 10.6, 0.8, 0.8, MAT.zinc, { n: 7, open: true, bottom: null }); } m.pipe([[73.4, 22.4, 10.8], [73, 24.2, 11.4], [73.4, 26, 10.8]], 0.18, MAT.copper, { n: 4 }); m.pipe([[73, 24.2, 11.3], [71.6, 24.2, 11.3], [71.6, 24.2, 4]], 0.18, MAT.copper, { n: 4 }); });
    const [x, y] = [75, 7], white = H.plate('stone:5.8');
    m.box(x - 1.8, y - 1.8, -0.4, x + 1.8, y + 1.8, 0.5, MAT.foot); H.post(m, x, y, 0.4, 32, 0.7, MAT.galvanised); m.detail(() => { m.beam([X1 - 0.1, y, 22], [x, y, 22], 0.8, 0.5, MAT.steelDark); m.cable([x - 0.6, y, 31], [X1, 10, 20], 1.6, 0.14, MAT.black, { n: 3 }); });
    H.dish(m, x, y, 31.6, { r: 6, h: 3.4, turn: -0.55, up: 0.62, mat: white });
    tyre(m, 75.2, 35, 0, { r: 3.8, h: 2.2, mat: H.rubber('white:5.4'), fill: MAT.earth }); m.detail(() => shrub(m, 75.2, 35, 2.7, { h: 4.2, z: 1.7, flowers: 'red:5', share: 0.4 }));
    m.detail(() => { for (const s of [-1, 1]) m.beam([X0 + 1, MID + s * 6, 4], [1.6, MID + s * 0.4, 4], 0.8, 0.9, MAT.rust); m.box(0.4, MID - 0.8, 3.2, 2.4, MID + 0.8, 5, MAT.rust, { bevel: 0.2 }); m.box(1.6, MID - 0.8, -0.3, 3.2, MID + 0.8, 3.3, H.brick('stone:4.4')); });
}
// Meter with its mast through the edge of the roof, washing machine, flap of the boiler, the ladder that leads to the tyres.
function behind(m) {
    H.on(m, 'N', Y0, 0, 0, () => {
        H.meter(m, 22, 9); m.detail(() => { m.pipe([[22, 0.7, 13], [22, 0.7, 34], [22, 1.6, 35], [22, 2.4, 34.2]], 0.36, MAT.galvanised, { n: 5 }); m.box(50.6, -0.1, 7.2, 55, 0.25, 17, H.plate('cream:5'), { front: H.louvre('cream:5', 1.2) }); });
        if (m.damaged) return;
        m.detail(() => { m.box(6, 0.3, 0.1, 10.8, 4.6, 6.8, H.plate('white:5.4'), { bevel: 0.2 }); m.box(6, 0.3, 6.8, 10.8, 1.2, 8, H.plate('white:5.4')); m.push().move(8.4, 4.6, 3.6).rotX(-TAU / 4); m.round(1.4, (n) => m.cyl(0, 0, -0.1, 0.25, 1.4, 1.3, MAT.chrome, { n, top: M.dark('glass:3') })); m.pop(); m.pipe([[10.4, 0.4, 6], [12.4, 0.5, 6.6], [12.6, 0.1, 9]], 0.2, MAT.black, { n: 4 }); });
        m.detail(() => { for (const x of [29.4, 32.6]) m.beam([x, 4.6, -0.1], [x, 1.5, 27.4], 0.4, 0.8, MAT.pine); for (let i = 1; i < 11; i++) m.rod([29.4, 4.6 - 0.285 * i, 2.5 * i], [32.6, 4.6 - 0.285 * i, 2.5 * i], 0.2, MAT.pine, { n: 4 }); });
    });
}

// Beams, axles and bows, sheets with ragged edges, the springs of the sofa; the pole of the dish has bent in the heat.
function ruin(m) {
    const BURNT = siding('cream:3'), bow = (x, from, to) => m.pipe(Array.from({ length: 7 }, (_, i) => { const a = Math.PI * (from + ((to - from) * i) / 6); return [x + 1.4 * Math.sin(a * 2), MID - 11 * Math.cos(a), 5 + 20 * Math.sin(a) ** 0.55]; }), 0.42, MAT.rust, { n: 4 });
    for (const y of [MID - 5.4, MID + 5.4]) m.box(X0 - 1, y - 0.6, 3.4, X1, y + 0.6, 5, MAT.rust);
    for (const x of [12, 34, 60]) for (const y of [MID - 5.4, MID + 5.4]) m.box(x - 1.8, y - 1.2, -0.3, x + 1.8, y + 1.2, 3.5, H.brick('stone:3.4'));
    m.box(X0 + 0.5, Y0 + 0.5, 4.9, X1 - 0.5, Y1 - 0.5, 5.6, MAT.darkwood); m.detail(() => { for (let x = X0 + 4; x < X1; x += 8.6) m.box(x - 0.4, Y0 + 0.7, 3.9, x + 0.4, Y1 - 0.7, 5, MAT.rust); });
    for (const [side, from, to, high, seed] of [['S', X0, 30, 11, 2], ['S', 42, X1, 9, 7], ['N', X0, X1, 15, 4], ['E', Y0, Y1, 10, 3], ['W', Y0, Y1, 14, 6]]) H.onWall(m, side, BODY, 0, 0, () => raggedSheet(m, from, to, 5, high, BURNT, { seed }));
    bow(10, 0, 1); bow(24, 0.1, 1); bow(41, 0, 0.6); bow(66, 0, 1);
    for (const [x, y] of [[20, 24], [33, 12], [50, 20], [58, 10]]) tyre(m, x, y, 5.5, { r: 2.3, h: 1, mat: MAT.rust });
    // Stove and refrigerator, its door open; what is left of the deck.
    m.box(30, 6.6, 5.5, 35, 11.4, 12, H.plate('white:4')); m.box(37, 6.6, 5.5, 42, 11, 17, H.plate('white:4.4'));
    m.detail(() => { for (const [x, y] of [[31.4, 8], [33.6, 8], [31.4, 10], [33.6, 10]]) m.cyl(x, y, 11.9, 12.2, 0.8, 0.8, MAT.black, { n: 7 }); m.box(30.6, 11.3, 6.4, 34.4, 11.6, 10, MAT.black); m.poly([[37.4, 11.1, 6], [41.6, 11.1, 6], [41.6, 11.1, 16.6], [37.4, 11.1, 16.6]], [0, 1, 0], MAT.black); m.push().move(42, 11, 6).rotZ(1.1); m.box(-4.8, 0, 0, 0, 0.5, 10.8, H.plate('white:4')); m.pop(); });
    m.box(DECKS[0] + 2, Y1 + 1, -0.3, DECKS[1] - 3, Y1 + 9, 1.4, MAT.darkwood); m.detail(() => { for (const [x, h] of [[24, 4.6], [31, 9.4], [40, 6.2], [47, 11]]) m.box(x - 0.45, Y1 + 9, -0.3, x + 0.45, Y1 + 9.9, h, MAT.darkwood); });
    m.push().move(61, 36, 1.4).rotX(1.36); motorbike(m, 0, 0, 0, { c: 'brick:2.4' }); m.pop();
    m.pipe([[75, 7, -0.3], [75, 7, 9], [74, 9, 15], [70, 14, 18]], 0.7, MAT.rust, { n: 6 }); m.push().move(69, 15, 18).rotX(0.4); m.lathe(0, 0, [[1, 0], [5.6, 1.6]], H.plate('stone:3.4'), { n: 10, open: true, bottom: null }); m.pop();
    H.rubble(m, 18, 16, { z: 5.5, r: 7, h: 3, kind: 'steel' }); H.rubble(m, 56, 17, { z: 5.5, r: 8, h: 3.4, kind: 'steel' }); H.debris(m, 34, 35, { r: 6, n: 10, mats: [MAT.rust, MAT.darkwood] });
    m.point('fire', 26, 17, 8).point('fire', 56, 17, 9).point('smoke', 40, 17, 9); H.scorch(m, 38, 17, 8, 34, 1.1);
}
