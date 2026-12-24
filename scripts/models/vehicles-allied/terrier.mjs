// Terrier, infantry fighting vehicle of the blue side: 5.5 x 2.6 x 2.5 m, a box of welded light armour on five wheels a side. Driver and engine sit in front, six soldiers
// behind them; they fire through the ports in the sides and leave over the ramp. One ring in the roof takes four turrets by turns (terrierTurrets.mjs). Units of 12.5 cm.
import { S, bore, facing, lod, onto, slope, small, tiny } from '../lib/gear.mjs';
import { breach, scar } from '../lib/wreck.mjs';
import { A, U, pierced } from '../lib/allied.mjs';
import { crate, duffel, helmet, hub, nightLamp, shackle, sign, sitter } from './fittings.mjs';
import { turrets } from './terrierTurrets.mjs';

const RIGHT = Math.PI / 2, RING = { open: true, bottom: null };
const BELLY = 3.1, FLOOR = 3.5, INNER = 6.9, SHELF = 8.5, WAIST = 12, ROOF = 14.6, WIDE = 10.2, TOP = 8.9, STERN = -20.2, NOSE = 21.2, BROW = 13.4;
const MOUNT = [-3, 0, ROOF + 0.46], WHEELS = [10.9, 4.9, -1.1, -7.1, -13.1], WHEEL = 2.5;
const RAMP = { x: STERN - 0.05, z: 3.9, y: 5.3, h: 9.5 }, ROOM = { x0: STERN + 0.4, x1: 3, low: 6.5, shelf: 8.9, wide: 9.9, waist: 11.9, top: 8.5, z: 14.2 };
const isWreck = (m) => m.state === 'wreck';

// The front from below: up to the nose, along the slanted plate to the roof.
const bow = (z) => (z < 7.4 ? 15.6 + ((z - BELLY) * (NOSE - 15.6)) / (7.4 - BELLY) : z < SHELF ? NOSE : NOSE - ((z - SHELF) * (NOSE - BROW)) / (ROOF - SHELF));
// The upper strip of the sides leans inwards; u = way up from its lower edge.
const RISE = Math.hypot(WIDE - TOP, ROOF - WAIST), LEAN = [0, (ROOF - WAIST) / RISE, (WIDE - TOP) / RISE];
const slant = (x, u, out = 0) => [x, WIDE - (WIDE - TOP) * (u / RISE) + LEAN[1] * out, WAIST + (ROOF - WAIST) * (u / RISE) + LEAN[2] * out];
const onSlant = (m, x, u, fn) => facing(m, slant(x, u), LEAN, fn);

