// DEST: the destroyer of the Allies, 45 m. Gun on the foredeck, wheelhouse with wings, funnel, hangar and a landing deck with its submarine hunter.
import { lod, small, smooth, tiny } from '../lib/gear.mjs';
import { TAU } from '../lib/math.mjs';
import { H } from '../lib/house.mjs';
import { osprey } from './aircraft.mjs';
import { gunHouse } from './arms.mjs';
import { D, bar, lying, stand } from './deck.mjs';
import { House, pane, panes, wheelhouse } from './house.mjs';
import { Hull, RIGHT, RING, bilgeKeel, row, rudder, screw, shaft } from './hull.mjs';
import { G, M, N, S, coat, padsOf, shaded } from './paint.mjs';

const { PI, abs, cos, hypot, sin } = Math;
const HULL = new Hull({
    stem: [[-20, 126], [-17, 141], [-10, 152], [0, 160], [14, 169], [36, 183]], stern: [[-6, -179], [22, -180.5]], hard: [6], coarse: [0, 2, 4, 7],
    strakes: [
        { y: [[0, 0], [100, 0]], z: [[0, -5], [12, -11], [28, -19], [42, -21], [88, -21], [100, -20]] },
        { y: [[0, 17], [25, 21], [48, 24], [70, 16], [86, 5.6], [95, 1.6], [100, 0.3]], z: [[0, -4.6], [12, -9.6], [28, -17.4], [42, -20], [80, -20], [93, -18.8], [100, -16.6]] },
        { y: [[0, 27], [25, 30], [48, 31], [68, 24], [84, 11.4], [94, 3.6], [100, 0.3]], z: [[0, -3], [12, -6.4], [28, -12], [45, -14.6], [80, -14.4], [94, -12.6], [100, -10.6]] },
        { y: [[0, 30], [25, 33], [48, 34], [68, 28.6], [84, 15], [94, 5.4], [100, 0.3]], z: [[0, 0.4], [20, -3], [45, -5], [80, -5], [100, -4]] },
        { y: [[0, 31.4], [25, 34], [48, 35], [68, 30.6], [84, 17.6], [94, 7], [100, 0.3]], z: [[0, 4], [100, 4]] },
        { y: [[0, 32.4], [25, 34.8], [48, 35.6], [68, 32.6], [84, 21.6], [94, 10], [100, 0.32]], z: [[0, 11.4], [40, 11.4], [70, 13], [100, 16]] },
        { y: [[0, 33.4], [25, 35.4], [48, 36.2], [68, 35], [84, 27.6], [94, 15], [100, 0.34]], z: [[0, 18], [40, 18], [70, 21.4], [100, 27]] },
        { y: [[0, 34], [25, 36], [48, 36.8], [68, 36.2], [84, 30.6], [94, 18.4], [98.6, 7], [100, 0.36]], z: [[0, 22], [46, 22], [70, 26.4], [100, 34]] },
    ],
});
const deckAt = (x) => HULL.edge(x).z, edgeAt = (x, inwards = 1) => { const { y, z } = HULL.edge(x); return [x, y - inwards, z]; };

// ---------------------------------------------------------------- paint
const GREY = 'steel:5.8', PALE = 'white:5.2', TEAM = 'team:4.4', LINE = 'white:6.4';
const side = (X, Y, Z) => (Z < -1.4 ? 'red:3' : Z < 3.4 ? 'ink:5' : GREY);
const SIDES = coat(side, [{ x: 130, at: 14, bar: [24, 80], skew: 0.5, color: TEAM, from: 0 }, { x: 146.4, at: 14, bar: [3, 80], skew: 0.5, color: LINE, from: 0 }, ...shaded({ x: 94, at: 14, size: 13, text: '417', color: 'ink:5' }, 'white:7')], { rust: [[158, 13, 1.6], [60, 3.6, 1], [-40, 3.6, 1], [-120, 3.6, 1]] });
// Deck: rough pads, smooth paint between them; landing circle and lines on the rear deck
const PAD = padsOf([[-60, 27, 20, 36], [24, 29, 54, 36], [66, 1, 98, 14], [66, 17, 98, 32], [128, 1, 136, 24], [104, 22, 124, 28], [142, 2, 150, 20]]), FLIGHT = -62;
const DECK = coat((X, Y, Z) => {
    if (X < FLIGHT) return hypot(X + 118, Y) < 19 ? TEAM : 'gun:3.8';
    return PAD(X, Y) ? 'gun:3.2' : 'gun:4.6';
}, [{ on: 'z', x: -118, at: 0, size: 48, ring: 1.6, color: LINE }, { on: 'z', x: -118, at: 0, bar: [1.2, 110], color: LINE }, { on: 'z', x: -65, at: 0, bar: [60, 1.2], color: 'gold:5' }, { on: 'z', x: -176, at: 0, bar: [60, 1.2], color: 'gold:5' },
    ...[1, -1].map((s) => ({ on: 'z', x: -120, at: s * 30.6, bar: [1.2, 112], color: 'gold:5' })), { on: 'z', x: -118, at: 0, size: 14, text: 'H', color: LINE }]);
