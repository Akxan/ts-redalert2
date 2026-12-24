// Everything that swims: warships of both sides, submarines, hovercraft and the boats of a harbour (see lib/ship.mjs).
// z = 0 is the surface of the water, real hulls reach below it. `spawn0`, `spawn1` … = the aircraft and rockets a ship carries,
// hidden while they are out. `ramp` = bow door of the hovercraft, `radar` turns.
import { A } from '../lib/plane.mjs';
import { R } from '../lib/rockets.mjs';
import { B, G, M, S, circle, row, small } from '../lib/ship.mjs';
import { destroyer as DEST } from '../navy/destroyer.mjs';
import { vessel } from '../navy/harm.mjs';

const { abs, cos, hypot, sin } = Math, TAU = Math.PI * 2, RIGHT = Math.PI / 2, RING = { open: true, bottom: null };
const TEAM = M.house({ px: 9, py: 7, seam: 0.76 }), H = S.house;
const WHITE = M.steel('white:4.6', { px: 8, py: 5, seam: 0.78, rivets: false }), GREY = M.steel('steel:4.2', { px: 8, py: 5, seam: 0.74, rivets: false }), DARK = M.steel('steel:3', { px: 7, py: 5, seam: 0.72, rivets: false });
// Landing circle with an H on the plates of a deck, a broken line around it.
const pad = (size) => M.make((o, s, t, w, h, X, Y, Z, seed) => {
    S.deckDark.shade(o, s, t, w, h, X, Y, Z, seed);
    const a = abs(s - w / 2), b = abs(t - h / 2), r = hypot(a, b), k = size * 0.36;
    if ((r > size - 0.9 && r < size) || (b < k && a > k * 0.6 && a < k * 0.6 + 1) || (a < k * 0.6 && b < 0.5)) M.set(o, 'white:6');
    else if (a > w / 2 - 1.1 || b > h / 2 - 1.1) M.set(o, 'gold:4.4');
}, { edge: 0.5 });

// Flying boat hunter of a destroyer on its deck, rotors turned up and folded along the wing. 900
function parkedOsprey(m, x, y, z, yaw, name) {
    const home = m.now;
    m.part(name, { parent: m.parts[home].name, pivot: [x, y, z] });
    m.push().move(x, y, z).rotZ(yaw).scale(0.72);
    A.body(m, [[-14, 0.7, 4.6, 6], [-9, 1.9, 3.2, 6.6], [-4, 2.6, 1.5, 7.2], [7, 2.6, 1.4, 7.2], [11.4, 2, 1.7, 5.4], [14, 0.8, 2.4, 4]], WHITE, { k: 0.7, n: 8, mats: (r) => (r === 1 ? H : WHITE) });
    m.loft([[[7, -2.2, 7], [11.2, -1.6, 5], [11.2, 1.6, 5], [7, 2.2, 7]], [[6.4, -1.5, 7.8], [9.6, -1.1, 6.6], [9.6, 1.1, 6.6], [6.4, 1.5, 7.8]]], S.bridgeGlass, { crease: 1 });
    m.box(-2, -10.4, 7.2, 2, 10.4, 8.2, H, { bevel: 0.35 });
    m.box(-15.4, -4.8, 5.9, -12.4, 4.8, 6.4, H);
    m.both(() => {
        m.box(-15.8, 4.5, 4.4, -12, 5, 9, H);
        m.cyl(0, 10.8, 4.6, 10.4, 1.8, 1.4, S.steelDark, { n: 8, top: S.gun });
        small(m, () => {
            m.box(-3, 2.4, 1, 3.4, 3.3, 3, S.steelLight, { bevel: 0.4 });
            for (let i = 0; i < 3; i++) m.push().move(0, 10.8, 11 + i * 0.14).rotZ([1.2, 1.57, 4.5][i]).box(0.4, -0.5, 0, 10.4, 0.5, 0.2, S.gun).box(9, -0.52, -0.02, 10.4, 0.52, 0.22, S.yellow).pop();
            m.cyl(0, 10.8, 10.4, 11.8, 0.7, 0.4, S.steelLight, { n: 6 });
            for (const q of [-5, 7.6]) m.push().move(q, 1.7, 0.8).rotX(-RIGHT).lathe(0, 0, [[0.8, -0.3], [0.8, 0.3]], S.rubber, { n: 7, top: S.hub, bottom: S.hub }).pop();
        });
    });
    m.pop();
    m.now = home;
    return m;
}

// ---------------------------------------------------------------- Allied destroyer: gun in front, flying boat of its own behind
function destroyer(m) {
    const paint = B.paint({
        side: 'white:4.2', seams: [9, 3.2], marks: [39.4], ports: [[-14, 14, 5.2, 4, 0.35]], text: [[26.5, 6, 3.8, '58', 'ink:7']],
        fields: [[-40, -31, 1.3, 9, TEAM], [-30, -29, 1.3, 9, 'white:6'], [33, 44, 6.6, 14, TEAM]],
    });
    const h = B.hull(m, [[-40, 7.2, 6.4, 7], [-31, 8.8, 8.2, 7], [-12, 9.4, 9, 7.2], [10, 9.3, 8.6, 7.6], [24, 7.4, 5.8, 8.6], [35, 4, 2.4, 10], [44, 0.3, 0.1, 11.4]], { mat: paint, wall: (x) => (x > 20 ? 1.2 : 0.5), deep: 4.4 });
    for (const x of [-34, 13]) for (const s of [1, -1]) B.bitts(m, x, s * (h.wide(x) - 1.8), h.deck(x));
    B.railing(m, h, -39, 24, { n: 9 });
    // Bow: windlass, chains, anchors, breakwater, hatch
    B.windlass(m, 34.6, h.deck(34.6), 38.6, 1.5, h.deck(38.6), { w: 1.1 });
    B.sides(h, 37.4, 7.4, () => B.anchor(m, 0.8));
    m.both(() => m.loft([[[31, 0, 9.6], [31.5, 0, 9.6], [28.2, 5.4, 9], [27.7, 5.4, 9]], [[30.8, 0, 11.4], [31.2, 0, 11.4], [27.9, 5.4, 10.6], [27.5, 5.4, 10.6]]], WHITE, { crease: 1 }));
    B.hatch(m, 41.2, 0, h.deck(41.2) - 0.1, 1.4, 1.4);
    B.ensign(m, 43.2, 0, 11.6, { h: 4, w: 3, high: 1.8, lean: -0.12, mat: S.white });
    // Landing deck with nets around it
    m.box(-38.4, -7.4, 6.8, -18.4, 7.4, 8, WHITE, { top: pad(6.4), bevel: 0.2 });
    B.rail(m, [[-18.4, 7.4, 8], [-38.4, 7.4, 8], [-38.4, -7.4, 8], [-18.4, -7.4, 8]], 0.9, S.net);
    m.both(() => { for (const x of [-36, -29, -22]) A.lamp(m, x, 6.6, 8.1, 'green', 0.36); });
    parkedOsprey(m, -28.4, 0, 8, 0, 'spawn0');
    B.ensign(m, -39.2, 0, 7, { h: 7.5 }); B.transom(m, h, '58');
    // Hangar with a roller door, block of the engines, funnel
    B.block(m, -17.6, -8, 7, 7, 14.4, { side: 0.4, mat: WHITE, roof: H });
    m.box(-17.9, -4.6, 7.6, -17.5, 4.6, 13.4, S.shutter);
    small(m, () => { m.box(-18.3, -5.2, 13.4, -17.4, 5.2, 14, S.hazard); for (const s of [-1, 1]) m.box(-18.2, s * 4.9 - 0.3, 7.4, -17.5, s * 4.9 + 0.3, 13.4, S.steelDark); });
    B.dome(m, -14.6, -3.6, 14.4, 1.5); B.ciws(m, -12, 2.6, 14.4, Math.PI);
    B.fence(m, -17.4, -6.4, -8.4, 6.4, 14.4, { gap: '+x' });
    B.block(m, -8, 4, 5.4, 7, 11, { mat: WHITE });
    B.funnel(m, -6.6, 0.4, 3.4, 11, 20.4, { lean: 1.8, mat: WHITE });
    m.both((s) => {
        B.boat(m, -3, 7.8, 10.6, { l: 8.4, w: 1.5 });
        B.raft(m, -11, 8.2, 7.2, { yaw: RIGHT, l: 3, r: 0.8 });
        B.door(m, '+y', 2.4, 5.4, 7.2); B.ring(m, '+y', -0.4, 5.4, 9.2); B.ladder(m, '+y', -10, 6.9, 7.4, 14.4);
        B.torpedoes(m, 6.4, 8.2, 7.4, 0.12 * s, { l: 5.4, r: 0.5, n: 3 });
        B.mushroom(m, 3, 4.2, 11); B.cowl(m, 1.6, 2.6, 11, { yaw: 0.4 });
    });
    // Bridge house: two storeys, windows, wings, mast with the four flat antennas
    B.block(m, 4, 17.4, 6.6, 7, 12.6, { front: 1.6, side: 0.5, cut: 1.8, mat: WHITE });
    B.bridge(m, 5.4, 15, 5.4, 12.6, 5.2, { mat: WHITE, roof: S.deckGrey, long: 6 });
    m.both(() => { m.box(8.8, 5.2, 12.6, 12.6, 8, 13, WHITE); B.rail(m, [[8.8, 8, 13], [12.6, 8, 13], [12.6, 5.6, 13]], 1.9, S.steelLight); B.searchlight(m, 10.8, 7, 13, 0.5, 0.7); B.door(m, '+y', 7.4, 5.5, 13, { w: 1.6, h: 3 }); });
    B.stairs(m, 0.8, 11, 5, 12.8, 3.6, 1.6);
    B.tower(m, 5.6, 11.4, 2.9, 17.8, 23.4, { mat: WHITE });
    m.box(4.6, -3.4, 23.2, 11.6, 3.4, 23.8, S.steelLight, { bevel: 0.3 });
    B.mast(m, 7.6, 23.8, 9, { yard: 4.6, spread: 1.8, aft: 6 });
    B.radar(m, 'radar', 10.4, 0, 24.6, 6.4, { kind: 'grid', h: 1.9 });
    B.dome(m, 13, 3, 17.8, 1.15); B.dome(m, 13, -3, 17.8, 1.15);
    for (const y of [-4.6, 4.6]) B.whip(m, 5.8, y, 17.8, 9);
    // Launchers between the bridge and the gun
    B.cells(m, 17.6, -3, 20.2, 3, 8.1, 2, 5);
    B.gun(m, 24.6, 0, 10.8, { l: 8.4, w: 6.6, h: 4.5, reach: 11, mat: WHITE });
    m.both(() => B.screw(m, 'screw' + (m.parts.some((p) => p.name === 'screwR') ? 'L' : 'R'), -36.4, 3.6, -2.6, 1.7));
    B.rudder(m, -38.6, 2.8, -4.2, -0.4); B.rudder(m, -38.6, -2.8, -4.2, -0.4);
    B.keels(m, h, -18, 14);
    m.point('hatch', 6, 4.4, 11.2).point('fire', -3, 0, 12).point('fire', 10, 3, 14).point('tow', 43, 0, 9);
    m.hole(9, -7, 10.5, 5.2); m.hole(-9, 7.4, 11.5, 5); m.hole(-30, -9, 4.6, 4.4);
}

