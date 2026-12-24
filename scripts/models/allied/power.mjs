// GAPOWR, gas turbine power station of the Allies, 10 x 10 m. Gas comes out of the ground at the south-west corner and climbs to the deck of the hall, where the
// turbine draws in air from the south. The hot gas leaves through an insulated duct into two steel stacks, the generator stands behind the turbine; its current
// goes down through the deck and over to the transformer. Below: the control room behind tall windows, condenser and pumps behind it.
import { H, M, MAT, TAU, TEAM } from '../lib/house.mjs';

// Hall, its floor and its deck, the yard; shaft of the turbine: x and height; middle of the duct; stacks and their platforms.
const HALL = [11, 7, 49, 61], FLOOR = 2.2, DECK = 31, YARD = 0.8, X = 30, SHAFT = 46.4, DUCT = 45.2, STACKS = [[65.5, 17], [65.5, 47]], RIM = 96, RING = 75, DOOR = 30.4;
const metal = H.plate('steel:5.6'), pale = H.plate('white:5.4'), blue = H.plate('steel:4'), dark = MAT.steelDark, silver = H.plate('steel:5.3'), quilt = H.canvas('stone:5.4'), hot = H.cast('copper:3.2'), gas = H.plate('gold:4.6'), oil = H.plate('copper:4.2'), chrome = H.plate('steel:6.4', { gloss: 0.5 });
const flange = H.bolted(dark, 1.8), frames = H.plate('gun:4.2'), cladding = H.sheet('cloth:4.6'), concrete = H.concrete('stone:5.7'), decking = H.concrete('stone:5');

export const powerStation = H.structure(2, 2, (m) => {
    H.breach(m, 19, 61, 19, 12.5);
    m.group('base', 0);
    H.yard(m, [1, 1, 79, 79], YARD);
    m.group('hall', 0.08);
    hall(m);
    m.group('turbine', 0.32);
    deck(m);
    turbine(m);
    generator(m);
    m.group('stacks', 0.5);
    stacks(m);
    m.group('yard', 0.65);
    yard(m);
}, { garrison: false });

