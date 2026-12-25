// War miner of the red side in the scale of life: 7.4 x 3.7 x 3.4 m on crawler belts. Units of 12.5 cm.
// A drum with picks breaks the ore and winds it to the middle, a belt carries it up between the cab (left) and the engine (right) into a bin that tips out over the rear.
// Every group is a function of its own. The same machine while it tips: miner(m, { tip: 0.6, gate: 1.1 }).
import { C } from '../lib/cab.mjs';
import { G, M, S, bore, facing, lod, onto, shell, small, tiny } from '../lib/gear.mjs';
import { hash } from '../lib/noise.mjs';
import { bent, breach, scar } from '../lib/wreck.mjs';

const RIGHT = Math.PI / 2, RING = { open: true, bottom: null };
const DECK = 11.2, SHELF = 9.9, SIDE = 8.9, EDGE = 14.4, CHANNEL = 4.2;
const TRACK = { x0: -26.4, x1: 17.4, y: 11.9, w: 4.8, h: 9.2 };
const DRUM = { x: 24.8, z: 5, r: 4.8, y: 11.8 }, TUBE = [16.4, 10.9], HOOD = { r: 5.9, from: 1.5, to: 2.86 };
const CONVEYOR = [[19.2, 0, 3.6], [-5, 0, 22.7]];
const CAB = { x0: 3.4, x1: 14.6, y0: -14.4, y1: -4.4, z0: 11.5, split: 14.6, sill: 15.2, top: 22.3, front: 13 };
const STATION = [8.4, -9.4, 23.1], ENGINE = { x0: 1, x1: 13.8, y0: 4.6, y1: 14.3, z0: DECK, z1: 18.2 };
const BIN = { x0: -29, x1: -3.4, y: 14, z0: 12.5, z1: 23, hinge: [-28, 12.4] };

const YELLOW = M.paint('gold:3.7'), WORN = M.paint('steel:3.8', { surface: 'cast' }), CHROME = S.bright, HELMET = M.paint('orange:4.2', { surface: 'cast' });
const isWreck = (m) => m.state === 'wreck', circle = (r, n) => Array.from({ length: n }, (_, i) => [r * Math.cos((i * 2 * Math.PI) / n), r * Math.sin((i * 2 * Math.PI) / n)]), square = (w, h) => [[-w, -h], [w, -h], [w, h], [-w, h]];
// Edges are slanted only for who looks from near: fn(size of the slant)
const edged = (m, b, fn) => m.detail(() => m.level(() => fn(0), () => fn(b)));
// Black board where somebody counts the loads with chalk: strokes in fives, none like the other.
const TALLY = M.make((o, s, t, w, h) => {
    const row = Math.floor(t / 1.12), g = Math.floor(s / 1.7), u = s - g * 1.7 - 0.24, v = t - row * 1.12, full = row * 2 + g < 6, noise = (k) => hash(g + row * 5, k, 3) - 0.5, on = (d) => Math.abs(d) < 0.075;
    const upright = [0, 1, 2, 3].slice(0, full ? 4 : 3).some((k) => on(u - 0.12 - k * 0.3 - noise(k) * 0.1 - (v - 0.5) * (0.1 + noise(k) * 0.14)) && v > 0.16 + noise(k + 5) * 0.1 && v < 0.96 + noise(k + 9) * 0.14);
    if (row * 2 + g < 7 && (upright || (full && on((v - 0.24) * 0.86 - u * 0.5) && u > -0.1 && u < 1.2))) M.set(o, 'white:5.4');
    else M.set(o, Math.min(s, t, w - s, h - t) < 0.12 ? 'steel:3.4' : hash(Math.floor(s * 5), Math.floor(t * 5), 8) > 0.9 ? 'gun:2.6' : 'gun:1.9');
}, { edge: 0, kind: 'none', surface: 'none' });

// ---------------------------------------------------------------- what it drives on
function undercarriage(m) {
    m.part('body', { parent: null });
    const gear = G.track(m, { ...TRACK, wheels: [8.4, 4.4, 0.4, -3.6, -7.6, -11.6, -15.6], r: 1.2, teeth: 12, pitch: 2.1, horns: 0, lift: [0.2, 0.2], returns: 2, carry: 0.9, arms: false, disc: 'gun:4.4', dish: 'flat', sag: 0.25, lost: isWreck(m) ? ['L'] : [] });
    if (isWreck(m)) {
        // The left belt has run off to the rear and lies beside the machine
        m.part('trackL0');
        m.push().move(-6, -18.4).rotZ(-0.07);
        G.chain(m, [[24, 0.42], [10, 0.42], [-8, 0.42], [-22, 0.42], [-26.4, 0.7], [-27.6, 1.9], [-26, 3], [-20, 1.9], [-12, 1.45], [-6, 1.45]], -2.4, 2.4, { horns: 0, pitch: 2.1 });
        m.pop();
    }
    m.part('body');
    m.both(() => girder(m, gear));
}
// Box girder between sprocket and idler that bears the whole machine: the rollers hang below it, its back is slanted so that the mud slides off.
function girder(m, { other: { x: nose, z: axle }, up }) {
    const back = [[9.9, 2.9], [13.9, 2.9], [13.9, 5.1], [13, 6], [10.8, 6], [9.9, 5.1]], x0 = -17.4, x1 = nose - 4.4;
    m.extrude('x', back, x0, x1, S.armourDark);
    small(m, () => {
        // Fork that pushes the idler forward, with the spring behind it
        m.extrude('y', [[x1 - 1.4, 3.4], [x1 - 1.4, 5.5], [nose - 1, 5.6], [nose + 1.2, 5.3], [nose + 1.2, 4.3], [nose - 1, 3.9]], 14, 14.26, S.armourDark);
        m.round(0.9, (n) => m.push().move(nose, 14.26, axle).rotX(-RIGHT).lathe(0, 0, [[0.95, -0.02], [0.9, 0.22], [0.3, 0.28]], S.fitting, { n: n + 2, bottom: null }).pop());
        for (const { x, z } of up) m.box(x - 0.5, 10.6, 5.9, x + 0.5, 11.2, z, S.fitting);
        // Steps of the crew in its side, bolted covers
        for (const x of [7, -13]) { m.poly([[x - 1.5, 13.94, 3.6], [x + 1.5, 13.94, 3.6], [x + 1.5, 13.94, 4.8], [x - 1.5, 13.94, 4.8]], [0, 1, 0], S.gloom); m.box(x - 1.6, 13.8, 3.3, x + 1.6, 14.24, 3.6, S.fitting); }
    });
    for (const x of [-9, -3, 2]) { tiny(m, () => m.box(x - 2, 13.8, 3.5, x + 2, 14, 5, S.armourDark)); G.studs(m, [x - 1.7, 14, 3.75], [x + 1.7, 14, 3.75], 4, [0, 1, 0]); G.studs(m, [x - 1.7, 14, 4.75], [x + 1.7, 14, 4.75], 4, [0, 1, 0]); }
    G.seam(m, [[x0, 13.92, 5.1], [x1, 13.92, 5.1]]);
}