// ---------------------------------------------------------------- Aegis cruiser: tower with four flat antennas between two fields of launchers
function aegis(m) {
    const paint = B.paint({ side: 'white:5', seams: [9, 3.2], marks: [38.4], ports: [[-26, 12, 4.2, 4.4, 0.35]], text: [[27, 5.4, 3.8, '62', 'ink:7']], fields: [[-41, 21, 5.8, 9, TEAM], [36, 44, 1.7, 14, TEAM], [34.4, 35.4, 1.7, 14, TEAM]] });
    const h = B.hull(m, [[-40, 7.4, 6.6, 7.4], [-30, 9, 8.4, 7.4], [-10, 9.5, 9.1, 7.6], [12, 9.4, 8.6, 8], [25, 7.4, 5.8, 9], [35, 4.2, 2.4, 10.4], [43, 0.3, 0.1, 11.8]], { mat: paint, wall: (x) => (x > 22 ? 1.2 : 0.5), deep: 4.4 });
    for (const x of [-36, 14.6, 31]) for (const s of [1, -1]) B.bitts(m, x, s * (h.wide(x) - 1.7), h.deck(x));
    B.railing(m, h, -39.4, 26, { n: 10 });
    B.windlass(m, 33.8, h.deck(33.8), 37.8, 1.5, h.deck(37.8), { w: 1.1 });
    B.sides(h, 36.6, 7.6, () => B.anchor(m, 0.8));
    B.ensign(m, -39.4, 0, 7.4, { h: 7 }); B.transom(m, h, '62', { size: 2.8, color: 'ink:7' }); B.ensign(m, 42, 0, 12, { h: 4, w: 3, high: 1.8, lean: -0.12, mat: S.white });
    // Two fields of launchers; one lid of each stands open over the nose of a rocket
    for (const [x0, x1, y, z] of [[17.8, 28.4, 3.9, 8.9], [-32.4, -21.4, 5.2, 7.7]]) {
        B.cells(m, x0, -y, x1, y, z, 5, 4);
        const w = (x1 - x0) / 5, d = y / 2, x = x0 + w * 3.5, c = -d * 0.5;
        small(m, () => {
            m.box(x - w * 0.42, c - d * 0.42, z + 0.4, x + w * 0.42, c + d * 0.42, z + 0.74, S.dark);
            m.push().move(x - w * 0.4, c, z + 0.7).rotY(-0.2).box(-0.14, -d * 0.42, 0, 0.14, d * 0.42, w * 0.86, S.steelLight, { side: S.hazard }).pop();
            m.lathe(x, c, [[w * 0.24, z + 0.7], [w * 0.24, z + 1.2], [0, z + 2.6]], S.tubeRed, { n: 6, bottom: null });
        });
        m.point('missile', x, c, z + 2.4);
    }
    // Lower house with a gallery around it, tower with cut corners that carry the antennas, bridge in its front
    B.block(m, -19.6, 14.6, 7.6, 7.6, 12.8, { front: 1.4, back: 0.6, side: 0.5, cut: 2.4, rear: 1.6, mat: WHITE });
    B.fence(m, -18.6, -6.8, 12.4, 6.8, 12.8, { gap: '+x', high: 1.9 });
    const tower = B.block(m, -3.6, 11.4, 6.4, 12.8, 21.4, { front: 1.6, back: 1.4, side: 1.2, cut: 3.4, rear: 3, mat: WHITE });
    m.both((s) => {
        for (const [front, yaw] of [[true, TAU / 8], [false, TAU * 0.375]]) {
            const p = tower(0.42), x = front ? p.b - 1.7 : p.a + 1.5;
            m.push().move(x, p.w - 1.6, p.z).rotZ(yaw).rotY(-0.16);
            m.push().rotY(RIGHT); m.lathe(0, 0, [[2.5, -0.2], [2.5, 0.3], [2.2, 0.45]], S.steelDark, { n: 8, bottom: null, top: S.antenna, bands: [S.steelDark, S.steelLight] }); m.pop();
            m.pop();
        }
        B.door(m, '+y', 1.6, 6.2, 12.9, { w: 1.6, h: 3 }); B.door(m, '+y', -13, 7.4, 7.7); B.ring(m, '+y', -9.6, 7.5, 9.8); B.ladder(m, '+y', 4.6, 6.1, 13, 21.2);
        B.boat(m, -14.4, 8.6, 9.6, { l: 7, w: 1.3 });
        B.raft(m, 9.6, 8.5, 8, { yaw: RIGHT, l: 3, r: 0.75 }); B.raft(m, -6, 8.6, 7.8, { yaw: RIGHT, l: 3, r: 0.75 });
        B.mushroom(m, -17.6, 4.8, 12.8);
        m.box(7, 5, 15.6, 10, 8.6, 16, WHITE); B.rail(m, [[7, 8.6, 16], [10, 8.6, 16], [10, 6, 16]], 1.8, S.steelLight); B.searchlight(m, 8.6, 7.4, 16, 0.4, 0.65);
        A.lamp(m, 8.6, 8.9, 15.8, s > 0 ? 'green' : 'red', 0.45);
    });
    B.bridge(m, 3, 12.4, 5, 15.4, 5.4, { mat: WHITE, long: 6, cut: 2 });
    B.block(m, -1.8, 8.6, 4, 21.4, 23.2, { mat: H, cut: 1, rear: 1, lip: 0.2 });
    B.dome(m, 6.6, 0, 23.2, 1.5); B.mast(m, 1.8, 23.2, 9.4, { yard: 5, spread: 2, aft: 9 }); B.radar(m, 'radar', -0.6, 0, 26, 4.6, { kind: 'bar', seconds: 2 });
    // Funnels one behind the other with an illuminator between them, close defence behind
    B.funnel(m, -10.4, -5.2, 3, 12.8, 20.6, { lean: 1.2, mat: WHITE, pipes: 2 });
    B.block(m, -16.6, -11, 3.6, 12.8, 16, { mat: WHITE, cut: 0.6 });
    for (const [x, y, z, yaw] of [[-13.8, 0, 16, 2.6], [12.2, 0, 12.8, 0.3]]) { m.push().move(x, y, z).rotZ(yaw); m.cyl(0, 0, 0, 1.2, 1, 0.8, S.steelDark, { n: 7 }); m.move(0, 0, 2.4).rotY(1); m.lathe(0, 0, [[0, -0.6], [1.1, -0.4], [1.7, 0.5], [1.5, 0.5], [0.9, 0], [0, -0.1]], S.steelLight, { n: 9, smooth: true, ...RING }); small(m, () => m.rod([0, 0, 0], [0, 0, 1.5], 0.16, S.pipeDark, { n: 4 })); m.pop(); }
    B.ciws(m, 14.2, 0, 8.2, 0); B.ciws(m, -17.6, 0, 12.8, Math.PI);
    for (const y of [-4.4, 4.4]) B.whip(m, -1, y, 21.4, 9);
    // Quarter deck: small landing circle, winch
    m.box(-39, -5.6, 7.2, -33.4, 5.6, 7.8, WHITE, { top: S.deckDark, bevel: 0.2 }); B.reel(m, -36, 0, 7.8); B.hatch(m, -20.6, -3.2, 7.4, 1.6, 1.6);
    m.both((s) => B.screw(m, s > 0 ? 'screwR' : 'screwL', -36.2, 3.6, -2.6, 1.7)); m.both(() => B.rudder(m, -38.4, 2.8, -4.2, -0.4));
    B.keels(m, h, -18, 14);
    m.point('hatch', -13, 8.4, 8).point('fire', 2, 0, 16).point('fire', -8, 2, 13).point('tow', 42, 0, 9);
    m.hole(5, -6.4, 17, 5.4); m.hole(-12, 7.6, 11, 5); m.hole(24, 7.6, 5.4, 4.6);
}

// ---------------------------------------------------------------- Aircraft carrier
// Landing strip of the carrier: it lies ten degrees across the ship. STRIP = [cosine, sine, how far its middle line passes the middle
// of the ship on the left]; onStrip(along, across) = place on the deck.
const STRIP = [0.985, 0.174, 8.6], onStrip = (along, across, z) => [along * STRIP[0] + (across - STRIP[2]) * STRIP[1], -along * STRIP[1] + (across - STRIP[2]) * STRIP[0], z];
// Flight deck by its place in the ship: the strip, two catapults, lines.
const FLIGHT = M.make((o, s, t, w, h, X, _, Z, seed) => {
    const Y = o.y;
    S.deckDark.shade(o, s, t, w, h, X, Y, Z, seed);
    const line = (v, k) => abs(v) < k, along = X * STRIP[0] - Y * STRIP[1], across = X * STRIP[1] + Y * STRIP[0] + STRIP[2];
    const track = (y) => X > 16 && X < 53 && abs(Y - y) < 1;
    if (X > 47.5) M.set(o, H_TONE, 1.04);
    if (abs(across) < 6.4 && along < 21) {
        if (line(abs(across) - 6, 0.5)) M.set(o, 'white:6');
        else if (line(across, 0.4) && along > -48 && along < 5 && M.mod(along, 7) < 4) M.set(o, 'gold:4.6');
        else if (along < -50 && M.mod(across, 2.7) < 1.35) M.set(o, 'white:5.6');
        else if (along > -38 && along < 4 && line(abs(across) - 2.2, 0.7) && M.H(Math.floor(along / 5), Math.floor(across * 2), 3) < 0.5) M.mul(o, 0.6);
    } else if (line(Y - 9.6, 0.34) && X < 46 && X > -8 && M.mod(X, 4) < 2.6) M.set(o, 'red:4.6');
    if (track(-4.6) || track(3.6)) M.set(o, M.mod(X, 3) < 0.6 ? 'steel:4.6' : 'ink:4');
    else if (X > 16 && X < 47.5 && (line(abs(Y + 4.6) - 2, 0.34) || line(abs(Y - 3.6) - 2, 0.34))) M.set(o, 'white:5');
}, { edge: 0.6, place: true });
const H_TONE = 'team:5';
const LIFT = M.make((o, s, t, w, h, X, Y, Z, seed) => { S.deckGrey.shade(o, s, t, w, h, X, Y, Z, seed); if (Math.min(s, t, w - s, h - t) < 1) M.set(o, M.mod(s + t, 2.7) < 1.35 ? 'gold:4.6' : 'ink:4'); }, { edge: 0.4 });