const HOUSE = coat((X, Y, Z) => (Z < 24 && Z < deckAt(X) + 1.6 ? 'gun:4' : PALE));
const TOP = N.plate('gun:4.2');

// ---------------------------------------------------------------- superstructure
const LOWER = new House([[62, 14], [55, 28], [-14, 28]], 21, 47, { lean: { front: 0.12, side: 0.04 } });
const HANGAR = new House([[-14, 27], [-60, 27]], 21.5, 64, { lean: { side: 0.05 } });
const BRIDGE = new House([[57, 13], [51, 22], [27, 22]], 47, 56, { lean: { front: 0.05, side: 0.02 } });
const LOOKOUT = new House([[56.6, 12.9], [50.7, 21.8], [27, 21.8]], 56, 67, { lean: { front: -0.16, side: -0.02 } });
const FUNNEL = new House([[9, 6], [6, 9], [-8, 9], [-12, 5]], 47, 84, { lean: { front: 0.14, side: 0.05, rear: 0.02 } });

function houses(m) {
    const from = 47.7; // a little above the roof of the lower house
    LOWER.draw(m, HOUSE, { skip: ['rear'] }).roof(m, TOP, { over: 0.6 });
    HANGAR.draw(m, HOUSE, { skip: ['rear'] });
    BRIDGE.draw(m, HOUSE);
    LOOKOUT.draw(m, HOUSE).roof(m, TOP, { over: 1.8, t: 0.8 }).inside(m, { z0: 47.6, mat: N.plate('white:4.2') });
    // Windows all around the wheelhouse
    panes(m, LOOKOUT, 'front', -12.4, 12.4, 3, 61.4, 7.2, 8.4, { wiper: true });
    for (const s of [1, -1]) {
        LOOKOUT.on(m, 0, 0, 61.4, () => pane(m, 8.2, 8.4, { mirror: s + 1, wiper: true }), s);
        panes(m, LOOKOUT, 1, 38.6, 50, 2, 61.4, 5.2, 8.4, { side: s });
        BRIDGE.on(m, 1, 32.6, 47.4, () => D.door(m, 'here', 0, 0, 0, { port: true }), s);
    }
    m.at(55, 0, 47.6, () => wheelhouse(m, 38, 27, { h: 18.8, desk: 14.6 }));
    // Wings of the bridge with their brackets
    const wing = [[48, 21.4], [44, 37], [30, 37], [27, 21.4]].map(([x, y]) => [x, y, from]);
    m.both((s) => {
        m.prism([[48, 21], [44, 37.2], [30, 37.2], [27, 21]], from - 0.7, from, TOP, { sides: [HOUSE], bottom: HOUSE });
        for (const x of [31, 43]) small(m, () => m.extrude('x', [[27.4, 46.9], [36.4, 46.9], [27.6, 38]], x - 0.3, x + 0.3, HOUSE));
        D.screen(m, wing, 8, HOUSE);
        D.searchlight(m, 40.6, 33, from, { yaw: s > 0 ? 0.5 : 0.3, shutter: s > 0, r: 1.9, h: 10 });
    });
}

