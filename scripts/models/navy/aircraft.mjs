// Aircraft that wait on the decks of ships, in the scale of life. Each is a part of its own (`spawn0` …) that the game hides while it is out.
// The numbers behind the comments are triangles core / detail / fine.
import { lod, onto, oval, small, smooth, tiny } from '../lib/gear.mjs';
import { TAU } from '../lib/math.mjs';
import { D, bar, lying } from './deck.mjs';
import { RIGHT, RING } from './hull.mjs';
import { G, M, N, S, coat, shaded } from './paint.mjs';

const { PI, abs, cos, sin } = Math;
// Ring of a fuselage across X: middle height z, half width a, half height b, exponent e of its outline.
const section = ([x, z, a, b, e = 2.4], n) => oval(0, 0, a, b, e, n, 0).map(([u, v]) => [x, u, z + v]);
// Wheel standing on the deck at (x, y), its axle along Y. 0 / 50 / 130
const wheel = (m, x, y, r, w) => small(m, () => lying(m, x, y, r, () => m.round(r, (n) => m.lathe(0, 0, [[r * 0.5, -w / 2 - 0.05], [r * 0.86, -w / 2], [r, -w * 0.28], [r, w * 0.28], [r * 0.86, w / 2], [r * 0.5, w / 2 + 0.05]], S.tyreWall, { n: Math.min(n, 12), top: N.bare, bottom: N.bare })), 'y'));

/**
 * Tilt rotor that hunts submarines, folded for the hangar: the wing lies along the fuselage, the blades along the wing. Nose to +X, (x, y, z) = deck below its middle, k = its size
 * (1 = 14 m long). 190 / 1000 / 2400
 */
