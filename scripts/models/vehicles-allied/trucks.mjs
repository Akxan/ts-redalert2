// Civil vehicles larger than a car: buses, camper, trucks, services, farm and building site.
import {
    BELLY, BLACK, DARK, G, GREY, K, M, PANE, RIGHT, RING, S, axles, circle, isWreck, label, loose, mirror, moving, pane, row, soft, tracks, turned, turret, vehicle, whip,
} from './shared.mjs';

const coat = (c) => M.paint(c, { gloss: 1, grain: 0.06, edge: 0.9, kind: 'metal' });
const TRIM = M.paint('steel:5.8', { kind: 'metal', edge: 1 }), SEAM = M.paint('ink:5', { edge: 0, kind: 'none' }), AMBER = M.paint('orange:4.8', { gloss: 1, kind: 'none' }), LINING = M.paint('wood:2.6', { kind: 'none' });
const WHITE = coat('white:5.4'), CREAM = coat('cream:5.2'), GOLD = coat('gold:4.6'), RED = coat('red:3.8'), PLANKS = M.planks('timber:3.6', { pw: 2 });

// ---------------------------------------------------------------- pieces
// Dark half discs and lips where the wheels stand in a body with flat sides.
const wells = (m, list, r, w, lip) => m.both(() => { for (const x of list) { m.oneSided(() => m.poly(Array.from({ length: 13 }, (_, i) => [x + (r + 0.9) * Math.cos((i * Math.PI) / 12), w + 0.06, r - 0.6 + (r + 0.9) * Math.sin((i * Math.PI) / 12)]), [0, 1, 0], S.dark)); m.detail(() => G.arch(m, x, r - 0.6, r + 0.8, w - 0.3, w + 0.4, lip, { from: 0, to: Math.PI, t: 0.5, n: 12 })); } });
// Storey with real windows: glass set back behind posts between a lower and an upper band. posts = x of their middles
function windowBand(m, { x0, x1, w, z0, z1, posts, paint, post = 0.9, back = true, glass = PANE }) {
    m.box(x0 + 0.5, -w + 0.55, z0, x1 - 0.5, w - 0.55, z1, glass);
    m.both(() => { for (const x of posts) m.box(x - post / 2, w - 0.7, z0, x + post / 2, w, z1, paint); m.detail(() => m.box(x0, w - 0.4, z0 - 0.25, x1, w + 0.2, z0 + 0.1, TRIM)); });
    if (back) m.both(() => m.box(x0, w - 1.6, z0, x0 + 0.8, w, z1, paint));
    return m;
}
const lampsOf = (m, x0, x1, y, z, { r = 1.2, tail = z, rim = TRIM } = {}) => m.both(() => { G.headlamp(m, x1, y, z, r, { guard: false, mat: rim }); G.tailLamp(m, x0, y, tail, { w: 1.7, h: 1.7 }); m.detail(() => m.box(x1 - 0.1, y - 0.7, z + r + 0.3, x1 + 0.3, y + 0.7, z + r + 1, AMBER)); });
function bumpers(m, x0, x1, w, z, mat = BLACK) {
    m.box(x1 - 0.4, -w, z, x1 + 0.9, w, z + 1.7, mat, { bevel: 0.35 });
    m.box(x0 - 0.9, -w, z, x0 + 0.4, w, z + 1.5, mat, { bevel: 0.35 });
    // Reflectors, eyes to tow with
    return m.detail(() => m.both(() => { m.box(x0 - 1, w * 0.7, z + 0.4, x0 - 0.8, w * 0.9, z + 1.1, S.tail); m.box(x1 + 0.8, w * 0.4, z + 0.5, x1 + 1.5, w * 0.4 + 0.5, z + 1.2, S.steelDark); }));
}
const underneath = (m, x0, x1, z) => m.detail(() => { for (const y of [-2.4, 2.4]) m.box(x0 + 1, y - 0.6, z - 1.2, x1 - 1, y + 0.6, z + 0.2, BELLY); m.rod([x0 + 6, 0, z - 0.8], [x1 - 7, 0, z - 0.8], 0.5, S.steelDark, { n: 5 }); m.box(-3, 3, z - 2, 3.4, 5.4, z, GREY, { bevel: 0.4 }); });
const wiper = (m, x, y, z, dx, h) => loose(m, () => m.beam([x, y, z], [x - dx, y + h * 0.7, z + h], 0.26, 0.26, BLACK));
const points = (m, { x0, x1, w, deck }) => m.point('exhaust', x0 - 1, 3, 2.4).point('smoke', x1 - 4, 0, deck).point('fire', x1 - 5, 0, deck).point('hatch', x1 - 6, -w - 1.6, 4).point('tow', x0 - 1.4, 0, 3);