// Jet of the carrier, standing on its wheels with folded wing tips. 520
function parkedHornet(m, x, y, z, yaw, name) {
    const home = m.now;
    m.part(name, { parent: m.parts[home].name, pivot: [x, y, z] });
    m.push().move(x, y, z).rotZ(yaw).scale(0.66);
    A.body(m, [[-10.4, 1.4, 2.2, 4.2], [-6, 1.9, 1.7, 4.6], [1, 1.9, 1.8, 4.5], [5.4, 1, 2, 4.2], [10, 0.5, 2.6, 3.6], [12.6, 0.06, 3, 3.2]], GREY, { k: 0.75, n: 8, crease: 50, mats: (r) => (r === 4 ? H : GREY) });
    m.loft([[2.2, 0.3, 4.2, 4.7], [4, 0.8, 4, 6], [6, 0.7, 3.7, 5.4], [8, 0.1, 3.4, 3.8]].map(([a, w, u, v]) => [[a, w, u], [a, w * 0.6, v], [a, -w * 0.6, v], [a, -w, u]]), S.bridgeGlass, { crease: 50 });
    m.both(() => {
        m.loft([[[-7, 1.6, 3.6], [3, 1.6, 3.6], [-7, 1.6, 3.2]], [[-6.4, 6.4, 3.7], [-2, 6.4, 3.7], [-6.4, 6.4, 3.4]]], GREY, { crease: 1 });
        m.loft([[[-6.2, 6.4, 3.8], [-2.2, 6.4, 3.8], [-6.2, 6.2, 3.6]], [[-5.8, 6.1, 8], [-3.4, 6.1, 8], [-5.8, 5.9, 8]]], H, { crease: 1 });
        m.loft([[[-10.6, 1.3, 4], [-6, 1.3, 4], [-10.6, 1.7, 4]], [[-12, 2.7, 8.4], [-9.8, 2.7, 8.4], [-12, 3, 8.4]]], H, { crease: 1 });
        m.loft([[[-11.6, 1.4, 3], [-8, 1.4, 3], [-11.6, 1.4, 2.7]], [[-13, 5, 3], [-11, 5, 3], [-13, 5, 2.8]]], GREY, { crease: 1 });
        small(m, () => {
            m.box(-4, 1.5, 1.7, 1.8, 2.6, 3.4, S.steelDark, { bevel: 0.3 });
            m.push().move(-10.6, 0.8, 3.2).rotY(-RIGHT).lathe(0, 0, [[0.72, 0], [0.62, 1]], S.burnt, { n: 7, top: S.dark, bottom: null }).pop();
            m.box(-3.4, 1.9, 0, -2, 2.4, 1.4, S.rubber); m.beam([-2.7, 2.1, 1], [-2.4, 1.7, 2.4], 0.3, 0.3, S.steelLight);
        });
    });
    m.detail(() => { m.box(5.6, -0.3, 0, 6.8, 0.3, 1.2, S.rubber); m.beam([6.2, 0, 1], [5.8, 0, 2.6], 0.3, 0.3, S.steelLight); });
    m.pop();
    m.now = home;
    return m;
}
function carrier(m) {
    const paint = B.paint({ side: 'steel:4.4', seams: [11, 3.4], marks: [51], ports: [[-40, 36, 6.4, 5, 0.4]], text: [], fields: [[-58, 40, 1.7, 2.9, TEAM], [44, 58, 1.7, 14, TEAM]] });
    const h = B.hull(m, [[-57, 9, 8, 10.4], [-40, 11.4, 10.6, 10.4], [-8, 12, 11, 10.4], [22, 10.4, 8.4, 10.4], [40, 6.6, 4, 10.8], [51, 3, 1.4, 11.2], [57, 0.4, 0.1, 11.4]], { mat: paint, wall: 0, deep: 5, flare: 1.4 });
    const plan = [[56, -6.4], [57.6, -4], [57.6, 4], [56, 6.4], [40, 9.6], [17, 13], [15, 17], [-13, 17], [-15, 14.4], [-40, 14.4], [-57, 12], [-57.6, -9], [-46, -13], [-34, -16.6], [4, -16.6], [22, -13.4], [42, -8.4]];
    const ring = (k, z) => plan.map(([x, y]) => [x * (0.94 + k * 0.06), y * k, z]);
    B.transom(m, h, '71', { size: 4, color: 'ink:7' });
    m.loft([ring(0.72, 9.6), ring(0.96, 11.8), ring(1, 12.2), ring(1, 13.4)], GREY, { crease: 40, mats: (r) => (r === 2 ? H : GREY), end: FLIGHT });
    // Number on the landing strip, wires that catch the aircraft, blast shields behind the catapults
    m.detail(() => {
        m.push().move(...onStrip(13, 0, 13.46)).rotZ(-RIGHT - Math.asin(STRIP[1])); G.marking(m, 'top', 0, 0, 0, 7, { text: '71', color: 'white:6' }); m.pop();
        for (const a of [-43, -38, -33, -28]) { m.rod(onStrip(a, -6.6, 13.55), onStrip(a, 6.6, 13.55), 0.13, S.steelLight, { n: 4, ...RING }); for (const q of [-6.6, 6.6]) { const [x, y] = onStrip(a, q, 0); m.cyl(x, y, 13.4, 14, 0.5, 0.4, S.gun, { n: 6 }); } }
    });
    for (const y of [-4.6, 3.6]) { small(m, () => { m.push().move(13.6, y, 13.4).rotY(-0.62).box(-0.2, -2.8, 0, 0.2, 2.8, 3.4, S.steelDark, { side: S.hazard, bevel: 0.1 }).pop(); for (const q of [-2, 2]) m.beam([11, y + q, 13.4], [12.2, y + q, 15.4], 0.3, 0.3, S.pipe); m.box(17, y - 0.6, 13.4, 18.4, y + 0.6, 13.9, S.yellow, { bevel: 0.2 }); }); }
    // Lifts sink into the hangar with their hazard stripes
    for (const [i, x0, x1, y0, y1] of [[0, -36, -24, 4.6, 13.4], [1, 18, 29, 5.8, 11]]) {
        m.box(x0 - 0.3, y0 - 0.3, 13, x1 + 0.3, y1 + 0.3, 13.46, S.dark);
        m.part(`lift${i}`, { parent: 'body', pivot: [x0, y0, 13] }).box(x0, y0, 12.6, x1, y1, 13.62, S.steelDark, { top: LIFT });
        m.now = 0;
        m.anim(`lift${i}`, { kind: 'slide', part: `lift${i}`, way: [0, 0, -6], seconds: 14 });
    }
    // Island: three storeys, bridge, funnel, mast with radars
    B.block(m, -10.6, 11, 2.7, 13.4, 18.4, { y: 13.9, mat: WHITE, cut: 0.8, rear: 0.8, side: 0.1 });
    B.block(m, -4.6, 9, 2.5, 18.4, 21, { y: 13.9, mat: WHITE, cut: 0.8, roof: S.deckGrey });
    m.push().move(0, 13.9, 0);
    B.bridge(m, 0, 10.4, 3, 21, 4.2, { mat: WHITE, long: 6, cut: 1.2 });
    B.bridge(m, -3.8, 4.4, 2.6, 25.2, 3.4, { mat: WHITE, long: 4, cut: 0.8, roof: H });
    B.funnel(m, -9.8, -4.6, 2.4, 18.4, 26, { lean: 1.6, mat: WHITE, pipes: 3 });
    B.mast(m, 0, 28.6, 13, { yard: 4.4, spread: 2, aft: 8 });
    B.radar(m, 'radar', 7.6, 0, 26, 6.4, { kind: 'grid', h: 2.4 });
    B.radar(m, 'radar2', 0, 0, 43.4, 3, { kind: 'bar', seconds: 1.6 });
    B.dome(m, 3.4, 1.4, 28.6, 1); B.dome(m, 9, -1.4, 25.2, 1);
    m.pop();
    for (const [side, y] of [['+y', 16.6], ['-y', 11.2]]) { G.marking(m, side, 1.4, y + (side === '+y' ? 0.08 : -0.08), 16, 3.2, { text: '71', color: 'ink:6' }); B.door(m, side, -3, y, 13.5, { w: 1.6, h: 3 }); B.ladder(m, side, -8.8, y, 13.6, 18.4); B.ring(m, side, 6.6, y, 15.6); }
    B.fence(m, -10.4, 11.4, -4.8, 16.4, 18.4, { gap: '+x' });
    // Galleries below the edge of the deck: guns, rafts, nets, boats
    m.both((s) => {
        for (const x of [-49, 33]) { const y = s > 0 ? (x < 0 ? 12 : 9.6) : x < 0 ? 11.4 : 10; m.box(x - 2.4, y - 2.4, 9.6, x + 2.4, y + 2, 10.2, GREY, { bevel: 0.2 }); m.beam([x, y - 3, 6.8], [x, y + 1.4, 9.6], 0.7, 0.7, S.steelDark); B.ciws(m, x, y + 0.2, 10.2, RIGHT); B.rail(m, [[x - 2.4, y + 2, 10.2], [x + 2.4, y + 2, 10.2]], 1.7, S.steelLight); }
        for (const x of [-22, -17, 8, 13]) B.raft(m, x, 13, 8.6, { yaw: RIGHT, l: 3.4, r: 0.8 });
        const edge = s > 0 ? [[[-55, 12.3], [-41, 14.4]], [[-39, 14.4], [-37, 14.4]], [[-22, 14.4], [-15.4, 14.4]], [[18, 13], [39, 9.7]], [[41, 9.4], [55, 6.6]]] : [[[-55, 9.8], [-46, 13]], [[-45, 13.3], [-35, 16.4]], [[-33, 16.6], [3, 16.6]], [[5, 16.4], [21, 13.6]], [[24, 13], [41, 8.7]]];
        m.detail(() => { for (const [[a, b], [c, d]] of edge) { const l = hypot(c - a, d - b); m.poly([[a, b, 12.4], [c, d, 12.4], [c, d + 1.9, 13], [a, b + 1.9, 13]], [0, 0, 1], S.net, [[0, 0], [l, 0], [l, 2], [0, 2]], [l, 2]); } });
        B.boat(m, -30, 13.4, 6.4, { l: 8.6, w: 1.5 });
        for (const x of [-52, -40, -26, -10, 6, 20, 34, 46]) A.lamp(m, x, (s > 0 ? 13 : 12) - (x > 30 ? 5 + (x - 34) * 0.16 : x < -45 ? 2.6 : 0), 13.5, x > 40 ? 'red' : 'white', 0.34);
    });
    B.sides(h, 50, 8, () => B.anchor(m, 0.9));
    small(m, () => { m.box(-22, -17.6, 12.2, -20.6, -16.4, 16, S.steelDark); m.box(-22.2, -19, 14.2, -20.4, -15.2, 17, S.gun, { back: S.dark }); for (const y of [-18.4, -17.4, -16.4]) m.box(-22.4, y, 15, -22.1, y + 0.5, 16, GREEN_LAMP); });
    B.ensign(m, -10.8, 13.9, 18.4, { h: 6, w: 4.6, high: 2.8 });
    // What is going on: jets, tractors, crew in the shirts of their trades
    parkedHornet(m, -10, 5.4, 13.4, 0.42, 'spawn0'); parkedHornet(m, 5, 5.4, 13.4, 0.3, 'spawn1'); parkedHornet(m, 23, -4.6, 13.4, 0, 'spawn2');
    for (const [x, y, yaw, c] of [[-19, 3.6, 0.6, S.yellow], [30, 11.4, 2.4, S.tubeRed]]) small(m, () => { m.push().move(x, y, 13.4).rotZ(yaw); m.box(-1.7, -1, 0.4, 1.7, 1, 1.4, c, { bevel: 0.25 }); m.box(-1.3, -0.8, 1.4, -0.2, 0.8, 2, S.black); for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(a * 1.1 - 0.45, b * 1.05 - 0.2, 0, a * 1.1 + 0.45, b * 1.05 + 0.2, 0.9, S.rubber); m.pop(); });
    for (const [x, y, c, yaw] of [[21.4, -8.4, 'gold:4.8', 1], [14.6, 0.6, 'leaf:4.6', 0], [27.6, -7.8, 'violet:4', 2], [-14.8, 9.6, 'blossom:4', 0.4], [-20, 1.2, 'gold:4.8', 0], [10.6, 9.8, 'red:4.4', 4], [-3, 9.4, 'leaf:4.6', 2], [-41, 9, 'white:6', 1], [31, -0.6, 'gold:4.8', 3]]) B.sailor(m, x, y, 13.4, c, yaw);
    m.both((s) => { B.screw(m, s > 0 ? 'screwR' : 'screwL', -51.4, 4.4, -2.8, 2.1, { shaft: 9 }); B.rudder(m, -54.6, 4, -5, -0.4, 3); });
    B.keels(m, h, -30, 20, -2.8);
    m.point('muzzle', 52, -4.6, 15).point('hatch', -3, 10.6, 13.6).point('fire', -10, -8, 13.6).point('fire', 24, 4, 13.6).point('smoke', -30, 0, 13.6).point('tow', 56, 0, 9);
    m.hole(-18, -6, 13.4, 6.4); m.hole(20, 13.4, 11, 6); m.hole(-44, -12, 8, 6); m.hole(4, 11, 20, 4.6);
}
const GREEN_LAMP = M.light('acid');

