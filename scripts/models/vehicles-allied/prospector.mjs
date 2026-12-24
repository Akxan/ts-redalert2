// Prospector, ore collector of the blue side: 7.0 x 3.6 x 3.3 m on four short crawlers. Units of 12.5 cm.
// A drum between two shoes breaks the ore and winds it to the middle, a belt carries it below the glass cab and through the coil of the time machine into the bin, which
// tips out over the rear. The same machine while it unloads: prospector(m, { tip: 0.42, gate: 0.8 }).
import { C } from '../lib/cab.mjs';
import { M, S, bore, facing, lod, small, tiny } from '../lib/gear.mjs';
import { circle, roundRect } from '../lib/Model.mjs';
import { breach, scar } from '../lib/wreck.mjs';
import { A, U, pierced } from '../lib/allied.mjs';
import { crawlers } from './crawler.mjs';
import { drape, louvres, sign, sitter } from './fittings.mjs';

const RIGHT = Math.PI / 2, RING = { open: true, bottom: null };
const DECK = 12.4, TUB = 6.9, EDGE = 13.9;
const GEAR = { at: [11.5, -18.5], y: 11.2, w: 5, h: 9.8, reach: 4.5, r: 1.9, y0: TUB };
const DRUM = { x: 24.2, z: 5, r: 4.1, y: 12.6 }, PIVOT = [17.4, 0, 9.2];
const CAB = { x0: 9, x1: 19.8, y: 7.4, z0: 12.9, sill: 15.2, top: 24.4, front: 18.4 };
const COIL = { x: 4.3, z: 15.4 };
const BIN = { x0: -27.2, x1: -0.8, y: 13.4, z0: 12.8, floor: 15.6, z1: 22.2, r: 1.8, hinge: [-25.4, 12.6] };
const isWreck = (m) => m.state === 'wreck';

// Windings of the coil: turns of flat copper, dark varnish between them.
const WINDING = M.make((o, s, t) => M.set(o, M.mod(t, 0.42) < 0.13 ? 'copper:2.4' : 'copper:4.8'), { edge: 0.5, kind: 'metal', surface: 'none' });
const PLASMA = M.light('tesla');