// ---------------------------------------------------------------- hall
function hall(m) {
    const tall = { w: 9.6, h: 19.4, sill: 3.4, bars: [2, 4], look: 'open', pane: VIEW }, y0 = HALL[1], top = DECK - 3.8;
    H.storeys(m, HALL, FLOOR, [DECK - FLOOR], cladding, {
        S: [[['w', 18.3, tall], ['d', DOOR, { kind: 'glazed', mat: TEAM, transom: 3.4, canopy: 'glass' }], ['w', 42.5, tall]]],
        E: [[['w', 14.6], ['w', 53]]],
        N: [[['g', 23, { w: 18, h: 18, kind: 'tilt', mat: H.sheet('teal:3.8') }], ['o', 41]]],
        W: [[['w', 17], ['w', 47]]],
    }, { inside: machineRoom, ports: 0, lit: 0, window: { mat: frames, bars: [2, 3], look: 'open' }, reveal: concrete });
    H.piers(m, HALL, FLOOR, top, { mat: concrete, wide: 2.4, out: 0.8 });
    for (const [side, at] of [['S', [24.2, 36.6]], ['E', [23, 41]], ['N', [35.6]], ['W', [32]]]) H.onWall(m, side, HALL, 0, 0, () => { for (const a of at) H.pilaster(m, a, FLOOR, top, { mat: concrete, wide: 2.6, out: 0.8, foot: 1.4 }); });
    // Beam that carries the deck, with the stripe of the owner and the name of the house.
    H.ring(m, HALL, top, DECK + 0.7 - top, 1.4, 1.2, concrete);
    H.ring(m, HALL, top + 0.9, 1.9, 1.54, 0, H.plaster('team:4.2'), { inside: false });
    H.on(m, 'S', HALL[3], 0, 0, () => H.sign(m, DOOR - 9, top + 0.4, DOOR + 9, top + 3.4, 'POWER STATION', { y: 1.5, ground: 'team:3.6', ink: 'white:6.4' }));
    H.on(m, 'N', y0, 0, 0, () => H.switchbox(m, 46.2, FLOOR + 3, { w: 3.6, h: 6, to: YARD }));
    m.extrude('x', [[y0 + 0.2, YARD - 0.1], [y0 - 4.6, YARD - 0.1], [y0 - 4.6, YARD + 0.1], [y0 + 0.2, FLOOR]], 13.6, 32.4, MAT.foot);
    for (const x of [18.3, 42.5]) m.point('window', x, HALL[3] + 1, 16);
}
// Control room at the windows, behind its wall the condenser, pumps and the feet of the turbine.
function machineRoom(m, { rect: [x0, y0, x1, y1], z, top }) {
    const wall = y1 - 16;
    H.partition(m, 'x', wall, x0, x1, z, top, { mat: H.plaster('field:4.6'), doors: [{ a: DOOR }] });
    m.at(0, 0, z, () => {
        for (const [a, b, turn] of [[13.8, 24.4, 2.2], [35.9, 46.2, 1.8]]) {
            H.on(m, 'S', wall + 0.5, 0, 0, () => { m.box(a, 0, 7, b, 0.6, 19, dark, { front: PLAN, skip: '-y' }); m.box(a - 0.3, 0, 19, b + 0.3, 1.6, 19.6, dark, { bottom: H.lamp('white') }); });
            // Desk with screens on its slope, a chair, a lamp.
            m.extrude('x', [[wall + 4, 0], [wall + 8.6, 0], [wall + 8.6, 5.6], [wall + 5.6, 6.8], [wall + 4, 6.8]], a, b, blue);
            for (const x of [a + 2.6, b - 2.6]) { m.box(x - 1.8, wall + 4.6, 6.8, x + 1.8, wall + 5.8, 9.8, MAT.black); m.box(x - 1.5, wall + 5.8, 7.1, x + 1.5, wall + 5.9, 9.5, SCREEN); }
            H.put(m, 'chair', (a + b) / 2, wall + 13.6, turn, { mat: MAT.black });
            H.pendant(m, (a + b) / 2, wall + 9, top - z, { colour: 'white', drop: 4 });
        }
        if (!m.damaged) { m.push().move(X - 11, 19, 7).rotY(TAU / 4).lathe(0, 0, [[4, -1], [5, 0], [5, 22], [4, 23]], H.plate('field:4.4'), { n: 12 }).pop(); for (const x of [X - 7, X + 7]) m.box(x - 1, 15.4, 0, x + 1, 22.6, 3.4, MAT.foot); }
        for (const x of [21, 39]) m.box(x - 1.4, 38.6, 0, x + 1.4, 41.4, top - z, MAT.slab);
    });
}
// Plan of the plant on the wall: lines, valves, lamps. What one sees of all that through the window from far away.
const spark = (list, a) => M.LAMP[list[Math.floor(a * list.length)]];
const PLAN = M.make((o, s, t) => {
    const u = Math.floor(s / 0.5), v = Math.floor(t / 0.5), a = M.H(Math.floor(u / 5), Math.floor(v / 4), 5);
    M.set(o, 'gun:4.4');
    if (v % 4 === 2 && a < 0.8) M.set(o, ['gold:5', 'red:4.6', 'teal:5', 'white:5.4'][Math.floor(a * 5)]);
    if (u % 5 === 2 && a > 0.35) M.set(o, 'white:5');
    if (u % 5 === 2 && v % 4 === 2) o.index = spark(['green', 'green', 'amber', 'red', 'green'], M.H(u, v, 9));
}, { surface: 'none', edge: 0, kind: 'metal' });
const SCREEN = M.make((o, s, t, w) => { M.set(o, 'field:2.4'); if (Math.floor(t / 0.3) % 2 && s < w * (0.4 + 0.5 * M.H(Math.floor(t / 0.3), Math.floor(w * 9), 3))) o.index = M.LAMP.green; }, { surface: 'glass', edge: 0 });
const VIEW = M.make((o, s, t, w, h, X0, Y0, Z0, seed) => {
    const u = Math.floor(s / 0.5), v = Math.floor(t / 0.5);
    M.pane(o, 'glass:2.5', s, t, w, h, 0.2);
    if (Math.abs(t - h * 0.84) < 0.3 && s > w * 0.2 && s < w * 0.8) o.index = M.LAMP.white;
    else if (v === Math.floor(h * 0.76) && M.H(u, seed, 3) > 0.45) o.index = M.LAMP.green;
    else if (t > h * 0.5 && t < h * 0.74 && !(u % 3) && !(v % 3) && M.H(u, v, 7) > 0.3) o.index = spark(['green', 'amber', 'green', 'red'], M.H(v, u, 7));
}, { edge: 0, surface: 'glass' });