// ---------------------------------------------------------------- foredeck
function foredeck(m) {
    const at = (x, y, up = 0) => [x, y, deckAt(x) + up], z = deckAt(150) - 0.2;
    // Breakwater, windlass with its chains, anchors
    m.both(() => D.screen(m, [at(143, 0, -0.3), at(131, 23, -0.3)], 5, N.plate(PALE)));
    m.both(() => small(m, () => { for (const k of [0.25, 0.62]) { const [x, y, q] = at(143 - 12 * k, 23 * k); m.extrude('y', [[x + 0.1, q - 0.3], [x + 0.1, q + 4.4], [x + 2.6, q - 0.3]], y - 0.1, y + 0.1, N.plate(PALE)); } }));
    D.windlass(m, 150, 0, z);
    m.both(() => {
        D.chain(m, [[150.2, 3.4, z + 5], [153, 3.5, z + 4.4], [158, 4.6, z + 2.4], [162, 5.6, z + 0.9]]);
        D.chain(m, [[148, 3.4, z + 2.6], [147.2, 3.4, z + 1], [147.2, 3.4, z]]);
        D.hawse(m, 162.4, 5.7, deckAt(162.4) - 0.1);
        HULL.on(m, 158, 20.5, () => D.anchor(m));
        D.bitts(m, 124, 23.6, deckAt(124) - 0.1, { yaw: -0.24, rope: N.rope });
        D.fairlead(m, ...edgeAt(107, 1.4), { yaw: -0.14 });
        D.mushroom(m, ...at(67, 25.4, -0.1), 1.9, 5);
    });
    D.coil(m, ...at(136.6, 14, 0.1), 2.2);
    D.ensign(m, ...at(177, 0, -0.1), 13, { w: 7.6, high: 4.6, lean: 0.8, cloth: N.jack });
    G.hatch(m, ...at(80, -16, -0.1), [6.4, 5.4], { name: 'hatch0', mat: N.dark, rim: N.bare, inside: 'ladder', deep: 9 });
    D.locker(m, 63.4, -6, deckAt(64), 67.4, 6, deckAt(64) + 4.6, { lids: 1 });
    // Spent cases beside the gun
    small(m, () => { for (const [x, y, a] of [[95.4, -19.6, 0.4], [97, -21.8, 1.1], [93.6, -23, -0.3]]) { const q = deckAt(x) + 0.45; m.rod([x, y, q], [x + 5 * cos(a), y + 5 * sin(a), q + 0.1], 0.5, N.brass, { n: 6, r1: 0.42, top: N.hollow }); } });
}