// ---------------------------------------------------------------- hull
function tub(m) {
    const across = (a, b, y0, y1, n, mat) => m.poly([[a[0], -y0, a[1]], [a[0], y0, a[1]], [b[0], y1, b[1]], [b[0], -y1, b[1]]], n, mat);
    m.both(() => {
        m.poly([[STERN, 3.8], [-19.2, BELLY], [15.6, BELLY], [NOSE, 7.4], [NOSE, SHELF], [STERN, SHELF]].map(([x, z]) => [x, INNER, z]), [0, 1, 0], A.armourDark);
        m.poly([[STERN, INNER, SHELF], [NOSE, INNER, SHELF], [NOSE, WIDE, SHELF], [STERN, WIDE, SHELF]], [0, 0, -1], A.armourDark);
        m.poly([[STERN, WIDE, SHELF], [NOSE, WIDE, SHELF], [bow(WAIST), WIDE, WAIST], [STERN, WIDE, WAIST]], [0, 1, 0], A.armour);
        m.poly([[STERN, WIDE, WAIST], [bow(WAIST), WIDE, WAIST], [BROW, TOP, ROOF], [STERN, TOP, ROOF]], LEAN, A.armour);
        U.seam(m, [[STERN, WIDE, WAIST], [bow(WAIST), WIDE, WAIST], [NOSE, WIDE, SHELF]], 0.1);
        U.seam(m, [[STERN, TOP, ROOF], [BROW, TOP, ROOF], [bow(WAIST), WIDE, WAIST]], 0.1);
    });
    across([-19.2, BELLY], [15.6, BELLY], INNER, INNER, [0, 0, -1], A.armourDark);
    across([STERN, 3.8], [-19.2, BELLY], INNER, INNER, [-1, 0, -1], A.armourDark);
    across([15.6, BELLY], [NOSE, 7.4], INNER, INNER, [1, 0, -1], A.armourDark);
    across([NOSE, 7.4], [NOSE, SHELF], INNER, INNER, [1, 0, 0], A.armour);
    across([STERN, 3.8], [STERN, SHELF], INNER, INNER, [-1, 0, 0], A.armour);
    across([STERN, ROOF], [BROW, ROOF], TOP, TOP, [0, 0, 1], A.armour);
    const face = (x, n) => m.poly([[SHELF, WIDE], [WAIST, WIDE], [ROOF, TOP], [ROOF, -TOP], [WAIST, -WIDE], [SHELF, -WIDE]].map(([z, y]) => [x(z), y, z]), n, A.armour);
    face(bow, [ROOF - SHELF, 0, NOSE - BROW]);
    face(() => STERN, [-1, 0, 0]);
    U.weld(m, [BROW, -TOP, ROOF], [BROW, TOP, ROOF], 0.11);
}
// Plates bolted before the sides against splinters. The wreck and the damaged one have lost some.
function tiles(m, s) {
    const z0 = SHELF + 0.15, z1 = WAIST - 0.2, y = WIDE - 0.05, step = 6.86;
    for (let i = 0; i < 5; i++) {
        const a = -19.4 + i * step + 0.07, b = a + step - 0.14, last = i === 4, mat = i % 2 ? A.team : A.sheet, edge = last ? [[a, z0], [19.7, z0], [15.7, z1], [a, z1]] : [[a, z0], [b, z0], [b, z1], [a, z1]], mid = (a + b) / 2;
        if (m.damaged && (s > 0 ? i === 1 : isWreck(m) && i === 3)) { U.bolts(m, [a + 0.8, b - 0.8].flatMap((x) => [z0 + 0.6, z1 - 0.6].map((z) => [x, WIDE, z])), [0, 1, 0], 0.2, S.fitting); continue; }
        m.push();
        if (m.damaged && s < 0 && i === 2) m.move(mid, y, z1).rotY(0.09).rotX(0.12).move(-mid, -y, -z1);
        m.core(() => m.extrude('y', edge, y, y + 0.5, mat));
        small(m, () => m.extrude('y', edge, y, y + 0.5, mat, { bevel: 0.14 }));
        U.bolts(m, [a + 0.8, last ? 15 : b - 0.8].flatMap((x) => [z0 + 0.6, z1 - 0.6].map((z) => [x, y + 0.5, z])), [0, 1, 0], 0.17);
        if (i === 3) sign(m, [mid, y + 0.5, (z0 + z1) / 2], [0, 1, 0], 2.7, {});
        if (i === 1) sign(m, [mid, y + 0.5, (z0 + z1) / 2], [0, 1, 0], 2.1, { text: '31' });
        m.pop();
    }
    if (s > 0) breach(m, [-10.2, WIDE, 10.1], '+y', 1.7, { seed: 4 }); else scar(m, '-y', 11.6, -WIDE - 0.45, 10.2, 3, 0.3);
}
// Ball in the slanted strip through which a rifle looks, a block of glass above it.
function port(m, x, k) {
    onSlant(m, x, 0.95, () => {
        small(m, () => m.level(() => m.lathe(0, 0, [[1, -0.05], [0.84, 0.3]], A.castDark, { n: 7, bottom: null }), () => { m.lathe(0, 0, [[1.06, -0.05], [0.98, 0.24], [0.8, 0.3], [0.6, 0.14]], A.cast, { n: 11, ...RING }); m.dome(0, 0, 0.1, 0.62, 0.6, S.fitting, { n: 8, rows: 2 }); }));
        m.detail(() => m.level(() => { m.box(-0.9, 1.1, -0.05, 0.9, 1.9, 0.18, S.fitting); m.poly([[-0.7, 1.26, 0.2], [0.7, 1.26, 0.2], [0.7, 1.74, 0.2], [-0.7, 1.74, 0.2]], [0, 0, 1], S.optic); }, () => U.visionBlock(m, 'here', 0, 1.5, 0, 1.5, 0.5)));
        tiny(m, () => m.push().rotY(0.1 * k).rotX(0.16 + 0.05 * k).lathe(0, 0, [[0.2, 0.3], [0.2, 0.8], [0.12, 0.85], [0.12, 1.1], [0.17, 1.12], [0.17, 1.35]], S.iron, { n: 5, bottom: null, top: S.gloom }).pop());
    });
}
function sides(m, s) {
    tiles(m, s);
    for (const [k, x] of [-15.4, -10.1, -4.8].entries()) port(m, x, k - 1);
    if (s > 0) U.towCable(m, [slant(12.6, 0.5, 0.2), slant(9, 0.45, 0.18), slant(2.4, 0.5, 0.18), slant(0.4, 1.1, 0.18), slant(1.4, 1.9, 0.18), slant(5, 2, 0.18), slant(10.6, 1.9, 0.2)], { r: 0.17, mat: S.fitting });
    else if (!isWreck(m)) onSlant(m, 1.2, 0.8, () => U.tools(m, 'here', 0, 0, 0, ['shovel', 'axe'], { gap: 1.25 }));
    m.fine(() => { for (const x of [11.6, -17.4]) U.eye(m, x, 8.2, ROOF, [0, 0, 1], 0.45); });
}
// Slanted plate in front: board against waves on its hinges, lamps in their guards, hatch over the gear box.
function glacis(m) {
    slope(m, [BROW, ROOF], [NOSE, SHELF], (l) => {
        // One hinge has given way: the board stands off at that side
        m.push(); if (m.damaged) m.move(l - 0.7, -7.4, 0.3).rotX(0.12).rotY(-0.06).rotZ(0.05).move(0.7 - l, 7.4, -0.3);
        m.core(() => m.box(3.3, -7.4, 0.1, l - 0.7, 7.4, 0.8, A.team));
        small(m, () => {
            m.prism([[3.3, -6.6], [4.1, -7.4], [l - 0.7, -7.4], [l - 0.7, 7.4], [4.1, 7.4], [3.3, 6.6]], 0.25, 0.8, A.team, { bevel: 0.16 });
            for (const y of [-4.9, 4.9]) m.box(3.7, y - 0.24, 0.75, l - 1, y + 0.24, 1.05, A.team, { bevel: 0.1 });
        });
        sign(m, [6.1, 0, 0.8], [0, 0, 1], 4, { back: true });
        m.pop();
        m.both(() => { small(m, () => m.box(l - 1.1, 5.4, -0.05, l - 0.3, 6.6, 0.5, S.fitting)); small(m, () => m.rod([1.2, 6.9, 0.2], [4.6, 6.9, 0.85], 0.2, S.bright, { n: 5 })); });
        small(m, () => m.box(0.7, 0.9, -0.05, 2.9, 6.2, 0.2, A.sheet, { bevel: 0.08 }));
        U.studs(m, [0.95, 1.2, 0.2], [0.95, 5.9, 0.2], 5); U.studs(m, [2.65, 1.2, 0.2], [2.65, 5.9, 0.2], 5);
    });
    m.both((s) => {
        const x = 19, z = SHELF + (NOSE - x) * (ROOF - SHELF) / (NOSE - BROW);
        small(m, () => m.box(x - 1, 8, z - 0.4, x + 0.7, 10, z + 0.55, A.armour, { bevel: 0.12 }));
        U.headlamp(m, x, 9, z + 1.5, 0.78, { broken: m.damaged && s > 0 });
        nightLamp(m, x + 0.4, 7.85, z + 0.75);
        shackle(m, '+x', NOSE, 4.6, 7.95);
        m.point('tow', NOSE + 0.6, 4.6, 7.4);
    });
    U.numberPlate(m, '+x', NOSE + 0.04, 0, 7.95, '40-318', { h: 0.7 });
}
function deck(m) {
    U.engineGrille(m, 5.9, 1.1, 12.4, 7.9, ROOF, { across: 'y', pitch: 0.8, deep: 1.8, mat: A.armour, frame: A.armour });
    U.exhaust(m, [[4, 6.4, ROOF - 0.3], [4, 6.4, ROOF + 0.55], [3.3, 7.9, ROOF + 0.6], [2.6, 9.7, 14.6]], 0.56, { shield: false });
    // Race of the turrets
    small(m, () => m.round(5, (n) => m.lathe(MOUNT[0], 0, [[5.3, ROOF - 0.05], [5.1, ROOF + 0.3], [4.5, ROOF + 0.4], [0, ROOF + 0.4]], S.fitting, { n, bottom: null })));
    U.boltRing(m, MOUNT[0], 0, ROOF + 0.33, 4.85, 14, 0.14);
    // Ventilator of the compartment
    small(m, () => m.round(1.1, (n) => m.lathe(-11.6, -6.9, [[0.9, ROOF - 0.05], [0.9, ROOF + 0.4], [1.3, ROOF + 0.45], [1.2, ROOF + 0.7], [0, ROOF + 0.95]], A.cast, { n, ...RING })));
    const ajar = isWreck(m) ? 1.7 : m.damaged ? 0.5 : 0;
    U.hatch(m, -13.9, 0, ROOF, [5.2, 7.4], { name: 'hatch0', inside: 'room', deep: 0.42, mat: A.team, rim: A.armour, ajar, handle: false });
    // From afar no room lies below it, only this lid
    m.detail(() => m.level(() => m.poly([[-17, -4.2, ROOM.z - 0.1], [-10.8, -4.2, ROOM.z - 0.1], [-10.8, 4.2, ROOM.z - 0.1], [-17, 4.2, ROOM.z - 0.1]], [0, 0, -1], isWreck(m) ? S.gloom : S.inside), () => {}));
    if (!ajar) { m.part('hatch0'); sign(m, [-13.9, 0, ROOF + 0.76], [0, 0, 1], 3.6); m.part('body'); }
    U.hatch(m, 9.3, -4.2, ROOF, 2.1, { name: 'hatch2', deep: 8, ajar: isWreck(m) ? 1.5 : 0 });
    for (const a of [-1.15, -0.4, 0.4, 1.15]) U.periscope(m, 9.3 + 3.15 * Math.cos(a), -4.2 + 3.15 * Math.sin(a), ROOF - 0.05, a, 0.9);
    U.aerial(m, -18.7, 7.2, ROOF, 18, { lean: 0.05 });
}