// ---------------------------------------------------------------- Soviet dreadnought: two great rockets on their ramps in front of a castle
function dreadnought(m, { flag = false } = {}) {
    const side = M.steel('steel:3.5', { px: 9, py: 5, seam: 0.7, rivets: false }), house = M.steel('steel:4.7', { px: 8, py: 5, seam: 0.74, rivets: false });
    const paint = B.paint({ side: 'steel:3.5', belt: 'ink:4', seams: [10, 3.4], marks: [50.6], ports: [[-30, 16, 5.4, 4.6, 0.4]], text: [[31, 6.8, 4.4, flag ? '001' : '105', 'white:6']], fields: [[-53, -41, 1.7, 12, TEAM], [-40, -38.6, 1.7, 12, 'white:6'], [44, 58, 1.7, 18, TEAM], [-38.6, 24, 7.6, 9, TEAM]] });
    const h = B.hull(m, [[-52, 9.4, 8.4, 9], [-40, 12.4, 11.4, 9], [-12, 14, 13, 9], [16, 13.4, 11.8, 9.6], [34, 9.8, 7.2, 11], [47, 5.2, 3, 13], [57, 0.4, 0.1, 15]], { mat: paint, deck: S.deckRed, wall: (x) => (x > 28 ? 1.6 : 0.6), deep: 5, rake: 7, flare: 2 });
    for (const x of [-46, -14, 14, 42]) for (const s of [1, -1]) B.bitts(m, x, s * (h.wide(x) - 2), h.deck(x));
    B.railing(m, h, -51, 31, { n: 11 });
    B.windlass(m, 46, h.deck(46), 50.4, 1.8, h.deck(50.4), { w: 1.3 }); B.sides(h, 48.6, 9.6, () => B.anchor(m, 1.05));
    B.hatch(m, 53, 0, h.deck(53) - 0.1, 1.5, 1.5); B.ensign(m, 56, 0, 15, { h: 4.4, w: 3.6, high: 2.2, lean: -0.12, mat: S.tubeRed });
    // Castle: broad base, three storeys that step back, bridge that looks out over the rockets
    B.block(m, -42, -12, 10.4, 9, 14.6, { side: 0.8, front: 0.6, back: 0.8, cut: 2, rear: 1.4, mat: house, roof: S.deckRed });
    B.block(m, -38, -15, 7.6, 14.6, 20, { side: 0.8, front: 1, back: 0.8, cut: 1.6, mat: house, roof: S.deckRed });
    B.bridge(m, -29, -15.4, 6.6, 20, 5.8, { mat: house, long: 7, cut: 2, roof: S.deckRed });
    m.box(-23, -11.4, 20, -18.4, 11.4, 20.6, house, { bevel: 0.2 });
    m.both((s) => {
        B.rail(m, [[-23, 11.4, 20.6], [-18.4, 11.4, 20.6], [-18.4, 6.8, 20.6]], 1.9, S.steelLight); m.beam([-20.6, 7, 16.4], [-20.6, 11, 20], 0.6, 0.6, S.steelDark); B.searchlight(m, -20.4, 10, 20.6, 0.4, 0.9);
        A.lamp(m, -20.6, 11.7, 20.3, s > 0 ? 'green' : 'red', 0.5);
        B.door(m, '+y', -18, 9.7, 9.1); B.door(m, '+y', -33, 7, 14.7, { h: 3.2 }); B.ladder(m, '+y', -25, 10, 9.4, 14.6); B.ring(m, '+y', -29, 10, 11.8); B.ring(m, '+y', -21.6, 9.8, 11.8);
        B.fence(m, -41, 1, -15, 9.4, 14.6, { gap: '-y+x' });
        B.boat(m, -34, 11.8, 12.6, { l: 9, w: 1.6 });
        B.raft(m, -45, 9.2, 9, { yaw: RIGHT }); B.cowl(m, -39.6, 5.2, 14.6, { yaw: 2.6 }); B.mushroom(m, -17, 6.2, 14.6); B.locker(m, -11, 8.6, 9.2, 3, 1.6, 1.7, house);
        // Twin guns against aircraft on their platforms
        m.push().move(-6, 11.2, 9.2).rotZ(0.9); m.cyl(0, 0, 0, 1, 2, 1.8, S.steelDark, { n: 9 }); m.box(-1.4, -1.5, 1, 1.4, 1.5, 3.2, side, { bevel: 0.5 }); for (const q of [-0.7, 0.7]) { m.rod([1, q, 2.4], [6, q, 3.6], 0.34, S.gun, { n: 6, top: S.dark }); m.detail(() => m.rod([1.4, q, 2.5], [3.2, q, 2.94], 0.5, S.jacket, { n: 6 })); } m.pop();
    });
    B.funnel(m, -37.6, -31, 3.6, 20, 29.4, { lean: 2, mat: house, pipes: 3 });
    G.marking(m, '-x', -37.4, 0, 17.4, 4.4, { shape: 'star' }); B.door(m, '-x', -42, -4, 9.1); B.stairs(m, -47, 9.2, -42, 14.6, 4, 2);
    B.block(m, -28, -20, 3.6, 25.8, 29, { mat: house, cut: 0.8, rear: 0.8, roof: H, lip: 0.2 });
    B.mast(m, -24.6, 29, 14, { yard: 6, spread: 2.6, r: 0.8, aft: 12, light: S.red }); B.radar(m, 'radar', -21.4, 0, 30.2, 7.4, { kind: 'grid', h: 2.8, seconds: 4 }); B.radar(m, 'radar2', -24.6, 0, 44.4, 3.4, { kind: 'bar', seconds: 1.8 });
    B.dome(m, -17.4, 3.4, 25.8, 1.3); B.dome(m, -17.4, -3.4, 25.8, 1.3);
    for (const y of [-5.4, 5.4]) B.whip(m, -30, y, 20, 12);
    B.ensign(m, -51, 0, 9, { h: flag ? 12 : 9, w: flag ? 9 : 6.6, high: flag ? 5.4 : 4 }); B.transom(m, h, flag ? '001' : '105', { size: 3.4 });
    // Ramps: two girders each, a cradle, props with braces, plates that catch the blast
    const lift = 0.166;
    m.both((s) => {
        m.push().move(9, 7, 16.2).rotY(-lift);
        for (const y of [-1.7, 1.7]) { m.box(-17, y - 0.5, -2.2, 16, y + 0.5, -0.6, S.steelDark, { top: S.steelLight }); m.detail(() => { for (const x of row(9, -14, 13)) m.box(x - 0.3, y + 0.42 * Math.sign(y), -2, x + 0.3, y + 0.66 * Math.sign(y), -0.8, S.steel); }); }
        for (const x of [-12, -2, 9]) m.extrude('x', [[-3.1, 1.6], [-3.1, -0.9], [-1.4, -2.4], [1.4, -2.4], [3.1, -0.9], [3.1, 1.6], [2.3, 1.6], [2, -0.4], [-2, -0.4], [-2.3, 1.6]], x - 0.7, x + 0.7, x < 0 ? house : H);
        m.pop();
        for (const [x, z] of [[-4, 11.8], [7, 13.6], [19, 15.6]]) { for (const y of [4.8, 9.2]) m.beam([x, y, 9], [x, y, z], 0.9, 0.9, S.steelDark); small(m, () => { m.beam([x, 4.8, 9.4], [x, 9.2, z - 0.4], 0.45, 0.45, S.steel); m.beam([x, 9.2, 9.4], [x, 4.8, z - 0.4], 0.45, 0.45, S.steel); }); }
        small(m, () => { G.piston(m, [1, 7, 9.6], [12, 7, 14.2], 0.7); G.hose(m, [[-9, 5, 9.4], [-7.4, 5.4, 11.6], [-6, 6, 12.6]], 0.3); });
        m.push().move(-9.6, 7, 9).rotY(0.42).box(-0.4, -3.6, 0, 0.4, 3.6, 6.4, S.steelDark, { side: S.hazard, bevel: 0.2 }).pop();
        const home = m.now;
        m.part(s > 0 ? 'spawn1' : 'spawn0', { parent: 'body', pivot: [9, 7 * s, 16.8] });
        m.push().move(9, 7, 16.6).rotY(-lift).scale(0.92); R.dread(m); m.pop();
        m.now = home;
    });
    // Fore deck: loading crane, hatch of the magazine, breakwater, gun
    small(m, () => { m.cyl(24, 0, 10.2, 13.4, 1.2, 1, S.yellow, { n: 8 }); m.beam([24, 0, 13], [12.6, 0, 18], 1, 1.2, S.yellow); m.rod([13, 0, 17.8], [13, 0, 13.4], 0.16, S.black, { n: 3 }); m.box(12.5, -0.5, 12.6, 13.5, 0.5, 13.5, S.gun); G.piston(m, [22.8, 0, 12], [18.6, 0, 15], 0.5); });
    m.detail(() => m.box(-2, -2.4, 9.2, 8, 2.4, 10.4, S.steelDark, { bevel: 0.3, top: S.hazard }));
    m.both(() => m.loft([[[42.6, 0, 12.4], [43.2, 0, 12.4], [39, 6, 11.6], [38.4, 6, 11.6]], [[42.4, 0, 13], [42.8, 0, 13], [38.6, 6, 12.6], [38.2, 6, 12.6]]], side, { crease: 1 }));
    B.gun(m, 33.2, 0, 13, { l: 9, w: 8, h: 4.8, reach: 10.4, guns: [-1.5, 1.5], mat: house, muzzle: false });
    m.both((s) => { B.screw(m, s > 0 ? 'screwR' : 'screwL', -46.6, 4.6, -2.8, 2.1, { shaft: 9 }); B.rudder(m, -49.4, 3.6, -5, -0.4, 3); });
    B.keels(m, h, -26, 20, -2.8);
    m.point('missile', 24, 7, 21).point('missile', 24, -7, 21).point('hatch', -18, 10.6, 9.4).point('fire', -26, 0, 15).point('fire', 4, 0, 10.4).point('tow', 55, 0, 12);
    m.hole(-24, -9, 14, 6.4); m.hole(-36, 9, 13, 5.6); m.hole(14, 12.6, 7, 5.6); m.hole(-20, 3, 27, 4.4);
}

// ---------------------------------------------------------------- submarines
// Rubber tiles by the place on the hull: light belt of the water line, slots the water runs out of, fields of the player.
//   fields [[x0, x1, z0, colour], …], slots [x0, x1, z], text [x, z, size, words], hatches = nothing below z = 0 but primer
const tiles = (c, { fields = [], slots, text = [], low = 'brick:2.6', pitch = 3 } = {}) => B.paint({ side: c, low, belt: 'ink:5', line: 'steel:4.6', top: 1.2, seams: [pitch * 1.7, pitch], text, fields: [...fields.map(([a, b, z, col]) => [a, b, z, 99, col]), ...(slots ? [[slots[0], slots[1], slots[2] - 0.5, slots[2] + 0.5, SLOTS]] : [])] });
const SLOTS = M.make((o, s) => M.set(o, M.mod(s, 2.67) < 1.67 ? 'ink:3' : 'steel:3.4'), { edge: 0 });
// Sail out of rounded plans: rings [[z, x behind, x in front, half width], …]
const sail = (m, rings, mat, roof, n = 14) => m.loft(rings.map(([z, a, b, w]) => Array.from({ length: n }, (_, i) => { const t = (TAU * (i + 0.5)) / n, c = cos(t); return [(a + b) / 2 + ((b - a) / 2) * Math.sign(c) * abs(c) ** (c > 0 ? 0.8 : 1), w * sin(t), z]; })), mat, { crease: 44, end: roof });
// Round lid in the deck of a submarine with its rim and a bar to open it. 70
const lid = (m, x, y, z, r, mat) => small(m, () => { m.lathe(x, y, [[r + 0.35, z - 0.3], [r + 0.35, z + 0.1], [r, z + 0.1], [r, z + 0.3], [r * 0.8, z + 0.42]], S.steelDark, { n: 10, bottom: null, top: mat, bands: [S.steelDark, S.steelDark, mat, mat] }); m.box(x - 0.24, y - r * 0.5, z + 0.36, x + 0.24, y + r * 0.5, z + 0.6, S.steelDark); });