// The gun: rounded shield on a barbette, loaded from below
const GUN = { x: 112, z: 36, axis: 46.6 };
const SHIELD = coat((X, Y, Z) => (X < GUN.x - 4.6 ? TEAM : X < GUN.x - 3.6 ? LINE : GREY), shaded({ x: GUN.x + 3, at: 44.4, size: 5, text: '1', color: LINE, from: 5 }, 'ink:5'));
function gun(m) {
    const { x, z, axis } = GUN, plate = N.plate(GREY);
    m.round(10.6, (n) => m.lathe(x, 0, [[11, deckAt(x) - 1.6], [10.6, deckAt(x) + 1], [10.6, z - 0.7], [11, z - 0.3]], HOUSE, { n: n + 4, bottom: null }));
    G.boltRing(m, x, 0, deckAt(x) + 0.6, 11.4, 18, 0.2);
    D.door(m, '-x', x - 10.4, 0, deckAt(x) - 2, { w: 4.6, h: 4.6, sill: 2.2, mat: HOUSE });
    m.part('turret', { pivot: [x, 0, z] });
    gunHouse(m, [[z, 10.6, 9.4, x - 0.6, 3], [z + 1, 11.6, 10.2, x - 0.4, 3], [z + 6.4, 11.8, 9.8, x - 0.4, 3], [z + 11, 11.2, 8.8, x - 1, 2.8], [z + 14.4, 8.6, 6.6, x - 2.2, 2.6], [z + 16.2, 5, 4, x - 3, 2.4]], SHIELD, { n: 34 });
    // Slot of the gun with its cheeks
    small(m, () => { for (const s of [-1, 1]) m.extrude('y', [[x + 8, z + 3], [x + 12.6, z + 3.4], [x + 12.4, z + 12.4], [x + 6, z + 15.4]], s * 2.7 - 0.35, s * 2.7 + 0.35, plate, { bevel: 0.1 }); m.box(x + 8, -2.7, z + 2.8, x + 12.7, 2.7, z + 3.6, plate); });
    G.hatch(m, x - 5, 3.2, z + 15.5, 2.1, { mat: SHIELD, yaw: 0 });
    // Sight under its hood, ventilator, rungs, eyes to lift it, door behind
    small(m, () => { m.rounded(x + 1.4, -5.8, z + 13.4, x + 5, -2.8, z + 16.6, 0.8, plate, { n: 2, steps: 1 }); m.box(x + 4.9, -5.3, z + 14.6, x + 5.08, -3.3, z + 16, S.optic); });
    D.mushroom(m, x - 8, -3, z + 13.4, 1, 2.6, plate);
    for (const s of [-1, 1]) G.eye(m, x - 1, s * 5.6, z + 14.7, [0, s * 0.5, 1], 0.5);
    G.ladder(m, '-x', x - 11.9, 3.4, z + 1.4, 3, 9);
    D.door(m, '-x', x - 11.9, -3, z + 1.2, { w: 4.6, h: 8.6, sill: 0.5, mat: SHIELD });
    G.boltRing(m, x, 0, z + 0.2, 10.9, 20, 0.16);
    m.part('barrel', { parent: 'turret', pivot: [x + 6, 0, axis] });
    lying(m, x + 6, 0, axis, () => m.round(5, (n) => m.lathe(0, 0, [[5.6, -2.3], [6.2, -1.9], [6.2, 1.9], [5.6, 2.3]], plate, { n: n + 4 })), 'y');
    G.gunBarrel(m, x + 11.4, x + 47, 0, axis, 1, { root: 1.7, evacuator: 0.36, brake: 'ring', mat: plate, tip: N.iron, recoil: true });
    m.part('body');
}