// ---------------------------------------------------------------- school bus: bonnet, black rails along the sides, stop sign on an arm
function schoolBus(m) {
    const w = 7.2, [x0, x1] = [-23, 15];
    m.part('body');
    axles(m, [{ x: 17.4, steer: true }, { x: -13, twin: true }], { y: w - 1.2, r: 4, w: 3, disc: 'steel:5.4', n: 16, lugs: 16, nuts: 6 });
    underneath(m, x0, 21, 4);
    m.box(x0, -w, 3.6, x1, w, 10, GOLD, { bottom: BELLY });
    m.box(x0 + 1, -w + 1, 3, x1, w - 1, 3.7, BELLY);
    wells(m, [-13], 4, w, BLACK);
    const bays = [-23, -18.6, -14.2, -9.8, -5.4, -1, 3.4, 7.8, 13.6];
    windowBand(m, { x0, x1, w, z0: 10, z1: 14.4, posts: bays.slice(1), paint: GOLD });
    m.rounded(x0, -w, 14.2, x1, w, 17.8, 3, GOLD, { edge: 2.4, steps: 2, top: WHITE });
    m.box(x1 - 0.6, -w, 9.6, x1 + 0.1, w, 10.4, GOLD);
    pane(m, [[x1 - 0.4, -6.2, 10.6], [x1 - 0.4, 6.2, 10.6], [x1 - 0.4, 6.2, 14.4], [x1 - 0.4, -6.2, 14.4]], M.glass('glass:3.4', { px: 6.2, py: 9, frame: 'ink:4' }));
    // Bonnet with grille and wings over the front wheels
    m.extrude('y', [[15, 4], [21.6, 4], [21.8, 8.4], [20.8, 9.8], [15, 10.8]], -4.6, 4.6, GOLD, { bevel: 0.6 });
    m.both((s) => {
        G.arch(m, 17.4, 4, 4.9, 4, 7.6, GOLD, { from: 0, to: Math.PI - 0.4, t: 0.7, n: 6 });
        m.detail(() => {
            for (const z of [5, 7.4, 9]) m.box(x0, w - 0.1, z, 13.6, w + 0.25, z + 0.5, BLACK);
            for (const x of bays.slice(1, -1)) m.box(x - 2.4, w - 0.54, 12.1, x - 0.4, w - 0.4, 12.4, BLACK);
            m.box(14.6, 2.6, 8.4, 19.6, 4.75, 8.9, BLACK);
        });
        label(m, '+y', -4.2, w + 0.02, 8.25, 'BUS 27', 1.5, 'ink:3');
        G.headlamp(m, 21.9, 3.5, 6.6, 1.15, { guard: false, mat: TRIM });
        G.tailLamp(m, x0, 5.8, 8.4, { w: 1.7, h: 1.7 });
        m.detail(() => { m.box(x0 - 0.2, 4.6, 15, x0 + 0.4, 6.2, 16.2, AMBER); m.box(x1 - 0.2, 4.4, 15.2, x1 + 0.25, 6, 16.4, AMBER); });
        mirror(m, 15.6, 6.4, 10.6, 3.6);
        G.mudFlap(m, -18.4, w - 1.4, 3.6, 3, 2.6);
    });
    m.detail(() => { m.box(21.7, -2.6, 4.8, 22.1, 2.6, 8.8, TRIM, { side: S.louvreDark }); m.box(15.2, -0.15, 10.5, 21, 0.15, 10.75, SEAM); });
    // Folding door on the right, stop sign on the left
    m.box(8.2, w - 0.2, 3.4, 13, w + 0.12, 14.2, BLACK);
    m.detail(() => { for (const x of [8.5, 10.8]) for (const [a, b] of [[4.2, 8.4], [9.2, 13.6]]) pane(m, [[x, w + 0.12, a], [x + 1.9, w + 0.12, a], [x + 1.9, w + 0.12, b], [x, w + 0.12, b]]); m.box(8.4, w - 0.4, 2.6, 12.8, w + 1, 3.2, S.grate); });
    m.push().move(7, -w - 0.4, 9.8).rotX(RIGHT).prism(circle(0, 0, 1.9, 8), -0.2, 0.2, M.paint('red:4.4'), { top: S.white }).pop();
    m.push().move(7, -w - 0.65, 9.8).rotX(RIGHT).prism(circle(0, 0, 1.6, 8), 0, 0.1, M.paint('red:4.4')).pop();
    // Hatches, lamps and number on the roof, emergency door
    m.detail(() => { for (const x of [-15, 1]) m.box(x, -2.4, 17.7, x + 4.6, 2.4, 18.5, GREY, { bevel: 0.4 }); for (const y of [-4.6, 4.6]) { m.box(12.4, y - 1, 17, 14.2, y + 1, 18, BLACK); m.box(14.1, y - 0.7, 17.1, 14.4, y + 0.7, 17.9, M.light('amber')); } m.box(x0 - 0.35, -2.4, 4.4, x0, 2.4, 14, GOLD, { bevel: 0.15 }); pane(m, [[x0 - 0.36, -1.8, 9.8], [x0 - 0.36, 1.8, 9.8], [x0 - 0.36, 1.8, 13.4], [x0 - 0.36, -1.8, 13.4]]); m.box(x0 - 0.7, 1.2, 7.4, x0 - 0.3, 2, 8, S.pipe); });
    m.detail(() => {
        // Ribs of the roof, marker lamps, boxes for battery and fuel, mirrors on stalks that show the children in front
        for (const x of [-20.6, -17, -9.6, -2.2, 7.4, 10.4]) m.box(x - 0.2, -4.6, 17.75, x + 0.2, 4.6, 17.95, WHITE);
        for (const s of [-1, 1]) {
            for (const x of [x0 + 1, -4, 12.4]) m.box(x - 0.6, s > 0 ? w - 0.1 : -w - 0.35, 14.8, x + 0.6, s > 0 ? w + 0.35 : -w + 0.1, 15.4, AMBER);
            m.box(-6.4, s * 5.6 - 1.4, 2.2, 1, s * 5.6 + 1.4, 3.8, s > 0 ? BLACK : GREY, { bevel: 0.3 });
            m.pipe([[21, s * 5.8, 8], [23.4, s * 7, 9], [23.4, s * 7, 10.4]], 0.24, BLACK, { n: 4 });
            m.ball(23.4, s * 7, 11, 0.9, S.chrome, { n: 7, rows: 4 });
            m.push().move(x0 - 0.02, s * 5.4, 6.4).rotY(-RIGHT).cyl(0, 0, 0, 0.3, 0.7, 0.7, AMBER, { n: 7 }).pop();
        }
        m.beam([22.8, -6.6, 4.4], [22.8, 5, 4.6], 0.4, 0.5, M.paint('gold:5'));
        m.rod([13.4, w + 0.4, 5], [13.4, w + 0.4, 9.4], 0.24, S.pipe, { n: 4 });
        m.pipe([[-16, 4, 3], [-20, 4.6, 2.6], [x0 - 1.4, 4.6, 2.6]], 0.45, S.gun, { n: 5 });
    });
    label(m, 'top', -6, 0, 17.82, '27', 4, 'ink:3');
    pane(m, [[x0 - 0.05, -6, 10.4], [x0 - 0.05, -3, 10.4], [x0 - 0.05, -3, 14], [x0 - 0.05, -6, 14]]); pane(m, [[x0 - 0.05, 3, 10.4], [x0 - 0.05, 6, 10.4], [x0 - 0.05, 6, 14], [x0 - 0.05, 3, 14]]);
    bumpers(m, x0, 22, 7, 3);
    G.numberPlate(m, '-x', x0 - 0.4, 0, 6, 'S-27', { h: 1.2 });
    wiper(m, 15, -4, 10.7, 0, 2.6); wiper(m, 15, 1.6, 10.7, 0, 2.6);
    points(m, { x0, x1: 22, w, deck: 10.6 });
    m.hole(18, 4, 8, 3).hole(-9, w, 12, 3.6);
}
// ---------------------------------------------------------------- double decker
function doubleDecker(m) {
    const w = 6.8, [x0, x1] = [-20, 20], ADS = M.make((o, s, t, a, b) => { const u = Math.floor(s / 2.4); M.set(o, t < 0.5 || t > b - 0.5 ? 'cream:5' : (u * 7) % 3 === 0 ? 'glass:4' : (u * 5) % 4 === 1 ? 'gold:5' : 'cream:5.6'); }, { edge: 0.3, kind: 'none' });
    m.part('body');
    axles(m, [{ x: 12.6, steer: true }, { x: -11, twin: true }], { y: w - 1.2, r: 3.8, w: 3, disc: 'cream:4.6', n: 16, lugs: 16, nuts: 6 });
    underneath(m, x0, x1, 3.6);
    m.box(x0, -w, 3, x1, w, 8.6, RED, { bevel: 0.2, bottom: BELLY });
    wells(m, [12.6, -11], 3.8, w, BLACK);
    windowBand(m, { x0, x1, w, z0: 8.4, z1: 12.6, posts: [-14.8, -10, -5.2, -0.4, 4.4, 9.2, 14, 19.4], paint: RED });
    m.box(x0, -w, 12.4, x1, w, 15.2, RED);
    windowBand(m, { x0, x1, w, z0: 15.2, z1: 19.4, posts: [-14.8, -10, -5.2, -0.4, 4.4, 9.2, 14, 19.4], paint: RED });
    m.rounded(x0, -w, 19.2, x1, w, 21.8, 2.4, RED, { edge: 1.8, steps: 2, top: CREAM });
    // Round front with two storeys of windows and the sign of the line
    for (const [a, b] of [[8.8, 12.4], [15.6, 19.2]]) pane(m, [[x1 - 0.5, -6, a], [x1 - 0.5, 6, a], [x1 - 0.5, 6, b], [x1 - 0.5, -6, b]], M.glass('glass:3.4', { px: 6, py: 9, frame: 'red:3' }));
    m.box(x1 - 0.2, -5, 12.8, x1 + 0.4, 5, 15, BLACK);
    label(m, '+x', x1 + 0.42, 0, 13.9, '15 TRAM', 1.3, 'gold:6');
    label(m, '-x', x0 - 0.02, 3.6, 13.8, '15', 1.7, 'gold:6');
    m.box(x1 - 0.3, -3, 3.6, x1 + 0.3, 3, 8, RED, { side: S.louvreDark, edge: TRIM });
    m.both((s) => {
        m.detail(() => { m.box(-13, w - 0.1, 12.8, 13, w + 0.3, 15, ADS); m.box(x0, w - 0.1, 8, x1, w + 0.2, 8.5, CREAM); for (const x of [-7.4, -2.6, 2, 6.8]) m.box(x - 1.8, w - 0.54, 17.4, x + 1.8, w - 0.4, 17.7, BLACK); });
        if (s > 0) { m.box(15.4, w - 0.2, 3, 19.2, w + 0.15, 12.2, BLACK); m.detail(() => { for (const x of [15.7, 17.4]) pane(m, [[x, w + 0.16, 4], [x + 1.4, w + 0.16, 4], [x + 1.4, w + 0.16, 11.6], [x, w + 0.16, 11.6]]); }); }
        mirror(m, 19.4, w - 0.4, 9, 3);
    });
    lampsOf(m, x0, x1 + 0.1, 5, 5.4, { tail: 6 });
    // Open platform with a pole and the stairs at the rear
    m.box(x0 - 0.2, -w - 0.05, 3.6, x0 + 4.4, -w + 0.4, 12.2, S.dark);
    m.box(x0 - 0.1, 1, 3.6, x0 + 0.2, 6, 11.6, RED); pane(m, [[x0 - 0.12, 1.6, 8.6], [x0 - 0.12, 5.6, 8.6], [x0 - 0.12, 5.6, 11.4], [x0 - 0.12, 1.6, 11.4]]);
    pane(m, [[x0 - 0.04, -6, 15.6], [x0 - 0.04, 6, 15.6], [x0 - 0.04, 6, 19], [x0 - 0.04, -6, 19]], M.glass('glass:3.4', { px: 6, py: 9, frame: 'red:3' }));
    m.detail(() => {
        // Gutters of both storeys, frames of the posters, side lamps, ventilators, tank, guard rails between the wheels
        for (const s of [-1, 1]) {
            const wall = (x, X, z, Z, t, mat) => m.box(x, s > 0 ? w - 0.1 : -w - t, z, X, s > 0 ? w + t : -w + 0.1, Z, mat);
            wall(x0 + 0.6, x1 - 0.6, 19.3, 19.7, 0.3, CREAM); wall(x0 + 0.6, x1 - 0.6, 12.5, 12.8, 0.35, CREAM);
            for (const x of [-13.2, 12.9]) wall(x, x + 0.4, 12.8, 15, 0.42, TRIM);
            wall(-5.8, 7.4, 4, 4.4, 0.25, BLACK); wall(-5.8, 7.4, 5.6, 6, 0.25, BLACK);
            wall(-1.6, 1.4, 3.2, 4, 0.2, S.louvreDark);
            for (const x of [-18, -4, 8]) wall(x, x + 1, 7, 7.6, 0.4, AMBER);
            m.box(x1 - 0.1, s * 5.4 - 0.5, 11.9, x1 + 0.35, s * 5.4 + 0.5, 12.5, S.head);
            m.box(x1 - 0.1, s * 3.2 - 0.6, 3.4, x1 + 0.5, s * 3.2 + 0.6, 4.4, AMBER);
            G.mudFlap(m, -15.4, s * (w - 1.4), 3.4, 3, 2.6);
        }
        m.box(x1 + 0.2, -0.5, 7.4, x1 + 0.6, 0.5, 8.6, TRIM, { bevel: 0.15 });
        for (const z of [10.6, 17.4]) m.box(x1 - 0.55, -5.8, z, x1 - 0.2, 5.8, z + 0.3, RED);
        for (const y of [-3.4, 3.4]) m.lathe(-4, y, [[0.9, 21.6], [0.9, 22.2], [1.4, 22.3], [1.4, 22.7], [0, 23]], CREAM, { n: 8, bottom: null });
        m.box(-3, -5.4, 1.8, 3.4, -2.8, 3.2, GREY, { bevel: 0.3 });
    });
    m.detail(() => { m.rod([x0 + 0.4, -w - 0.2, 3.4], [x0 + 0.4, -w - 0.2, 12.4], 0.35, S.brass, { n: 5 }); m.box(x0, -w - 0.6, 3, x0 + 4.4, -w + 0.2, 3.6, S.grate); for (const x of [-12, 4]) m.box(x, -1.6, 21.7, x + 3, 1.6, 22.4, GREY, { bevel: 0.3 }); });
    bumpers(m, x0, x1 + 0.2, 6.4, 2.6);
    G.numberPlate(m, '-x', x0 - 0.9, 0, 5.4, 'RM-15', { h: 1.2 });
    wiper(m, x1 + 0.1, -4, 8.9, 0, 2.4);
    points(m, { x0, x1, w, deck: 8.4 });
    m.hole(14, w, 11, 3.6).hole(-14, -w, 17, 3.6);
}