// ---------------------------------------------------------------- hull and decks
function hull(m) {
    // Two boxes with the channel of the conveyor between them
    const floor = [[-24.9, 4.8], [-23, 3.66], [13.8, 3.66], [15.3, 5.1], [7.6, DECK - 0.06], [-24.9, DECK - 0.06]], box = [[-25, 4.8], [-23, 3.6], [13.8, 3.6], [15.4, 5.1], [15.4, DECK], [-25, DECK]];
    m.extrude('y', floor, -CHANNEL - 0.06, CHANNEL + 0.06, S.armourDark);
    m.both((s) => {
        m.extrude('y', box, CHANNEL, SIDE, S.armourDark);
        G.fender(m, { x0: -26, x1: 14.8, y0: SIDE, y1: EDGE, z: SHELF, front: 2.6, rear: 2.6, drop: 1.8, ribs: 9, brackets: 6, mat: S.team });
        if (!m.damaged || s < 0) G.mudFlap(m, -28.5, 11.9, SHELF - 1.7, 4.4, 3);
        // Bearings of the lifting arms, lugs of their cylinders
        small(m, () => {
            for (const y of [6.6, 11.4]) edged(m, 0.08, (bevel) => m.extrude('y', [[14.8, 9.6], [17.2, 9.9], [17.5, 11.2], [16.6, 12.1], [14.8, 11.6]], y - 0.45, y + 0.45, S.fitting, { bevel }));
        });
        tiny(m, () => { for (const y of [5.8, 7.2]) m.extrude('y', [[15.3, 5.6], [16.4, 5.9], [16.4, 7], [15.3, 7.6]], y - 0.2, y + 0.2, S.fitting); });
        G.towHook(m, 15.4, 8, 4.9 + 0.9, { shackle: true });
        G.seam(m, [[15.42, CHANNEL + 0.1, 5.1], [15.42, SIDE, 5.1], [15.42, SIDE, SHELF]]);
        G.studs(m, [15.4, 4.8, 9.2], [15.4, 8.6, 9.2], 5, [1, 0, 0]);
    });
    m.round(0.95, (n) => m.rod([TUBE[0], -14, TUBE[1]], [TUBE[0], 14, TUBE[1]], 0.95, YELLOW, { n: n + 3 }));
    stern(m);
}
// Tail of the frame: hinge of the bin, hitch, lamps, number.
function stern(m) {
    m.both((s) => {
        m.box(-25.2, 6.2, DECK, -3.6, 7.4, 12.2, S.armourDark);
        m.extrude('y', [[-28.7, 11.4], [-28.7, 12.6], [-28, 13], [-25.1, 12.1], [-24.9, 9]], 6.26, 7.34, S.armourDark);
        small(m, () => m.round(0.6, (n) => m.rod([BIN.hinge[0], 5.7, BIN.hinge[1]], [BIN.hinge[0], 7.9, BIN.hinge[1]], 0.6, S.iron, { n: n + 2 })));
        G.towHook(m, -25, 6.4, 7, { side: '-x' });
        G.tailLamp(m, -27.6, 12.6, 9.3, { w: 2 });
    });
    small(m, () => { m.box(-26, -1, 5.4, -24.9, 1, 7, S.fitting, { bevel: 0.1 }); m.box(-27.2, -0.7, 5.8, -26, 0.7, 6.1, S.iron); m.box(-27.2, -0.7, 6.6, -26, 0.7, 6.9, S.iron); m.rod([-26.7, 0, 5.5], [-26.7, 0, 7.3], 0.22, CHROME, { n: 6 }); });
    G.numberPlate(m, '-x', -25.04, -3.6, 9.2, '21-038');
}
// Boxes under the overhang of the bin: they close the space into which the ore sinks.
function lockers(m) {
    m.both((s) => {
        m.box(-26, 9.4, SHELF, -3.6, 10.6, 12.3, S.armourDark);
        const xs = [-26, -18.6, -11.2, -3.8];
        for (let i = 0; i < 3; i++) if (s < 0 || i) G.stowage(m, xs[i] + 0.1, 10.6, SHELF + 0.05, xs[i + 1] - 0.1, 14, 12.1, { lids: 1, mat: i === 1 ? S.teamDark : S.armour, ajar: [m.damaged && s < 0 && i === 2 ? 1 : 0] });
        // Spare shoes of the belts stand where the third box is missing
        if (s > 0) small(m, () => { for (let i = 0; i < 5; i++) { const x = -25.8 + i * 1.44; m.level(() => m.box(x, 10.7, SHELF + 0.1, x + 0.9, 13.9, 12, S.linkEnd), () => { m.box(x, 10.7, SHELF + 0.1, x + 0.62, 13.9, 12, S.linkEnd); m.box(x + 0.62, 10.7, 10.8, x + 0.95, 13.9, 11.2, S.grouser); }); } });
        if (s > 0) small(m, () => m.box(-26, 13.9, 11, -18.7, 14.1, 11.5, S.fitting));
    });
}