function typhoon(m) {
    const c = 'steel:2.5', hull = tiles(c, { slots: [-22, 24, 2.6], fields: [[-28, -23, 0.9, TEAM], [23.6, 29, 0.9, TEAM]] }), back = M.steel(c, { px: 5, py: 3, seam: 0.76, rivets: false });
    const list = [[-36, 0.5, -1.5, 0.6], [-31, 2.8, -3.4, 2.4], [-23, 5.4, -4.9, 3.9], [-10, 6.9, -5.6, 4.6], [16, 7, -5.6, 4.6], [26, 6, -5, 4], [32, 4, -3.8, 2.8], [35.6, 1.6, -1.8, 1.4], [36.4, 0.2, -0.4, 0.4]];
    A.body(m, list, hull, { k: 0.8, n: 16, crease: 50 });
    // Flat back with lids of the rockets in two rows, handrails, hatches, cleats
    m.loft([[[-26, -2, 2], [-26, 2, 2], [24, 4, 3], [28, 1.4, 2.4], [28, -1.4, 2.4], [24, -4, 3]], [[-25, -1.6, 4.4], [-25, 1.6, 4.4], [23, 3.4, 5.3], [27, 1, 4.6], [27, -1, 4.6], [23, -3.4, 5.3]]], back, { crease: 1, end: back });
    const deck = (x) => 4.4 + ((x + 25) / 48) * 0.9;
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) lid(m, 10.6 + i * 3.4, s * 1.65, deck(10.6 + i * 3.4), 1.25, i === 0 ? H : S.steel);
    lid(m, -11, 0, deck(-11), 1, S.steel); lid(m, -19, 0, deck(-19), 1, S.steel);
    small(m, () => { m.box(-15.4, -0.9, deck(-15), -13, 0.9, deck(-15) + 0.5, S.buoy); for (const x of [-22, -8, 22.4]) for (const s of [-1, 1]) m.box(x - 0.8, s * 1.4 - 0.2, deck(x), x + 0.8, s * 1.4 + 0.2, deck(x) + 0.6, S.gun); });
    // Life lines on short posts, hatch the torpedoes go in with its rails, sonar windows, buoys of the towed aerial
    m.both(() => { B.rail(m, [[-24, 1.5, 4.5], [-10, 1.9, 4.8]], 1.5); B.rail(m, [[9.4, 3, 5.1], [23, 3.4, 5.3]], 1.5); small(m, () => { m.box(29, 3, 0.9, 32, 4.3, 2.1, S.glassDark, { bevel: 0.3 }); for (const x of [-20, -5, 13]) { const y = A.half(list, x, 1.4, 0.8); m.box(x - 0.9, y - 0.5, 1.1, x + 0.9, y + 0.5, 1.7, S.gun, { bevel: 0.15 }); } }); });
    for (const x of [-28, 29.4]) for (const s of [-1, 1]) B.bitts(m, x, s * 1.3, A.crown(list, x, 1.3, 0.8) - 0.1, 0, 0.34);
    small(m, () => { m.push().move(24.6, 0, 5).rotY(0.16).box(-2.4, -1, -0.2, 2.4, 1, 0.35, S.steel, { bevel: 0.2 }).box(-2, -0.7, 0.35, 2, -0.45, 0.6, S.steelLight).box(-2, 0.45, 0.35, 2, 0.7, 0.6, S.steelLight).pop(); });
    // Sail: step around its foot, windows in front, open bridge with two men, band of the player
    sail(m, [[4, -9.4, 9.4, 4.6], [5.6, -8.6, 8.8, 4]], back, back);
    sail(m, [[5.4, -7, 7.6, 3.1], [11, -6, 6.6, 2.7], [13.2, -5.6, 6.2, 2.5], [14.8, -5.2, 5.6, 2.2]], back, S.deckDark, 16);
    sail(m, [[11, -6.2, 6.8, 2.9], [13, -5.8, 6.4, 2.7]], H, H, 16);
    small(m, () => {
        for (const y of [-1.5, -0.5, 0.5, 1.5]) m.box(6.2 - abs(y) * 0.5, y - 0.36, 9.2, 6.9 - abs(y) * 0.5, y + 0.36, 10.2, S.warm);
        m.box(1.6, -1.4, 14.7, 4.6, 1.4, 15, S.dark); for (const q of [-1.5, 1.5]) m.box(1.4, q - 0.14, 14.6, 4.8, q + 0.14, 15.7, S.steelDark); m.box(4.6, -1.5, 14.6, 4.9, 1.5, 15.9, S.steelDark);
    });
    B.sailor(m, 3.4, -0.6, 13.9, 'ink:7'); B.sailor(m, 2.4, 0.7, 13.9, 'ink:7', 1);
    m.both(() => { G.marking(m, '+y', -0.6, 3, 8.4, 3, { shape: 'star' }); B.ladder(m, '+y', -3.6, 2.96, 5.6, 14, { w: 1.4 }); m.detail(() => m.loft([[[2.4, 2.6, 7.6], [5, 2.6, 7.6], [2.4, 2.6, 7.3]], [[2.2, 6.6, 7.6], [4, 6.6, 7.6], [2.2, 6.6, 7.4]]], back, { crease: 1 })); });
    // Masts: two periscopes with lenses, snorkel, radar, aerial
    for (const [x, y, h, r] of [[-0.4, 0.7, 7.6, 0.42], [-1.6, -0.8, 6, 0.36]]) { m.rod([x, y, 14.6], [x, y, 14.6 + h], r, S.chrome, { n: 6 }); small(m, () => { m.box(x - 0.5, y - 0.5, 14.2 + h, x + 0.6, y + 0.5, 15.6 + h, S.gun, { side: S.glassDark, bevel: 0.15 }); m.rod([x, y, 14.6], [x, y, 16.2], r + 0.3, S.steelDark, { n: 6 }); }); }
    small(m, () => { m.rod([-3.4, 0.4, 14.6], [-3.4, 0.4, 18.4], 0.62, S.steelDark, { n: 7 }); m.box(-4.4, -0.4, 18.2, -2.6, 1.2, 19.4, S.steelDark, { bevel: 0.3, side: S.louvreDark }); m.rod([-4.6, -1, 14.6], [-4.6, -1, 20], 0.14, S.black, { n: 4 }); });
    B.radar(m, 'radar', -2.6, -0.9, 17.8, 2.6, { kind: 'bar', h: 1, seconds: 2.4 }); m.detail(() => m.rod([-2.6, -0.9, 14.6], [-2.6, -0.9, 17.2], 0.34, S.steelLight, { n: 5 }));
    B.ensign(m, -5.4, 0, 14.6, { h: 5, w: 3.6, high: 2.2 });
    // Stern: cross of fins, two screws in rings; bow planes, doors of the torpedo tubes, sonar window
    A.upright(m, 0, 0, 0, 0, () => A.wing(m, [-35, -27, 0, 0], [-34, -30, 7.6, 0], { t: 1.4, tt: 0.7, mat: back, cuts: [[0.72, back], [1, H]], surfaces: [[0.3, 0.95, 'rudder']] }));
    m.both((s) => {
        A.wing(m, [-33, -27, 1.6, -0.6], [-33, -29.6, 8.8, -0.6], { t: 1.2, tt: 0.6, mat: back, surfaces: [[0.3, 0.95, s > 0 ? 'elevatorR' : 'elevatorL']] });
        A.wing(m, [22.6, 27, 4.6, -0.4], [22.8, 25.6, 9.4, -0.4], { t: 0.9, tt: 0.5, mat: back });
        B.screw(m, s > 0 ? 'screwR' : 'screwL', -35.4, 3.9, -1.4, 2, { shaft: 7, blades: 5, turn: s });
        small(m, () => { m.push().move(-36.2, 3.9, -1.4).rotY(RIGHT); m.lathe(0, 0, [[2.5, 0], [2.3, 1.8], [2.1, 1.8], [2.3, 0], [2.5, 0]], S.steelDark, { n: 10, ...RING }); m.pop(); for (const z of [-1.6, 0.4]) { m.push().move(33.4, 2.5, z).rotZ(0.72).rotY(RIGHT - 0.1).lathe(0, 0, [[0.95, -0.4], [0.95, 0.3], [0.7, 0.3], [0.6, 0]], S.steelDark, { n: 8, bottom: null, open: true, bands: [S.steelDark, S.steelLight, S.tubeRed] }).pop(); } });
        A.lamp(m, 0.4, 3, 12.2, s > 0 ? 'green' : 'red', 0.45);
        m.point('wake', 30, 4.6, 0).point('wake', -33, 2, 0);
        m.beam([-14, 6.4, -3.4], [12, 6.5, -3.4], 1, 0.3, back);
    });
    m.detail(() => A.turned(m, [[-37.6, 0.3], [-36.4, 0.95], [-32.6, 1], [-30.2, 0.5], [-29.4, 0]], S.steelDark, { n: 8, z: 8, open: true, bottom: S.dark, bands: [S.steelDark, H, S.steelDark, S.steelDark] })); A.lamp(m, -33, 0, 9.3, 'white', 0.4);
    small(m, () => { m.lathe(0, 0, [[1.25, 14.7], [1.25, 15.1], [1, 15.1]], S.steelLight, { n: 8, ...RING }); });
    m.point('muzzle', 37, 0, -0.4).point('exhaust', -3.4, 0.4, 19.6).point('smoke', -8, 0, 6).point('hatch', -11, 0, 5.4).point('fire', 0, 0, 6).point('lamp', 5.6, 0, 15.4).point('tow', 35, 0, 2);
    m.hole(-15, 4.4, 2.4, 4.6); m.hole(1, -3, 10, 3.4); m.hole(20, -5, 2.6, 4);
}

// Boomer: broad whale with a hump of rocket doors behind a sail that leans forward, one red eye
function boomer(m) {
    const c = 'violet:2.2', back = M.steel('steel:3', { px: 5, py: 3, seam: 0.74, rivets: false }), hull = tiles('steel:3', { low: c, slots: [-26, 16, 2.4], fields: [[18, 25, 0.9, TEAM]] });
    const list = [[-42, 0.5, -1.2, 0.8], [-36, 3, -3.4, 2.8], [-26, 7, -5.2, 4.8], [-10, 9, -6.2, 5.6], [10, 9, -6.2, 5.4], [24, 7.6, -5.4, 4.2], [32, 5, -4, 2.8], [37.6, 2, -2, 1.2], [38.8, 0.3, -0.6, 0.2]];
    A.body(m, list, hull, { k: 0.75, n: 16, crease: 50 });
    // Hump with two rows of doors, one pair a hand's breadth open
    m.loft([[[-29, -3.4, 3.6], [-29, 3.4, 3.6], [-2, 6, 4.8], [2, 6, 4.8], [2, -6, 4.8], [-2, -6, 4.8]], [[-26, -2.6, 8], [-26, 2.6, 8], [-3, 5, 9], [0.4, 4.6, 9], [0.4, -4.6, 9], [-3, -5, 9]]], back, { crease: 1, end: back, mats: (r, f) => (f === 1 || f === 5 ? H : back) });
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) lid(m, -23.4 + i * 4.8, s * 2.1, 8.1 + i * 0.2, 1.6, i < 4 ? S.steel : H);
    // Sail
    m.loft([[[2, -3.4, 4.6], [2, 3.4, 4.6], [12, 3, 4.6], [16, 0.6, 4.2], [16, -0.6, 4.2], [12, -3, 4.6]], [[6.4, -2.2, 16], [6.4, 2.2, 16], [13, 2, 15.4], [17.4, 0.5, 14.4], [17.4, -0.5, 14.4], [13, -2, 15.4]]], back, { crease: 1, end: S.deckDark });
    m.both((s) => {
        m.loft([[[4.8, 2.9, 11.4], [13.2, 2.6, 11.2], [4.8, 2.6, 11.2]], [[5.8, 2.6, 14.4], [13.4, 2.3, 13.8], [5.8, 2.3, 14]]], H, { crease: 1 });
        A.wing(m, [7, 13, 2.4, 9.4], [5.4, 9, 10.4, 9], { t: 1.1, tt: 0.5, mat: back, cuts: [[0.7, back], [1, H]], surfaces: [[0.2, 0.92, s > 0 ? 'elevatorR' : 'elevatorL']] });
        m.oneSided(() => m.poly([[15.4, 1.3, 10.4], [16.9, 0.6, 10.2], [17, 0.6, 11.6], [15.6, 1.4, 11.8]], [0.5, 1, 0], S.red));
        A.wing(m, [-40, -33, 1.8, 0], [-41, -37, 10.6, 0], { t: 1.3, tt: 0.6, mat: back });
        A.upright(m, 0, 1.6, 2, 0.42, () => A.wing(m, [-41, -33, 0, 0], [-43, -39, 9, 0], { t: 1.2, tt: 0.6, mat: back, cuts: [[0.6, back], [1, H]] }));
        B.screw(m, s > 0 ? 'screwR' : 'screwL', -40.4, 4.4, -1.6, 2.2, { shaft: 7, blades: 5, turn: s });
        small(m, () => { m.push().move(-41.4, 4.4, -1.6).rotY(RIGHT); m.lathe(0, 0, [[2.8, 0], [2.5, 2.2], [2.3, 2.2], [2.6, 0], [2.8, 0]], S.steelDark, { n: 10, ...RING }); m.pop(); for (const [x, y, z] of [[34.4, 3.4, -1.4], [34.4, 3.2, 0.5]]) m.push().move(x, y, z).rotZ(0.75).rotY(RIGHT - 0.1).lathe(0, 0, [[1.1, -0.4], [1.1, 0.3], [0.8, 0.3], [0.7, 0]], S.steelDark, { n: 8, bottom: null, open: true, bands: [S.steelDark, S.steelLight, S.tubeRed] }).pop(); });
        B.ladder(m, '+y', 8.6, 3, 5.2, 14.8, { w: 1.4 }); m.point('wake', 32, 5, 0).point('wake', -38, 3, 0);
        G.fuelDrum(m, [-16, 9, 1.4], [-6, 9.6, 1.6], 1.3, { mat: S.steelDark });
    });
    // Bow: sonar window, hatches, bitts, life lines, two eyes that glow; crane that loads the doors, crew on the sail
    m.both((s) => {
        small(m, () => { m.loft([[[29, 4.9, 0.8], [34, 3.4, 0.8], [34, 3, 2], [29, 4.3, 2.6]], [[29, 5.3, 0.9], [34.2, 3.8, 0.9], [34.2, 3.3, 1.9], [29, 4.7, 2.5]]], S.glassDark, { crease: 1 }); for (const x of [-22, -2, 12]) { const y = A.half(list, x, 1.4, 0.75); m.box(x - 0.9, y - 0.5, 1.1, x + 0.9, y + 0.5, 1.7, S.gun, { bevel: 0.15 }); } });
        B.bitts(m, 21, 3.6, 4.2, 0, 0.36); B.rail(m, [[-26, 2.6, 8.1], [-3, 4.8, 9.1], [0.2, 4.4, 9.1]], 1.5); A.lamp(m, 31.6, 2.4, 3.3, 'red', 0.8); A.lamp(m, 9, 2.9, 12.8, s > 0 ? 'green' : 'red', 0.45);
        small(m, () => { m.box(-30.6, 2, 3.4, -28.4, 3.4, 5, S.louvreDark, { bevel: 0.2 }); for (const x of [18.4, 22.2]) m.box(x, 0.9, 4.2, x + 1.6, 2.5, 4.8, S.steelDark, { bevel: 0.2 }); });
    });
    small(m, () => { m.cyl(-27, 0, 7.6, 10.4, 0.9, 0.7, S.yellow, { n: 7 }); m.beam([-27, 0, 10.2], [-20.4, 0.6, 12.4], 0.8, 0.9, S.yellow); m.rod([-20.6, 0.6, 12.2], [-20.6, 0.6, 9.8], 0.14, S.black, { n: 3 }); G.piston(m, [-26.4, 0, 8.6], [-23.4, 0.3, 11], 0.4); m.box(25.2, -1.3, 3.9, 27.8, 1.3, 4.7, S.steelDark, { bevel: 0.3 }); });
    B.sailor(m, 11.2, -0.6, 14.7, 'violet:3'); B.sailor(m, 9.4, 1, 14.9, 'violet:3', 1); B.radar(m, 'radar', 7.6, 0, 18.4, 3, { kind: 'bar', h: 1, seconds: 2 }); m.detail(() => m.rod([7.6, 0, 15.6], [7.6, 0, 17.8], 0.36, S.steelLight, { n: 5 })); B.ring(m, '+y', 5.6, 3, 8.4, 0.8); B.ensign(m, 6.6, 0, 16, { h: 5, w: 4, high: 2.4 });
    small(m, () => { for (const [x, y, h] of [[9.6, 0.8, 6.6], [8.4, -0.8, 5]]) { m.rod([x, y, 15.4], [x, y, 15.6 + h], 0.42, S.chrome, { n: 6 }); m.box(x - 0.5, y - 0.5, 15.2 + h, x + 0.7, y + 0.5, 16.6 + h, S.gun, { side: S.glassDark, bevel: 0.15 }); } m.rod([7, 0, 15.4], [6.4, 0, 21], 0.16, S.black, { n: 4 }); m.box(11, -1.1, 15.2, 13.2, 1.1, 16.4, S.steelDark, { bevel: 0.3 }); });
    G.marking(m, 'top', 27, 0, 4.2, 4, { shape: 'ring' });
    m.point('muzzle', 40, 0, -0.4).point('missile', -4.2, 2.1, 10).point('missile', -4.2, -2.1, 10).point('exhaust', -30, 0, 5).point('smoke', -14, 0, 9).point('hatch', 4, 0, 6).point('fire', -14, 0, 9).point('lamp', 17.4, 0, 11).point('tow', 37, 0, 2);
    m.hole(-18, 5, 5.4, 5); m.hole(12, -2.4, 11, 3.6); m.hole(26, 6, 2, 4.4);
}