// ---------------------------------------------------------------- camper: cab under a bed, awning, bicycles behind
function camper(m) {
    const w = 6.6, [x0, x1] = [-17, 10], ORANGE = coat('orange:4.2'), BROWN = coat('wood:3.6'), wall = M.bands(CREAM, [[3, 4.4, BROWN], [4.6, 6.4, ORANGE]]);
    m.part('body');
    axles(m, [{ x: 12, steer: true }, { x: -9.6, twin: true }], { y: w - 1, r: 3.4, w: 2.8, disc: 'steel:5.6', n: 16, lugs: 16, nuts: 5 });
    underneath(m, x0, 17, 3.6);
    m.box(x0, -w, 3, x1, w, 16, wall, { bevel: 0.8, edge: CREAM, top: CREAM, bottom: BELLY });
    m.extrude('y', [[9, 11.6], [15.4, 12.6], [15.4, 15], [13.6, 16], [9, 16]], -w, w, CREAM, { bevel: 0.7 });
    pane(m, [[15.4, -4, 13.2], [15.4, 4, 13.2], [15.4, 4, 14.8], [15.4, -4, 14.8]], PANE, 0.1);
    wells(m, [-9.6], 3.4, w, TRIM);
    // Cab of a van below the bed
    m.extrude('y', [[10, 3], [17.4, 3], [17.6, 7], [16.6, 8], [13.6, 8.8], [11.6, 12], [10, 12]], -5.8, 5.8, ORANGE, { bevel: 0.6 });
    pane(m, [[13.5, -4.8, 9], [13.5, 4.8, 9], [11.8, 4.8, 11.7], [11.8, -4.8, 11.7]], PANE, 0.14);
    m.both((s) => {
        G.arch(m, 12, 3.4, 4.2, 5, 6.2, BLACK, { from: 0, to: Math.PI, t: 0.4, n: 7 });
        m.detail(() => {
            for (const [a, b] of s > 0 ? [[-15, -11], [-3.4, 0.6]] : [[-15, -10], [-7, -1], [2, 6]]) { m.box(a - 0.4, w - 0.1, 9.6, b + 0.4, w + 0.25, 13.4, TRIM); pane(m, [[a, w + 0.27, 10], [b, w + 0.27, 10], [b, w + 0.27, 13], [a, w + 0.27, 13]], M.glass('glass:3.4', { px: 99, py: 99, frame: null })); m.box(a - 0.2, w + 0.1, 11.4, b + 0.2, w + 0.35, 11.7, TRIM); }
            m.box(4.4, w - 0.1, 3.6, 7.8, w + 0.12, 4.4, S.louvreDark);
        });
        G.headlamp(m, 17.7, 4.2, 5.8, 1.1, { guard: false, mat: TRIM });
        G.tailLamp(m, x0, 5.2, 5.4, { w: 1.6, h: 2 });
        mirror(m, 13, 5.6, 8.6, 2.8);
    });
    pane(m, [[11, 5.8, 8.8], [13.2, 5.8, 8.8], [11.6, 5.8, 11.4], [11, 5.8, 11.4]], PANE, 0.1); pane(m, [[11, -5.8, 8.8], [13.2, -5.8, 8.8], [11.6, -5.8, 11.4], [11, -5.8, 11.4]], PANE, 0.1);
    // Door with a step and a rolled awning on the right side
    m.box(2.4, w - 0.1, 3.4, 6.4, w + 0.22, 13.6, WHITE, { bevel: 0.1 });
    pane(m, [[3, w + 0.24, 9.6], [5.8, w + 0.24, 9.6], [5.8, w + 0.24, 12.8], [3, w + 0.24, 12.8]]);
    m.detail(() => { m.box(5.6, w + 0.2, 7.6, 6.1, w + 0.6, 8.6, S.pipe); m.box(2.6, w - 0.4, 2, 6.2, w + 1.6, 2.6, S.grate); });
    loose(m, () => { m.rod([-14.6, w + 0.7, 14.8], [7.4, w + 0.7, 14.8], 0.9, M.make((o, s, t) => M.set(o, Math.floor(t / 1.2) & 1 ? 'orange:4.4' : 'cream:5.4'), { kind: 'none' }), { n: 7 }); for (const x of [-14.4, 7]) m.box(x - 0.3, w - 0.1, 13.8, x + 0.3, w + 1.4, 15.6, GREY); });
    // Roof: cooler, hatch, suitcases, ladder; bicycle on the rear wall
    m.detail(() => { m.box(-9, -2.2, 16, -3.6, 2.2, 17.8, WHITE, { bevel: 0.5, side: S.louvreDark }); m.box(1, -2, 16, 5, 2, 16.7, S.glassDark, { bevel: 0.3 }); m.lathe(-13.4, 3.6, [[0.6, 16], [0.6, 17.4], [1.2, 17.5], [1.2, 18], [0, 18.3]], GREY, { n: 7, bottom: null }); });
    m.detail(() => {
        // Rack on the roof with a canoe, gutters, marker lamps, locker of the gas, filler for water, aerial for the television
        for (const s of [-1, 1]) {
            const wall = (x, X, z, Z, t, mat) => m.box(x, s > 0 ? w - 0.1 : -w - t, z, X, s > 0 ? w + t : -w + 0.1, Z, mat);
            wall(x0 + 0.8, x1 - 0.8, 15.2, 15.5, 0.25, TRIM); wall(x0 + 0.8, x1 - 0.8, 3, 3.4, 0.3, BLACK);
            for (const x of [x0 + 1, x1 - 2]) wall(x, x + 1, 14.2, 14.8, 0.35, AMBER);
            m.beam([-15.6, s * 5.4, 17], [7.6, s * 5.4, 17], 0.35, 0.35, TRIM);
            for (const x of [-15, -8, -1, 7]) m.box(x - 0.2, s * 5.4 - 0.2, 15.9, x + 0.2, s * 5.4 + 0.2, 17, TRIM);
            m.box(17.3, s * 1.5 - 0.9, 5, 17.8, s * 1.5 + 0.9, 6.6, TRIM, { side: S.louvreDark });
            m.box(11.4, s * 5.8 - 0.1, 3.2, 11.6, s * 5.8 + 0.1, 8.4, SEAM);
        }
        m.box(-9, -w - 0.2, 4.6, -5.6, -w + 0.1, 8, WHITE, { bevel: 0.1 }); m.box(-7.6, -w - 0.4, 6, -7, -w, 6.6, S.pipe);
        m.push().move(4.6, -w, 7).rotX(RIGHT).cyl(0, 0, 0, 0.3, 0.8, 0.8, TRIM, { n: 8 }).pop();
        m.box(13.4, -0.12, 8.75, 16.4, 0.12, 8.9, SEAM);
        // Bottles of gas under the floor
        for (const x of [-6.4, -3.6]) m.push().move(x, 1.6 - w, 2.4).rotX(RIGHT).lathe(0, 0, [[0.5, 0], [1, 0.4], [1, 2.6], [0.4, 3]], GREY, { n: 8 }).pop();
        m.rod([-15.4, -4.2, 16], [-15.4, -4.2, 21], 0.3, TRIM, { n: 5 }); for (const [z, l] of [[20.8, 1.6], [19.8, 2.2], [18.8, 2.8]]) m.beam([-15.4, -4.2 - l, z], [-15.4, -4.2 + l, z], 0.28, 0.28, TRIM);
    });
    loose(m, () => m.loft([[-13.6, 0.2, 17.9], [-10, 1.3, 17.2], [-3, 1.5, 17.1], [4, 1.3, 17.2], [7.6, 0.2, 17.9]].map(([x, r, z]) => [[r * 0.4, z], [r, z + 0.7], [r * 0.8, 18.7], [-r * 0.8, 18.7], [-r, z + 0.7], [-r * 0.4, z]].map(([y, h]) => [x, 3.6 + y, h])), M.paint('leaf:4.4', { gloss: 1 }), { crease: 40 }));
    K.ladder(m, '-x', x0, -4.6, 4, 16.6, { w: 2.4, off: 0.5, cage: false, mat: TRIM });
    loose(m, () => { for (const y of [-0.4, 4.2]) m.push().move(x0 - 1.1, y, 6.4).rotY(-RIGHT).torus(0, 0, 0, 1.9, 0.3, BLACK, { n: 10, k: 4 }).pop(); const z = (a, b) => m.rod([x0 - 1.1, a[0], a[1]], [x0 - 1.1, b[0], b[1]], 0.3, M.paint('teal:4.6'), { n: 4 }); z([-0.4, 6.4], [0.8, 9]); z([0.8, 9], [3.4, 9]); z([3.4, 9.6], [4.2, 6.4]); z([1.8, 6.4], [0.8, 9]); z([1.8, 6.4], [3.4, 9]); z([-0.4, 6.4], [1.8, 6.4]); m.box(x0 - 1.4, 0.2, 9, x0 - 0.8, 1.4, 9.5, BLACK); m.box(x0 - 1.2, -1, 4, x0, 5, 4.5, GREY); });
    bumpers(m, x0, 17.8, 6, 2.6, TRIM);
    G.numberPlate(m, '-x', x0 - 0.9, 0, 5.2, 'C-64', { h: 1.1 });
    points(m, { x0, x1: 17, w, deck: 9 });
    m.hole(14, 5, 8, 2.8).hole(-10, w, 12, 3.4);
}