// ---------------------------------------------------------------- the head that cuts
const around = (r, a) => [DRUM.x + r * Math.cos(a), DRUM.z + r * Math.sin(a)];
function head(m) {
    const { x, z, r, y } = DRUM, curve = (q, a, b, n) => Array.from({ length: n + 1 }, (_, i) => around(q, a + ((b - a) * i) / n));
    const cover = (n, a, b, mat, y0 = -12.2, y1 = 12.2, lift = 0) => m.extrude('y', [...curve(HOOD.r + lift, a, b, n), ...curve(HOOD.r - 0.35, a, b, n).reverse()], y0, y1, mat, { crease: 30 });
    lod(m, () => cover(3, HOOD.from, HOOD.to, S.hazard), () => { cover(1, HOOD.from, 1.76, S.hazard); cover(4, 1.76, HOOD.to, YELLOW); }, () => { cover(2, HOOD.from, 1.76, S.hazard); cover(9, 1.76, HOOD.to, YELLOW); });
    // Blades that scrape the ground behind the drum and leave a gate for the conveyor in the middle
    const blade = [[19, 7.6], [19.42, 7.6], [19.8, 4.9], [20, 3.9], [20.7, 2.1], [21.9, 0.6], [21.4, 0.4], [20.2, 1.9], [19.5, 3.7], [19.3, 4.8]];
    m.both((s) => {
        m.core(() => m.extrude('y', blade.filter((_, i) => i % 2 === 0), 3.6, 12.2, WORN));
        m.detail(() => m.extrude('y', blade, 3.6, 12.2, WORN));
        arm(m, s);
        G.piston(m, [16.1, 6.5, 6.4], [20.1, 6.5, 8.9], 0.62, { share: 0.4 });
        small(m, () => { for (const q of [6, 7]) m.extrude('y', [[19.2, 8.2], [20.2, 8.3], [20.6, 9.4], [20, 10], [19.6, 9.2]], q - 0.16, q + 0.16, YELLOW); });
        G.hose(m, [[15.5, 7.6, 8.4], [16.6, 7.9, 9.2], [18, 7.5, 9.4], [18.6, 7, 8.4]], 0.15, S.hose, { fittings: true });
        // Bolted covers to look at the picks, eyes for the crane
        for (const q of [4.4, 9]) facing(m, [...at3(HOOD.r, 2.3, q)], [Math.cos(2.3), 0, Math.sin(2.3)], () => { edged(m, 0.06, (bevel) => m.box(-1.7, -1.3, -0.05, 1.7, 1.3, 0.16, YELLOW, { bevel })); G.studs(m, [-1.4, -1, 0.16], [1.4, -1, 0.16], 4); G.studs(m, [-1.4, 1, 0.16], [1.4, 1, 0.16], 4); });
        { const p = at3(HOOD.r, 2, 11.2); G.eye(m, ...p, [Math.cos(2), 0, Math.sin(2)], 0.5); }
    });
    breach(m, at3(HOOD.r, 2.05, -3.4), [Math.cos(2.05), 0, Math.sin(2.05)], 1.7, { mat: YELLOW, seed: 4, sink: 0.4, shards: 3 });
    m.extrude('y', [[19.3, 2.5], [19.5, 2.9], [20.9, 1.9], [21.9, 0.6], [21.4, 0.4]], -3.6, 3.6, WORN);
    sprinkler(m);
    G.cuttingDrum(m, { x, z, y0: -y, y1: y, r });
}
const at3 = (r, a, y) => { const [x, z] = around(r, a); return [x, y, z]; };
// Bent arm outside of the drum: box of plates, at its end the motor that turns it, hoses along its back.
function arm(m, s) {
    const shape = [[15.1, 10.2], [15.1, 11.8], [16.2, 12.5], [22, 12.3], [25, 10], [26.9, 6], [26.4, 3.7], [24.6, 3], [23.1, 4.1], [22.9, 6.6], [21.2, 9], [18.4, 10]];
    m.core(() => m.extrude('y', shape.filter((_, i) => i % 2 === 0 || i === 7), 12.4, 13.9, YELLOW));
    edged(m, 0.12, (bevel) => m.extrude('y', shape, 12.4, 13.9, YELLOW, { bevel }));
    small(m, () => {
        m.push().move(DRUM.x, 13.9, DRUM.z).rotX(-RIGHT);
        m.level(() => m.lathe(0, 0, [[1.9, 0], [1.6, 0.6]], S.fitting, { n: 8, bottom: null }), () => m.lathe(0, 0, [[2, 0], [1.96, 0.3], [1.5, 0.36], [1.44, 0.8], [0.8, 0.96]], S.fitting, { n: 12, bottom: null }));
        m.pop();
        m.round(1.2, (n) => m.push().move(TUBE[0], 13.9, TUBE[1]).rotX(-RIGHT).lathe(0, 0, [[1.3, 0], [1.24, 0.3], [0.5, 0.36]], S.fitting, { n: n + 2, bottom: null }).pop());
    });
    m.push().move(DRUM.x, 13.9, DRUM.z).rotX(-RIGHT); G.boltRing(m, 0, 0, 0.3, 1.74, 9, 0.15); m.pop();
    const way = [[15.6, 13, 12], [16.6, 13, 12.75], [22.2, 13, 12.5], [25, 13.05, 10.4], [26.5, 13.5, 7.6], [25.8, 14.6, 5.7]], torn = m.damaged && s > 0;
    G.hose(m, torn ? [...way.slice(0, 3), [23.4, 13.7, 12.9], [24, 14.8, 11.2]] : way, 0.15, S.hose);
    small(m, () => { for (const x of [18, 21.4]) m.box(x - 0.16, 12.7, 12.3, x + 0.16, 13.6, 12.94, S.fitting); });
    if (s > 0) scar(m, '+y', 20.4, 13.9, 11, 2.4, -0.3);
}
// Water against the dust: a pipe on the hood with a nozzle every half metre.
function sprinkler(m) {
    const p = (y, k = 0) => at3(HOOD.r + 0.5 + k, 1.62, y);
    small(m, () => { m.round(0.2, (n) => m.rod(p(-11), p(11), 0.19, S.pipe, { n: n + 1 })); for (let i = 0; i < 6; i++) { const y = -10 + i * 4; m.box(p(y)[0] - 0.2, y - 0.2, p(y)[2] - 0.6, p(y)[0] + 0.2, y + 0.2, p(y)[2], S.fitting); m.fine(() => m.rod(p(y + 0.9), at3(HOOD.r - 0.3, 1.42, y + 0.9), 0.16, S.brass, { n: 6 })); } });
    G.hose(m, [p(0), at3(HOOD.r + 1, 1.9, 0.6), at3(HOOD.r + 0.7, 2.5, 2.4), [18, 4.6, 8.4], [15.4, 4.9, 8]], 0.18, S.hose, { fittings: true });
}
function conveyor(m) {
    const [a, b] = CONVEYOR, at = (t, y, k) => { const l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = [(b[2] - a[2]) / l, 0, -(b[0] - a[0]) / l]; return [a[0] + (b[0] - a[0]) * t + n[0] * k, y, a[2] + (b[2] - a[2]) * t + n[2] * k]; };
    G.conveyor(m, a, b, 5.6, { name: 'conveyor', side: 1, pitch: 2.5 });
    m.both(() => small(m, () => {
        // Legs on the deck with a cross below the trough
        for (const t of [0.6, 0.84]) { const p = at(t, 3.3, -0.8); m.beam([p[0], 3.4, DECK], [p[0], 3.4, p[2]], 0.6, 0.6, S.fitting); m.fine(() => m.box(p[0] - 0.7, 2.8, DECK, p[0] + 0.7, 4, DECK + 0.18, S.fitting)); }
    }));
    small(m, () => { const p = at(0.72, 0, -0.85), q = at(0.84, 0, -4.6); m.beam([p[0], -3.3, p[2] - 2], [p[0], 3.3, p[2] - 0.2], 0.3, 0.3, S.fitting); m.beam([p[0] - 0.4, 3.3, p[2] - 2], [p[0] - 0.4, -3.3, p[2] - 0.2], 0.3, 0.3, S.fitting); });
    // Motor at the upper roller
    const top = at(0.98, 3.3, -0.4);
    small(m, () => { m.push().move(...top).rotX(-RIGHT); m.round(1, (n) => m.lathe(0, 0, [[0.9, 0], [0.8, 2.1], [0.5, 2.4]], S.fitting, { n: n + 1, bottom: null })); m.pop(); });
}