// ---------------------------------------------------------------- rear: ramp, tanks, the room behind it
// What the soldiers have tied on top of the tanks, which end at the height z. It burns with the vehicle.
function luggage(m, s, z) {
    if (s > 0) { duffel(m, [-21.4, 6.2, z + 0.8], [-21.4, 10.3, z + 0.8], 1.05); duffel(m, [-19.1, 5.4, ROOF + 0.85], [-19.1, 1.6, ROOF + 0.85], 0.9, A.blanket); }
    else { U.jerrycan(m, -21.4, 9.1, z, 0, S.can, { strap: false }); crate(m, -22.5, 6.5, z, -20.4, 8.2, z + 1.9); }
}
function stern(m, s) {
    const [x0, x1, y0, y1, z0, z1] = [-22.7, STERN + 0.05, 6.5, 10.1, 5.4, 12.4];
    m.core(() => m.box(x0, y0, z0, x1, y1, z1, A.sheet));
    small(m, () => {
        m.extrude('y', [[x1, z0], [x0 + 0.8, z0], [x0, z0 + 0.8], [x0, z1 - 0.8], [x0 + 0.8, z1], [x1, z1]], y0, y1, A.sheet, { bevel: 0.22 });
        for (const z of [7.4, 10.6]) m.box(x0 - 0.1, y0 - 0.1, z - 0.22, STERN, y1 + 0.1, z + 0.22, S.fitting);
    });
    if (!isWreck(m)) luggage(m, s, z1);
    U.tailLamp(m, x0, 9.1, 6.4, { w: 1.5 });
    shackle(m, '-x', STERN, 5.95, 4.7);
    m.point('tow', STERN - 0.6, 5.95, 4.2);
}
// The ramp turns on its lower edge until it lies on the ground; in it a small door with a port of its own.
function ramp(m) {
    const { x, y, z, h } = RAMP, ajar = isWreck(m) ? 1.8 : m.damaged ? 0.12 : 0;
    m.part('ramp', { parent: 'body', pivot: [x, 0, z], open: { axis: [0, 1, 0], angle: ajar - 1.88 } });
    m.push().move(x, 0, z).rotY(-ajar);
    const edge = [[-y, 0.05], [y, 0.05], [y, h - 1], [y - 1, h], [1 - y, h], [-y, h - 1]];
    m.core(() => m.extrude('x', edge, -0.85, 0, A.armour));
    small(m, () => {
        m.extrude('x', edge, -0.85, -0.02, A.armour, { bevel: 0.18 });
        m.box(-0.1, -4.7, 0.5, 0.12, 4.7, h - 1.2, A.deck);
        m.extrude('x', [[-2.5, 1.2], [2.5, 1.2], [2.5, h - 1], [-2.5, h - 1]], -1.1, -0.8, A.sheet, { bevel: 0.1 });
        for (const v of [2.2, h - 2]) m.box(-1.35, 2.3, v - 0.4, -0.8, 3.3, v + 0.4, S.fitting, { bevel: 0.08 });
        m.both(() => m.push().move(-0.4, 4.4, 0.1).rotX(RIGHT).lathe(0, 0, [[0.5, -0.8], [0.5, 0.8]], S.fitting, { n: 7 }).pop());
        // Strips on which boots find a hold
        m.fine(() => { for (let v = 1.6; v < h - 0.8; v += 1.5) m.box(-0.05, -4.4, v - 0.1, 0.16, 4.4, v + 0.1, S.fitting); });
    });
    U.handle(m, [-1.1, -1.9, 4], [-1.1, -1.9, 5.4], [-0.5, 0, 0], S.fitting, 0.13);
    U.visionBlock(m, '-x', -1.1, 0, 7.2, 1.7, 0.55);
    onto(m, '-x', -1.1, 0, 5.4, () => small(m, () => m.round(0.9, (n) => m.lathe(0, 0, [[0.95, -0.05], [0.8, 0.26], [0.3, 0.4]], A.castDark, { n, bottom: null }))));
    m.pop();
    m.part('body');
}
// Opening behind the ramp and the room to which it leads: benches along the sides, soldiers who wait.
function compartment(m) {
    const { x0, x1, low, shelf, wide, waist, top, z } = ROOM, inside = isWreck(m) ? S.gloom : S.inside, floor = isWreck(m) ? S.gloom : A.deck, w = RAMP.y - 0.4;
    m.detail(() => onto(m, '-x', STERN, 0, 0, () => bore(m, [[-w, RAMP.z + 0.15], [w, RAMP.z + 0.15], [w, RAMP.z + h1 - 0.7], [w - 0.7, RAMP.z + h1], [0.7 - w, RAMP.z + h1], [-w, RAMP.z + h1 - 0.7]], -0.3, 0.2)));
    m.detail(() => m.oneSided(() => {
        const wall = (a, b, n, mat = inside) => m.poly([[x0, ...a], [x1, ...a], [x1, ...b], [x0, ...b]], n, mat);
        wall([-low, FLOOR], [low, FLOOR], [0, 0, 1], floor); wall([-top, z], [top, z], [0, 0, -1]);
        m.both(() => { wall([low, FLOOR], [low, shelf], [0, -1, 0]); wall([low, shelf], [wide, shelf], [0, 0, 1]); wall([wide, shelf], [wide, waist], [0, -1, 0]); wall([wide, waist], [top, z], [0, -1, -0.6]); });
        for (const [x, n] of [[x1, -1], [x0, 1]]) { const ring = [[low, FLOOR], [low, shelf], [wide, shelf], [wide, waist], [top, z]]; if (n < 0) { m.poly([[x, -low, FLOOR], [x, low, FLOOR], [x, low, shelf], [x, -low, shelf]], [n, 0, 0], inside); m.poly([...ring.slice(2), ...ring.slice(2).map(([y, q]) => [-y, q]).reverse()].map(([y, q]) => [x, y, q]), [n, 0, 0], inside); } }
    }));
    // Frame of the opening through the armour
    m.detail(() => m.oneSided(() => { const e = [[-w, RAMP.z + 0.15], [w, RAMP.z + 0.15], [w, RAMP.z + h1 - 0.7], [w - 0.7, RAMP.z + h1], [0.7 - w, RAMP.z + h1], [-w, RAMP.z + h1 - 0.7]]; m.skin([e.map(([a, b]) => [STERN, a, b]), e.map(([a, b]) => [x0, a, b])], A.armourDark, { closed: true, crease: 5, flip: false }); }));
    if (isWreck(m)) return;
    m.both(() => {
        small(m, () => { m.box(-18.8, 3.4, 5.9, 0, 6.2, 6.3, S.canvas); m.box(-18.8, 6.2, 7.2, 0, 6.48, 10.4, S.canvas); });
        tiny(m, () => { for (const x of [-18.6, -12.6, -6.6, -0.4]) m.rod([x, 3.6, FLOOR], [x, 3.6, 5.95], 0.14, S.fitting, { n: 5, ...RING }); m.box(-14, 6.9, shelf, -9, 9.2, shelf + 1.8, S.can, { bevel: 0.1 }); });
    });
    for (const [x, s] of [[-15.6, 1], [-16.4, -1], [-12, -1]]) sitter(m, x, s * 4.7, FLOOR + 2.85, { yaw: -s * RIGHT, reach: [2.6, 2.9], hat: S.can });
    tiny(m, () => m.box(-9, -0.5, z - 0.3, -7.6, 0.5, z, S.warm));
}
const h1 = RAMP.h - 0.5;