// ---------------------------------------------------------------- trucks: one cab, many beds
const [REAR, FRONT] = [-20, 18];
// Chassis on three axles and a cab of steel, x from 5 to 18; gives the frame for what is loaded.
function lorry(m, { paint, roof = paint, disc = 'steel:5', plate, beacon = false }) {
    m.part('body');
    axles(m, [{ x: 12.2, steer: true }, { x: -7, twin: true }, { x: -15.2, twin: true }], { y: 6.8, r: 4, w: 3.2, disc, nuts: 6, n: 14, lugs: 12 });
    m.both(() => m.box(REAR, 2, 4.6, 16, 3.6, 6.6, BELLY));
    m.box(5, -6.8, 6.4, 17.6, 6.8, 10.8, paint, { bevel: 0.4, bottom: BELLY });
    m.extrude('y', [[5, 10.8], [17.6, 10.8], [16, 17.4], [5, 17.4]], -6.4, 6.4, paint, { bevel: 0.5 });
    m.box(4.6, -6.7, 17.2, 16.6, 6.7, 18.4, roof, { bevel: 0.6 });
    pane(m, [[17.5, -5.4, 11.4], [17.5, 5.4, 11.4], [16.2, 5.4, 16.6], [16.2, -5.4, 16.6]], M.glass('glass:3.4', { px: 5.4, py: 9, frame: 'ink:4' }), 0.14);
    pane(m, [[5, -4, 12.4], [5, 4, 12.4], [5, 4, 16], [5, -4, 16]], PANE, -0.08);
    m.both(() => {
        G.arch(m, 12.2, 4, 4.8, 5, 8.2, paint, { from: 0, to: Math.PI, t: 0.7, n: 7 });
        pane(m, [[8, 6.4, 11.6], [15.6, 6.4, 11.6], [14.6, 6.4, 16.2], [8, 6.4, 16.2]], PANE, 0.1);
        m.detail(() => {
            m.box(6.8, 6.3, 6.6, 7.1, 7, 17, SEAM); m.box(7.4, 6.8, 9.6, 9, 7.15, 10.1, TRIM); m.box(5.4, 5.6, 4, 8, 7.6, 4.6, S.grate); m.box(5.8, 6, 5.8, 7.6, 7.6, 6.3, S.grate);
            m.box(17.4, 3.1, 7.4, 18, 6.3, 10, TRIM);
            G.handle(m, [6.2, 6.5, 11.4], [6.2, 6.5, 14.4], [0, 0.8, 0]);
        });
        G.headlamp(m, 18.1, 4.7, 8.7, 1.1, { guard: false, mat: TRIM });
        G.tailLamp(m, REAR - 0.2, 5.8, 6.2, { w: 2, h: 1.2 });
        G.mudFlap(m, REAR + 0.4, 6.4, 7, 5, 4.4);
        mirror(m, 15.6, 6.6, 11.8, 4);
        for (const x of [-7, -15.2]) m.detail(() => G.arch(m, x, 4, 4.7, 4.8, 8.6, DARK, { from: 0.5, to: Math.PI - 0.5, t: 0.4, n: 4 }));
    });
    m.box(17.4, -2.8, 6.8, 18, 2.8, 10.4, TRIM, { side: S.louvreDark });
    wiper(m, 17.7, -3.6, 11.5, 0.8, 3.4); wiper(m, 17.7, 1.2, 11.5, 0.8, 3.4);
    m.box(17, -7.2, 4.2, 18.8, 7.2, 6.4, S.steelDark, { bevel: 0.4 });
    m.box(REAR - 0.8, -6.4, 4.4, REAR + 0.4, 6.4, 5.6, S.hazard);
    // Tank, air bottles and spare wheel between the axles
    m.detail(() => { turned(m, -5.6, 6, [[-2, 1.6], [-1.6, 2], [3.6, 2], [4, 1.6]], TRIM, { n: 9 }); for (const x of [-1.2, 2.4]) turned(m, -5.6, 6, [[x, 2.15], [x + 0.6, 2.15]], S.steelDark, { n: 9 }); for (const z of [5.2, 7]) turned(m, 5.4, z, [[-1.6, 0.8], [3.4, 0.8]], GREY, { n: 7 }); });
    G.exhaust(m, [[4, 5.4, 6.4], [4, 5.4, 18.4], [3, 5.4, 20.2]], 0.8);
    G.numberPlate(m, '+x', 18.8, 0, 5.3, plate, { h: 1.2 }); G.numberPlate(m, '-x', REAR - 0.8, 0, 7, plate, { h: 1.3 });
    m.detail(() => { for (const y of row(5, -5, 5)) m.box(15.4, y - 0.5, 18.3, 16.6, y + 0.5, 19, AMBER, { bevel: 0.2 }); });
    if (beacon) G.beacon(m, 8, 0, 18.4, 1.1, { light: beacon });
    return m.point('smoke', 11, 0, 18).point('fire', 11, 0, 11).point('hatch', 9, -8.6, 5).point('tow', REAR - 1.4, 0, 5);
}
const DRUM = [M.paint('leaf:5'), M.paint('gold:4.6'), M.paint('leaf:4.2')];
// Open bed with six drums under straps
function drumTruck(m) {
    lorry(m, { paint: M.house({ px: 99, py: 99 }), plate: 'T-86' });
    m.box(REAR, -7.4, 7.4, 3.4, 7.4, 8.8, DARK, { top: PLANKS });
    m.box(2.4, -7.4, 8.8, 3.4, 7.4, 16, GREY, { side: S.grate });
    m.both(() => {
        // Boards that hinge down
        m.box(REAR, 6.7, 8.8, 2.4, 7.4, 11.8, GREY);
        m.detail(() => { for (const x of [REAR + 0.3, -12.6, -5.2, 1.6]) m.box(x, 7.3, 8, x + 1, 7.9, 12.6, S.steelDark); for (const x of [-16.4, -9, -1.8]) m.box(x - 0.8, 7.4, 8.4, x + 0.8, 7.8, 9.2, S.pipe); });
    });
    m.box(REAR - 0.4, -6.8, 8.8, REAR + 0.3, 6.8, 11.8, S.hazard);
    loose(m, () => {
        [[-16.4, 0], [-10, 1], [-3.6, 2]].forEach(([x, k]) => { for (const y of [-3.3, 3.3]) { const mat = DRUM[(k + (y > 0 ? 1 : 0)) % 3]; m.lathe(x, y, [[2.8, 8.8], [2.8, 11.2], [3.05, 11.4], [3.05, 11.9], [2.8, 12.1], [2.8, 15.6], [2.95, 15.8], [2.95, 16.2], [2.5, 16.3]], mat, { n: 10, top: GREY }); m.cyl(x + 1.2, y, 16.2, 16.7, 0.5, 0.4, S.pipe, { n: 5 }); m.push().move(x, y + Math.sign(y) * 2.86, 13.6).rotX(Math.sign(y) * -RIGHT); G.marking(m, 'top', 0, 0, 0, 2.6, { shape: 'triangle', color: 'ink:3' }); m.pop(); } });
        for (const x of [-13.2, -6.8]) m.box(x - 0.35, -7.5, 15.6, x + 0.35, 7.5, 16, S.strap);
    });
    m.hole(12, 6, 12, 3.4).hole(-12, -6, 9, 3.4);
}
// Canvas on hoops over the bed, open behind
const CANVAS = M.cloth('olive:4', { fold: 0.14, pitch: 4.6 }), DUSK = M.paint('ink:4', { kind: 'none', edge: 0 });
function coveredTruck(m) {
    lorry(m, { paint: M.house({ px: 99, py: 99 }), plate: 'T-19' });
    m.box(REAR, -7.4, 7.4, 3.4, 7.4, 8.8, DARK, { top: PLANKS });
    m.both(() => { m.box(REAR, 6.7, 8.8, 3.4, 7.4, 11.2, GREY); m.detail(() => { for (const x of row(5, REAR + 1, 2.4)) m.box(x - 0.5, 7.3, 8, x + 0.5, 7.9, 11.6, S.steelDark); }); });
    const arc = [[7.3, 10.6], [7.3, 15.4], [6.2, 17.8], [3.4, 19.2], [0, 19.6], [-3.4, 19.2], [-6.2, 17.8], [-7.3, 15.4], [-7.3, 10.6]], hang = row(6, REAR + 0.4, 3.2);
    // A fire leaves nothing but the hoops
    if (!isWreck(m)) {
        m.skin(hang.map((x, i) => arc.map(([y, z]) => [x, y, z - (i & 1 ? 0.35 : 0) * (z > 16 ? 1 : 0)])), CANVAS, { closed: false, crease: 50 });
        m.poly(arc.map(([y, z]) => [3.2, y, z]), [1, 0, 0], CANVAS);
        m.poly(arc.map(([y, z]) => [REAR + 3.4, y * 0.97, z - 0.2]), [-1, 0, 0], DUSK);
    }
    m.detail(() => {
        for (const x of hang) m.pipe((isWreck(m) ? arc : arc.slice(1, -1)).map(([y, z]) => [x, y * 1.012, z + 0.1]), isWreck(m) ? 0.45 : 0.28, M.paint('olive:3'), { n: 4, open: true });
        if (!isWreck(m)) for (let i = 0; i < 9; i++) for (const y of [-7.4, 7.4]) m.beam([REAR + 1.4 + i * 2.6, y, 10.8], [REAR + 2.7 + i * 2.6, y, 9.6], 0.22, 0.22, S.canvas);
    });
    m.box(REAR - 0.4, -6.8, 8.8, REAR + 0.3, 6.8, 11.4, S.hazard);
    loose(m, () => { K.crate(m, REAR + 0.6, -5.4, 8.8, 5, 5, 4.4); K.crate(m, REAR + 0.8, 0.6, 8.8, 4.6, 4.6, 5.4); });
    m.hole(12, -6, 12, 3.4).hole(-9, 7, 14, 3.6);
}
// Loudspeakers, a star and flags
function loudspeakerTruck(m) {
    lorry(m, { paint: RED, roof: RED, plate: 'M-17' });
    m.box(REAR, -7.2, 7.4, 3.6, 7.2, 14.6, RED, { bevel: 0.6 });
    m.both(() => {
        m.box(-18.4, 7.1, 8.6, 2.2, 7.5, 13.6, M.paint('red:4.6'), { bevel: 0.1 });
        G.marking(m, '+y', -8, 7.5, 11.2, 4.6, { color: 'gold:5.4' });
        m.detail(() => { m.box(REAR, 7, 14, 3.6, 7.5, 14.6, S.brass); for (const x of [-16, -0.6]) m.box(x - 1.6, 7.4, 9.4, x + 1.6, 7.8, 12.8, S.louvreDark, { edge: S.brass }); });
        // Two horns per side on a rack
        for (const [x, yaw] of [[-15.4, 2.2], [-1.6, 0.7]]) m.push().move(x, 3.6, 17.6).rotZ(yaw).rotY(RIGHT - 0.1).lathe(0, 0, [[0.8, -1.6], [0.9, 0.4], [1.8, 2.6], [3.4, 4.6]], GREY, { n: 10, open: true, bands: [BLACK, GREY, GREY] }).lathe(0, 0, [[3.3, 4.55], [0.6, 0.6]], DARK, { n: 10, ...RING }).detail(() => m.lathe(0, 0, [[3.3, 4.3], [3.8, 4.5], [3.7, 4.9], [3.2, 4.7]], S.brass, { n: 10, ...RING })).pop();
    });
    m.detail(() => { for (const x of [-15.4, -1.6]) m.box(x - 0.6, -4, 14.6, x + 0.6, 4, 16.6, S.steelDark); m.box(-11.4, -3.4, 14.6, -5.4, 3.4, 16.8, DARK, { bevel: 0.4, side: S.louvreDark }); });
    m.push().move(-8.4, 0, 21.4).rotX(RIGHT); K.emblem(m, 0, 0, -0.5, 3.6, M.paint('gold:5'), 1); m.pop();
    m.detail(() => m.rod([-8.4, 0, 16.6], [-8.4, 0, 19], 0.5, S.steelDark, { n: 6 }));
    soft(m, () => m.both(() => { m.rod([-19, 6.4, 14.6], [-19, 6.4, 25], 0.35, S.brass, { n: 5 }); m.push().move(-19, 6.4, 24.8).rotZ(Math.PI).flag(0, 0, 0, 6.4, 4.2, M.cloth('red:4.4', { fold: 0.12 }), { depth: 0.9, steps: 4 }).pop(); }));
    m.hole(12, 6, 12, 3.4).hole(-12, -7, 11, 3.4);
}