// ---------------------------------------------------------------- funnel, hangar, mast
const STACK = coat((X, Y, Z) => (Z > 79 ? 'ink:4.4' : Z > 77.6 || (Z > 56 && Z < 57.4) ? LINE : Z > 57 ? TEAM : PALE), [{ x: -2.4, at: 67.6, size: 11, star: true, color: LINE, from: 4 }]);
function funnel(m) {
    FUNNEL.draw(m, STACK).roof(m, N.soot, { over: 0.5, t: 0.4, edge: N.black });
    m.both((s) => FUNNEL.on(m, 1, -1, 51.8, () => D.louvre(m, 'here', 0, 0, 0, 10, 5.6), s));
    // Uptakes: bright rims, soot around them
    for (const [x, r, h] of [[1, 2.2, 7], [-4.8, 2.2, 6.4], [-8.8, 1.1, 5]]) { m.push().move(x, 0, 84).rotY(-0.32); m.round(r, (n) => m.lathe(0, 0, [[r, -0.6], [r, h - 0.4], [r * 1.12, h - 0.2], [r * 1.12, h], [r * 0.88, h], [r * 0.84, h - 2.4]], N.soot, { n, bands: [N.soot, N.bare, N.bare, N.bare, N.hollow], ...RING, top: N.hollow, open: false })); m.pop(); }
    m.point('smoke', 0, 0, 91);
    G.ladder(m, '-x', -12, 0, 48, 3.4, 34, { pitch: 2.4 });
    m.both((s) => FUNNEL.on(m, 1, 2, 74.6, () => D.wallLamp(m, 'here', 0, 0, 0, { lens: S.lens }), s));
    small(m, () => m.pipe(smooth([[10, 4, 47], [10.4, 4, 58], [9.2, 4, 72], [7.6, 4, 85], [6.4, 4, 89]], 2), 0.5, N.bare, { n: 6 }));
}
const DOOR = { y0: -24, y1: 8, z1: 50 };
function hangar(m) {
    const x = -60, { y0, y1, z1 } = DOOR, top = 24.9, plates = () => { for (const pts of [[[y1, 21.5], [27, 21.5], [top, 64], [y1, 64]], [[y0, z1], [y1, z1], [y1, 64], [y0, 64]], [[-27, 21.5], [y0, 21.5], [y0, 64], [-top, 64]]]) m.poly(pts.map(([y, z]) => [x, y, z]), [-1, 0, 0], HOUSE); };
    m.level(plates, plates);
    HANGAR.on(m, 'rear', -8, 57, () => pane(m, 15, 5.4, { lit: true }));
    // Workshop behind the shutter
    const a = x + 0.3, b = -17, c = y0 - 1.4, d = y1 + 1.4, f = 22.15, h = 61;
    m.detail(() => m.oneSided(() => {
        const wall = (pts, n, mat) => m.poly(pts, n, mat);
        wall([[a, c, f], [b, c, f], [b, d, f], [a, d, f]], [0, 0, 1], N.plate('steel:4'));
        wall([[a, c, h], [b, c, h], [b, d, h], [a, d, h]], [0, 0, -1], N.inside);
        wall([[b, c, f], [b, d, f], [b, d, h], [b, c, h]], [-1, 0, 0], N.inside);
        wall([[a, c, f], [b, c, f], [b, c, h], [a, c, h]], [0, 1, 0], N.inside);
        wall([[a, d, f], [b, d, f], [b, d, h], [a, d, h]], [0, -1, 0], N.inside);
        for (const y of [-17, 1]) m.box(a + 8, y - 0.8, h - 1.4, b - 6, y + 0.8, h, S.warm);
        m.box(b - 7, c, f, b, c + 26, f + 7.4, N.wood);
        m.poly([[b - 0.1, c + 2, f + 11], [b - 0.1, c + 22, f + 11], [b - 0.1, c + 22, f + 22], [b - 0.1, c + 2, f + 22]], [-1, 0, 0], N.toolBoard);
    }));
    tiny(m, () => { H.drum(m, -26, 5, f, { c: 'teal:4' }); m.rod([a + 6, c + 1.2, f + 14], [b - 2, c + 1.2, f + 15], 0.4, N.white, { n: 5 }); m.box(b - 5, -14, f + 7.4, b - 1.6, -9, f + 10.4, N.red, { bevel: 0.4 }); });
    // Shutter, rolled up but for its last slats
    m.detail(() => m.box(x + 0.5, y0, z1 - 5, x + 0.9, y1, z1, N.shutters));
    small(m, () => { m.box(x + 0.3, y0, z1 - 5.7, x + 1.1, y1, z1 - 5, N.yellow); for (const y of [y0, y1]) m.box(x - 0.5, y - 0.6, 22, x + 0.8, y + 0.6, z1 + 0.6, N.hazard); m.box(x - 0.6, y0, z1, x + 0.4, y1, z1 + 1.2, N.bare); });
    hoop(m, x, 17.4);
    HANGAR.on(m, 'rear', 24, 30, () => D.reel(m, 'here', -1.4, 0, 0, 2.2));
    for (const y of [-22, -8, 6]) small(m, () => { m.box(x - 1.8, y - 1, 63, x, y + 1, 64.6, N.dark); m.push().move(x - 1.8, y, 63.3).rotY(-RIGHT - 0.9).cyl(0, 0, 0, 0.6, 1.1, 1.1, N.dark, { n: 8, top: S.lens }).pop(); });
    HANGAR.roof(m, TOP, { over: 0.25 });
}
/** What the crew has put up behind the shutter: a board with a basket, three metres high. */
function hoop(m, x, y) {
    const z = 22.2 + 24.4, r = 1.8;
    m.detail(() => m.box(x - 1.5, y - 5, z - 0.6, x - 1.1, y + 5, z + 6.4, N.hoopBoard));
    small(m, () => { for (const s of [-1, 1]) m.beam([x, y + s * 2, z + 1], [x - 1.2, y + s * 2, z + 3], 0.4, 0.4, N.bare); m.push().move(x - 1.5 - r - 0.4, y, z); m.level(() => m.torus(0, 0, 0, r, 0.16, N.orange, { n: 8, k: 3 }), () => m.torus(0, 0, 0, r, 0.14, N.orange, { n: 14, k: 4 })); m.box(r - 0.1, -0.5, -0.2, r + 0.5, 0.5, 0.1, N.orange); m.pop(); });
    m.detail(() => m.push().move(x - 1.5 - r - 0.4, y, z).lathe(0, 0, [[r * 0.6, -3.2], [r * 0.7, -1.8], [r, 0]], N.net, { n: 7, ...RING }).pop());
}
// Mast: a tower of plates with the search radar, a pole with yards on top of it
const TOWER = new House([[41, 3], [38, 5], [31, 5], [28, 3]], 67, 95, { lean: { front: 0.1, side: 0.07, rear: 0.02 } });
function mast(m) {
    TOWER.draw(m, HOUSE).roof(m, TOP, { over: 2.4, t: 0.5 });
    G.ladder(m, '-x', 27.8, 0, 68, 3.2, 27, { pitch: 2.4 });
    D.radarDish(m, 'radar', 34, 0, 95.4, { w: 23, h: 9, foot: 3 });
    // Platform with the navigation radar in front
    m.prism([[45, 3], [45, -3], [38, -4], [38, 4]], 84.4, 85, TOP);
    small(m, () => { for (const s of [-1, 1]) m.beam([44, s * 2.4, 84.4], [39.6, s * 2.4, 78], 0.4, 0.6, HOUSE); });
    D.radarBar(m, 'radar2', 43, 0, 85, 15);
    // Pole behind the search radar, yards, stays, gaff
    const x = 24.6, foot = 67.8, peak = 142;
    lod(m, () => m.cyl(x, 0, foot, peak, 1.2, 0.5, N.white, { n: 5 }), () => m.lathe(x, 0, [[1.2, foot], [0.9, 112], [0.45, peak]], N.white, { n: 6 }), () => m.lathe(x, 0, [[1.8, foot], [1.3, foot + 0.6], [1.1, 90], [0.9, 112], [0.6, 128], [0.45, peak]], N.white, { n: 10, smooth: true }));
    for (const [z, w] of [[112, 17], [126, 11]]) {
        bar(m, [[x, -w, z + 1.4], [x, 0, z], [x, w, z + 1.4]], 0.34, N.white);
        for (const s of [-1, 1]) { D.whip(m, x, s * (w - 0.6), z + 1.3, 9); bar(m, [[x, s * w * 0.66, z + 0.9], [x, 0, z + 7]], 0.08, N.wire); }
    }
    for (const s of [-1, 1]) { bar(m, [[x, s * 0.8, 124], [-13, s * 22, 64.4]], 0.09, N.wire); bar(m, [[x + 0.4, s * 0.8, 124], [54, s * 13, 68]], 0.09, N.wire); }
    D.light(m, '+x', x + 0.6, 0, 134, 'white', 0.8);
    m.push().move(x, 0, peak); small(m, () => { m.ball(0, 0, 0.5, 0.7, N.white, { n: 7, rows: 4 }); }); m.pop();
    bar(m, [[x, 0, 106], [x - 16, 0, 118]], 0.3, N.white);
    m.detail(() => stand(m, x - 15.4, 0, 117, PI, () => m.flag(0.2, 0, 0, 20, 12, N.teamCloth, { waves: 1.2, depth: 1.8, steps: 6 })));
    D.signals(m, [x + 0.4, 15, 113], [30, 33, 56], [N.jack, N.flagBlue, N.flagYellow, N.flagCross], { size: 4 });
    cups(m, x, -8, 113);
}
/** Cups that turn in the wind, on a yard. */
function cups(m, x, y, z) {
    bar(m, [[x, y, z - 0.6], [x, y, z + 3]], 0.14);
    m.part('windCups', { pivot: [x, y, z + 3.2] });
    small(m, () => { for (let i = 0; i < 3; i++) { m.push().move(x, y, z + 3.2).rotZ((i * TAU) / 3); m.rod([0, 0, 0], [1.6, 0, 0], 0.09, N.bare, { n: 3 }); m.push().move(1.7, -0.3, 0).rotX(RIGHT).lathe(0, 0, [[0.6, 0], [0.4, 0.5], [0, 0.7]], N.black, { n: 6, bottom: N.dark }).pop(); m.pop(); } });
    m.anim('windCups', { kind: 'spin', part: 'windCups', axis: [0, 0, 1], turnsPerSecond: 0.9 });
    m.part('body');
}