// ---------------------------------------------------------------- deck
function deck(m) {
    const [x0, y0, x1, y1] = HALL, w = x0 - 0.8, e = x1 + 0.8, n = y0 - 0.8, s = y1 + 0.8, z = DECK + 0.6, floor = DECK + 0.1;
    m.texels(2, () => H.floor(m, HALL, floor, { mat: decking, t: 0.1, under: null, rebar: 0 }));
    // Stairs along the west wall, their landing, the railing around the deck.
    H.platform(m, [2, 5.6, x0 - 1.42, 12.6], z + 0.24, { legs: [[3.2, 6.8], [3.2, 11.4]], ground: YARD, rails: ['N', 'W'], rail: H.SAFETY, mat: blue });
    H.stairsUp(m, 'S', 12.6, 5.8, YARD, z + 0.24, { wide: 7, mat: blue, rail: H.SAFETY });
    // The shell has torn the railing in the south-west corner.
    if (m.damaged) { H.railing(m, [[w, 12.8], [w, 46]], z, { mat: H.SAFETY }); H.railing(m, [[33, s], [e, s], [e, n], [w, n]], z, { mat: H.SAFETY }); m.detail(() => { for (const q of [8.4, 4.4]) H.tube(m, [[33, s, z + q], [30.6, s + 0.6, z + q - 1], [27.8, s + 2.6, z + q - 4.6]], 0.18, H.SAFETY); }); }
    else H.railing(m, [[w, 12.8], [w, s], [e, s], [e, n], [w, n]], z, { mat: H.SAFETY });
    for (const [a, b, c, d] of [[13, 10, 13.5, 58.6], [13, 58.1, 47.4, 58.6]]) H.marking(m, a, b, c, d, floor, 'gold:4.6');
    // Floodlights on the corners.
    for (const [x, turn] of [[w, 2.5], [e, 1.5]]) if (!m.damaged || x === e) { m.detail(() => H.bar(m, [x, s, z], [x, s, z + 14], 0.3, blue)); H.floodlight(m, x, s, z + 14, { turn, tilt: 0.55, size: 1.1 }); }
    // A fitter is at work on a burner: steps, tools, the cap he has taken off, his jacket on the railing.
    if (m.damaged) H.stand(m, 44.8, 45, floor + 2.1, 0.86, () => { m.rotY(TAU / 4); H.stepLadder(m, 0, 0, -6, { h: 13 }); }); else H.stepLadder(m, 45.4, 45.4, floor, { turn: 1, h: 13 });
    H.toolbox(m, 45, 53, floor, { turn: 0.7 });
    m.detail(() => m.lathe(44.6, 56.6, [[2.2, floor], [2.2, floor + 0.7], [1.4, floor + 1.4], [0, floor + 1.6]], metal, { n: 9 }));
    if (!m.damaged) H.on(m, 'S', s, 0, 0, () => H.jacket(m, 44, z + 8.4));
}

// ---------------------------------------------------------------- turbine
// Frame along the shaft: x to the east, y down, z to the south.
const shaft = (m, fn) => { m.push().move(X, 0, SHAFT).rotX(-TAU / 4); fn(); return m.pop(); };
const ring = (n, from, fn) => { for (let i = 0; i < n; i++) { const a = from + (TAU * i) / n; fn(Math.cos(a), Math.sin(a), a, i); } };
const SPIRAL = M.make((o, s, t, w, h) => { M.set(o, M.mod(s / w + (t / h) * 0.8, 1) < 0.16 ? 'white:6.2' : 'team:4.2'); }, { kind: 'metal', surface: 'plate' });