// ---------------------------------------------------------------- ambulance and fire engine
function flashers(m, x, z, w, colour, tone) {
    const home = m.now;
    m.box(x - 1, -w, z, x + 1, w, z + 0.6, BLACK);
    for (const s of [-1, 1]) {
        const [a, b] = s < 0 ? [-w, -1] : [1, w];
        m.box(x - 0.9, a, z + 0.6, x + 0.9, b, z + 2.1, M.paint(tone, { gloss: 1, kind: 'none' }), { bevel: 0.35 });
        m.part(s < 0 ? 'beacon' : 'beacon2', { parent: 'body' });
        m.detail(() => m.box(x - 1.05, a - 0.1, z + 0.65, x + 1.05, b + 0.1, z + 2.25, M.light(colour), { bevel: 0.35 }));
        m.now = home;
    }
    m.anim('beacon', { kind: 'blink', part: 'beacon', seconds: 0.8, on: 0.5 });
    return m.anim('beacon2', { kind: 'blink', part: 'beacon2', seconds: 0.8, on: 0.5, phase: 0.5 });
}
function ambulance(m) {
    const w = 6.4, [x0, x1] = [-15, 6], wall = M.bands(WHITE, [[3, 4.6, M.paint('red:4.4')]]);
    m.part('body');
    axles(m, [{ x: 9.6, steer: true }, { x: -9.4, twin: true }], { y: w - 1, r: 3.4, w: 2.8, disc: 'steel:5.6', n: 16, lugs: 16, nuts: 5 });
    underneath(m, x0, 14, 3.4);
    m.box(x0, -w, 3, x1, w, 16.4, wall, { bevel: 0.8, edge: WHITE, top: WHITE, bottom: BELLY });
    wells(m, [-9.4], 3.4, w, TRIM);
    m.extrude('y', [[6, 3], [14.8, 3], [15, 7], [14, 8.2], [10.6, 9], [8.2, 13], [6, 13]], -5.6, 5.6, M.bands(WHITE, [[3, 4.6, M.paint('red:4.4')]]), { bevel: 0.6, sides: [WHITE, WHITE, WHITE, WHITE, WHITE, WHITE, WHITE] });
    pane(m, [[10.5, -4.6, 9.2], [10.5, 4.6, 9.2], [8.4, 4.6, 12.7], [8.4, -4.6, 12.7]], PANE, 0.14);
    m.both(() => {
        G.arch(m, 9.6, 3.4, 4.2, 4.8, 6, BLACK, { from: 0, to: Math.PI, t: 0.4, n: 7 });
        pane(m, [[6.6, 5.6, 9], [10, 5.6, 9], [8, 5.6, 12.4], [6.6, 5.6, 12.4]], PANE, 0.1);
        G.marking(m, '+y', -4.4, w, 11.6, 5, { shape: 'cross', color: 'red:4.4' });
        m.detail(() => {
            m.box(-13.4, w - 0.1, 10.6, -9.8, w + 0.2, 14, TRIM); pane(m, [[-13, w + 0.22, 11], [-10.2, w + 0.22, 11], [-10.2, w + 0.22, 13.6], [-13, w + 0.22, 13.6]]);
            for (const x of [0.6, 5.2]) m.box(x - 0.17, w - 0.1, 3.8, x + 0.17, w + 0.07, 15, SEAM);
            m.box(1.2, w, 8.4, 2.6, w + 0.35, 8.9, TRIM);
            for (const x of [-13, 3.4]) m.box(x - 1, w - 0.1, 14.8, x + 1, w + 0.4, 15.7, M.light('blue'));
            m.box(5.8, 5.4, 8.2, 6.8, 5.9, 8.7, TRIM);
            // Gutter, rubbing strip, step, rail of the sliding door, hinges of the rear doors
            m.box(x0 + 1, w - 0.15, 15.9, x1 - 0.6, w + 0.22, 16.2, TRIM);
            m.box(-4.8, w - 0.1, 7, 5.6, w + 0.2, 7.5, GREY);
            m.box(-4.6, w - 0.8, 2.3, 5.4, w + 0.6, 2.9, S.grate);
            for (const z of [5, 9.8, 14.4]) m.box(x0 - 0.35, w - 0.75, z, x0 + 0.5, w + 0.2, z + 0.9, S.steelDark);
            for (const x of [-4.6, -2.6]) m.box(x, w - 0.1, 8.2, x + 1.6, w + 0.14, 9.6, S.louvreDark);
            m.box(6.2, 5.5, 3.2, 6.4, 5.72, 12.8, SEAM); m.box(10.4, 5.5, 3.2, 10.6, 5.72, 8.6, SEAM); m.box(7, 5.6, 7.4, 8.4, 5.95, 7.9, TRIM);
            m.beam([-12.6, w - 1, 16.9], [-1, w - 1, 16.9], 0.3, 0.3, TRIM); for (const x of [-12.4, -6.8, -1.2]) m.box(x - 0.2, w - 1.2, 16.2, x + 0.2, w - 0.8, 16.9, TRIM);
            // Horn on the bumper
            m.push().move(14.6, 2.6, 4.4).rotY(RIGHT).lathe(0, 0, [[0.35, -1], [0.45, 0.3], [0.95, 1.4]], TRIM, { n: 8, top: S.dark }).pop();
        });
        G.headlamp(m, 6.6, 2, 15.2, 0.7, { guard: false, mat: BLACK });
        G.headlamp(m, 15.1, 4, 5.8, 1.1, { guard: false, mat: TRIM });
        G.tailLamp(m, x0, 5.2, 6.4, { w: 1.4, h: 2.4 });
        mirror(m, 9.8, 5.4, 8.8, 2.8);
    });
    m.detail(() => { m.box(14.7, -2.8, 4.6, 15.25, 2.8, 7, TRIM, { side: S.louvreDark }); m.box(x0 - 0.2, -0.17, 4, x0 + 0.1, 0.17, 15.4, SEAM); for (const s of [-1, 1]) { pane(m, [[x0 - 0.02, s * 0.9, 10.4], [x0 - 0.02, s * 4.6, 10.4], [x0 - 0.02, s * 4.6, 14], [x0 - 0.02, s * 0.9, 14]]); m.box(x0 - 0.4, s * 0.9 - 0.2, 7.6, x0, s * 0.9 + 0.2, 9.4, S.pipe); } m.box(x0 - 1.8, -5, 2.6, x0, 5, 3.2, S.grate); });
    flashers(m, 3.6, 16.4, 4.6, 'blue', 'glass:3.6');
    m.detail(() => { m.box(-9.6, -2, 16.4, -5, 2, 18, WHITE, { bevel: 0.5, side: S.louvreDark }); for (const y of [-3.6, 3.6]) m.lathe(-7.4, y, [[0.6, 16.3], [0.6, 17], [1.1, 17.1], [1.1, 17.5], [0, 17.8]], TRIM, { n: 8, bottom: null }); m.box(11.2, -0.12, 8.9, 14, 0.12, 9.1, SEAM); m.box(x0 - 0.1, -4.6, 15.2, x0 + 0.4, 4.6, 16.2, M.light('red')); });
    G.marking(m, 'top', -1.6, 0, 16.4, 4.4, { shape: 'cross', color: 'red:4.4' });
    whip(m, -13.4, 4.4, 16.4, 6);
    bumpers(m, x0, 15.2, 5.8, 2.4, TRIM);
    wiper(m, 10.7, -3, 9.4, 1, 2.2); wiper(m, 10.7, 1, 9.4, 1, 2.2);
    G.numberPlate(m, '-x', x0 - 0.9, 0, 3.4, '1-12', { h: 1 });
    points(m, { x0, x1: 14.6, w, deck: 8.6 });
    m.hole(11, 5, 7, 2.8).hole(-8, -w, 11, 3.4);
}
function fireEngine(m) {
    const w = 7, [x0, x1] = [-22, 5], shutter = M.ribbed('steel:5.2', { pitch: 1, depth: 0.24, dir: 1 }), band = M.paint('white:5.8');
    m.part('body');
    axles(m, [{ x: 13, steer: true }, { x: -13.6, twin: true }], { y: w - 1.2, r: 4.2, w: 3.2, disc: 'white:5', nuts: 6, n: 16, lugs: 16 });
    m.both(() => m.box(-21, 2, 4, 18, 3.6, 6, BELLY));
    // Cab for the whole crew, two rows of doors
    m.box(6, -w, 5.4, 19.4, w, 10.6, RED, { bevel: 0.4, bottom: BELLY });
    m.extrude('y', [[6, 10.6], [19.4, 10.6], [18, 17.2], [6, 17.2]], -w + 0.3, w - 0.3, RED, { bevel: 0.5 });
    m.box(5.6, -w, 17, 18.6, w, 18.2, WHITE, { bevel: 0.6 });
    pane(m, [[19.3, -5.8, 11.2], [19.3, 5.8, 11.2], [18.1, 5.8, 16.6], [18.1, -5.8, 16.6]], M.glass('glass:3.4', { px: 5.8, py: 9, frame: 'ink:4' }), 0.14);
    m.both(() => {
        G.arch(m, 13, 4.2, 5, 5.2, 8, WHITE, { from: 0, to: Math.PI, t: 0.6, n: 7 });
        for (const [a, b, c] of [[13.4, 17.8, 16.8], [7.2, 12.2, 12.2]]) pane(m, [[a, w - 0.3, 11.4], [b, w - 0.3, 11.4], [c, w - 0.3, 16.2], [a, w - 0.3, 16.2]], PANE, 0.1);
        m.detail(() => { for (const x of [6.8, 12.8]) m.box(x - 0.17, w - 0.4, 6.2, x + 0.17, w + 0.07, 16.6, SEAM); for (const x of [7.6, 13.6]) m.box(x, w, 9.6, x + 1.6, w + 0.4, 10.2, TRIM); m.box(6, w - 0.05, 7.4, 19.2, w + 0.12, 8.6, band); m.box(7, 5.6, 3.6, 10, 7.8, 4.2, S.grate); });
        G.headlamp(m, 19.6, 5, 7.6, 1.2, { guard: false, mat: TRIM });
        mirror(m, 18, 6.6, 11.6, 4);
    });
    m.box(19.2, -3, 6.2, 19.8, 3, 10, TRIM, { side: S.louvreDark });
    m.box(18.6, -7.4, 3.8, 21, 7.4, 6, WHITE, { bevel: 0.4 });
    // Body with roller shutters, pump panel and hoses
    m.box(x0, -w, 5, x1, w, 16, RED, { bevel: 0.4, bottom: BELLY });
    wells(m, [-13.6], 4.2, w, WHITE);
    m.both((s) => {
        for (const [a, b, z] of [[-21, -17.6, 6.2], [-8.6, -3.4, 6.2], [-17, -9.2, 10.4]]) { m.box(a - 0.3, w - 0.1, z - 0.3, b + 0.3, w + 0.2, 15.1, TRIM); m.box(a, w + 0.1, z, b, w + 0.32, 14.8, shutter); m.detail(() => m.box((a + b) / 2 - 1, w + 0.3, z + 0.2, (a + b) / 2 + 1, w + 0.6, z + 0.6, BLACK)); }
        m.box(-2.6, w - 0.1, 6, 4.2, w + 0.3, 15, s > 0 ? TRIM : GREY);
        m.detail(() => {
            for (const [x, z] of [[-1.4, 13.4], [0.8, 13.4], [3, 13.4], [-1.4, 11.4], [3, 11.4]]) m.push().move(x, w + 0.3, z).rotX(-RIGHT).cyl(0, 0, 0, 0.35, 0.75, 0.7, S.white, { n: 7 }).pop();
            for (const x of [-1, 2.4]) m.push().move(x, w + 0.2, 8.4).rotX(-RIGHT).lathe(0, 0, [[1, 0], [1, 1.1], [0.7, 1.2]], S.brass, { n: 8, bottom: null, top: S.dark }).pop();
            G.hose(m, [[2.4, w + 1.2, 8.4], [3.4, w + 1.6, 6.4], [4.6, w + 0.9, 5.4]], 0.55, S.canvas);
            m.box(x0, w - 0.05, 9.2, x1, w + 0.1, 10, band);
        });
        G.tailLamp(m, x0, 5.8, 7.2, { w: 1.7, h: 2.2 });
        G.mudFlap(m, -18.8, w - 1.4, 5, 3.4, 3.2);
        // Suction pipes on the roof edge
        loose(m, () => turned(m, 6, 17, [[-20, 0.8], [2, 0.8]], BLACK, { n: 7 }));
    });
    m.box(x0 - 0.3, -4.4, 6, x0 + 0.1, 4.4, 14.6, TRIM); m.box(x0 - 0.45, -4, 6.4, x0 - 0.2, 4, 14.2, shutter);
    m.box(x0 - 1.6, -6.6, 4, x0, 6.6, 5, S.hazard);
    m.detail(() => { m.push().move(x0 + 3, -2.6, 17.4).rotX(RIGHT).lathe(0, 0, [[0.8, -1.6], [2, -1.6], [2, -1.3], [1.3, -1.2], [1.3, 1.2], [2, 1.3], [2, 1.6], [0.8, 1.6]], RED, { n: 10, bands: [RED, RED, RED, S.canvas, RED, RED, RED] }).pop(); });
    // Turntable ladder, resting on the cab
    moving(m, 'crane', [-14, 0, 16], () => {
        m.cyl(-14, 0, 15.9, 17.4, 4.2, 4, DARK, { n: 12 });
        m.box(-17.2, -3.4, 17.4, -11.6, 3.4, 19.4, WHITE, { bevel: 0.4 });
        m.detail(() => { m.box(-17.6, -4.6, 17.4, -14.6, -3.4, 20.6, GREY, { bevel: 0.3 }); m.both(() => G.piston(m, [-15, 2.6, 18.2], [-6, 2.2, 20.6], 0.7)); });
        moving(m, 'jib', [-15.6, 0, 20.4], () => {
            for (const [y, z, a, b] of [[2.6, 20.2, -16, 18], [1.8, 21.3, -12, 20.6]]) {
                m.both(() => { m.beam([a, y, z], [b, y, z + 0.8], 0.6, 0.9, S.white); m.detail(() => m.beam([a, y, z + 1.9], [b, y, z + 2.5], 0.45, 0.45, S.white)); });
                m.detail(() => { for (const x of row(12, a + 1, b - 1)) m.rod([x, -y, z + (0.8 * (x - a)) / (b - a)], [x, y, z + (0.8 * (x - a)) / (b - a)], 0.3, TRIM, { n: 4, ...RING }); m.both(() => { for (const x of row(8, a + 1, b - 1)) m.beam([x, y, z + 0.2], [x + 1.6, y, z + 2.1], 0.35, 0.35, S.white); }); });
            }
            // Basket with its nozzle
            m.detail(() => { m.box(20.4, -2.6, 20.6, 23.4, 2.6, 21, S.grate); for (const x of [20.4, 23.2]) for (const y of [-2.6, 2.4]) m.box(x, y, 20.8, x + 0.3, y + 0.3, 24.2, TRIM); m.box(20.4, -2.7, 23.8, 23.6, -2.4, 24.3, S.hazard); m.box(20.4, 2.4, 23.8, 23.6, 2.7, 24.3, S.hazard); m.box(23.2, -2.6, 23.8, 23.6, 2.6, 24.3, S.hazard); m.rod([23.4, 0, 22.6], [25.6, 0, 23], 0.5, S.brass, { n: 6, top: S.dark }); });
            m.point('muzzle', 25.6, 0, 23);
        });
    });
    flashers(m, 9.4, 18.2, 5.4, 'blue', 'glass:3.6');
    m.detail(() => { m.push().move(18.6, 5, 18.9).rotY(RIGHT).lathe(0, 0, [[0.4, -1.6], [0.5, 0], [1.1, 1]], TRIM, { n: 8, top: S.dark }).pop(); m.push().move(18.6, -5, 18.9).rotY(RIGHT).lathe(0, 0, [[0.4, -1.6], [0.5, 0], [1.1, 1]], TRIM, { n: 8, top: S.dark }).pop(); });
    label(m, '+x', 21.02, 0, 4.95, 'E-9', 1.4, 'red:3.4');
    G.numberPlate(m, '-x', x0 - 1.6, 0, 4.6, 'E-9', { h: 0.9 });
    wiper(m, 19.5, -4, 11.3, 0.8, 3.4); wiper(m, 19.5, 1, 11.3, 0.8, 3.4);
    m.point('exhaust', 5.6, 7.4, 4).point('smoke', 12, 0, 18.4).point('fire', 12, 0, 12).point('hatch', 10, -9, 5).point('tow', x0 - 2, 0, 4.6);
    m.hole(14, w, 12, 3.4).hole(-12, -w, 13, 3.6);
}