// ---------------------------------------------------------------- cab and gun
function cab(m) {
    const { x0, x1, y0, y1, z0, split, sill, top, front } = CAB, y = (y0 + y1) / 2, P = [[x0, z0], [x1, z0], [x1, sill], [front, top], [x0, top]], torn = m.damaged;
    m.box(x0 - 0.2, y0 - 0.1, DECK - 1.3, x1 + 0.1, y1 + 0.1, z0, S.armourDark);
    C.room(m, P, y0, y1, S.armour, { split, low: S.team });
    // Wind screen of two panes behind bars that keep the stones off
    const l = Math.hypot(front - x1, top - sill), n = [(top - sill) / l, 0, (x1 - front) / l];
    facing(m, [(x1 + front) / 2, y, (sill + top) / 2], n, () => {
        for (const u of [-2.4, 2.4]) C.pane(m, 'here', u, -0.1, 0, 4.2, 5.2, { mirror: u < 0 ? 2 : 1, broken: isWreck(m) || (torn && u > 0) });
        small(m, () => { for (let i = 0; i < 5; i++) m.level(() => m.rod([-4.9, -2.3 + i * 1.1, 0.7], [4.9, -2.3 + i * 1.1, 0.7], 0.15, S.fitting, { n: 3 }), () => m.rod([-4.9, -2.3 + i * 1.1, 0.7], [4.9, -2.3 + i * 1.1, 0.7], 0.13, S.fitting, { n: 5 })); for (const u of [-4.8, 0, 4.8]) { m.box(u - 0.17, -2.7, u ? 0 : 0.6, u + 0.17, 2.7, 0.84, S.fitting); m.fine(() => { for (const v of [-2.6, 2.6]) m.box(u - 0.14, v - 0.14, 0, u + 0.14, v + 0.14, 0.7, S.fitting); }); } });
        for (const u of [-2.4, 2.4]) G.wiper(m, 'here', u, -2.8, 0.05, 3.4, 0.5);
    });
    C.door(m, '-y', 4.8, 10.8, 12, 21.4, y0, { name: 'doorL', split, low: S.team, window: [16.8, 20.7], ajar: isWreck(m) ? 1.1 : 0, broken: isWreck(m) });
    C.pane(m, '-y', 12.2, y0, 18.7, 1.7, 3.8, { mirror: 0, broken: torn });
    C.pane(m, '+y', 8.4, y1, 18.7, 7.6, 3.8, { mirror: 1, broken: isWreck(m) });
    C.pane(m, '-x', x0, y, 19.4, 6, 2.6, { mirror: 3, broken: isWreck(m) });
    m.box(x0 - 0.7, y0 - 0.45, top - 0.1, front + 0.9, y1 + 0.45, top + 0.8, S.team, { bevel: 0.24 });
    m.detail(() => m.extrude('y', [[front + 0.8, top + 0.1], [front + 0.8, top + 0.6], [front + 2.2, top + 0.1], [front + 2.2, top - 0.05]], y0 - 0.2, y1 + 0.2, S.teamDark));
    // Lamps for work at night, beacon, mirror, bars to hold on to
    for (const u of [y0 + 0.6, y1 - 0.6]) G.headlamp(m, front + 1, u, top + 1.75, 0.68, { guard: false, broken: m.damaged && u < y });
    G.beacon(m, x0 + 0.7, y0 + 0.8, top + 0.8, 0.62);
    G.mirror(m, x1 - 0.7, y0, 17.6, { s: -1, reach: 1.1 });
    G.handle(m, [11.4, y0, 13.4], [11.4, y0, 16.4], [0, -0.6, 0]);
    scar(m, '-y', 7.6, y0 - 0.12, 13.2, 3, 0.3); scar(m, '+x', x1 + 0.02, y1 - 3, 13.2, 2.6, -0.5);
    G.studs(m, [x0 + 0.4, y0, 12], [x0 + 0.4, y0, 21.6], 9, [0, -1, 0]);
    G.headlamp(m, x1 + 0.9, y0 + 1.5, 13.2, 0.85);
    m.fine(() => seatOfDriver(m, y));
}
// What one sees through the panes: seat between two consoles with levers, gauges below the wind screen, a lamp at the ceiling.
function seatOfDriver(m, y) {
    const { x0, x1, z0, top } = CAB;
    G.seat(m, x0 + 4, y, z0 + 0.3);
    for (const s of [-1, 1]) { m.box(x0 + 3, y + s * 2.4 - 0.6, z0 + 0.4, x0 + 7, y + s * 2.4 + 0.6, z0 + 3.4, S.fitting, { bevel: 0.1 }); for (const k of [0, 1, 2]) G.lever(m, x0 + 4.6 + k * 0.8, y + s * 2.4, z0 + 3.4, 1.7 + (k & 1) * 0.3, { lean: k ? 0.2 : -0.1, knob: k & 1 ? S.redPaint : S.black }); }
    G.dashboard(m, x1 - 1.1, y, z0 + 2.4, { w: 7.4, h: 1.9 });
    m.push().move(x0 + 0.8, y - 3.4, z0 + 1).rotY(-RIGHT); G.tools(m, 'top', 0, 0, 0, ['extinguisher'], { clamps: false }); m.pop();
    m.box(x0 + 3.4, y - 0.7, top - 0.75, x0 + 5, y + 0.7, top - 0.45, S.warm);
}
// Turning post on the roof of the cab: hatch of the gunner, shield, two heavy machine guns that share a cradle.
function station(m) {
    const [x, y, z] = STATION;
    small(m, () => m.level(() => m.lathe(x, y, [[4, z - 0.05], [3.9, z + 0.36], [3.4, z + 0.4]], S.fitting, { n: 13, ...RING }), () => m.lathe(x, y, [[4.1, z - 0.05], [4.06, z + 0.16], [3.84, z + 0.22], [3.8, z + 0.42], [3.4, z + 0.44]], S.fitting, { n: 24, ...RING })));
    G.boltRing(m, x, y, z + 0.17, 3.95, 14, 0.12);
    // Through the roof the gunner climbs up from the cab
    m.push().move(x, y, z); m.detail(() => bore(m, circle(3.34, 14), -1.7, 0.36)); m.pop();
    m.part('turret', { parent: 'body', pivot: [x, y, z] });
    m.oneSided(() => lod(m, () => m.cyl(x, y, z + 0.4, z + 1.1, 3.6, 3.5, S.armour, { n: 8, bottom: null }), () => m.cyl(x, y, z + 0.42, z + 1.12, 3.64, 3.5, S.armour, { n: 13, bottom: null }), () => m.lathe(x, y, [[3.55, z + 0.42], [3.66, z + 0.5], [3.62, z + 1], [3.4, z + 1.12]], S.armour, { n: 24, bottom: null })));
    G.hatch(m, x - 1.1, y, z + 1.12, 2, { name: 'hatch0', inside: 'room', ajar: isWreck(m) ? 1.8 : 0 });
    const X = x + 2.7;
    m.push().move(0, y, z);
    m.both((s) => {
        const plate = [[1.5, 1], [3.5, 1], [3.7, 1.6], [3.7, 3.3], [3, 4.2], [1.5, 4.2]], wing = [[0, 1.4], [0, 3.3], [-1.8, 2.8], [-1.8, 1.2]];
        m.core(() => m.poly(plate.map(([a, b]) => [X + 0.26, a, b]), [1, 0, 0], S.armour));
        edged(m, 0.06, (bevel) => { m.extrude('x', plate, X, X + 0.26, S.armour, { bevel }); m.push().move(X + 0.1, 3.66, 0).rotZ(-0.5).extrude('y', wing, -0.13, 0.13, S.armour, { bevel: bevel * 0.8 }).pop(); });
        G.visionBlock(m, '+x', X + 0.26, 2.6, 3.1, 1.2, 0.5);
        small(m, () => { m.extrude('y', [[x + 1.3, 1], [x + 4, 1], [x + 3.3, 3], [x + 2.4, 3]], 1.22, 1.46, S.fitting); m.box(x + 0.9, 1.7, 1, x + 2.6, 3.3, 2.7, S.can); });
        G.bolts(m, [[X + 0.26, 3.3, 1.4], [X + 0.26, 3.3, 3], [X + 0.26, 1.8, 3.9]], [1, 0, 0]);
    });
    m.box(X, -1.5, 3.55, X + 0.26, 1.5, 4.2, S.armour);
    G.marking(m, '+x', X + 0.26, -2.6, 1.9, 1.3, { color: 'team:4.6' });
    m.pop();
    m.part('barrel', { parent: 'turret', pivot: [x + 2.8, y, z + 2.6] });
    m.push().move(x, y, z + 2.6);
    small(m, () => { m.box(1.2, -1.16, -0.72, 3.8, 1.16, -0.42, S.fitting); m.rod([2.8, -1.5, 0], [2.8, 1.5, 0], 0.2, CHROME, { n: 6 }); m.fine(() => { m.box(3.6, -0.12, 0.5, 3.8, 0.12, 1.5, S.fitting); m.push().move(3.7, 0, 1.7).rotY(RIGHT).torus(0, 0, 0, 0.42, 0.06, S.fitting, { n: 9, k: 3 }).pop(); }); });
    m.both(() => machineGun(m));
    m.pop();
}
// One of the two guns, 14.5 mm, in the frame of the trunnions: receiver, belt, cooling holes, flash hider.
function machineGun(m) {
    const Y = 0.62;
    m.core(() => m.rod([-0.4, Y, 0], [13.6, Y, 0], 0.36, S.iron, { n: 3 }));
    small(m, () => {
        m.box(-0.8, Y - 0.42, -0.46, 4.2, Y + 0.42, 0.44, S.iron, { bevel: 0.1 });
        m.box(-1.5, Y - 0.1, -0.3, -0.8, Y + 0.1, 0.36, S.handle);
        m.level(() => m.box(1.4, Y + 0.4, -0.1, 2.4, 2.4, 0.16, S.brass), () => { for (let i = 0; i < 6; i++) { const t = i / 5, v = 1.1 + t * 1.4, h = Math.sin(t * 2.4) * 0.4 - t * 0.5; m.push().move(1.1, v, h).rotY(RIGHT).lathe(0, 0, [[0.16, 0], [0.14, 1.2], [0, 1.6]], S.brass, { n: 4, ...RING }).pop(); } });
        m.push().move(4.2, Y, 0).rotY(RIGHT);
        m.level(() => m.lathe(0, 0, [[0.36, 0], [0.36, 3.2], [0.22, 3.4], [0.22, 8.2], [0.4, 9.2], [0.4, 9.5]], S.iron, { n: 6, bottom: null, top: S.gloom, bands: [S.jacket] }), () => m.lathe(0, 0, [[0.4, 0], [0.4, 0.3], [0.35, 0.36], [0.35, 3.3], [0.24, 3.5], [0.19, 8.1], [0.3, 8.3], [0.42, 9.3], [0.36, 9.5], [0.16, 9.5], [0.16, 8.8]], S.iron, { n: 9, bottom: null, top: S.gloom, bands: [S.iron, S.iron, S.jacket] }));
        m.pop();
    });
    m.point('muzzle', 13.7, Y, 0);
}