function turbine(m) {
    // Cradles on blocks of concrete.
    for (const [y, r] of [[40, 8], [53, 7.6]]) {
        m.box(X - 10.4, y - 2.2, DECK - 0.1, X + 10.4, y + 2.2, DECK + 2.6, MAT.foot, { bevel: 0.3 });
        m.extrude('y', [[X - 9.4, DECK + 2.5], [X + 9.4, DECK + 2.5], [X + r + 0.8, SHAFT - 3], [X + r - 1, SHAFT - 3], [X + 4, SHAFT - 7.4], [X - 4, SHAFT - 7.4], [X - r + 1, SHAFT - 3], [X - r - 0.8, SHAFT - 3]], y - 0.8, y + 0.8, blue);
    }
    shaft(m, () => {
        const bell = [[10.1, 56.6], [10.1, 57.8], [11.3, 59.9], [11.6, 60.6], [11.1, 61], [10.2, 60.6], [9.3, 58.8], [9.3, 55.8]], paint = [TEAM, TEAM, TEAM, TEAM, TEAM, H.plate('steel:4.4'), H.plate('steel:4.4')];
        m.core(() => { m.lathe(0, 0, [[9.6, 36.6], [9, 42.6], [8.8, 49], [7.8, 49.4], [9.4, 56.6]], metal, { n: 8, bands: [quilt, hot, metal, metal], bottom: null, open: true }); m.lathe(0, 0, [bell[0], bell[3], [9.3, 58.8]], TEAM, { n: 9, bottom: null, top: MAT.void }); });
        const casing = (n) => {
            m.level(() => m.lathe(0, 0, [[10.2, 36.6], [9.4, 38], [8.7, 42.2], [9.5, 42.6], [6.6, 43], [6.6, 48.4], [9, 48.8], [7.6, 49.3], [9.1, 55.6], [10.1, 56.2]], metal, { n, bottom: null, open: true, bands: [dark, quilt, dark, dark, hot, dark, dark, metal, dark] }), () => m.lathe(0, 0, [[10.2, 36.6], [10.2, 38], [9.3, 38], [8.7, 42.2], [9.5, 42.2], [9.5, 43], [6.6, 43], [6.6, 48.4], [9, 48.4], [9, 49.3], [7.6, 49.3], [8, 51], [8.5, 51], [8.5, 51.5], [8.1, 51.5], [8.6, 53.4], [9.1, 53.4], [9.1, 53.9], [8.7, 53.9], [9.1, 55.6], [10.1, 55.6], [10.1, 56.6]], metal, { n, bottom: null, open: true, bands: [flange, dark, dark, quilt, dark, dark, dark, hot, dark, flange, dark, metal, blue, blue, blue, metal, blue, blue, blue, metal, dark, flange] }));
            m.level(() => m.lathe(0, 0, [bell[0], [11.5, 60.2], bell[4], bell[6], bell[7]], TEAM, { n, bands: paint.slice(3), bottom: null, top: MAT.void }), () => m.lathe(0, 0, bell, TEAM, { n, bands: paint, bottom: null, top: MAT.void }));
        };
        m.detail(() => m.level(() => casing(15), () => casing(21)));
        m.detail(() => {
            // Eight burners around the shaft, one of them is open; the ring that feeds them.
            ring(8, TAU / 16, (c, s, a, i) => m.along([7.4 * c, 7.4 * s, 42.8], [9.3 * c, 9.3 * s, 48.8], (l) => {
                if (i === 7) m.lathe(0, 0, [[1.9, 0], [1.9, l * 0.55], [2.2, l * 0.55], [2.2, l * 0.62], [1.4, l * 0.62], [1.4, l * 0.4]], hot, { n: 9, bottom: null, top: MAT.void, bands: [hot, metal, metal, metal, MAT.dark] });
                else m.level(() => m.lathe(0, 0, [[1.9, 0], [1.9, l - 0.6], [0.9, l + 0.5]], hot, { n: 6, bottom: null, bands: [hot, metal] }), () => { m.lathe(0, 0, [[1.9, 0], [1.9, l * 0.55], [2.2, l * 0.55], [2.2, l * 0.62], [1.9, l * 0.66], [2.1, l - 0.3], [1.4, l + 0.5]], hot, { n: 8, bottom: null, bands: [hot, metal, metal, metal, metal, metal] }); m.cyl(0, 0, l + 0.5, l + 1.4, 0.4, 0.4, gas, { n: 6 }); });
            }));
            m.level(() => m.torus(0, 0, 50.3, 10.5, 0.4, gas, { n: 14, k: 3 }), () => m.torus(0, 0, 50.3, 10.5, 0.36, gas, { n: 30, k: 5 }));
            ring(8, TAU / 16, (c, s, a, i) => i === 7 || m.rod([10.5 * c, 10.5 * s, 50.3], [9.5 * c, 9.5 * s, 49.6], 0.26, gas, { n: 4, open: true, bottom: null }));
            // Flanges in which the casing opens, rods that turn the guide vanes, pipes with air for the hot end.
            for (const s of [-1, 1]) { m.beam([s * 8, 0, 49.4], [s * 9.4, 0, 55.5], 1.3, 0.8, metal); m.fine(() => { for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7; m.push().move(s * (8.2 + t * 1.4), 0, 49.4 + t * 6.1).rotX(TAU / 4).cyl(0, 0, -0.75, 0.75, 0.26, 0.26, MAT.zinc, { n: 6 }).pop(); } }); }
            m.fine(() => { ring(18, 0, (c, s) => m.beam([8.9 * c, 8.9 * s, 52], [9.1 * c, 9.1 * s, 53.2], 0.3, 0.6, chrome)); m.torus(0, 0, 52.1, 9, 0.18, chrome, { n: 24, k: 3 }); });
            for (const s of [-1, 1]) H.tube(m, [[s * 3.4, -7.4, 52.4], [s * 3.4, -10.6, 52], [s * 3.4, -11.8, 50], [s * 3.4, -11.8, 43], [s * 3.4, -10.8, 40.6], [s * 3.4, -8, 40]], 0.85, silver);
            // Struts behind the rotor.
            ring(6, 0.3, (c, s, a) => m.push().rotZ(a).box(2, -0.3, 55.9, 9.4, 0.3, 57, dark).pop());
        });
    });
    rotor(m);
    hood(m);
    services(m);
}
// One blade along x, its axis along z.
const blade = (m, at) => {
    const row = (r, chord, pitch, bend) => [-1, 0, 1].map((k) => { const u = (k * chord) / 2; return [r, u * Math.cos(pitch) + (k ? 0 : bend) * Math.sin(pitch), at - u * Math.sin(pitch) + (k ? 0 : bend) * Math.cos(pitch)]; });
    m.oneSided(() => m.level(() => m.skin([row(2.2, 3, 0.95, 0.3), row(9, 4, 0.42, 0.25)], chrome, { closed: false, crease: 60, flip: true }), () => m.skin([row(2.2, 3, 0.95, 0.35), row(4.6, 3.6, 0.78, 0.34), row(7, 3.9, 0.56, 0.3), row(9.05, 3.9, 0.4, 0.22)], chrome, { closed: false, crease: 60, flip: true })));
};
// Eleven twisted blades and the spinner with its spiral.
function rotor(m) {
    const at = 58.4, now = m.now;
    m.part('rotor', { pivot: [X, at, SHAFT] });
    shaft(m, () => {
        const count = 11, gone = m.damaged ? [3, 4, 8] : [];
        ring(count, 0.2, (c, s, a, i) => {
            if (gone.includes(i)) return;
            m.push().rotZ(a);
            blade(m, at);
            m.pop();
        });
        m.oneSided(() => m.level(() => m.lathe(0, 0, [[2.6, at - 1.4], [2.6, at + 0.6], [1.8, at + 2.4], [0, at + 3.6]], SPIRAL, { n: 9, bottom: null }), () => m.lathe(0, 0, [[2.6, at - 1.4], [2.6, at + 0.4], [2.35, at + 1.5], [1.7, at + 2.6], [0.8, at + 3.4], [0, at + 3.6]], SPIRAL, { n: 14, smooth: true, bottom: null })));
    });
    m.now = now;
    m.anim('GAPOWR_A', { kind: 'spin', part: 'rotor', axis: [0, 1, 0], turnsPerSecond: 0.8 });
}
// Hood that gathers the hot gas, on four legs, and the coupling to the generator.
function hood(m) {
    const [y0, y1] = [27, 36.8], outline = (r, low) => [[X - r, low], [X + r, low], ...Array.from({ length: 9 }, (_, i) => [X + r * Math.cos((i * Math.PI) / 8), SHAFT + r * Math.sin((i * Math.PI) / 8)])];
    m.extrude('y', outline(10.3, 34), y0, y1, silver, { crease: 40 });
    m.detail(() => { for (const y of [y0 - 0.2, (y0 + y1) / 2 - 0.3, y1 - 0.5]) m.extrude('y', outline(10.8, 33.6), y, y + 0.7, silver, { crease: 40 }); });
    for (const x of [X - 9, X + 9]) for (const y of [28.4, 35.4]) m.box(x - 0.9, y - 0.9, DECK, x + 0.9, y + 0.9, 34.2, blue);
    m.detail(() => { for (const x of [X - 9, X + 9]) for (const y of [28.4, 35.4]) { m.box(x - 1.7, y - 1.7, DECK, x + 1.7, y + 1.7, DECK + 0.6, blue); H.bolts(m, x, y, DECK + 0.6, 1.9, 4); } });
    shaft(m, () => { m.lathe(0, 0, [[2.4, 23.4], [2.4, 27.2]], H.SAFETY, { n: 10, bottom: null, open: true }); });
    // Hatch to look into the hood, eyes for the crane.
    H.on(m, 'W', X - 10.3, 0, 0, () => m.detail(() => { m.box(29.6, 0, 38, 34, 0.7, 44, metal, { bevel: 0.2 }); for (const z of [39, 43]) m.box(28.9, 0, z - 0.3, 29.9, 0.9, z + 0.3, dark); m.box(33, 0.7, 40.6, 33.4, 1.3, 41.6, MAT.black); }));
    // Pigeons warm their feet up there.
    if (!m.damaged) for (const [x, y, turn] of [[-1.6, 31.9, 0.4], [1.2, 32, 3.4], [3.4, 31.8, 1.2]]) H.bird(m, X + x, y, SHAFT + Math.sqrt(116.6 - x * x), { turn, c: x > 3 ? 'white:5.4' : 'steel:4' });
    m.fine(() => { for (const y of [28.6, 35]) m.push().move(X, y, SHAFT + 11.1).rotX(TAU / 4).torus(0, 0, 0, 0.8, 0.2, dark, { n: 8, k: 3 }).pop(); });
}
// Skid with the oil of the bearings, the pipe with the gas, bottles against fire.
function services(m) {
    const z = DECK + 0.1;
    m.box(13.6, 38, z, 18, 52, z + 4.6, H.plate('teal:4'), { bevel: 0.2 });
    m.detail(() => {
        m.push().move(15.8, 41, z + 4.5); H.pump(m, 0, 0, 0, { turn: 1, out: 3, r: 1.1 }); m.pop();
        for (const y of [47, 50]) { m.round(1.2, (n) => m.lathe(15.8, y, [[1.2, z + 4.5], [1.2, z + 8.2], [0.8, z + 9]], pale, { n })); }
        H.tube(m, [[15.8, 47, z + 8.8], [15.8, 47, z + 10.4], [19, 47, z + 10.4], [23.4, 49, z + 10.4]], 0.4, oil); H.tube(m, [[15.8, 50, z + 8.8], [15.8, 50, z + 11.4], [18, 50, z + 11.4], [22, 54, z + 11.4]], 0.4, oil);
    });
    const up = [12.4, 63.2], pipe = { mat: gas, flanges: 20, saddles: 9, ground: YARD, bend: 1.4 }, low = [[21.6, 74, YARD], [21.6, 74, 6]], high = [[up[0], up[1], 6], [...up, DECK + 3.4], [up[0], 54.6, DECK + 3.4], [20.4, 54.6, DECK + 3.4], [20.4, 50.3, DECK + 3.4], [20.4, 50.3, 42]];
    if (!m.damaged) H.pipe(m, [...low, [up[0], 74, 6], ...high], 0.9, { ...pipe, valve: 0.2 });
    // Torn off behind the valve: the gas burns.
    else { H.pipe(m, [...low, [18.8, 74, 6]], 0.9, { ...pipe, saddles: 0 }); H.pipe(m, [[14, 74.4, 5.3], [up[0], 73.6, 6], ...high], 0.9, { ...pipe, bend: 1 }); }
    m.point('fire', 17, 74, 6.4);
    H.bottles(m, 12.6, 20, z, { n: 5, turn: 3 });
}