// The left belt has run off its wheels and lies beside them.
function fallenBelt(m) {
    m.part('trackL0');
    m.push().move(-1, -15.4).rotZ(0.05);
    U.chain(m, [[20, 0.42], [8, 0.42], [-4, 0.42], [-14, 0.42], [-17.2, 0.6], [-18.3, 1.5], [-17, 2.2], [-13, 1.5], [-8, 1.35]], -1.55, 1.55, { pitch: 1.4, horns: 0 });
    m.pop();
    m.part('body');
}
export function terrier(m) {
    m.part('body', { parent: null });
    const gear = { x0: -19.4, x1: 19.3, y: 8.55, w: 3.1, h: 7.6, wheels: WHEELS, r: WHEEL, sprocket: 'front', teeth: 10, pitch: 1.4, lift: [0.5, 0.5], sag: 0.25, horns: 0, dish: 'dish', disc: pierced(WHEELS.map((x) => [x, WHEEL + 0.56]), 1.42, 0.3, 5) };
    const { drive, other } = U.track(m, { ...gear, ...(isWreck(m) ? { lost: ['L'], shed: ['L'], fallen: { L0: [14, 19] } } : m.damaged && { shed: ['R3'] }) });
    m.both(() => { hub(m, drive, 1.7, INNER - 0.1, 7.9); hub(m, other, 1.1, INNER - 0.1, 7.9); });
    m.part('body');
    tub(m);
    if (isWreck(m)) fallenBelt(m);
    compartment(m);
    glacis(m);
    deck(m);
    m.both((s) => { sides(m, s); stern(m, s); m.point('dust', -17, 8.6, 0.2).point('trail', -14, 8.6, 0); });
    if (!isWreck(m)) U.tarpaulin(m, [-19.1, -6, ROOF + 0.85], [-19.1, 0.4, ROOF + 0.85], 0.85, { straps: 1, mat: A.belt });
    helmet(m, [-22.75, -8.2, 11.6], [-1, 0, 0.15]);
    ramp(m);
    turrets(m, MOUNT);
    m.point('smoke', 9, 4.5, ROOF).point('fire', 9, 4.5, ROOF).point('fire', -12, 2, ROOF).point('wound', 12, 6, 11).point('wound', -10, -9, 12).point('door', -31.5, 0, 0);
}