// ---------------------------------------------------------------- Sea Scorpion: quick boat on foils around a pair of flak guns
function seaScorpion(m) {
    const mat = B.paint({ side: 'steel:3.8', belt: 'ink:4', line: 'white:6', top: 1.4, seams: [6, 2.7], text: [[6, 4, 2.6, '41']], fields: [[-19, -9, 1.4, 9, TEAM], [13, 21, 1.4, 12, TEAM]] }), house = M.steel('steel:4.8', { px: 6, py: 4, seam: 0.74, rivets: false });
    const h = B.hull(m, [[-18, 6.4, 5.6, 5], [-11, 7.4, 6.4, 5], [2, 7.5, 6, 5.4], [11, 5.8, 3.8, 6.3], [17, 2.8, 1.2, 7.4], [20.4, 0.3, 0.1, 8.2]], { mat, deck: S.deckRed, wall: (x) => (x > 9 ? 0.9 : 0.5), deep: 2.6, rake: 4, flare: 1.5 });
    B.rail(m, [[6, 6.6, 6.4], [11, 5.2, 7.1], [16, 2.6, 8], [19.4, 0.6, 8.8], [19.4, -0.6, 8.8], [16, -2.6, 8], [11, -5.2, 7.1], [6, -6.6, 6.4]], 1.7);
    B.hatch(m, 14, 0, 6.6, 1.8, 1.8); B.sides(h, 15, 5.4, () => B.anchor(m, 0.55));
    for (const s of [1, -1]) { B.bitts(m, 11.4, s * 3.8, 6.3, 0.5 * -s, 0.36); B.bitts(m, -16.6, s * 5, 5, 0, 0.36); }
    // Low wheelhouse in front of the guns, slanted panes, lamp on its roof
    m.extrude('y', [[3.4, 5.2], [11, 6], [8.6, 8.4], [6.8, 11.2], [3.4, 11.2]], -4, 4, house, { sides: [house, house, S.bridgeGlass, S.deckRed, house], bevel: 0.5 });
    m.both((s) => {
        m.push().move(5.6, 3.92, 9.4).box(-1.7, 0, -0.8, 1.4, 0.18, 0.9, S.glassDark, { bevel: 0.1 }).pop(); B.ring(m, '+y', 3.9, 4, 7.4, 0.8); A.lamp(m, 6.4, 4.2, 11, s > 0 ? 'green' : 'red', 0.4);
        // Foils on their struts, seen when the boat turns or lies on the beach
        m.beam([8, 5.4, 1.4], [8, 7.2, -4.2], 1.3, 0.5, S.steelLight); m.beam([-13, 6, 1], [-13, 6.8, -4.2], 1.3, 0.5, S.steelLight);
        A.wing(m, [6.6, 9.4, 0, -4.2], [7, 9, 8.4, -3.9], { t: 0.5, tt: 0.3, mat: S.steelLight }); A.wing(m, [-14.4, -11.6, 0, -4.2], [-14, -12, 8.2, -3.9], { t: 0.5, tt: 0.3, mat: S.steelLight });
        // Ready boxes, raft, exhaust stacks
        B.locker(m, -1.4, 5, 5.3, 3, 1.5, 1.8, H); B.raft(m, -9, 5.9, 5, { yaw: RIGHT, l: 2.8, r: 0.65 });
        G.exhaust(m, [[-15.4, 3.2, 5], [-15.6, 3.2, 8], [-17.6, 3.2, 9.4]], 0.85, { shield: false });
        G.tailLamp(m, -18.4, 4.6, 3.6, { w: 1.4, h: 0.8 }); B.tyre(m, 1.4, 7.6, 3.4, 1.1); B.tyre(m, -5, 7.5, 3.4, 1.1);
        B.screw(m, s > 0 ? 'screwR' : 'screwL', -17.4, 2.6, -2, 1.3, { shaft: 5, blades: 3, turn: s }); B.rudder(m, -18.6, 2.6, -3, 0, 1.6);
    });
    B.searchlight(m, 7.4, 2, 11.2, 0, 0.7); B.mast(m, -12.4, 5, 12, { yard: 3, spread: 2, r: 0.42, aft: 5 }); B.radar(m, 'radar', 6.2, -1.6, 12.4, 3.2, { kind: 'bar', seconds: 1.6 });
    G.engineGrille(m, -17, -2.2, -14.2, 2.2, 5); B.ensign(m, -18, 0, 5, { h: 6.4, w: 4.2, high: 2.6 });
    // Flak mount: ring, box shield open behind, two long guns with flash hiders, magazines, seat and gunner
    m.cyl(-4, 0, 5, 6.6, 4.2, 4, S.steelDark, { n: 14, bottom: null });
    m.part('turret', { parent: 'body', pivot: [-4, 0, 6.6] });
    m.push().move(-4, 0, 6.6);
    m.cyl(0, 0, 0, 0.8, 3.8, 3.8, S.gun, { n: 14 });
    m.both(() => {
        m.extrude('y', [[-3.4, 0.8], [2.6, 0.8], [3.6, 3.4], [2.2, 6.4], [-2.4, 6], [-3.8, 3]], 3, 3.7, H, { bevel: 0.2 });
        m.extrude('x', [[1.05, 0.8], [3, 0.8], [3, 6.2], [1.5, 6.2], [1.05, 4]], 2.9, 3.5, H);
        small(m, () => { G.studs(m, [-2.6, 3.72, 1.6], [2, 3.72, 1.6], 5, [0, 1, 0], 0.26); m.box(-2.6, 3.7, 3, 0.6, 4.5, 5, S.can, { bevel: 0.2 }); m.torus(-1.4, 2.4, 3.6, 0.8, 0.14, S.black, { n: 7, k: 3 }); });
    });
    small(m, () => { m.box(-3.4, -1, 0.8, -1.8, 1, 1.9, S.black, { bevel: 0.3 }); m.box(-3.8, -1, 1.6, -3.3, 1, 3.6, S.black, { bevel: 0.2 }); });
    A.pilot(m, -2.4, 0, 2.2, { k: 1.05, helmet: S.gun });
    m.part('barrel', { parent: 'turret', pivot: [0.6, 0, 3.6] });
    m.both(() => {
        m.push().move(0, 1.7, 3.6).rotY(-0.5);
        m.box(-2.6, -0.85, -0.9, 3, 0.85, 1, S.gun, { bevel: 0.3 });
        m.push().rotY(RIGHT); m.lathe(0, 0, [[0.85, 3], [0.8, 6], [0.55, 6.6], [0.5, 13.6]], S.gun, { n: 8, top: S.dark, bands: [S.jacket, S.gun, S.gun] }); small(m, () => m.lathe(0, 0, [[0.5, 11.4], [0.85, 11.7], [0.85, 14.2], [0.5, 14.2], [0.42, 13]], S.jacket, { n: 8, ...RING })); m.pop();
        small(m, () => { m.box(-0.8, -1.5, 0.6, 1.4, -0.7, 3, S.can, { bevel: 0.25 }); m.rod([-1.6, 0, -0.9], [4, 0, -1.2], 0.3, S.chrome, { n: 5 }); });
        m.point('muzzle', 14.4, 0, 0);
        m.pop();
    });
    m.pop(); m.now = 0;
    B.keels(m, h, -10, 6, -1.6);
    m.point('lamp', 9, 0, 12.6).point('hatch', 2, 0, 5.8).point('fire', -9, 0, 6).point('smoke', -14, 0, 6).point('dust', -17, 0, 0).point('tow', 19, 0, 6);
    m.hole(-13, 6, 4, 3.6); m.hole(6, -3.6, 8.4, 3);
}