// ---------------------------------------------------------------- frame and drives
function undercarriage(m) {
    m.part('body', { parent: null });
    const { at, reach, r } = GEAR, places = at.flatMap((x) => [x + reach, x - reach]).map((x) => [x, r + 0.56]);
    crawlers(m, { ...GEAR, mat: A.light, disc: pierced(places, 1.12, 0.26, 5), ...(isWreck(m) && { lost: ['L0'], shed: ['L0'], fallen: { L0: [26, 18.4] } }) });
    if (isWreck(m)) remains(m);
}
// The belt of the left front crawler has run off, a piece of the coil has come down beside the machine.
function remains(m) {
    m.part('trackL0');
    m.push().move(0, -17.6).rotZ(-0.07);
    U.chain(m, [[21, 0.42], [13, 0.42], [5, 0.42], [1.6, 0.6], [0.5, 1.5], [1.9, 2.2], [5, 1.6], [9, 1.35]], -2.5, 2.5, { pitch: 1.2, horns: 0 });
    m.pop();
    m.push().move(-9, -20.6, 1.95).rotZ(0.4).rotY(-RIGHT).move(-COIL.x, 2.97, -COIL.z - 9.13);
    arc(m, STEP * 2.6, STEP * 4.6, [3, 4]);
    m.pop();
}
function frame(m) {
    m.part('body');
    m.extrude('y', [[-24.6, 5.6], [14, 5.6], [17.8, 8.4], [17.8, DECK], [-26, DECK], [-26, 7.6]], -TUB, TUB, A.armourDark);
    m.both((s) => {
        // Wings of the deck over the front crawlers
        m.core(() => m.box(-0.5, TUB, DECK - 0.5, 18.5, EDGE, DECK, A.light, { top: A.deck }));
        small(m, () => { m.box(-0.5, TUB - 0.1, DECK - 0.5, 18.5, EDGE, DECK, A.light, { top: A.deck, bevel: 0.1 }); for (const x of [2, 9.6, 17]) m.extrude('y', [[x - 0.3, DECK - 0.45], [x + 0.3, DECK - 0.45], [x + 0.3, DECK - 2.6], [x - 0.3, DECK - 2.6]], TUB - 0.1, TUB + 0.6, A.armourDark); });
        U.headlamp(m, 18.4, 11.6, DECK + 1.5, 0.82, { broken: m.damaged && s < 0 });
        // Bearings in which the bin turns
        small(m, () => { for (const y of [4.6, 6.2]) m.extrude('y', [[-27.4, 11], [-23.6, 11], [-24.4, 13.4], [-26.4, 13.4]], y - 0.3, y + 0.3, A.armourDark); });
        small(m, () => m.rod([BIN.hinge[0], 3.9, BIN.hinge[1]], [BIN.hinge[0], 6.9, BIN.hinge[1]], 0.42, S.bright, { n: 8 }));
    });
    tail(m);
    engineBay(m);
    m.push().scale(1, -1, 1); coolant(m); m.pop();
}
// Bumper with lamps, number and hitch.
function tail(m) {
    m.core(() => m.box(-27.8, -11.6, 8.6, -26, 11.6, 10.8, S.hazard));
    small(m, () => { m.box(-27.8, -11.6, 8.6, -26, 11.6, 10.8, S.hazard, { bevel: 0.2 }); m.box(-28, -2, 7.4, -26, 2, 8.8, A.armourDark, { bevel: 0.12 }); });
    m.both(() => U.tailLamp(m, -27.8, 9.6, 9.7, { w: 2 }));
    U.towHook(m, -28, 0, 8, { side: '-x', shackle: true });
    U.numberPlate(m, '-x', -27.84, 4, 9.7, '70-112');
}
// Engine between the crawlers on the right: doors with slats, filler of the fuel tank before them.
function engineBay(m) {
    const [x0, x1, y0, y1, z0, z1] = [-10.4, 3.4, TUB - 0.1, 13.6, 5.2, 12];
    m.core(() => m.box(x0, y0, z0, x1, y1, z1, A.light));
    small(m, () => m.extrude('x', [[y0, z0], [y1 - 1.2, z0], [y1, z0 + 1.2], [y1, z1], [y0, z1]], x0, x1, A.light, { bevel: 0.14 }));
    louvres(m, '+y', -7, y1, 9.1, 5.4, 3.4, { mat: A.light });
    louvres(m, '+y', -0.4, y1, 9.1, 5.4, 3.4, { mat: A.light });
    tiny(m, () => { for (const x of [-7, -0.4]) U.handle(m, [x - 0.6, y1, 11.3], [x + 0.6, y1, 11.3], [0, 0.35, 0]); });
    U.studs(m, [x0 + 0.4, y1, 6.8], [x1 - 0.4, y1, 6.8], 10, [0, 1, 0], 0.14);
}
// Bottles with the cooling of the coil on the other side, held by straps, a valve and a pipe at each.
function coolant(m) {
    small(m, () => { for (const x of [-8.8, 1.8]) m.box(x - 0.3, TUB - 0.1, 5.4, x + 0.3, 13.2, 6, A.armourDark); });
    for (const [y, z] of [[11.6, 7.9], [8.9, 10.4]]) {
        lod(m, () => m.rod([-10.4, y, z], [3.4, y, z], 1.8, A.ceramic, { n: 6 }), () => bottle(m, y, z, 8), () => bottle(m, y, z, 15));
        small(m, () => { for (const x of [-8.8, 1.8]) m.push().move(x - 0.25, y, z).rotY(RIGHT).lathe(0, 0, [[1.92, 0], [1.92, 0.5]], S.fitting, { n: 10, ...RING }).pop(); });
        U.hose(m, [[3.6, y, z], [4.6, y, z + 0.4], [4.6, y + 0.6, 11.4], [4.4, 11.6, DECK + 0.4]], 0.24, A.copper);
    }
}
function bottle(m, y, z, n) {
    m.push().move(-10.4, y, z).rotY(RIGHT).lathe(0, 0, [[1.3, 0], [1.8, 1], [1.8, 10.6], [1.8, 11.6], [1.4, 13.2], [0.5, 13.6], [0.45, 14.2]], A.ceramic, { n, smooth: true, bands: [A.ceramic, A.ceramic, S.team, A.ceramic, A.ceramic, S.brass] }).pop();
}