// ---------------------------------------------------------------- generator
function generator(m) {
    const [x0, x1, y0, y1] = [X - 9.4, X + 9.4, 9.4, 23.6], z = DECK, roof = 52.4;
    m.box(x0 - 0.8, y0 - 0.6, z, x1 + 0.8, y1 + 0.6, z + 1.8, dark);
    m.core(() => m.box(x0, y0, z + 1.7, x1, y1, roof, metal, { bevel: 2 }));
    m.detail(() => {
        m.rounded(x0, y0, z + 1.7, x1, y1, roof, 2.6, metal, { edge: 2.2, steps: 2, n: 3 });
        m.rounded(x0 - 0.24, y0 - 0.24, 44.4, x1 + 0.24, y1 + 0.24, 48.4, 2.8, TEAM, { edge: 0 });
        for (const side of ['E', 'W']) H.on(m, side, side === 'E' ? x1 : x0, 0, 0, () => { for (const a of [13, 19.8]) H.grille(m, a - 2.6, 35, a + 2.6, 42.6); });
        H.on(m, 'N', y0, 0, 0, () => { m.box(X - 4, -0.1, 34.4, X + 4, 0.4, 43, pale, { bevel: 0.1 }); m.box(X + 2.6, 0.4, 38, X + 3, 1, 39.4, MAT.black); H.sign(m, X - 2.4, 39.6, X + 1.6, 42.2, 'HIGH|VOLTAGE', { y: 0.4, ink: 'ink:4', ground: 'gold:5' }); });
    });
    // Two fans in the roof cool it.
    for (const [i, x] of [X - 4.6, X + 4.6].entries()) {
        m.detail(() => m.round(3.6, (n) => m.lathe(x, 16.5, [[4.1, roof - 0.2], [3.9, roof + 1.6], [3.5, roof + 1.6], [3.5, roof + 0.05]], dark, { n, open: true, bottom: null })));
        H.rotor(m, x, 16.5, roof + 0.12, 3.5, { part: `cooler${i}`, blades: 5 });
        m.anim(`cooler${i}`, { kind: 'spin', part: `cooler${i}`, axis: [0, 0, 1], turnsPerSecond: i ? -0.9 : 1.2 });
    }
    // Box with the terminals, the cables go down through the deck.
    m.box(x1 - 0.1, 12.4, z + 3, x1 + 3.6, 20.4, 43.4, pale, { bevel: 0.2 });
    m.detail(() => { for (const y of [14, 16.4, 18.8]) { H.tube(m, [[x1 + 2, y, z + 3.2], [x1 + 2, y, z]], 0.6, MAT.black); m.cyl(x1 + 2, y, z + 0.1, z + 0.5, 1, 1, dark, { n: 8 }); } });
    m.point('steam', 14.4, 28, DECK + 9).point('steam', 14.4, 31.6, DECK + 9);
    H.vent(m, 14.4, 28, DECK, { r: 0.9, h: 8, kind: 'cowl' }); H.vent(m, 14.4, 31.6, DECK, { r: 0.9, h: 8, kind: 'cowl' });
}