export function osprey(m, name, x, y, z, { k = 0.93, number = '204' } = {}) {
    const home = m.now, at = (X, Y, Z) => [(X - x) / k, (Y - y) / k, (Z - z) / k];
    const skin = coat((X, Y, Z) => { const [a, , c] = at(X, Y, Z); return a < -25 && a > -35 ? 'team:4.4' : (a < -24 && a > -36.2) || (c > 12.2 && c < 13.2) ? 'white:6.6' : c > 13 ? 'white:5.6' : 'steel:5'; }, [...shaded({ x: x + 6 * k, at: z + 17 * k, size: 5.4 * k, text: number, color: 'ink:5' }, 'white:6.6'), ...[['disc', 11, 'white:6.6'], ['disc', 9.8, 'team:4.4'], ['star', 9, 'white:6.6']].map(([what, size, color]) => ({ on: 'z', x: x + 2 * k, at: y, size: size * k, [what]: true, color, from: z + 25 * k }))]);
    const canopy = coat((X, Y, Z) => { const [a, b, c] = at(X, Y, Z); return abs(b) < 0.3 || abs(a - 44.6) < 0.3 || c < 11.4 || (abs(abs(b) - 5) < 0.25 && a > 44) ? 'ink:5' : a - b * 0.6 > 41 && a - b * 0.6 < 43 ? 'glass:4.6' : 'glass:2.6'; }, [], { edge: 0, surface: 'glass', kind: 'none' });
    m.part(name, { parent: m.parts[home].name, pivot: [x, y, z] });
    m.push().move(x, y, z).scale(k);
    fuselage(m, skin, canopy);
    foldedWing(m, skin);
    tail(m);
    undercarriage(m);
    m.pop();
    m.now = home;
    return m;
}
function fuselage(m, skin, canopy) {
    const rings = [[53, 9.6, 1.2, 1.1, 2], [51.2, 9.8, 3.6, 3, 2.2], [45, 10.8, 6.8, 6.4, 2.6], [37, 12.2, 8.4, 8.8, 3], [28, 12.6, 9, 9.6, 3.6], [-14, 12.6, 9, 9.6, 3.6], [-28, 14.2, 8.6, 8, 3], [-42, 17.2, 6.4, 5, 2.6], [-54, 19.6, 3.2, 2.2, 2.4]];
    const glass = (n) => (r, c) => (r > 0 && r < 3 && c >= n * 0.06 && c < n * 0.44 ? canopy : skin);
    const body = (n, list) => () => m.loft(list.map((p) => section(p, n)), skin, { crease: 50, mats: n > 8 ? glass(n) : undefined });
    lod(m, body(6, rings.filter((_, i) => [0, 2, 4, 5, 8].includes(i))), body(12, rings), body(20, rings));
    // Sponsons with the main wheels, door with a round window and a hoist above it
    const pod = [[17, 5.8, 0.8, 1, 2.4], [12, 5.6, 2.2, 2.4, 2.8], [-12, 5.6, 2.4, 2.6, 2.8], [-21, 6.6, 0.8, 1, 2.4]];
    m.both(() => { m.push().move(0, 10.2, 0); lod(m, null, () => m.loft(pod.map((p) => section(p, 7)), N.plate('steel:4.6')), () => m.loft(pod.map((p) => section(p, 12)), N.plate('steel:4.6'), { crease: 50 })); m.pop(); });
    onto(m, '+y', 25, 8.9, 12.6, () => small(m, () => { m.box(-3.4, -6, 0, 3.4, 6, 0.28, N.plate('white:5.2'), { bevel: 0.14 }); D.port(m, 'here', 0, 2.8, 0.28, { r: 1.2, flat: true }); tiny(m, () => m.box(-2.8, -1.2, 0.2, -1.4, -0.8, 0.5, N.bare)); }));
    small(m, () => { bar(m, [[28, 8.4, 21], [26, 12.4, 22]], 0.5, N.bare); m.box(24.6, 11.6, 20.8, 27, 13, 23, N.yellow, { bevel: 0.3 }); });
    m.both(() => { for (const u of [-6, 2, 10]) D.port(m, '+y', u, 8.98, 15.6, { r: 0.9, flat: true }); });
    // Probe for fuel, sensor ball below the nose, aerials
    bar(m, [[44, -4.6, 13.8], [60, -5, 12.6]], 0.42, N.bare);
    small(m, () => { m.round(1.5, (n) => m.ball(46, 0, 5.2, 1.7, N.dark, { n, rows: 4 })); m.extrude('y', [[-18, 21.4], [-20, 25], [-22, 25], [-22, 21]], -0.15, 0.15, N.dark); });
}
function foldedWing(m, skin) {
    const z = 24.6, grey = N.plate('white:5.4'), line = (x, c = 1) => [[-6.8, 0], [-5, 1.5], [0, 2.1], [6.6, 1], [6.8, 0.4], [1, -1], [-5, -0.9]].map(([u, v]) => [x, u * c, z + v]);
    m.round(5, (n) => m.cyl(2, 0, 21, z - 0.4, 6, 5.4, N.plate('steel:4.6'), { n: n + 2, bottom: null }));
    m.loft([line(-37), line(2, 1.06), line(41)], skin, { crease: 50 });
    const pod = [[-16, 24.4, 2.2, 2.4, 2.8], [-12, 24.6, 3.8, 4, 3], [2, 25, 4.2, 4.6, 3], [13, 25.2, 3.8, 4, 2.6], [18, 25.4, 2.4, 2.4, 2.2]];
    for (const [x, way] of [[43, 1], [-39, -1]]) {
        // Engine pod across the ship, spinner, three blades laid along the wing
        m.push().move(x, 0, 0).rotZ(RIGHT);
        const rings = (n) => () => m.loft(pod.map((p) => section(p, n)), grey, { crease: 50, start: N.hollow });
        lod(m, rings(6), rings(9), rings(16));
        small(m, () => { m.box(8, -2.6, 28.4, 12.6, 2.6, 30.8, grey, { bevel: 0.6, front: grey, side: N.hollow }); m.box(-17.4, -1.8, 22.8, -15.9, 1.8, 26, N.soot); });
        lying(m, 18, 0, 25.4, () => small(m, () => m.round(2, (n) => m.lathe(0, 0, [[2.6, -0.2], [2.4, 1.4], [1.4, 3.2], [0, 3.8]], N.dark, { n, open: true, smooth: true }))));
        for (const [q, lift, long] of [[-0.12, 1.6, 40], [0.02, 0, 41], [0.15, -1.6, 39]]) blade(m, 19.8, 25.4 + lift, way, q, long);
        m.pop();
    }
    tiny(m, () => m.box(-1.4, 5.8, z + 0.8, 6, 6.9, z + 1, N.red));
}
// Blade that lies across the frame of its pod from the hub at x; way = to which side.
function blade(m, x, z, way, turn, long) {
    m.push().move(x, 0, z).rotZ(way * RIGHT + turn * way);
    small(m, () => { m.box(0.6, -0.5, -0.4, 3.4, 0.5, 0.4, N.bare); m.loft([[3, 1.2], [long * 0.4, 1.9], [long, 1.3]].map(([l, w]) => [[l, -w, 0], [l, -w * 0.3, 0.32], [l, w, 0.06], [l, -w * 0.3, -0.14]]), N.plate('gun:4.4'), { crease: 50 }); m.box(long - 3, -1.36, -0.16, long + 0.06, 1.36, 0.34, N.yellow); });
    m.pop();
}
function tail(m) {
    m.loft([-22, 0, 22].map((y) => [[-45, 0], [-48, 0.8], [-56, 0.1], [-48, -0.7]].map(([a, c]) => [a, y, 21 + c])), N.plate('white:5.4'), { crease: 40 });
    m.both(() => {
        m.extrude('y', [[-45, 17], [-49.4, 34], [-57, 34], [-59, 17], [-56, 13.4], [-47.4, 13.4]], 21.4, 22.6, N.team, { bevel: 0.3 });
        small(m, () => G.marking(m, '+y', -51.6, 22.6, 25, 5.6, { shape: 'star', color: 'white:6.6', lift: 0.1 }));
        tiny(m, () => m.box(-55.4, 21.3, 18, -55.1, 22.7, 33, N.dark));
    });
}
function undercarriage(m) {
    const leg = N.plate('white:4.6');
    for (const s of [-1, 1]) wheel(m, 39, s * 1.3, 2, 1.3);
    bar(m, [[39, 0, 2], [38.6, 0, 5.4]], 0.5, leg);
    m.both(() => {
        for (const q of [-1, 1]) wheel(m, -7, 10.4 + q * 1.2, 2.5, 1.6);
        bar(m, [[-7, 10.4, 2.5], [-7, 10.4, 5]], 0.7, leg);
        // Chocks and lashings
        tiny(m, () => { for (const q of [-1, 1]) m.extrude('y', [[-7 + q * 2, 0], [-7 + q * 4.4, 0], [-7 + q * 4.2, 0.4], [-7 + q * 2.4, 1.8]], 8.4, 12.8, N.yellow); });
        bar(m, [[-10, 12.6, 5.4], [-24, 22, 0.1]], 0.1, N.wire);
        bar(m, [[8, 12.4, 5.4], [20, 23, 0.1]], 0.1, N.wire);
    });
}