// ---------------------------------------------------------------- farm tractor: high rear wheels, narrow bonnet, plough behind
function tractor(m) {
    const paint = coat('red:4'), cream = 'cream:5';
    m.part('body');
    G.wheels(m, [{ x: 9.4, steer: true }], { y: 5.6, r: 3.6, w: 2.4, spring: false, disc: cream, n: 14, lugs: 14 });
    // Rear wheels by hand: they are twice as high, with real cleats
    m.both((s) => {
        const side = s > 0 ? 'R' : 'L';
        m.now = 0;
        m.part(`wheel${side}Rear`, { parent: 'body', pivot: [-7, 6.8, 6.6] });
        m.push().move(-7, 6.8, 6.6).rotX(-RIGHT); G.tyre(m, 6.6, 4.4, { n: 18, lugs: 18, rim: 0.56, disc: cream, nuts: 8 }); m.pop();
        m.anim(`wheelsRear${side}`, { kind: 'wheel', parts: [`wheel${side}Rear`], radius: 6.6 });
        m.now = 0;
        m.point('dust', -13, 6.8, 0.5);
        G.arch(m, -7, 6.6, 7.2, 3.4, 9, paint, { from: 0.5, to: 2.5, t: 0.6, n: 6 });
        m.box(-9.6, 3, 9, -3.4, 3.6, 13.4, paint);
        G.headlamp(m, 13.4, 1.6, 8.6, 0.9, { guard: false, mat: TRIM });
        G.tailLamp(m, -13.1, 7.4, 10.4, { w: 1.4, h: 1 });
        m.detail(() => { m.box(-3, 2.6, 4.6, 1, 5.6, 5.2, S.grate); m.beam([-2, 4.6, 5], [-1, 3, 7.6], 0.5, 0.5, S.steelDark); });
    });
    // Motor: open at the sides, with bonnet, grille, air filter and exhaust
    m.box(-9, -2.6, 4.6, 3, 2.6, 8.6, DARK, { bevel: 0.4 });
    m.box(2, -1.9, 4.4, 12, 1.9, 8, S.gun);
    m.detail(() => { for (const y of [-2, 2]) { m.box(3.4, y - 0.5, 6, 10.6, y + 0.5, 7.6, GREY, { bevel: 0.2 }); for (const x of [4.6, 6.6, 8.6]) m.rod([x, y * 0.9, 7.4], [x, y * 1.25, 7.4], 0.4, S.brass, { n: 5 }); } m.push().move(11.4, 0, 6.6).rotY(RIGHT).cyl(0, 0, 0, 0.6, 1.7, 1.7, BLACK, { n: 9 }).pop(); });
    m.detail(() => {
        // Front axle on its pin with track rod and drag link, axle tubes behind
        m.beam([9.4, -5, 3.6], [9.4, 5, 3.6], 1, 1.1, GREY);
        m.rod([7.8, -4.6, 3.4], [7.8, 4.6, 3.4], 0.32, S.steelDark, { n: 5 }); m.rod([7.8, -2.6, 3.6], [1.6, -2.6, 6], 0.32, S.steelDark, { n: 5 });
        m.box(8.4, -0.9, 3.4, 10.4, 0.9, 5, GREY, { bevel: 0.2 });
        for (const s of [-1, 1]) { m.push().move(-7, s * 2.4, 6.6).rotX(-s * RIGHT).lathe(0, 0, [[2, 0], [1.3, 1.4], [1.2, 3]], GREY, { n: 8, ...RING }).pop(); m.beam([9.4, s * 4.6, 3.6], [7.8, s * 4.6, 3.4], 0.6, 0.7, S.steelDark); }
        for (const x of [4.2, 5.8, 7.4, 9]) m.box(x, -2.15, 5, x + 0.5, 2.15, 6, GREY);
        m.box(1.6, 2.1, 4.8, 3.6, 3.8, 6.6, BLACK, { bevel: 0.2 }); for (const x of [2.1, 3]) m.cyl(x, 3, 6.6, 7, 0.3, 0.3, S.brass, { n: 5 });
        m.cyl(5.4, -2.7, 5, 6.8, 0.75, 0.75, M.paint('gold:4.6'), { n: 7 });
        m.pipe([[3.4, -2.5, 6.2], [4.4, -3, 7], [8, -2.9, 7], [11, -2, 6.8]], 0.26, S.brass, { n: 4, open: true });
        // Tool box and flask on the mud guard, rails to climb in, mirrors
        m.box(-8.6, -8.2, 13.7, -5.4, -6, 15, M.paint('teal:4'), { bevel: 0.3 }); m.cyl(-7.8, 7, 13.7, 15.6, 0.6, 0.5, S.steelLight, { n: 7 });
    });
    m.both(() => { m.detail(() => m.pipe([[-3.4, 8.4, 12.2], [-2.4, 8.4, 14], [-4.8, 8.4, 15.2]], 0.24, BLACK, { n: 4 })); mirror(m, 1, 3, 15, 2.2); G.handle(m, [1.6, 3.2, 12.4], [1.3, 3.1, 14.8], [0.7, 0.3, 0]); });
    m.extrude('y', [[1.4, 7.8], [12.6, 7.4], [13.2, 8.4], [13, 10], [11.8, 10.8], [1.4, 11.8]], -2.5, 2.5, paint, { bevel: 0.7 });
    m.box(12.6, -2, 4.6, 13.4, 2, 10, paint, { side: M.louvre('ink:5', { pitch: 1.2, frame: 0.6 }), bevel: 0.2 });
    m.both(() => m.detail(() => m.box(3, 2.45, 9.2, 11.4, 2.62, 10, M.paint('white:5.6'))));
    G.exhaust(m, [[6, -1.2, 11], [6, -1.2, 17], [5.2, -1.2, 18.6]], 0.6);
    m.detail(() => { m.cyl(8.8, 1, 10.8, 13, 0.6, 0.6, BLACK, { n: 7 }); m.cyl(8.8, 1, 13, 14.2, 1.1, 1.1, BLACK, { n: 8 }); });
    for (const x of [14.4]) m.detail(() => { for (const y of row(5, -2, 2)) m.box(x - 1, y - 0.4, 3.6, x + 0.6, y + 0.4, 6, BLACK, { bevel: 0.25 }); });
    // Seat, wheel, cab of posts with a roof
    m.box(-6.4, -1.8, 8.6, -3, 1.8, 10, BLACK, { bevel: 0.4 });
    m.push().move(-6.2, 0, 9.6).rotY(-0.2).box(-0.5, -1.8, 0, 0.4, 1.8, 3.4, BLACK, { bevel: 0.3 }).pop();
    m.detail(() => { m.push().move(0.2, 0, 12.6).rotY(-0.7).torus(0, 0, 0, 1.4, 0.24, BLACK, { n: 10, k: 4 }).rod([0, 0, 0], [0, 0, -2.4], 0.3, BLACK, { n: 4 }).pop(); });
    m.both(() => { for (const [x, X] of [[-8.6, -8], [1.2, 0.2]]) m.beam([x, 3.2, 11.4], [X, 3, 19.4], 0.6, 0.6, BLACK); });
    m.box(-9, -3.8, 19.2, 1.4, 3.8, 20.4, paint, { bevel: 0.5, top: WHITE });
    m.poly([[1.2, -2.8, 12], [1.2, 2.8, 12], [0.4, 2.8, 19], [0.4, -2.8, 19]], null, PANE);
    m.detail(() => { for (const y of [-2.6, 2.6]) m.box(1.2, y - 0.6, 19.4, 1.9, y + 0.6, 20.3, S.head); });
    G.beacon(m, -7.4, 2.4, 20.4, 0.8);
    m.detail(() => { for (const y of [-2.6, 2.6]) m.box(-9.5, y - 0.6, 19.4, -8.8, y + 0.6, 20.3, S.head); m.cyl(-3.8, -1.6, 20.4, 21, 0.9, 0.7, BLACK, { n: 7 }); m.box(5.6, -1.7, 18.4, 6.6, -0.7, 18.7, BLACK); });
    // Hitch with a two furrow plough, raised
    moving(m, 'plough', [-11, 0, 5], () => {
        m.both(() => m.beam([-9, 1.8, 5], [-15, 2.2, 6], 0.7, 0.9, S.steelDark));
        m.beam([-8.6, 0, 9], [-15, 0, 9.4], 0.7, 0.7, S.steelDark);
        m.box(-15.8, -4.4, 5, -14.6, 4.4, 6.4, M.paint('teal:4'));
        m.beam([-15.2, 0, 6], [-15.2, 0, 9.8], 0.9, 0.9, M.paint('teal:4'));
        for (const y of [-3, 1.6]) { m.beam([-15.4, y, 5.8], [-18.4, y + 0.8, 6], 0.9, 1, M.paint('teal:4')); m.loft([[[-17.6, y - 0.6, 1.8], [-16.2, y + 0.6, 1.6], [-16.8, y + 1, 5.4], [-18, y - 0.2, 5.6]], [[-19.2, y + 1.8, 2], [-18.8, y + 2.2, 2.2], [-20.2, y + 3, 5.6], [-20.6, y + 2.6, 5.4]]], S.steelLight, { crease: 1 }); }
    });
    G.numberPlate(m, '-x', -9, 0, 7.8, 'A-4', { h: 1 });
    m.point('smoke', 6, 0, 12).point('fire', 7, 0, 11).point('hatch', -3, -9, 5).point('tow', -10, 0, 4.4);
    m.hole(8, 2.4, 9, 2.6);
}