// ---------------------------------------------------------------- the head that cuts
const around = (r, a) => [DRUM.x + r * Math.cos(a), DRUM.z + r * Math.sin(a)];
const SHOE = [[19.2, 7], [20.4, 9.6], [24.4, 10.5], [27.2, 8.9], [28.4, 5.4], [28.9, 1.2], [27.6, 0.3], [21, 0.3], [19.4, 2.4]];
function head(m) {
    m.part('scoop', { parent: 'body', pivot: PIVOT });
    const { x, z, r, y } = DRUM, curve = (q, a, b, n) => Array.from({ length: n + 1 }, (_, i) => around(q, a + ((b - a) * i) / n));
    // Hood over the drum; behind it goes down into the lip that takes up what has been broken
    const hood = (n) => m.extrude('y', [...curve(5.2, 1.24, 3.5, n), [20.4, 1.3], [21.6, 0.35], [26, 0.2], [26, 0.45], [21.8, 0.8], [20.9, 1.6], ...curve(4.7, 1.24, 3.5, n).reverse()], -y - 0.3, y + 0.3, A.light, { crease: 30 });
    lod(m, () => hood(4), () => hood(6), () => hood(14));
    const edge = (n) => m.extrude('y', [...curve(5.36, 1.06, 1.3, n), ...curve(4.62, 1.06, 1.3, n).reverse()], -y - 0.3, y + 0.3, S.hazard, { crease: 30 });
    m.level(() => edge(1), () => edge(2));
    m.both((s) => {
        m.core(() => m.extrude('y', SHOE, y + 0.2, y + 1.1, S.team));
        m.detail(() => m.level(() => m.extrude('y', SHOE, y + 0.2, y + 1.1, S.team), () => m.extrude('y', SHOE, y + 0.2, y + 1.1, S.team, { bevel: 0.2 })));
        small(m, () => {
            m.push().move(x, y + 1.1, z).rotX(-RIGHT);
            m.level(() => m.lathe(0, 0, [[2.1, 0], [1.5, 0.6]], A.castDark, { n: 9, bottom: null }), () => { m.lathe(0, 0, [[2.2, -0.05], [2.16, 0.24], [1.6, 0.32], [1.5, 0.7], [0.8, 0.86]], A.castDark, { n: 16, bottom: null }); U.boltRing(m, 0, 0, 0.26, 1.88, 9, 0.14); });
            m.pop();
            // Strip of hard steel on which the shoe slides, arm to the frame
            m.extrude('y', [[20.6, 0.2], [27.7, 0.2], [29.1, 1.1], [29, 1.6], [27.5, 0.7], [20.6, 0.7]], y + 0.1, y + 1.2, S.steel);
            m.extrude('y', [[16.4, 8.3], [17.2, 10.1], [18.6, 10], [21, 8.4], [20.2, 6.2]], 4.4, 5.4, A.armourDark);
        });
        U.piston(m, [14.4, 4.9, 6.9], [19.5, 4.9, 4.6], 0.6);
        U.hose(m, [[17.8, 3.2, 10.4], [19, 3.4, 11.3], [20.4, 6, 10.8], [22, 10, 10.6], [23.4, 13.2, 10.6]], 0.2);
        for (const q of [4.2, 9.2]) facing(m, [around(5.2, 2.1)[0], q, around(5.2, 2.1)[1]], [Math.cos(2.1), 0, Math.sin(2.1)], () => { tiny(m, () => m.box(-1.9, -1.4, -0.1, 1.9, 1.4, 0.16, A.light, { bevel: 0.06 })); U.studs(m, [-1.6, -1.1, 0.16], [1.6, -1.1, 0.16], 4); U.studs(m, [-1.6, 1.1, 0.16], [1.6, 1.1, 0.16], 4); });
        if (s > 0) scar(m, '+y', 25, y + 1.1, 8, 2.6, -0.4);
    });
    // Mouth of the belt in the middle of the wall
    small(m, () => m.poly([[19.52, -3.4, 2.6], [19.05, -3.4, 6.6], [19.05, 3.4, 6.6], [19.52, 3.4, 2.6]].map(([a, b, c]) => [a + 0.62, b, c]), [1, 0, 0], S.gloom));
    U.cuttingDrum(m, { x, z, y0: -y, y1: y, r, picks: 72 });
}
function conveyor(m) {
    m.push().move(7.3, 0, DECK); small(m, () => { m.poly([[-1.9, -3.9, 0.06], [1.6, -3.9, 0.06], [1.6, 3.9, 0.06], [-1.9, 3.9, 0.06]], [0, 0, 1], S.gloom); }); m.pop();
    U.conveyor(m, [9, 0, 9.4], [0.4, 0, 22.7], 6.2, { side: 1 });
    m.both(() => small(m, () => m.beam([1.6, 3.7, DECK], [1.6, 3.7, 20.4], 0.5, 0.5, A.armourDark)));
}