// ---------------------------------------------------------------- hovercraft that carry troops and tanks
function hovercraft(m, { L, W, side, dark, deck, soviet = false, glass = S.bridgeGlass, fans = 2, words }) {
    const c = 4.6, plan = (k, q) => [[L * k, -W * q + c * 1.4], [L * k, W * q - c * 1.4], [L * k - c * 1.2, W * q], [-L * k + c, W * q], [-L * k, W * q - c], [-L * k, -W * q + c], [-L * k + c, -W * q], [L * k - c * 1.2, -W * q]], w = W - 6;
    G.hoverSkirt(m, plan(1, 1), -0.6, 5.6);
    m.extrude('z', plan(1, 1), 4.8, 6.8, dark, { top: deck, bevel: 0.3 });
    m.detail(() => m.extrude('z', plan(1.012, 1.02), 5.7, 6.3, H, { side: H }));
    // Hold: deck with lashing rings and lanes, walls of boxes on both sides
    const lane = M.make((o, s, t, a, b, X, Y, Z, seed) => { deck.shade(o, s, t, a, b, X, Y, Z, seed); if (abs(abs(Y) - w + 1.8) < 0.35) M.set(o, 'gold:4.4'); else if (hypot(M.mod(X, 5) - 2.5, M.mod(Y + 2.5, 5) - 2.5) < 0.6) M.set(o, 'ink:4'); }, { edge: 0.5, place: true });
    m.box(-L * 0.52, -w, 6.8, L * 0.84, w, 7.2, dark, { top: lane });
    m.both((s) => {
        m.extrude('y', [[-L * 0.62, 6.8], [L * 0.66, 6.8], [L * 0.6, 11.4], [-L * 0.58, 12.2]], w, W - 1, side, { bevel: 0.4, sides: [side, side, S.deckGrey, side] });
        for (let i = 0; i < 4; i++) { const a = -L * 0.5 + i * L * 0.26; m.detail(() => m.box(a, W - 1.05, 7.8, a + L * 0.21, W - 0.7, 10.8, i === 1 || i === 2 ? H : side, { bevel: 0.2 })); }
        small(m, () => { for (const x of [-L * 0.3, L * 0.06, L * 0.4]) { m.box(x - 1.6, w + 1, 11.6, x + 1.6, W - 2, 12.2, S.louvreDark, { bevel: 0.15 }); m.box(x - 0.2, w - 0.35, 7.2, x + 0.2, w, 11, S.steelDark); } });
        B.rail(m, [[-L * 0.5, W - 1.2, 12], [L * 0.54, W - 1.2, 11.4]], 1.8); B.raft(m, -L * 0.42, W - 3, 12, { yaw: RIGHT, l: 3, r: 0.72 }); B.ring(m, '-y', L * 0.24, w, 9.4, 0.9);
        B.ladder(m, '+y', L * 0.5, W - 0.9, 6.8, 11.2, { w: 1.5 }); B.bitts(m, L * 0.88, W - 5.4, 6.8, 0.9, 0.4); G.tailLamp(m, -L - 0.1, W - 5.6, 5.9, { w: 1.6, h: 0.9 });
        G.headlamp(m, L * 0.66, W - 2.2, 9.4, 0.8); A.lamp(m, L * 0.6, W - 0.8, 11.8, s > 0 ? 'green' : 'red', 0.45); small(m, () => m.rod([L * 0.6, W - 0.8, 6.6], [L * 0.6, W - 0.8, 11.6], 0.24, S.pipe, { n: 5 }));
        // Engine houses with intakes in front of the fans
        m.loft([[[-L * 0.86, w - 1.8, 6.8], [-L * 0.86, W - 1.6, 6.8], [-L * 0.56, W - 1.6, 6.8], [-L * 0.56, w - 1.8, 6.8]], [[-L * 0.84, w - 1, 13.4], [-L * 0.84, W - 2.4, 13.4], [-L * 0.62, W - 2.4, 12.6], [-L * 0.62, w - 1, 12.6]]], side, { crease: 1, end: H });
        small(m, () => { m.box(-L * 0.59, w - 1, 8, -L * 0.555, W - 2.6, 11.4, S.louvreDark); });
        G.exhaust(m, [[-L * 0.7, W - 3, 13], [-L * 0.7, W - 3, 15], [-L * 0.78, W - 2.6, 16]], 0.8, { shield: false });
        m.point('dust', L * 0.7, W, 0).point('dust', -L * 0.7, W, 0).point('wake', L * 0.8, W - 3, 0).point('wake', -L, W - 5, 0);
    });
    // What always travels along: pallet of boxes under a net, chains for the tanks, drums, a loadmaster
    small(m, () => {
        for (const [x, y, w2, d, h2, c] of [[-L * 0.48, -w + 1, 3.4, 2.6, 2.4, S.timber], [-L * 0.48, -w + 4, 2.8, 2.4, 1.8, S.canvas], [-L * 0.34, -w + 1, 2.4, 2.4, 1.6, S.can]]) { m.box(x, y, 7.2, x + w2, y + d, 7.2 + h2, c, { bevel: 0.2 }); m.box(x + w2 * 0.4, y - 0.06, 7.2, x + w2 * 0.55, y + d + 0.06, 7.26 + h2, S.strap); }
        for (const [x, y] of [[L * 0.2, w - 1.2], [L * 0.32, w - 1.2]]) m.torus(x, y, 7.4, 0.9, 0.2, S.gun, { n: 8, k: 3 });
    });
    B.sailor(m, -L * 0.24, -w + 2.4, 7.2, soviet ? 'olive:4' : 'orange:4', 0.7); B.reel(m, -L * 0.44, w - 2.4, 7.2, { w: 1.6, r: 0.8 });
    // Great fans with rudders in their stream
    const places = fans === 3 ? [-w - 0.4, 0, w + 0.4] : [-w + 0.6, w - 0.6], r = fans === 3 ? 4.9 : 5.9;
    places.forEach((y, i) => {
        G.fan(m, '-x', -L * 0.93, y, 7.6 + r, r, { name: `fan${i}`, deep: 3, mat: soviet && i === 1 ? side : H });
        m.beam([-L * 0.9, y, 6.8], [-L * 0.9, y, 8.4], 1.8, 2.4, dark);
        small(m, () => { for (const z of [7.6 + r * 0.3, 7.6 + r * 1.7]) { m.box(-L * 0.98 - 1.9, y - r * 0.7, z - 0.2, -L * 0.98 - 1.4, y + r * 0.7, z + 0.2, S.steelDark); for (const d of [-r * 0.66, r * 0.66]) m.box(-L * 0.98 - 1.6, y + d - 0.2, z - 0.2, -L * 0.93 - 1.2, y + d + 0.2, z + 0.2, S.steelDark); } for (const d of [-r * 0.4, r * 0.4]) m.loft([-0.18, 0.18].map((q) => [[-L * 1.1 - 1.4, y + d + q, 7.6 + r * 0.3], [-L * 0.98 - 1.4, y + d + q, 7.6 + r * 0.3], [-L * 0.98 - 1.4, y + d + q, 7.6 + r * 1.7], [-L * 1.1 - 1.4, y + d + q, 7.6 + r * 1.7]]), S.steelLight, { crease: 1 }); });
    });
    // Cabin on the right hand wall (in the middle of the bridge that spans the hold on the Soviet one)
    if (soviet) {
        for (const s of [-1, 1]) m.box(-L * 0.24, s * (w + 1.6) - 1.4, 11.6, -L * 0.02, s * (w + 1.6) + 1.4, 15.2, side, { bevel: 0.4 });
        B.block(m, -L * 0.28, L * 0.02, W - 3, 15, 16.6, { mat: side, cut: 1, rear: 1, roof: S.deckGrey });
        B.bridge(m, -L * 0.24, L * 0.02, 5.4, 16.6, 5, { mat: side, long: 5, glass: [0.3, 0.76], pane: glass, roof: H });
        B.mast(m, -L * 0.18, 21.6, 7, { yard: 3, spread: 1.4, r: 0.45, aft: 4 }); B.radar(m, 'radar', -L * 0.06, 0, 22.8, 4, { kind: 'bar', seconds: 1.8 });
        m.both(() => { m.push().move(L * 0.5, w + 2.8, 11.3); m.cyl(0, 0, 0, 1, 1.9, 1.7, S.steelDark, { n: 9 }); m.lathe(0, 0, [[1.6, 1], [1.5, 2.4], [0.9, 3.2], [0, 3.4]], side, { n: 9, open: true }); for (const q of [-0.45, 0.45]) m.detail(() => m.rod([1, q, 2], [5.4, q, 2.7], 0.3, S.gun, { n: 6, top: S.dark })); m.pop(); });
        G.marking(m, 'top', -L * 0.12, 0, 21.7, 4.4, { shape: 'star' });
    } else {
        m.push().move(L * 0.36, w + 2.4, 0);
        B.block(m, -5, 4.6, 2.9, 11, 13, { mat: side, cut: 0.8, rear: 0.6 });
        B.bridge(m, -4.6, 4.4, 2.8, 13, 4.4, { mat: side, long: 5, cut: 1, glass: [0.24, 0.76], pane: glass, roof: H });
        B.radar(m, 'radar', -2.4, 0, 18.8, 3.6, { kind: 'bar', seconds: 1.8 }); B.searchlight(m, 2.8, 0.4, 17.4, 0, 0.75);
        m.pop();
        B.whip(m, L * 0.2, w + 3.6, 15, 8); B.mount(m, L * 0.42, -w - 2.4, 11.4, -0.4); B.dome(m, L * 0.2, -w - 2.4, 11.6, 1.2);
    }
    G.marking(m, '+y', -L * 0.02, W - 0.66, 9.3, 2.6, { text: words, color: 'white:6' }); G.marking(m, '-y', -L * 0.02, -W + 0.66, 9.3, 2.6, { text: words, color: 'white:6' });
    // Bow door: a ramp with strips that a tank can climb, held by two chains
    m.part('ramp', { parent: 'body', pivot: [L * 0.84, 0, 7] });
    m.push().move(L * 0.84, 0, 7).rotY(-1.02);
    m.box(0, -w + 0.8, -0.5, 8.4, w - 0.8, 0.4, side, { top: S.deckDark, bevel: 0.25 });
    small(m, () => { for (const x of row(6, 1, 7.4)) m.box(x - 0.2, -w + 1.6, 0.4, x + 0.2, w - 1.6, 0.75, S.steelLight); m.box(7.6, -w + 0.9, 0.4, 8.4, w - 0.9, 0.7, S.hazard); for (const y of row(4, -w + 2.4, w - 2.4)) m.box(0.4, y - 0.3, -1, 8, y + 0.3, -0.5, S.steelDark); });
    m.pop(); m.now = 0;
    m.both(() => small(m, () => m.rod([L * 0.6, w - 0.2, 11], [L * 0.84 + 3.6, w - 1, 13.2], 0.18, S.black, { n: 4, ...RING })));
    m.anim('ramp', { kind: 'swing', part: 'ramp', axis: [0, 1, 0], angle: 1.1, seconds: 6 });
    m.point('hatch', L * 0.7, 0, 7.4).point('fire', -L * 0.3, 0, 8).point('smoke', -L * 0.7, 0, 14).point('lamp', L * 0.7, 0, 9).point('tow', L, 0, 5.6);
    m.hole(-L * 0.4, W - 2, 9.4, 4.6); m.hole(L * 0.3, -W + 2, 8, 4.2);
}

// ---------------------------------------------------------------- Coast guard cutter
function coastGuard(m) {
    const slash = M.make((o, s, t, w, h, X, Y, Z) => { const u = X - Z * 0.5; M.set(o, u > 19 && u < 25 ? H_TONE : (u > 25.8 && u < 27) ? 'glass:3' : 'white:5.6'); });
    const mat = B.paint({ side: 'white:5.6', belt: 'ink:5', line: 'orange:4', seams: [9, 3.2], marks: [37], ports: [[-16, 10, 4.6, 4.2, 0.4]], text: [[-24, 4.6, 3.2, '703', 'ink:7']], fields: [[18, 34, 1.3, 14, slash]] }), white = M.steel('white:5.2', { px: 8, py: 5, seam: 0.8, rivets: false });
    const h = B.hull(m, [[-34, 7, 6.4, 6.6], [-26, 8.6, 8, 6.6], [6, 8.7, 8, 7], [20, 7.4, 5.6, 8], [31, 4.4, 2.6, 9.6], [41, 0.3, 0.1, 11]], { mat, wall: (x) => (x > 16 ? 1.1 : 0.5), deep: 4, rake: 6 });
    for (const x of [-29, 12, 27]) for (const s of [1, -1]) B.bitts(m, x, s * (h.wide(x) - 1.7), h.deck(x));
    B.railing(m, h, -14, 24, { n: 7 }); B.windlass(m, 31, h.deck(31), 35.6, 1.4, h.deck(35.6), { w: 1 }); B.sides(h, 34.4, 6.8, () => B.anchor(m, 0.72));
    m.box(-32.6, -7.2, 6.4, -13.4, 7.2, 7.6, white, { top: pad(6), bevel: 0.2 }); B.rail(m, [[-13.4, 7.2, 7.6], [-32.6, 7.2, 7.6], [-32.6, -7.2, 7.6], [-13.4, -7.2, 7.6]], 0.9, S.net);
    parkedOsprey(m, -23.4, 0, 7.6, 0, 'spawn0');
    B.ensign(m, -33.4, 0, 6.6, { h: 7 }); B.transom(m, h, '703', { size: 2.2, color: 'ink:7' });
    B.block(m, -12, 13, 6.4, 6.6, 11.8, { front: 1.4, side: 0.5, cut: 2, mat: white }); B.bridge(m, 0.6, 11.6, 5.2, 11.8, 5.2, { mat: white, long: 7, roof: H });
    B.funnel(m, -9.6, -3.6, 2.6, 11.8, 18.4, { lean: 1.6, mat: white });
    m.both((s) => {
        if (s > 0) B.boat(m, -5.6, 7.6, 9.4, { l: 7.4, w: 1.35 });
        else {
            // Quick rubber boat in its cradle below a crane
            B.dinghy(m, -5.8, 7.7, 7.6, { hull: S.boatCover });
            small(m, () => { for (const x of [-8, -3.8]) m.box(x - 0.3, 6.5, 7, x + 0.3, 8.9, 8, S.steelDark); m.rod([-10.6, 7.2, 7], [-10.6, 7.2, 12.6], 0.5, S.yellow, { n: 6 }); m.beam([-10.6, 7.2, 12.4], [-5.4, 7.7, 13.8], 0.6, 0.7, S.yellow); m.rod([-5.6, 7.7, 13.6], [-5.6, 7.7, 10], 0.12, S.black, { n: 3 }); });
        }
        B.raft(m, 5.8, 7.6, 7, { yaw: RIGHT, l: 3, r: 0.75 }); B.door(m, '+y', 1.6, 6.2, 6.8); B.ring(m, '+y', 9, 6.1, 8.8); B.stairs(m, -13.4, 7.4, -9.6, 11.8, 4.6, 1.4);
        B.fence(m, -11.6, 1, 0.4, 5.8, 11.8, { gap: '-y+x' }); B.searchlight(m, 5, 4.2, 17, 0.4, 0.8); A.lamp(m, 8, 5.9, 15.6, s > 0 ? 'green' : 'red', 0.45);
        B.screw(m, s > 0 ? 'screwR' : 'screwL', -31, 3.2, -2.4, 1.6); B.rudder(m, -33, 2.6, -3.8, -0.3); B.mount(m, 14.6, 5, 7.6, 0.3);
    });
    B.mast(m, 2.6, 17, 11, { yard: 4.4, spread: 2 }); B.radar(m, 'radar', 7.4, 0, 18.4, 4.6, { kind: 'bar', seconds: 1.8 }); B.dome(m, -1.6, 2.6, 17, 1.2);
    G.beacon(m, 9.4, 0, 17, 0.8, { light: 'tesla' });
    B.gun(m, 19.4, 0, 9.6, { l: 6.6, w: 5, h: 3.6, reach: 8.6, r: 0.7, mat: white });
    B.keels(m, h, -16, 10);
    m.point('hatch', 1.6, 7.4, 7.2).point('fire', -6, 0, 12).point('fire', 6, 0, 12.4).point('tow', 40, 0, 8);
    m.hole(4, -5.4, 12, 4.6); m.hole(-16, 8.4, 4.6, 4.4); m.hole(26, -5.4, 6, 4);
}