// ---------------------------------------------------------------- between funnel and rail
function decks(m) {
    const line = (list, y) => list.map((x) => [x, y, 47.5]), roof = (list, z) => list.map(([x, y]) => [x, y, z]);
    // Railings: main deck, first deck, roofs
    m.both((s) => {
        D.rails(m, [-59, -30, -4, 24, 50, 78, 110].map((x) => edgeAt(x, 0.9)), { chains: s > 0 ? [6] : [4] });
        D.rails(m, roof([[-58.6, 24.4], [-15, 24.4]], 64.5));
        D.rails(m, roof([[55.6, 13], [51, 21], [29, 21]], 67.8));
        D.nets(m, [-178, -140, -100, -64].map((x) => edgeAt(x, 0)), { out: -1 });
    });
    D.nets(m, [[-180.4, 33, 21.9], [-180.4, -33, 21.9]]);
    D.rails(m, roof([[-15, 24.4], [-15, -24.4]], 64.5));
    D.rails(m, line([26, -13], 27.4), { chains: [1, 2] });
    D.rails(m, line([26, -1], -27.4));
    // Boat and its crane on the right, rafts and stairs on the left
    m.push().move(5.4, 18.8, 47.5).scale(0.86); D.boat(m, 0, 0, 0); m.pop();
    D.crane(m, 18, 5, 47.4, { yaw: 2.32, h: 15, l: 19, drop: 9 });
    for (const x of [6, 18.4]) D.raft(m, x, -20.6, 47.5);
    D.stairs(m, 13, -31.6, 22, 47.4, { yaw: PI });
    m.prism([[-2, -27], [-2, -34.6], [-8.6, -34.6], [-8.6, -27]], 46.8, 47.4, TOP);
    D.rails(m, [[-2.6, -34.2, 47.4], [-8.2, -34.2, 47.4], [-8.2, -27.6, 47.4]], { every: 8 });
    D.mushroom(m, 14, -9, 47.4, 1.7, 4.4);
    D.gooseneck(m, 22, -7, 47.4, 5, { yaw: -RIGHT });
    G.ladder(m, '+x', -13.6, -18, 47.5, 3.4, 18.6);
    // Things on the roofs
    for (const y of [-15.5, 15.5]) D.dome(m, -24, y, 64.4, 4, 2.4);
    D.locker(m, -46, 12, 64.4, -34, 17.4, 69, { lids: 2, way: -1 });
    D.searchlight(m, 51, 0, 67.8, { r: 2, h: 5.6 });
    for (const s of [-1, 1]) D.whip(m, 30, s * 19.6, 67.8, 27, { lean: [-4, s * 3] });
    windsock(m, -57.4, -22.6, 64.4);
}
/** Windsock at the edge of the landing deck. */
function windsock(m, x, y, z) {
    bar(m, [[x, y, z], [x, y, z + 15]], 0.24, N.white);
    const cloth = N.sock, ring = (l, r, n) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return [x - 0.6 - l, y + r * cos(a), z + 14 - l * l * 0.02 + r * sin(a)]; });
    m.sway((a) => Math.min(1, abs(a - x) / 12));
    m.detail(() => m.level(() => m.loft([0, 5, 10].map((l) => ring(l, 1.9 - l * 0.09, 6)), cloth, { caps: false }), () => m.loft([0, 2.5, 5, 7.5, 10].map((l) => ring(l, 1.9 - l * 0.09, 10)), cloth, { caps: false, crease: 60 })));
    m.sway(0);
}
// Doors, round windows and what hangs on the walls
function walls(m) {
    m.both((s) => {
        for (const [i, x] of [-34, -22, -10, 2, 14, 26, 38, 50, 62].entries()) HULL.on(m, x, 13.4, () => D.port(m, 'here', 0, 0, 0, { lit: i % 4 === 1 }));
        for (const x of [-120, -40, 60]) HULL.outlet(m, x, 5.4);
        LOWER.on(m, 1, 41, 23, () => (s > 0 ? D.passage(m, 'here', 0, 0, 0) : D.door(m, 'here', 0, 0, 0, { mat: HOUSE })));
        for (const x of [51.6, 29, 17]) LOWER.on(m, 1, x, 39, () => D.port(m, 'here', 0, 0, 0, { lit: x === 29 }));
        LOWER.on(m, 1, 23, 31.4, () => D.buoy(m, 'here', 0, 0, 0));
        LOWER.on(m, 1, 34, 42.6, () => D.wallLamp(m, 'here', 0, 0, 0));
        LOWER.on(m, 0, 0, 38.4, () => D.port(m, 'here', 0, 0, 0));
        HANGAR.on(m, 0, -34, 52, () => D.louvre(m, 'here', 0, 0, 0, 12, 7));
        HANGAR.on(m, 0, -26, 22, () => D.door(m, 'here', 0, 0, 0, { mat: HOUSE, port: true }));
        HANGAR.on(m, 0, -46, 31, () => D.buoy(m, 'here', 0, 0, 0));
        D.light(m, '+y', 37, 37.4, 52.6, s > 0 ? 'green' : 'red');
        HULL.belt(m, -178, 70, 6);
    });
    for (const y of [-9, 9]) LOWER.on(m, 'front', y, 38.4, () => D.port(m, 'here', 0, 0, 0, { lit: y > 0 }));
    LOWER.on(m, 'front', 0, 36.6, () => D.reel(m, 'here', 0, 0, 0));
    D.light(m, '-x', -180.4, 0, 18);
}
/** A free hour at the stern: camp chair, rod over the rail, bucket. */
function angler(m, x, y, z) {
    small(m, () => {
        m.push().move(x, y, z).rotZ(PI - 0.3);
        for (const s of [-1, 1]) { bar(m, [[-1.8, s * 1.7, 0], [1.6, s * 1.7, 3.4]], 0.14); bar(m, [[1.8, s * 1.7, 0], [-1.6, s * 1.7, 3.4], [-2.4, s * 1.7, 7.4]], 0.14); }
        m.skin([[[1.6, -1.7, 3.4], [1.6, 1.7, 3.4]], [[0, -1.7, 3], [0, 1.7, 3]], [[-1.6, -1.7, 3.3], [-1.6, 1.7, 3.3]], [[-2.4, -1.7, 7.4], [-2.4, 1.7, 7.4]]], N.teamCloth, { closed: false, crease: 50 });
        m.round(1.1, (n) => m.lathe(2.6, -3.6, [[0.85, 0], [1.15, 2.4], [1.02, 2.4], [0.8, 0.9]], N.bare, { n, top: M.dark('glass:2.6') }));
        bar(m, [[1, 2.8, 0.2], [3.8, 2.8, 4.6], [13, 2.8, 10.6]], 0.13, N.wood, { r1: 0.05 });
        tiny(m, () => m.rod([13, 2.8, 10.6], [14, 2.8, -20], 0.03, N.wire, { n: 3 }));
        m.pop();
    });
}