// ---------------------------------------------------------------- coil of the time machine
// Piece of the ring from the angle a to b (0 = right, PI / 2 = top) with the cross-section [[radius, x], …].
const sector = (m, a, b, section, mat, n, opt) => m.loft(Array.from({ length: n + 1 }, (_, i) => { const q = a + ((b - a) * i) / n; return section.map(([r, x]) => [COIL.x + x, r * Math.cos(q), COIL.z + r * Math.sin(q)]); }), mat, opt);
const boxed = (r0, r1, w, c = 0.4) => [[r0, -w], [r1 - c, -w], [r1, c - w], [r1, w - c], [r1 - c, w], [r0, w]];
const tubed = (r, q, n) => Array.from({ length: n }, (_, i) => { const a = (i * Math.PI * 2) / n; return [r + q * Math.cos(a), q * Math.sin(a)]; });
const STEP = Math.PI / 6, LOW = -0.3, HIGH = Math.PI + 0.3;
// One arc of the coil: the vessel in which the field glows with the two bands of steel that hold it, and the windings around it.
function arc(m, from, to, blocks) {
    const share = (to - from) / (HIGH - LOW), n = (whole) => Math.max(2, Math.round(whole * share)), glow = isWreck(m) ? S.gloom : PLASMA, band = (x, k) => sector(m, from, to, [[10.9, x], [11.3, x], [11.3, x + 0.4], [10.9, x + 0.4]], A.armourDark, k, { caps: false });
    lod(m, () => sector(m, from, to, tubed(9.6, 1, 4), glow, n(8), { caps: false }), () => sector(m, from, to, tubed(9.6, 0.95, 5), glow, n(12), { caps: false, crease: 80 }), () => sector(m, from, to, tubed(9.6, 0.95, 8), glow, n(30), { caps: false, crease: 50 }));
    m.detail(() => { for (const x of [-1.5, 1.1]) m.level(() => band(x, n(9)), () => band(x, n(24))); });
    for (const i of blocks) winding(m, i * STEP);
}
// Turns of copper between two cheeks that are bolted to the bands.
function winding(m, a) {
    m.core(() => sector(m, a - 0.16, a + 0.16, boxed(8.2, 11.4, 1.9), A.light, 1));
    small(m, () => {
        m.level(() => sector(m, a - 0.12, a + 0.12, boxed(8.3, 11.2, 1.75), WINDING, 1), () => sector(m, a - 0.12, a + 0.12, boxed(8.3, 11.2, 1.75, 0.6), WINDING, 3));
        for (const s of [-1, 1]) sector(m, a + s * 0.12, a + s * 0.17, boxed(8.1, 11.5, 2), A.light, 1);
    });
    U.bolts(m, [-1, 1].flatMap((s) => [-1.2, 1.2].map((x) => [COIL.x + x, 11.5 * Math.cos(a + s * 0.145), COIL.z + 11.5 * Math.sin(a + s * 0.145)])), [0, Math.cos(a), Math.sin(a)], 0.14);
}
function coil(m) {
    const dead = isWreck(m);
    if (dead) { arc(m, LOW, STEP * 2.4, [0, 1]); arc(m, Math.PI - 0.24, HIGH, [6]); } else arc(m, LOW, HIGH, [0, 1, 2, 3, 4, 5, 6].filter((i) => !(m.damaged && i === 2)));
    m.both((s) => {
        // Feet on the deck, terminals on insulators
        small(m, () => m.extrude('x', [[7.6, DECK], [13.2, DECK], [12.6, 13.8], [11.7, 14.6], [8.6, 14.2]], COIL.x - 1.5, COIL.x + 1.5, A.armourDark, { bevel: 0.1 }));
        U.bolts(m, [2.4, 6.2].flatMap((x) => [9, 12.6].map((y) => [x, y, DECK])), [0, 0, 1], 0.2);
        const a = STEP * 1.5, p = [COIL.x, 11.3 * Math.cos(a), COIL.z + 11.3 * Math.sin(a)];
        if (!(dead && s < 0)) facing(m, p, [0, Math.cos(a), Math.sin(a)], () => small(m, () => { m.box(-1.5, -0.6, -0.4, 1.5, 0.6, 0.05, A.armourDark); m.level(() => m.lathe(0, 0, [[0.8, 0], [0.4, 1.8]], A.ceramic, { n: 6, bottom: null }), () => m.lathe(0, 0, [[0.55, 0], [0.9, 0.3], [0.5, 0.5], [0.8, 0.8], [0.45, 1], [0.7, 1.3], [0.35, 1.5], [0.35, 1.9]], A.ceramic, { n: 11, bottom: null })); }));
    });
    m.point('flash', COIL.x, 0, COIL.z);
}