// ---------------------------------------------------------------- engine
function power(m) {
    const { x0, x1, y0, y1, z0, z1 } = ENGINE, y = (y0 + y1) / 2, front = 16.8;
    m.box(x0 - 3.8, y0 - 0.2, DECK - 1.3, x1 + 0.6, y1 + 0.1, z0 + 0.3, S.armourDark);
    m.extrude('y', [[x0, z0 + 0.3], [x1, z0 + 0.3], [x1, front], [x1 - 1.4, z1], [x0, z1]], y0, y1, S.armour);
    // The radiator looks to the front, the fan blows up
    onto(m, '+x', x1, y, 14.2, () => { G.engineGrille(m, -3.8, -1.9, 3.8, 1.9, 0, { across: 'x', pitch: 0.62, bars: 2, deep: 1.4 }); });
    G.fanGrille(m, 8.6, y + 1.4, z1, 2.7);
    small(m, () => { m.box(x0 + 0.5, y0 + 0.5, z1 - 0.05, x0 + 4.6, y1 - 0.5, z1 + 0.22, S.team, { bevel: 0.08 }); });
    G.handle(m, [x0 + 1.6, y - 2.6, z1 + 0.22], [x0 + 1.6, y - 1, z1 + 0.22], [0, 0, 0.5]); G.studs(m, [x0 + 0.8, y0 + 0.8, z1 + 0.22], [x0 + 0.8, y1 - 0.8, z1 + 0.22], 6);
    // Air filter with its rain cap
    small(m, () => m.level(() => m.lathe(11.2, y0 + 1.4, [[0.8, z1 - 1.3], [0.8, z1 + 1.4], [1.3, z1 + 1.5], [1.2, z1 + 2], [0, z1 + 2.4]], S.fitting, { n: 8, ...RING }), () => m.lathe(11.2, y0 + 1.4, [[0.9, z1 - 1.3], [0.84, z1 + 1.4], [1.36, z1 + 1.44], [1.36, z1 + 1.9], [0.9, z1 + 2.3], [0, z1 + 2.4]], S.fitting, { n: 15, ...RING })));
    for (const [a, b] of [[x0 + 0.5, x0 + 5.6], [x0 + 5.9, x1 - 1.5]]) (m.damaged && (a > 5 || isWreck(m)) ? engineBay : sideDoor)(m, a, b, z0 + 1, front - 0.2, y1);
    breach(m, [x0 + 9.4, y - 1.6, z1], 'top', 1.4, { seed: 2, shards: 4 });
    G.exhaust(m, [[x0 + 2.2, y1 - 1.7, z1], [x0 + 2.2, y1 - 1.7, z1 + 6], [x0 + 1.2, y1 - 1.7, z1 + 7.4]], 0.72, { shield: !m.damaged });
    if (!isWreck(m)) G.aerial(m, x0 + 1.2, y0 + 1, z1 + 0.22, m.damaged ? 8 : 17, { lean: m.damaged ? 0.3 : 0.03 });
    G.headlamp(m, x1 + 0.9, y1 - 1.3, 12.9, 0.85, { broken: m.damaged });
    tank(m);
}
// Door of the engine room with pressed air slits, hinges and turning locks.
function sideDoor(m, x0, x1, z0, z1, y) {
    small(m, () => m.box(x0, y - 0.05, z0, x1, y + 0.16, z1, S.armour));
    onto(m, '+y', (x0 + x1) / 2, y + 0.16, (z0 + z1) / 2, () => {
        const w = (x1 - x0) / 2, h = (z1 - z0) / 2;
        small(m, () => { for (let i = 0; i < 4; i++) { const v = -h + 0.7 + i * 0.72; m.extrude('x', [[v, 0], [v + 0.5, 0], [v + 0.06, 0.26]], -w + 0.8, w - 0.8, S.armour, { sides: [S.gloom, S.armour, S.gloom] }); } });
        for (const u of [-w + 0.4, w - 0.4]) small(m, () => m.box(u - 0.2, h - 1.1, 0, u + 0.2, h - 0.5, 0.2, S.fitting));
        G.handle(m, [-0.6, h - 0.8, 0], [0.6, h - 0.8, 0], [0, 0, 0.3], S.fitting, 0.09);
    });
}
// Without its door one sees the engine: heads of the cylinders in a row, the pipe that gathers the exhaust.
function engineBay(m, x0, x1, z0, z1, y) {
    onto(m, '+y', (x0 + x1) / 2, y, (z0 + z1) / 2, () => {
        const w = (x1 - x0) / 2, h = (z1 - z0) / 2, wall = (d) => square(w + d, h + d);
        m.detail(() => bore(m, square(w, h), -0.6, 0.3));
        small(m, () => {
            shell(m, wall, [[0.3, 0], [0.24, 0.12], [0, 0.1], [0, -2.4]], S.armourDark, { mats: (row) => (row === 3 ? S.gloom : S.armourDark) });
            m.poly(square(w, h).map(([a, b]) => [a, b, -2.4]), [0, 0, 1], S.gloom);
            for (let i = 0; i < 3; i++) { const u = -w + ((i + 0.5) * 2 * w) / 3; m.box(u - 0.62, -h, -2.3, u + 0.62, h * 0.2, -0.9, S.iron, { bevel: 0.2 }); }
            m.rod([-w, h * 0.5, -1.5], [w, h * 0.5, -1.5], 0.36, S.rust ?? S.iron, { n: 6, open: true, bottom: null });
        });
    });
}
// Fuel behind the engine: tank with round edges, two straps, cap and hose.
function tank(m) {
    const [x0, x1, y0, y1, z0, z1] = [-2.7, 0.5, 5.4, 14.1, DECK + 0.3, 16.6];
    m.core(() => m.box(x0, y0, z0, x1, y1, z1, S.team));
    small(m, () => {
        m.level(() => m.box(x0, y0, z0, x1, y1, z1, S.team, { bevel: 0.5 }), () => m.rounded(x0, y0, z0, x1, y1, z1, 0.7, S.team, { n: 2, edge: 0.6, steps: 2 }));
        for (const y of [7.2, 12.2]) m.box(x0 - 0.08, y - 0.24, z0, x1 + 0.08, y + 0.24, z1 + 0.08, S.fitting, { bevel: 0.08 });
        m.round(0.7, (n) => m.lathe(-1.1, 9.8, [[0.75, z1 - 0.02], [0.72, z1 + 0.24], [0.56, z1 + 0.26], [0.52, z1 + 0.5]], S.fitting, { n: n + 2, bottom: null }));
    });
}