export function destroyer(m) {
    m.part('body');
    HULL.draw(m, SIDES);
    HULL.deck(m, -180, 182, DECK);
    HULL.gunwale(m, -180, 110);
    HULL.bulwark(m, 112, [[112, 0.6], [126, 7], [182, 8]], SIDES, { inner: N.plate('white:4.6'), lean: 0.5 });
    HULL.marks(m, 140, -3, 14);
    HULL.marks(m, -172, -1, 10);
    bilgeKeel(m, HULL, -70, 60, 2);
    m.both((s) => { shaft(m, [-110, 13, -15], [-160, 13, -17], -6); rudder(m, -168, 13, -22, -5, 11); });
    m.push().move(122, 0, -18).scale(15, 5, 6.4).round(4, (n) => m.ball(0, 0, 0, 1, N.plate('ink:5', { surface: 'rubber', kind: 'none' }), { n: n + 2, rows: 6 })).pop();
    for (const [name, s] of [['screwR', 1], ['screwL', -1]]) screw(m, name, -162, s * 13, -17, 7, { way: s });
    m.point('tow', -180, 0, 18);
    houses(m);
    foredeck(m);
    funnel(m);
    hangar(m);
    mast(m);
    decks(m);
    walls(m);
    angler(m, -172, 24, 22);
    osprey(m, 'spawn0', -121, -4, 22);
    gun(m);
}