// ---------------------------------------------------------------- cab
function cab(m) {
    const { x0, x1, y, z0, sill, top, front } = CAB, side = [[x0, z0], [18.6, z0], [x1, sill], [front, top], [x0 + 0.4, top]], torn = m.damaged, dead = isWreck(m);
    m.box(x0 - 0.3, -y - 0.2, DECK, 18.4, y + 0.2, z0 + 0.1, A.armourDark);
    C.room(m, side, -y, y, A.light, { split: sill, low: S.team });
    // One large pane before the driver
    const l = Math.hypot(front - x1, top - sill);
    facing(m, [(x1 + front) / 2, 0, (sill + top) / 2], [(top - sill) / l, 0, (x1 - front) / l], () => {
        C.pane(m, 'here', 0, 0, 0, 13.4, 8.3, { r: 1, mirror: 3, broken: torn });
        for (const u of [-3, 3.4]) U.wiper(m, 'here', u, -4, 0.1, 4.6, u < 0 ? 0.5 : -0.4);
    });
    C.door(m, '-y', 11.4, 16.9, 13.4, 23.8, -y, { name: 'doorL', mat: A.light, split: sill, low: S.team, window: [15.9, 23.2], ajar: dead ? 1.1 : 0, broken: dead });
    C.pane(m, '+y', 13.9, y, 19.6, 7.4, 7.4, { r: 0.9, mirror: 1, broken: dead });
    C.pane(m, '-x', x0 + 0.2, 0, 20.4, 10, 5.4, { r: 0.9, mirror: 1, broken: dead });
    roof(m);
    m.both((s) => { if (!(dead && s > 0)) U.mirror(m, 17.6, y, 18.6, { s: 1, reach: 1.7, w: 1.4, h: 2.8 }); });
    if (dead) return;
    m.fine(() => {
        U.seat(m, 13, 0, z0 + 0.35);
        for (const s of [-1, 1]) { m.box(12.4, s * 2.7 - 0.6, z0 + 0.3, 15.6, s * 2.7 + 0.6, z0 + 3.4, S.fitting, { bevel: 0.1 }); U.lever(m, 14.8, s * 2.7, z0 + 3.4, 1.5, { lean: 0.1, knob: s > 0 ? S.redPaint : S.black }); }
        U.steeringWheel(m, 16.7, 0, z0 + 5, { r: 1.5, lean: 0.7 });
        U.dashboard(m, 18.6, 0, z0 + 1.6, { w: 9, h: 1.8 });
        m.box(12.6, -0.8, top - 0.75, 14.4, 0.8, top - 0.45, S.warm);
    });
    sitter(m, 13, 0, z0 + 3.8, { reach: [3.3, 2.6], coat: A.jacket });
}
// Roof with lamps in its brim, hatch, cooler, beacon.
function roof(m) {
    const { x0, y, top } = CAB, z = top + 1.1;
    m.core(() => m.box(x0 - 0.5, -y - 0.6, top, 20, y + 0.6, z, S.team));
    small(m, () => m.level(() => m.box(x0 - 0.5, -y - 0.6, top - 0.1, 20, y + 0.6, z, S.team, { bevel: 0.3 }), () => m.rounded(x0 - 0.5, -y - 0.6, top - 0.1, 20, y + 0.6, z, 1.4, S.team, { n: 4, edge: 0.5, steps: 3 })));
    m.push().move(11.6, -3.9, z); m.detail(() => bore(m, circle(0, 0, 1.86, 14), -1.8, 0.1)); m.pop();
    U.hatch(m, 11.6, -3.9, z, 2, { name: 'hatch0', inside: 'room', mat: A.light, ajar: isWreck(m) ? 1.6 : 0 });
    small(m, () => {
        // Cooler
        m.box(11, 1.4, z - 0.05, 16.4, 6.4, z + 1.2, A.light, { bevel: 0.24 });
        for (const u of [-5.4, 5.4]) { m.box(19.9, u - 1.7, top + 0.15, 20.3, u + 1.7, z - 0.15, S.black); if (!isWreck(m)) for (const v of [-1.1, 0, 1.1]) m.poly([[20.34, u + v - 0.42, top + 0.28], [20.34, u + v + 0.42, top + 0.28], [20.34, u + v + 0.42, z - 0.28], [20.34, u + v - 0.42, z - 0.28]], [1, 0, 0], m.damaged ? S.gloom : S.lens); }
    });
    louvres(m, '+x', 16.4, 3.9, z + 0.46, 3.8, 0.5, { slats: 2, deep: 0.8, mat: A.light });
    U.beacon(m, 10, 5.6, z, 0.62);
    U.aerial(m, 9.6, -6.6, z, 15, { lean: 0.03 });
}