// ---------------------------------------------------------------- the bin
/** Everything that tips with the bin is drawn in its frame: turned by `tip` around the hinge at the rear. */
function tipped(m, tip, fn) { m.push().move(BIN.hinge[0], 0, BIN.hinge[1]).rotY(-tip).move(-BIN.hinge[0], 0, -BIN.hinge[1]); fn(); m.pop(); }
function bin(m, { tip = 0, gate = 0, ore = {} } = {}) {
    const { x0, x1, y, z0, z1 } = BIN, t = 0.6, notch = 20.6, ribs = 6, step = (x1 - x0 - 2) / (ribs - 1);
    tipped(m, tip, () => {
        m.box(x0 + 1, -y, z0, x1, y, z0 + 1.1, S.armourDark, { top: WORN });
        m.both((s) => {
            m.box(x0 + 1, y - t, z0 + 1.1, x1, y, z1, S.armour, { back: WORN });
            bent(m, m.damaged && s > 0 ? 0.5 : 0, () => m.box(x0 + 0.5, y - 0.9, z1, x1 + 0.4, y + 0.6, z1 + 1.1, S.team, { bevel: 0.26 }), { seed: 5 });
            m.detail(() => {
                for (let i = 0; i < ribs; i++) { const x = x0 + 1.5 + i * step; edged(m, 0.1, (bevel) => m.extrude('y', [[x - 0.5, z0 - 0.1], [x + 0.5, z0 - 0.1], [x + 0.5, z1], [x - 0.5, z1]], y - 0.1, y + 0.56, S.armour, { bevel })); }
                m.box(x0 + 1, y, z0 - 0.1, x1 + 0.1, y + 0.4, z0 + 1, S.armourDark);
            });
            // Front wall, lower where the belt comes in
            m.box(x1 - t, CHANNEL - 0.4, z0 + 1.1, x1, y - t, z1, S.armour, { back: WORN });
            m.box(x1 - 1, CHANNEL - 0.6, z1, x1 + 0.4, y - 0.9, z1 + 1.1, S.team, { bevel: 0.26 });
            G.marking(m, '+y', x0 + 1.5 + step * 2.5, y, 19.4, 3.4, { text: '21', color: 'ink:4' });
            G.piston(m, [-1.9, 6.4, DECK], [x1 + 0.7, 6.4, z0 + 1.6], 0.75, { share: 0.2 });
        });
        m.box(x1 - t, -CHANNEL + 0.4, z0 + 1.1, x1, CHANNEL - 0.4, notch, S.armour, { back: WORN });
        m.texels(12, () => small(m, () => onto(m, '-y', x0 + 1.5 + step * 3.5, -y, 17.6, () => m.poly([[-1.75, -2.3, 0.05], [1.75, -2.3, 0.05], [1.75, 2.3, 0.05], [-1.75, 2.3, 0.05]], [0, 0, 1], TALLY, [[0, 0], [3.5, 0], [3.5, 4.6], [0, 4.6]], [3.5, 4.6]))));
        breach(m, [x0 + 1.5 + step * 3.5, y, 18.4], '+y', 2, { mat: S.armour, thick: 1.3, seed: 3, shards: 4 }); breach(m, [x0 + 1.5 + step * 1.5, -y, 20], '-y', 1.4, { mat: S.armour, seed: 7, shards: 3 });
        scar(m, '+y', x0 + 1.5 + step * 1.5, y, 16.2, 3, -0.4);        tailgate(m, gate);
        G.heap(m, x0 + 1.05, -y + t, x1 - t, y - t, 20.6, { deep: 11, high: 3.2, lumps: 40, ...ore });
    });
}
// Flap at the rear, hung from above, held by two claws below.
function tailgate(m, angle) {
    const { x0, y, z0, z1 } = BIN, hinge = [x0 + 0.5, z1 + 0.4];
    m.push().move(hinge[0], 0, hinge[1]).rotY(angle).move(-hinge[0], 0, -hinge[1]);
    // Torn off its left hook
    if (isWreck(m)) m.move(-0.3, 12.6, z1).rotY(0.06).rotX(0.24).move(0, -12.6, -z1);
    m.box(x0, -y + 0.3, z0 - 0.4, x0 + 1, y - 0.3, z1 + 0.2, S.armour, { side: WORN });
    m.detail(() => {
        for (const u of [-10.8, -5.4, 0, 5.4, 10.8]) m.box(x0 - 0.7, u - 0.55, z0 - 0.4, x0, u + 0.55, z1, S.armour);
        m.box(x0 - 0.45, -y + 0.3, z0 - 0.5, x0, y - 0.3, z0 + 1, S.hazard);
        m.box(x0 - 0.3, -y + 0.3, z1 - 0.8, x0, y - 0.3, z1 + 0.2, S.team);
    });
    m.both(() => small(m, () => { m.box(x0 - 0.5, y - 2, z1 - 0.6, x0 + 1.4, y - 1.2, z1 + 1.4, S.fitting); m.round(0.4, (n) => m.rod([hinge[0], y - 2.3, hinge[1]], [hinge[0], y - 0.9, hinge[1]], 0.42, S.iron, { n: n + 2 })); }));
    G.marking(m, '-x', x0, 2.7, 17.8, 3, { text: '21', color: 'ink:4' }); scar(m, '-x', x0, 8, 19, 3.2, 0.5);
    m.pop();
}