// ---------------------------------------------------------------- excavator
function excavator(m) {
    const paint = M.steel('gold:4.4', { px: 9, py: 9, seam: 0.6 }), plain = M.paint('gold:4.6');
    m.part('body');
    m.box(-9, -5, 3.4, 9, 5, 6.6, DARK, { bevel: 0.8 });
    tracks(m, { x0: -14, x1: 13.6, y: 8, w: 5.4, h: 7.4, wheels: 6, r: 1.5, returns: 2, covered: false, disc: 'gold:4' });
    m.both(() => { m.box(-13.2, 4.5, 1, 12.8, 5.25, 6.6, DARK, { bevel: 0.3 }); m.extrude('y', [[-9, 3.4], [9, 3.4], [7.6, 5], [-7.6, 5]], 5.2, 9.6, plain); G.studs(m, [-6, 9.6, 4.2], [6, 9.6, 4.2], 5, [0, 1, 0]); });
    m.lathe(0, 0, [[5, 6.4], [5, 7.6], [4.4, 7.8]], S.gun, { n: 14, bottom: null });
    m.point('tow', -10, 0, 5);
    turret(m, [0, 0, 7.8], () => {
        m.box(-11, -6.6, 0, 6.4, 6.6, 1.8, DARK, { bevel: 0.3 });
        // Motor and counterweight behind, cab on the left, boom in the middle
        m.box(-10, -6.4, 1.8, -2.4, 6.4, 8, paint, { bevel: 0.6 });
        m.prism([[-9.6, -6.6], [-12.4, -5], [-13, 0], [-12.4, 5], [-9.6, 6.6]], 0.2, 7.4, DARK, { bevel: 0.6 });
        m.box(-13.2, -3.6, 3.4, -12.6, 3.6, 5.6, S.hazard);
        G.engineGrille(m, -8.8, -5, -3.6, 2, 8, { across: 'y' });
        m.both(() => m.detail(() => { m.box(-9, 6.3, 3, -4, 6.7, 6.8, S.louvreDark); m.box(-3.4, 6.4, 2, 5.6, 6.9, 2.4, S.grate); }));
        G.exhaust(m, [[-4, 4.4, 8], [-4, 4.4, 12], [-5, 4.4, 13.4]], 0.7);
        m.extrude('y', [[-1.6, 1.8], [5.8, 1.8], [6.4, 5.4], [4, 12], [-1.6, 12]], -6.4, -1.8, plain, { bevel: 0.3 });
        pane(m, [[6.4, -5.8, 5.6], [6.4, -2.4, 5.6], [4.2, -2.4, 11.4], [4.2, -5.8, 11.4]], PANE, 0.16); pane(m, [[5.9, -5.8, 2.6], [5.9, -2.4, 2.6], [6.4, -2.4, 5.2], [6.4, -5.8, 5.2]], PANE, 0.16);
        pane(m, [[-0.8, -6.4, 5.4], [5.6, -6.4, 5.4], [3.6, -6.4, 11.2], [-0.8, -6.4, 11.2]], PANE, 0.1); pane(m, [[-0.8, -1.8, 5.4], [5.6, -1.8, 5.4], [3.6, -1.8, 11.2], [-0.8, -1.8, 11.2]], PANE, -0.1);
        m.box(-2, -6.8, 11.9, 4.6, -1.4, 12.8, WHITE, { bevel: 0.4 });
        m.detail(() => { m.box(2.2, -6.55, 2.4, 2.5, -6.3, 11.4, SEAM); m.box(4.2, -5.6, 12.6, 5.2, -4.4, 13.6, BLACK, { side: S.head }); m.box(4.2, -3.6, 12.6, 5.2, -2.4, 13.6, BLACK, { side: S.head }); G.handle(m, [0, -6.5, 3], [0, -6.5, 8], [0, -0.8, 0]); });
        G.beacon(m, -0.6, -4, 12.8, 0.9);
        K.rail(m, [[-9.4, 5.8], [-3, 5.8]], 8, 3, S.pipeDark, { gap: 6 });
        m.point('lamp', 5.4, -5, 13.1).point('lamp', 5.4, -3, 13.1).point('hatch', 2, -8, 2).point('smoke', -6, 0, 9).point('fire', -6, 0, 8.4);
        // Boom, stick and bucket: three joints with their pistons
        const [a, b, c, d] = [[3, 0.8, 4], [14, 0.8, 16.6], [22.4, 0.8, 8.4], [21, 0.8, 1.4]];
        m.box(1, -1.2, 1.8, 4.6, 2.8, 5.4, plain, { bevel: 0.4 });
        moving(m, 'boom', a, () => {
            m.extrude('y', [[2, 3.4], [4.2, 3.2], [9.4, 12], [15, 15.6], [14.4, 17.8], [7.6, 14.4]], -0.6, 2.2, paint, { bevel: 0.3 });
            for (const y of [-1.4, 3]) G.piston(m, [6, y, 2.6], [8.6, y, 12], 0.75);
            G.hose(m, [[1.4, 2.6, 5.4], [5.6, 2.6, 13.6], [11, 2.6, 17.4], [15, 2.4, 17.4]], 0.4);
            label(m, '+y', 6.6, 2.22, 10.4, 'X3', 2, 'ink:3');
            moving(m, 'stick', b, () => {
                m.extrude('y', [[11.6, 18.4], [13.4, 15.2], [22.6, 7.6], [23.4, 9], [15.4, 18]], -0.2, 1.8, plain, { bevel: 0.25 });
                G.piston(m, [8.4, 0.8, 15.6], [12, 0.8, 18], 0.7);
                G.piston(m, [16, 0.8, 17.6], [23, 0.8, 10.4], 0.6);
                m.detail(() => { m.push().move(...b).rotX(RIGHT).cyl(0, 0, -1.9, 1.9, 1.1, 1.1, S.steelDark, { n: 8 }).pop(); });
                moving(m, 'bucket', c, () => {
                    m.extrude('y', [[23.4, 9], [22, 8], [17.6, 5.8], [16.8, 2.6], [18.4, 0.6], [21.4, 0.4], [20.6, 1.6], [18.8, 2], [18.4, 3.2], [19.4, 4.8], [22.6, 5.6]], -2.6, 4.2, S.steel, { sides: [DARK, DARK, DARK, DARK, DARK, S.steelLight, DARK, DARK, DARK, DARK, DARK] });
                    m.detail(() => { for (const y of row(4, -2, 3.6)) m.extrude('y', [[21, 0.3], [23, 1], [21, 1.4]], y - 0.45, y + 0.45, S.steelLight); m.push().move(...c).rotX(RIGHT).cyl(0, 0, -1.8, 1.8, 0.9, 0.9, S.steelDark, { n: 8 }).pop(); });
                });
            });
            m.point('dig', ...d);
        });
    });
    m.hole(-6, 5, 13, 3);
}

export const TRUCKS = {
    BUS: vehicle(schoolBus),
    DDBX: vehicle(doubleDecker),
    WINI: vehicle(camper),
    TRUCKA: vehicle(drumTruck),
    TRUCKB: vehicle(coveredTruck),
    PROPA: vehicle(loudspeakerTruck),
    AMBU: vehicle(ambulance),
    FTRK: vehicle(fireEngine),
    TRACTOR: vehicle(tractor),
    CONA: vehicle(excavator),
};