// ---------------------------------------------------------------- decks beside the cab
function decks(m) {
    // Right: cooler of the oil with its fan, chimney of the engine
    const [x0, x1, y0, y1, z1] = [7.6, 17.4, 8.2, 13.6, 17.4];
    m.core(() => m.box(x0, y0, DECK, x1, y1, z1, A.light));
    small(m, () => m.level(() => m.box(x0, y0, DECK, x1, y1, z1, A.light, { bevel: 0.4 }), () => m.rounded(x0, y0, DECK, x1, y1, z1, 1.1, A.light, { n: 3, edge: 0.6, steps: 2 })));
    U.fanGrille(m, 14, 10.9, z1, 2.1);
    louvres(m, '+y', 12.6, y1, 14.8, 7.6, 3, { mat: A.light });
    U.exhaust(m, [[8.9, 11.6, z1 - 0.2], [8.9, 11.6, 22], [8.4, 11.6, 23.2], [7.4, 11.6, 25]], 0.66, { shield: false });
    small(m, () => m.round(0.96, (n) => m.lathe(8.9, 11.6, [[0.92, 18.4], [0.98, 18.5], [0.98, 22.4], [0.64, 22.5]], S.shield, { n: n + 1, ...RING })));
    // Left: way of the driver from the ladder to his door
    small(m, () => {
        const rail = (list, z) => m.level(() => m.pipe(list.map(([x, y]) => [x, y, z]), 0.17, A.rail, { n: 3, open: true }), () => m.pipe(list.map(([x, y]) => [x, y, z]), 0.17, A.rail, { n: 6, open: true })), way = [[9.7, -13.5], [18, -13.5], [18, -8.6]];
        if (m.damaged) way.splice(1, 2, [15.4, -13.7], [17.2, -15.4]);
        rail(way, DECK + 3.6); rail(way, DECK + 7);
        for (const [x, y] of [way[0], [13.8, -13.5], way[1], way[2]]) if (y > -14) m.rod([x, y, DECK], [x, y, DECK + 7], 0.17, A.rail, { n: 4, ...RING });
        m.pipe([[6.2, -13.5, DECK], [6.2, -13.5, DECK + 7], [6.2, -11.2, DECK + 7], [6.2, -11.2, DECK]], 0.17, A.rail, { n: 4, open: true });
    });
    U.ladder(m, '-y', 7.9, -EDGE, 2.6, 2.7, 10, { mat: A.rail, off: 0.5 });
    if (!isWreck(m)) drape(m, [17, -13.5, DECK + 7], [14.2, -13.5, DECK + 7], [3, 2.6], A.jacket, { seed: 3 });
    small(m, () => { for (const [x, y, r] of [[1.6, 5.4, 0.6], [2.6, 5.1, 0.42], [0.6, -5.6, 0.7], [1.6, -5, 0.4]]) U.nugget(m, x, y, DECK + r * 0.3, r, Math.round(x * 7 + y), S.ore, 'plain'); });
    m.point('door', 7.9, -18, 0);
}