// ---------------------------------------------------------------- what people have left here
function deck(m) {
    // Rail, ladder and grips on the way of the crew
    const rail = (dent) => { for (const x of [-2.7, 2.9]) m.rod([x, -14.1, DECK], [x, -14.1, DECK + 7.6], 0.17, YELLOW, { n: 5 }); for (const z of [3.8, 7.6]) m.pipe([[-2.7, -14.1, DECK + z], [0.2, -14.1 - dent, DECK + z - dent * 0.8], [2.9, -14.1, DECK + z]], 0.17, YELLOW, { n: 5 }); };
    small(m, () => rail(m.damaged ? 1.3 : 0));
    m.box(-3, -14.3, DECK - 1.3, 3.2, -8.9, DECK, S.armourDark, { top: S.fitting });
    G.ladder(m, '-y', 7.8, -14.5, 1.6, 2.8, 9.4, { mat: YELLOW, off: 0.6 });
    picks(m, -2.4, -13.2, DECK);
    helmet(m, CAB.x0, -7.2, 16.4);
    // What fell off the belt lies on the deck below it and on the fender
    small(m, () => { for (const [x, y, z, r] of [[-1.4, -4.6, DECK, 0.62], [0.2, -5.2, DECK, 0.4], [1.7, -4.9, DECK, 0.5], [15.6, 10.6, SHELF + 0.05, 0.45], [2.4, -7, DECK, 0.36], [-23.4, -13.4, 12.15, 0.42]]) G.nugget(m, x, y, z + r * 0.3, r, Math.round(x * 7), S.ore, 'plain'); });
}
// Miner's helmet with its lamp, hung on a hook at the rear wall of the cab.
function helmet(m, x, y, z) {
    small(m, () => {
        m.push().move(x - 0.12, y, z).rotY(-RIGHT + 0.16);
        m.level(() => m.lathe(0, 0, [[1.15, 0], [0.95, 0.5], [0, 0.95]], HELMET, { n: 7, ...RING }), () => m.lathe(0, 0, [[1.24, 0], [1.2, 0.08], [0.98, 0.12], [0.9, 0.55], [0.5, 0.92], [0, 1]], HELMET, { n: 12, ...RING, smooth: true }));
        m.push().move(0.96, 0, 0.42).rotY(RIGHT - 0.4).lathe(0, 0, [[0.3, 0], [0.32, 0.3], [0, 0.32]], S.fitting, { n: 6, ...RING, bands: [S.fitting, S.lens] }).pop();
        m.pop();
    });
}
// Crate with new picks beside the walkway.
function picks(m, x, y, z) {
    const w = 4.6, d = 3, h = 1.9, at = (i) => [x + 0.8 + (i % 4), y + 0.8 + Math.floor(i / 4) * 1.3], pick = () => m.level(() => m.lathe(0, 0, [[0.4, 0], [0, 1.8]], S.pick, { n: 4, bottom: null }), () => m.lathe(0, 0, [[0.4, 0], [0.26, 1], [0, 1.8]], S.pick, { n: 6, ...RING }));
    // Of the crate nothing is left after the fire, the picks lie about
    if (isWreck(m)) { small(m, () => { for (let i = 0; i < 7; i++) m.push().move(...at(i), z + 0.3).rotZ(i * 2.1).rotY(RIGHT) && pick().pop(); }); return; }
    m.core(() => m.box(x, y, z, x + w, y + d, z + h, S.handle));
    small(m, () => {
        m.box(x, y, z, x + w, y + d, z + 0.8, S.handle, { top: S.gloom });
        for (const [a, b, c, e] of [[0, 0, w, 0.22], [0, d - 0.22, w, d], [0, 0.22, 0.22, d - 0.22], [w - 0.22, 0.22, w, d - 0.22]]) m.box(x + a, y + b, z + 0.8, x + c, y + e, z + h, S.handle);
        for (let i = 0; i < 7; i++) m.push().move(...at(i), z + 0.8).rotY((hash(i, 1, 4) - 0.5) * 0.6) && pick().pop();
    });
}