// ---------------------------------------------------------------- Cruise liner
function cruiseLiner(m) {
    const cabins = M.make((o, s, t, w, h, X, Y, Z) => { const u = M.mod(X, 3), v = M.mod(Z, 3.34), i = Math.floor(X / 3), j = Math.floor(Z / 3.34); if (u > 0.65 && u < 2.7 && v > 1 && v < 2.7) { if (M.H(i, j, 5) < 0.3) o.index = M.LAMP.warm; else M.set(o, v > 2.3 ? 'glass:4.4' : 'glass:2.4'); } else M.set(o, v < 0.34 ? 'white:4' : 'white:6'); }, { edge: 0.5, kind: 'metal', place: true });
    const mat = B.paint({ side: 'white:6', low: 'brick:2.6', belt: 'ink:4', line: 'white:6', top: 1.6, seams: [14, 4], ports: [[-48, 34, 3.6, 3.4, 0.45], [-48, 34, 6, 3.4, 0.45]], fields: [[-58, 58, 8, 9.4, TEAM], [40, 58, 1.6, 16, TEAM]] }), white = M.steel('white:6', { px: 12, py: 8, seam: 0.84, rivets: false });
    const h = B.hull(m, [[-56, 8.4, 7.4, 10], [-46, 11.6, 10.6, 10], [22, 11.8, 10.6, 10.2], [38, 8, 5.4, 11], [49, 3.6, 1.8, 12], [57, 0.3, 0.1, 13]], { mat, deck: S.deckWood, wall: (x) => (x > 34 ? 1.2 : 0.3), deep: 5, rake: 8 });
    B.railing(m, h, -55, 36, { n: 9 }); B.windlass(m, 44, h.deck(44), 48.4, 1.6, h.deck(48.4), { w: 1.2 }); B.sides(h, 47, 8, () => B.anchor(m, 0.9));
    // Five decks of cabins that step back towards the bow and the stern
    [[-47, 30, 10], [-43, 27, 9.4], [-38, 24, 8.8], [-33, 20.4, 8]].forEach(([a, b2, w], i) => {
        const z = 10 + i * 3.34;
        B.block(m, a, b2, w, z, z + 3.34, { mat: cabins, roof: S.deckWood, cut: 3, rear: 2, lip: i < 3 ? 0.5 : 0.3 });
        m.both(() => B.rail(m, [[a + 2, w + 0.3, z + 3.8], [b2 - 3, w + 0.3, z + 3.8]], 1.5));
        B.rail(m, [[a - 0.3, -w + 2, z + 3.8], [a - 0.3, w - 2, z + 3.8]], 1.5);
    });
    B.bridge(m, 9, 21.6, 8.6, 23.4, 4, { mat: white, long: 8, cut: 3, roof: S.deckGrey });
    m.both((s) => {
        m.box(14.6, 8, 23.4, 18, 12, 24, white); B.rail(m, [[14.6, 12, 24], [18, 12, 24], [18, 9, 24]], 1.8); A.lamp(m, 16.4, 12.3, 23.7, s > 0 ? 'green' : 'red', 0.5);
        for (const x of [-34, -22, -10, 2, 14]) B.boat(m, x, 11, 14.2, { l: 8.4, w: 1.4 });
        B.stairs(m, -52, 10.2, -47.4, 13.4, 5, 1.8);
        B.screw(m, s > 0 ? 'screwR' : 'screwL', -50, 4.4, -3, 2.1, { shaft: 9 }); B.rudder(m, -53, 3.8, -5, -0.4, 3);
        for (const x of [-26, -22.6, -19.2]) for (const y of [3.6, 5.6]) small(m, () => { m.box(x, y, 23.8, x + 2.2, y + 0.9, 24.2, S.white); m.push().move(x, y + 0.45, 24.2).rotY(0.6).box(-1.2, -0.45, 0, 0, 0.45, 0.25, x < -24 ? H : S.white).pop(); });
        for (const x of [-46, -30, -10, 10, 24]) A.lamp(m, x, 10.6, 13.6, 'white', 0.4);
    });
    // Two funnels in the colour of the owner, pool with a slide, tennis court, sun umbrellas
    for (const x of [-14, 0]) B.funnel(m, x - 4, x + 4, 3.4, 23.4, 33, { lean: 3, mat: H, band: S.white, pipes: 3 });
    m.box(-29.4, -2.6, 23.4, -18.6, 2.6, 24.1, S.white, { top: M.make((o, s, t, w, hh) => { if (Math.min(s, t, w - s, hh - t) < 0.7) M.set(o, 'white:6'); else M.set(o, M.mod(s + t * 2, 5) < 0.6 ? 'glass:6' : 'glass:4.4'); }, { edge: 0 }) });
    small(m, () => { m.pipe([[-31.4, 2.4, 28], [-29.4, 3, 26.6], [-28, 1.8, 25.2], [-26.8, 0.6, 24.2]], 0.55, S.tubeRed, { n: 6 }); m.box(-32, 1.8, 23.4, -31, 3, 28, S.steelLight); for (const [x, y] of [[-36.8, 3], [-36.8, -3], [-41, 5], [-41, -5], [-45, 2], [-45, -2]]) { const z = x < -43 ? 13.8 : x < -39 ? 17.1 : 20.5; m.rod([x, y, z], [x, y, z + 3.1], 0.14, S.white, { n: 4 }); m.lathe(x, y, [[1.7, z + 2.3], [0, z + 3.2]], (y > 0) === (x < -40) ? H : S.white, { n: 8, bottom: null, open: true }); } });
    B.mast(m, 13, 27.4, 10, { yard: 4, spread: 2.4, aft: 8 }); B.radar(m, 'radar', 17, 0, 28.6, 4.6, { kind: 'bar', seconds: 2 }); B.dome(m, 9.8, 5, 27.4, 1.7); B.dome(m, 9.8, -5, 27.4, 1.7);
    B.ensign(m, -55, 0, 10, { h: 8, w: 6, high: 3.6 }); B.transom(m, h, 'AUR0RA', { size: 2, color: 'ink:7', rungs: false }); B.hatch(m, 39.6, 0, h.deck(39.6), 3, 3); for (const s of [1, -1]) { B.bitts(m, 38, s * 5, h.deck(38)); B.bitts(m, -52, s * 7, 10); }
    m.detail(() => { for (const [a, z, b2, z2] of [[13, 36, 48, 14], [13, 36, -44, 21]]) m.rod([a, 0, z], [b2, 0, z2], 0.12, S.black, { n: 3, ...RING }); });
    B.keels(m, h, -30, 18, -2.8);
    m.point('hatch', 0, 11, 11).point('fire', -20, 0, 24).point('fire', 14, 0, 20).point('tow', 55, 0, 10);
    m.hole(-30, 9.6, 14, 6); m.hole(8, -9, 18, 6); m.hole(34, 8, 7, 5);
}

// ---------------------------------------------------------------- Harbour tug
function tug(m) {
    const mat = B.paint({ side: 'gun:3.4', low: 'brick:2.6', belt: 'ink:3', line: 'white:6', top: 1.4, seams: [6, 2.7], text: [[8.6, 4.2, 2.4, 'T12']], fields: [[-21, 21, 5, 6.2, TEAM]] }), red = M.steel('brick:4', { px: 6, py: 4, seam: 0.74, rivets: false }), white = M.steel('white:5.4', { px: 6, py: 4, seam: 0.78, rivets: false });
    const h = B.hull(m, [[-20, 5.6, 5, 5.6], [-15, 7.8, 7, 5], [0, 8, 7.2, 5.2], [9, 7.2, 5.6, 6.4], [16, 4, 2.4, 8], [20.6, 0.5, 0.2, 9]], { mat, deck: S.deckWood, wall: (x) => 1.3 + Math.max(0, x) * 0.02, deep: 4.4, rake: 2.4, flare: 1.3 });
    m.both((s) => {
        for (const x of [-15, -10, -5, 0, 5, 10]) B.tyre(m, x, h.half(x, 3.6) + 0.3, 3.6, 1.7);
        B.door(m, '+y', -3, 4.5, 5.2); B.ring(m, '+y', 1.6, 4.4, 8.2); B.raft(m, -5.4, 2.8, 10.4, { yaw: RIGHT, l: 2.8, r: 0.65 }); A.lamp(m, 4, 4, 14.4, s > 0 ? 'green' : 'red', 0.45);
        B.bitts(m, -17, 4.2, 5, 0, 0.5); B.bitts(m, 12.4, 3.2, 7, 0, 0.5); B.searchlight(m, 1.4, 2.4, 15.9, 0, 0.8);
    });
    // Bow fender of ropes and tyres
    small(m, () => { for (const [y, x, r] of [[0, 20.4, 1.9], [2.6, 19, 1.7], [-2.6, 19, 1.7]]) m.push().move(x, y, 7).rotZ(y * 0.25).rotY(RIGHT).torus(0, 0, 0, r * 0.72, r * 0.34, S.rubber, { n: 9, k: 4 }).pop(); });
    B.block(m, -7, 7.4, 4.6, 5.2, 10.4, { front: 0.8, side: 0.4, cut: 1.6, mat: red, roof: S.deckWood }); B.bridge(m, -0.4, 6.8, 3.6, 10.4, 5.4, { mat: white, long: 6.4, cut: 1.4, glass: [0.34, 0.8], roof: H });
    B.funnel(m, -6.4, -1.8, 2, 10.4, 17, { lean: 0.8, mat: red, pipes: 2 }); B.fence(m, -6.6, -4, -0.6, 4, 10.4, { gap: '+x', high: 1.8 });
    B.mast(m, 2, 15.8, 7.4, { yard: 2.6, spread: 1.4, r: 0.42, aft: 0 }); B.radar(m, 'radar', 4.6, 0, 17, 3, { kind: 'bar', seconds: 1.8 }); G.beacon(m, 5.6, 1.8, 15.9, 0.8);
    // Towing gear on the long after deck: winch, hook under its arch, rope, crane
    small(m, () => {
        m.box(-11.4, -2.4, 5, -8.4, 2.4, 5.6, S.steelDark); m.rod([-9.9, -1.9, 7.2], [-9.9, 1.9, 7.2], 1.3, S.rope, { n: 9 }); for (const y of [-2.1, 2.1]) m.rod([-9.9, y - 0.2, 7.2], [-9.9, y + 0.2, 7.2], 1.9, S.yellow, { n: 10 });
        m.pipe([[-14, -5.4, 5.2], [-14, -4.6, 8.4], [-14, 0, 9.4], [-14, 4.6, 8.4], [-14, 5.4, 5.2]], 0.5, S.yellow, { n: 6 }); m.pipe([[-10.6, 0, 8.4], [-14, 0.3, 9.8], [-18, 0.8, 7.4], [-19.6, 1.2, 6.6]], 0.26, S.rope, { n: 5 }); m.torus(-16.6, -2.6, 5.4, 1.4, 0.34, S.rope, { n: 9, k: 3 }); m.torus(-16.6, -2.6, 5.9, 1.1, 0.3, S.rope, { n: 9, k: 3 });
        m.rod([-7.6, 3.6, 5.2], [-7.6, 3.6, 11.4], 0.4, S.yellow, { n: 6 }); m.beam([-7.6, 3.6, 11], [-13.4, 4.4, 13.6], 0.6, 0.6, S.yellow); m.rod([-13.2, 4.4, 13.4], [-13.2, 4.4, 9], 0.12, S.black, { n: 3 }); m.box(-13.6, 4, 8.2, -12.8, 4.8, 9.2, S.gun);
    });
    B.locker(m, -14.6, 3.4, 5.1, 3, 1.4, 1.5, H); B.sailor(m, -12.4, -4.4, 5.1, 'orange:4', 0.6); B.windlass(m, 12, 6.9, 15.4, 1.2, 8, { w: 0.8 }); B.sides(h, 15.6, 5.8, () => B.anchor(m, 0.55)); B.ensign(m, -19, 0, 5.6, { h: 6, w: 4, high: 2.4 });
    small(m, () => { m.push().move(6, -2.8, 15.9); m.cyl(0, 0, 0, 1.4, 0.4, 0.4, S.tubeRed, { n: 6 }); m.rod([-0.4, 0, 1.6], [2.4, 0, 2.6], 0.34, S.tubeRed, { n: 6, top: S.dark }); m.pop(); });
    B.screw(m, 'screwR', -18, 0, -2.4, 2.1, { shaft: 6 }); B.rudder(m, -20, 0, -4.4, -0.2, 2.6); B.keels(m, h, -10, 6, -2.4);
    m.point('hatch', -3, 5.6, 5.6).point('fire', -3, 0, 11).point('fire', 4, 0, 6).point('tow', -19.6, 1.2, 6.6);
    m.hole(3, -4, 8, 3.6); m.hole(-12, 7.6, 3.6, 3.6);
}

const PAINTS = { white: M.steel('white:5.2', { px: 7, py: 4, seam: 0.76, rivets: false }), stone: M.steel('stone:4.2', { px: 7, py: 4, seam: 0.72, rivets: false }), violet: M.steel('steel:4', { px: 7, py: 4, seam: 0.72, rivets: false }) };
export const models = {
    DEST: vessel(DEST),
    AEGIS: { kind: 'ship', states: ['damaged'], build: aegis },
    CARRIER: { kind: 'ship', states: ['damaged'], build: carrier },
    DRED: { kind: 'ship', states: ['damaged'], build: dreadnought },
    VLAD: { kind: 'ship', states: ['damaged'], build: (m) => dreadnought(m, { flag: true }) },
    SUB: { kind: 'ship', states: ['damaged'], build: typhoon },
    BSUB: { kind: 'ship', states: ['damaged'], build: boomer },
    HYD: { kind: 'ship', states: ['damaged'], build: seaScorpion },
    LCRF: { kind: 'ship', states: ['damaged'], build: (m) => hovercraft(m, { L: 24, W: 14, side: PAINTS.white, dark: S.steel, deck: S.deckGrey, words: 'A24' }) },
    TRS: { kind: 'ship', states: ['damaged'], build: (m) => hovercraft(m, { L: 26, W: 15, side: PAINTS.stone, dark: S.steelDark, deck: S.deckRed, soviet: true, fans: 3, words: 'C67' }) },
    YHVR: { kind: 'ship', states: ['damaged'], build: (m) => hovercraft(m, { L: 25, W: 14.4, side: PAINTS.violet, dark: S.steelDark, deck: S.deckDark, glass: S.red, words: 'X3' }) },
    CDEST: { kind: 'ship', states: ['damaged'], build: coastGuard },
    CRUISE: { kind: 'ship', states: ['damaged'], build: cruiseLiner },
    TUG: { kind: 'ship', states: ['damaged'], build: tug },
};