// ---------------------------------------------------------------- bin
// Level outline of the tub, open to the rear: right side, round corners in front, left side.
const tub = (d, n) => { const { x0, x1, y, r } = BIN, ring = roundRect(x0 - 9, -y + d, x1 - d, y - d, r - d * 0.5, n), front = ring.filter(([x]) => x > x0), cut = front.filter(([, v]) => v > 0), rest = front.filter(([, v]) => v < 0); return [[x0, y - d], ...cut.reverse(), ...rest.reverse(), [x0, d - y]]; };
function bin(m, tip, gate) {
    const { x0, x1, y, z0, floor, z1, hinge } = BIN;
    m.part('bin', { parent: 'body', pivot: [hinge[0], 0, hinge[1]] });
    m.push().move(hinge[0], 0, hinge[1]).rotY(-tip).move(-hinge[0], 0, -hinge[1]);
    const wall = (n) => {
        const ring = (d, z) => tub(d, n).map(([a, b]) => [a, b, z]);
        m.oneSided(() => { m.skin([ring(0.5, z0), ring(0, z0 + 0.5), ring(0, z1)], A.light, { closed: false, crease: 50, flip: true }); m.skin([ring(0.5, z1), ring(0.5, floor)], S.steel, { closed: false, crease: 50, flip: true }); m.poly(ring(0.4, floor), [0, 0, 1], S.steel); m.poly(ring(0.5, z0), [0, 0, -1], A.armourDark); for (const s of [-1, 1]) m.poly([[x0, s * y, z0 + 0.5], [x0, s * (y - 0.5), z0], [x0, s * (y - 0.5), z1], [x0, s * y, z1]], [-1, 0, 0], S.steel); });
    };
    lod(m, () => wall(1), () => wall(2), () => wall(5));
    m.box(x0 - 0.02, -y + 0.5, z0 + 0.12, x0 + 0.4, y - 0.5, floor - 0.12, S.steel);
    // Rim of thick tube
    const rim = (n, k) => m.pipe(tub(0.2, n).map(([a, b]) => [a, b, z1 + 0.3]), 0.62, A.armour, { n: k });
    lod(m, () => rim(1, 4), () => rim(2, 5), () => rim(4, 9));
    m.both((s) => {
        // Beads that stiffen the walls, between them the field with the number
        small(m, () => { for (const [z, h] of [[z0 + 0.9, 0.5], [z1 - 1.1, 0.4]]) m.box(x0 + 0.3, y - 0.05, z - h, x1 - 2, y + 0.3, z + h, A.light, { bevel: 0.14 }); });
        m.core(() => m.poly([[x0 + 1.4, y + 0.12, 15], [x1 - 2.8, y + 0.12, 15], [x1 - 2.8, y + 0.12, 20.2], [x0 + 1.4, y + 0.12, 20.2]], [0, 1, 0], S.team));
        small(m, () => m.extrude('y', [[x0 + 1.4, 15], [x1 - 4, 15], [x1 - 2.4, 16.6], [x1 - 2.4, 20.2], [x0 + 1.4, 20.2]], y - 0.05, y + 0.14, S.team));
        sign(m, [-7.6, y + 0.14, 17.7], [0, 1, 0], 3.4, {});
        sign(m, [-13.6, y + 0.14, 17.7], [0, 1, 0], 3, { text: '07' });
        U.eye(m, x1 - 3.4, y - 0.2, z1 + 0.8, [0, 0, 1], 0.5); U.eye(m, x0 + 3, y - 0.2, z1 + 0.8, [0, 0, 1], 0.5);
        small(m, () => m.extrude('y', [[x0 + 1.6, z1 - 0.1], [x0 + 1.2, z1 + 1.1], [x0 - 0.8, z1 + 1.1], [x0 - 0.95, z1 + 0.2], [x0 + 0.2, z1 - 0.5]], y - 0.66, y + 0.1, A.armour));
        if (s < 0) patch(m, -21.6, y + 0.14, 17.4);
        else breach(m, [-20.4, y + 0.14, 18], '+y', 2, { seed: 4 });
    });
    // In the tipped bin the ore has slid to the flap
    m.push(); if (tip) m.move(x0, 0, 21).rotY(0.17).move(-x0, 0, -21);
    U.heap(m, x0 + 0.4, -y + 0.6, x1 - 0.7, y - 0.6, 20.6, { deep: 7.2, high: tip ? 1 : 2, lumps: tip ? 34 : 44 });
    m.pop();
    tailgate(m, gate);
    m.pop();
}
// Sheet with which somebody has closed a hole, bolted over the paint.
function patch(m, x, y, z) {
    small(m, () => m.push().move(x, y, z).rotY(0.12).box(-1.7, -0.05, -1.3, 1.7, 0.14, 1.3, A.armour, { bevel: 0.05 }).pop());
    U.studs(m, [x - 1.4, y + 0.14, z - 1], [x + 1.4, y + 0.14, z - 1], 4, [0, 1, 0]); U.studs(m, [x - 1.4, y + 0.14, z + 1], [x + 1.4, y + 0.14, z + 1], 4, [0, 1, 0]);
}
// Flap that closes the bin behind, hung from above.
function tailgate(m, gate) {
    const { x0, y, z0, z1 } = BIN, h = [x0 - 0.5, z1 + 0.6];
    m.part('door', { parent: 'bin', pivot: [h[0], 0, h[1]], open: { axis: [0, 1, 0], angle: 1.2 - gate } });
    m.push().move(h[0], 0, h[1]).rotY(gate).move(-h[0], 0, -h[1]);
    m.core(() => m.box(x0 - 0.7, -y, z0 + 0.2, x0, y, z1, A.light, { side: S.steel }));
    small(m, () => {
        m.box(x0 - 0.7, -y, z0 + 0.2, x0, y, z1, A.light, { side: S.steel, bevel: 0.1 });
        m.box(x0 - 1.1, -y + 0.8, z0 + 0.3, x0 - 0.65, y - 0.8, z0 + 1.6, S.hazard);
        for (const u of [-9.6, -3.4, 3.4, 9.6]) m.extrude('y', [[x0 - 0.65, z0 + 1.5], [x0 - 0.65, z1 - 0.1], [h[0] + 0.45, z1 + 0.9], [h[0] - 0.3, z1 + 1], [x0 - 1.3, z1 - 0.4], [x0 - 1.1, z0 + 1.5]], u - 0.4, u + 0.4, A.armour);
        m.box(x0 - 0.85, -2.7, 15.4, x0 - 0.6, 2.7, 20.6, S.team);
    });
    small(m, () => m.round(0.4, (n) => m.rod([h[0], -y + 0.4, h[1]], [h[0], y - 0.4, h[1]], 0.36, A.armour, { n })));
    sign(m, [x0 - 0.86, 0, 18], [-1, 0, 0], 3, { text: '07' });
    m.pop();
}

export const prospector = ({ tip = 0, gate = 0 } = {}) => (m) => {
    undercarriage(m);
    frame(m);
    decks(m);
    conveyor(m);
    coil(m);
    cab(m);
    m.part('body');
    m.both(() => { if (tip) U.piston(m, [-9, 5.4, 9.6], [-9.6, 5.4, 19.4], 0.8, { share: 0.6 }); });
    m.point('smoke', 7.6, 11.6, 25).point('fire', 13, 10, 17).point('fire', -4, 11, 11).point('wound', 6, 13, 14).point('wound', -14, -13, 17);
    m.both(() => m.point('tow', 17.8, 5, 8).point('dust', -25, 11.2, 0.2).point('trail', -18, 11.2, 0));
    m.point('tow', -28, 0, 8);
    bin(m, tip, gate);
    head(m);
    if (tip) return;
    m.anim('unload', { kind: 'swing', part: 'bin', axis: [0, 1, 0], angle: 0.42, seconds: 8 });
    m.anim('harvest', { kind: 'swing', part: 'scoop', axis: [0, 1, 0], angle: 0.1, seconds: 1.4 });
};