// Ore runs out through the hole in the wall, and of a wreck through the gate that hangs askew: there it lies on the ground.
function spill(m) {
    const x = BIN.x0 + 1.5 + ((BIN.x1 - BIN.x0 - 2) / 5) * 3.5, lump = (i, a, b, c, r) => G.nugget(m, a, b, c, r, i, S.ore, i % 3 ? true : 'plain'), q = (i, k) => hash(i, k, 21) - 0.5;
    if (m.damaged) small(m, () => { for (let i = 0; i < 5; i++) lump(i, x + q(i, 1) * 2.4, 14.1 + q(i, 2) * 0.5, 17.2 + Math.abs(q(i, 1)) * 0.8 + (i % 2) * 0.5, 0.6 + q(i, 3) * 0.4); });
    if (!isWreck(m)) return;
    for (const [cx, cy, r, h] of [[-32.4, -7.6, 6.2, 3.4], [x, 17.4, 3.4, 1.5]]) {
        m.oneSided(() => m.level(() => m.lathe(cx, cy, [[r, -0.1], [r * 0.45, h * 0.62], [0, h]], S.ore, { n: 9, ...RING }), () => {}));
        small(m, () => { for (let i = 0; i < 12; i++) { const a = i * 2.4, d = r * (0.3 + 0.8 * hash(i, 5, 4)); lump(i, cx + d * Math.cos(a), cy + d * Math.sin(a), Math.max(0.1, h * (1 - d / r) - 0.2), 0.5 + hash(i, 6, 4) * 0.6); } });
    }
}

export function miner(m, { tip = 0, gate = 0, ore } = {}) {
    undercarriage(m);
    hull(m);
    lockers(m);
    head(m);
    conveyor(m);
    deck(m);
    cab(m);
    power(m);
    bin(m, { tip, gate, ore });
    spill(m);
    m.part('body');
    m.point('smoke', 8, 9.6, 18).point('fire', 8, 11, 17).point('fire', 10, -9, 15).point('wound', 6, 14, 14).point('wound', -14, -14, 17).point('door', 7.8, -18, 0);
    m.both(() => m.point('tow', 16, 8, 5.8).point('dust', -23, 11.9, 0.2).point('trail', -17, 11.9, 0));
    m.both(() => m.point('tow', -26, 6.4, 7));
    station(m);
}