// ---------------------------------------------------------------- stacks
function stacks(m) {
    const [[x, a], [, b]] = STACKS, r = 6, mid = (a + b) / 2, bands = [[60, 68, TEAM], [80, 88, TEAM]];
    H.stack(m, x, a, 2.6, RIM, { r, mat: pale, bands, door: 'E' });
    H.stack(m, x, b, 2.6, RIM, { r, mat: pale, bands, door: 'S', climb: 'E', deck: RING, tear: { a: TAU * 0.31, z: 60, w: 7.6, h: 14 } });
    H.ringPlatform(m, x, a, RING, r, 11, { gaps: [['S', 7]] });
    H.ringPlatform(m, x, b, RING, r, 11, { gaps: [['N', 7]], hole: ['E', 6.4] });
    H.platform(m, [x - 3.2, a + 10.7, x + 3.2, b - 10.7], RING, { legs: null, rails: ['E', 'W'], rail: H.SAFETY });
    H.beacon(m, 'lamp0', x + 10.9 * 0.7071, a - 10.9 * 0.7071, RING + 8.4, { r: 0.8, seconds: 2 });
    H.beacon(m, 'lamp1', x + 10.9 * 0.7071, b + 10.9 * 0.7071, RING + 8.4, { r: 0.8, seconds: 2, offset: 0.5 });
    // Numbers for whoever looks up.
    for (const [i, y] of [a, b].entries()) H.stand(m, x + 7.74, y + 7.74, RING, -0.5, () => { H.sign(m, -2.2, 1.6, 2.2, 6.8, String(i + 1), { ground: 'white:5.6', ink: 'ink:4' }); m.detail(() => { for (const s of [-1.4, 1.4]) m.box(s - 0.2, -0.7, 4, s + 0.2, 0.1, 4.8, dark); }); });
    // Duct from the hood, across to the middle of the two, on a portal.
    H.hotDuct(m, [X + 10.1, 31.9, DUCT], [x - 4.3, 31.9, DUCT], 8.8, 10, { bellows: [0.2], mat: silver });
    H.hotDuct(m, [x, a + 4, DUCT], [x, b - 4, DUCT], 9, 10.4, { bellows: [0.21, 0.79], mat: silver });
    for (const s of [-1, 1]) H.column(m, x + s * 3.6, mid, YARD, DUCT - 5.4, { size: 1.8, mat: blue, foot: 1.2 });
    H.brace(m, [x - 3.6, mid, 3], [x + 3.6, mid, 3], 32);
}

// ---------------------------------------------------------------- yard
function yard(m) {
    const z = YARD, [x0, y0, x1, y1] = [53, 60.6, 78, 78], T = [63.6, 69.4], fence = { kind: 'mesh', h: 14.4, z, every: 12.5 };
    // Pen of the transformer: gravel, fence with a gate, warnings.
    m.detail(() => m.poly([[x0, y0, z + 0.1], [x1, y0, z + 0.1], [x1, y1, z + 0.1], [x0, y1, z + 0.1]], [0, 0, 1], MAT.gravel));
    const gate = () => m.detail(() => H.on(m, 'W', x0, 0, z, () => { for (const y of [65, 73]) m.box(y - 0.35, -0.35, 0, y + 0.35, 0.35, 14.8, blue); for (const q of [0.8, 7.2, 13.6]) m.box(65.2, -0.2, q, 72.8, 0.2, q + 0.5, blue); m.box(71.6, 0.2, 6.6, 72.6, 0.6, 8.6, MAT.black); H.danger(m, 69, 10.4, 3.4, { y: 0.2 }); }));
    if (m.damaged) {
        // The blast has pressed the side with the gate against the transformer, the board hangs on one hook.
        H.fence(m, [[x0, y1], [x1, y1], [x1, y0], [x0, y0]], fence);
        m.push().move(x0 + 0.7, 0, z).rotY(0.5).move(-x0, 0, -z); H.fence(m, [[x0, y0 + 0.4], [x0, y1 - 0.4]], fence); gate(); m.pop();
        H.on(m, 'S', y1, 0, z, () => { m.push().move(60.6, 0, 10.6).rotY(0.42); H.sign(m, -0.2, -5, 10, 0.2, 'DAYS SAFE|0', { y: 0.3, ground: 'white:5.6', ink: 'field:3' }); m.pop(); });
    } else {
        H.fence(m, [[x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]], fence); gate();
        H.on(m, 'S', y1, 0, z, () => H.sign(m, 60.4, 5.6, 70.6, 10.8, 'DAYS SAFE|128', { y: 0.3, ground: 'white:5.6', ink: 'field:3' }));
    }
    H.on(m, 'E', x1, 0, z, () => H.danger(m, 69.3, 9.4, 3.8, { y: 0.3 }));
    // Current: from the wall of the hall to the transformer, from there to the heads of the cables that leave underground.
    H.transformer(m, ...T, z, { w: 12, d: 6.4, h: 10, turn: 1 });
    H.cableHeads(m, 75.2, T[1], z, { turn: 3, pitch: 3.2 });
    m.detail(() => {
        const lead = H.plate('ink:4.6', { kind: 'metal' });
        H.on(m, 'E', HALL[2], 0, 0, () => { m.box(50.6, -0.1, 23, 58, 0.5, 25, dark); for (const a of [52, 54.3, 56.6]) m.push().move(a, 0.4, 24).rotX(-TAU / 4).at(0, 0, 0, () => H.insulator(m, 0, 0, 0, 2.6)).pop(); });
        for (const i of [-1, 0, 1]) { if (!m.damaged || i) m.cable([HALL[2] + 3.3, 54.3 + i * 2.3, 24], [T[0] - 1.54, T[1] + i * 2.16, z + 12.2], 2.4, 0.2, lead, { sway: 0.4, n: 3 }); m.cable([T[0] + 1.15, T[1] + i * 3.24, z + 13.8], [75.2, T[1] + i * 3.2, z + 12.9], 0.8, 0.16, lead, { sway: 0.2, n: 3, steps: 4 }); }
    });
    if (m.damaged) m.detail(() => m.cable([HALL[2] + 3.3, 54.3, 24], [HALL[2] + 4.4, 56, z + 0.3], 0.4, 0.2, MAT.black, { n: 3 }));
    m.point('spark', T[0] - 1.54, T[1], z + 12.4).point('fire', T[0], T[1], z + 11);
    // In front: hydrant, a reel of cable; between the stacks the drums with oil in their tray.
    H.hydrant(m, 5, 74.6, z);
    H.cableReel(m, 45, 72.4, z, { turn: 0.24, lying: m.damaged });
    m.box(70.6, 27.4, z - 0.1, 77.4, 36.6, z + 1, blue, { top: dark }); H.drum(m, 74, 30, z + 0.9, { c: 'team:4' });
    if (m.damaged) { H.drum(m, 73.6, 40, z, { turn: 0.7, lying: true }); H.puddle(m, 74.6, 41, z, 4.4); } else H.drum(m, 74, 34.4, z + 0.9);
    H.bin(m, 5.6, 21, z, { turn: 1 });
    H.manhole(m, 46, 65.4, z); H.gully(m, 38, 77, z);
    // Pieces of the wall and one of the lost blades.
    if (m.damaged) { H.debris(m, 21, 67, { z, r: 8, n: 7, mats: [MAT.slab, concrete, blue] }); H.scraps(m, 24, 68, { z, r: 9, n: 4, mat: cladding }); m.push().move(33, 70.4, z + 0.86).rotZ(0.5); m.detail(() => blade(m, 0)); m.pop(); }
}
