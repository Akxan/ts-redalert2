// Allied walls and gate. A wall has 16 shapes; the bits of its number say where it goes on: 1 = -y, 2 = +x, 4 = +y, 8 = -x.
import { cutRect } from '../lib/Model.mjs';
import { hash } from '../lib/noise.mjs';
import { K, M, S, TAU, beacon, plate, row } from './common.mjs';

const C = 20, SIDES = [[1, -TAU / 4], [2, 0], [4, TAU / 4], [8, TAU / 2]], isStraight = (type) => type === 5 || type === 10;
// Runs fn(k) for every side on which the wall goes on, with X pointing there.
const arms = (m, type, fn) => SIDES.forEach(([bit, a], k) => { if (type & bit) { m.push().move(C, C, 0).rotZ(a); fn(k); m.pop(); } });
const rubble = (m, type, count, mat) => m.detail(() => {
    for (let i = 0; i < count; i++) {
        const q = (k) => hash(type * 7 + i, k, count), r = 0.8 + q(1) * 1.3;
        m.push().move(5 + q(2) * 30, 5 + q(3) * 30, r * 0.5).rotZ(q(4) * 6).rotX(q(5)).box(-r, -r * 0.7, -r * 0.6, r, r * 0.7, r * 0.6, mat).pop();
    }
});

// ---------------------------------------------------------------- armoured wall
const TALL = 16, panel = M.bands(plate, [[3, 6.6, S.house]]);
// Piece of the wall between two places along an arm; h = share of the height that still stands.
function piece(m, a, b, h) {
    if (h === 1) { m.box(a, -2.6, 2.6, Math.min(b, 19.4), 2.6, TALL - 2.4, panel); m.box(a, -3.7, TALL - 2.4, b, 3.7, TALL, S.concreteLight, { bevel: 0.6 }); return; }
    const z = 2.6 + (TALL - 5) * h;
    m.extrude('y', [[a, 2.6], [b, 2.6], [b, z - 1.6 * h], [(a + b) / 2, z + 1], [a, z - 0.6]], -2.6, 2.6, panel);
    m.detail(() => m.rod([(a + b) / 2, 1, z - 1], [(a + b) / 2 + 1.4, 1.8, z + 3.4], 0.3, S.primer, { n: 4 }));
}
function wallShape(m, type) {
    const level = { normal: 0, damaged: 1, ruin: 2 }[m.state], straight = isStraight(type), from = straight ? 0 : 4;
    arms(m, type, (k) => {
        m.box(from, -4.4, 0, 20, 4.4, 2.6, S.concrete, { bevel: 0.8 });
        const n = level ? 2 : 1;
        for (let i = 0; i < n; i++) {
            const a = from + ((20 - from) * i) / n, b = from + ((20 - from) * (i + 1)) / n, q = hash(type * 5 + k, i, 3);
            piece(m, a, b, level === 2 ? 0.12 + q * 0.5 : level && q < 0.4 ? 0.45 + q : 1);
        }
        // Half a rib at the border: with the next cell it makes a whole one
        if (level < 2) m.box(18.4, -3.3, 2.6, 20, 3.3, TALL - 2.4, S.steel);
        m.detail(() => { if (!level) for (const s of [-1, 1]) K.bolts(m, [19.1, s * 3.3, 4.8], [19.1, s * 3.3, 11.2], 2, [0, s, 0]); for (const s of [-1, 1]) m.box(11, s * 4.4 - 0.2, 0.5, 13.6, s * 4.4 + 0.2, 1.5, S.dark); });
    });
    if (straight) { m.push().move(C, C, 0).rotZ(type === 5 ? TAU / 4 : 0); if (level < 2) m.box(-1.6, -3.3, 2.6, 1.6, 3.3, TALL - 2.4, S.steel); m.pop(); }
    else {
        const h = level === 2 ? 9 : TALL + 1.4;
        m.prism(cutRect(C - 6, C - 6, C + 6, C + 6, 1.6), 0, 3, S.concrete);
        m.prism(cutRect(C - 5, C - 5, C + 5, C + 5, 1.6), 3, h, M.bands(S.white, [[-6, -2.4, S.house]]), { taper: 0.96, top: level === 2 ? S.concreteDark : S.white });
        if (level < 2) {
            m.prism(cutRect(C - 5.8, C - 5.8, C + 5.8, C + 5.8, 1.8), h, h + 1.8, S.steelDark, { taper: 0.9 });
            m.ball(C, C, h + 2, 1.7, S.blue, { n: 6, rows: 4 });
        } else m.detail(() => { for (const [x, y] of [[-3, -2], [2.4, 3], [3, -3]]) m.rod([C + x, C + y, h], [C + x * 1.4, C + y * 1.2, h + 4], 0.3, S.primer, { n: 4 }); });
        m.detail(() => { for (const [x, y, n] of [[5.1, 0, [1, 0, 0]], [-5.1, 0, [-1, 0, 0]], [0, 5.1, [0, 1, 0]], [0, -5.1, [0, -1, 0]]]) K.bolts(m, [C + x - n[1] * 2.6, C + y - n[0] * 2.6, 4.6], [C + x + n[1] * 2.6, C + y + n[0] * 2.6, 4.6], 2, n); });
    }
    if (level) rubble(m, type, 3 + level * 2, S.concreteDark);
    if (level === 1 && SIDES.filter(([bit]) => type & bit).length < 3) m.hole(C + 5, C + 4, 9, 3);
}

// ---------------------------------------------------------------- sandbags
const BAG = 4.6, ROW = 2.6;
// Rows of bags: the profile gives them their bulge, the paint the joints between them.
const bags = (along) => M.make((o, s, t, w, h, X, Y, Z) => {
    const row = Math.floor(Z / ROW + 1e-3), a = (along ? Y : X) + (row & 1) * BAG * 0.5, i = Math.floor(a / BAG), u = M.mod(a, BAG);
    M.set(o, 'sand:4.2', 0.88 + hash(i, row, 5) * 0.24);
    if (u < o.px) M.mul(o, 0.58);
    else if (u > BAG - o.px || u < o.px * 2) M.mul(o, 0.84);
    if (M.mod(Z, ROW) < o.px) M.mul(o, 0.7);
}, { kind: 'none', edge: 0.4 });
function bagWall(m, type) {
    const rows = m.damaged ? 2 : 3, half = 3.9;
    const profile = []; // up on one side, down on the other
    for (let r = 0; r < rows; r++) { const w = half - r * 0.5, z = r * ROW; profile.push([w - 1, z], [w, z + ROW * 0.45], [w - 0.9, z + ROW]); }
    const outline = [...profile, ...profile.map(([y, z]) => [-y, z]).reverse()], top = rows * ROW;
    const heap = (x0, x1, along) => m.extrude('x', outline, x0, x1, bags(along), { crease: 50 });
    const bag = (x, y, z, yaw) => m.push().move(x, y, z).rotZ(yaw).scale(2.4, 1.6, 1.1).lathe(0, 0, [[0.55, -0.9], [1, 0], [0.5, 0.9]], S.sack, { n: 6, smooth: true }).pop();
    if (type === 5 || !(type & 10)) { m.push().move(C, C, 0).rotZ(TAU / 4); heap(type & 1 ? -20 : -6, type & 4 ? 20 : 6, true); m.pop(); }
    if (type & 10) { m.push().move(C, C, 0); heap(type & 8 ? -20 : -4, type & 2 ? 20 : 4, false); m.pop(); if (type & 5) { m.push().move(C, C, 0).rotZ(TAU / 4); heap(type & 1 ? -20 : 2, type & 4 ? 20 : -2, true); m.pop(); } }
    // Loose bags on top
    const place = (x, y, along, i) => { const q = hash(type * 9 + i, along ? 3 : 4, 7); if (q > (m.damaged ? 0.75 : 0.12)) bag(x + (q - 0.5) * 0.8, y + (q - 0.5) * 1.2, top + 0.7, (along ? TAU / 4 : 0) + (q - 0.5) * 0.5); };
    m.detail(() => { arms(m, type, (k) => { for (let i = 0; i < 3; i++) place(6.6 + i * 5, 0, false, i + k * 3); }); place(C, C, type === 5, 13); });
    if (m.damaged) m.detail(() => arms(m, type || 2, (k) => bag(9 + hash(type, k, 2) * 6, 6.6, 1, hash(k, type, 3) * 3)));
}
const variants = (name, states, shape) => Object.fromEntries(Array.from({ length: 16 }, (_, type) => [`${name}_${type}`, { kind: 'wall', pack: name, foundation: [1, 1], states, build: (m) => shape(m, type) }]));
export const walls = { ...variants('GAWALL', ['damaged', 'ruin'], wallShape), ...variants('GASAND', ['damaged'], bagWall) };

// ---------------------------------------------------------------- gate, three cells wide
export function gate(m) {
    const HIGH = 19, chevron = M.make((o, s, t, w, h) => M.set(o, M.mod(s + Math.abs(t - h / 2), 9) < 4.5 ? 'gold:4.6' : 'ink:5'), { kind: 'metal' });
    m.group('base');
    m.box(10, 11, 0, 110, 29, 1.4, S.apronDark, { bevel: 0.6 });
    m.box(13, 17.2, 1.4, 107, 18, 1.8, S.steelDark); m.box(13, 22, 1.4, 107, 22.8, 1.8, S.steelDark);
    m.poly([[13, 18, 1.45], [107, 18, 1.45], [107, 22, 1.45], [13, 22, 1.45]], [0, 0, 1], S.dark);
    m.detail(() => { for (const y of [12, 26.6]) m.poly([[14, y, 1.45], [106, y, 1.45], [106, y + 1.6, 1.45], [14, y + 1.6, 1.45]], [0, 0, 1], S.hazard); for (let i = 0; i < 9; i++) for (const y of [16.4, 23.6]) K.bolts(m, [16 + i * 11, y, 1.4], [16 + i * 11, y, 1.4], 1, [0, 0, 1], 0.6); });
    m.group('posts', 0.2);
    for (const [x, s] of [[7, 1], [113, -1]]) {
        m.push().move(x, C, 0).scale(s, 1, 1);
        m.prism(cutRect(-7, -9.6, 6.6, 9.6, 2), 0, 3.4, S.concrete);
        m.prism(cutRect(-6, -8.4, 5.6, 8.4, 2), 3.4, 25, M.bands(S.white, [[2, 5.4, S.house], [-5, -2, S.house]]), { taper: 0.94, top: S.steelDark });
        m.prism(cutRect(-6.6, -9, 6.2, 9, 2.2), 25, 27, S.steel, { taper: 0.92 });
        // Guide rails for the leaves, warning lamp, motor box
        for (const y of [-3.4, 2.6]) m.box(4.6, y, 1.4, 7, y + 0.8, 24, S.steelDark);
        m.box(5.5, -2.4, 20.6, 7, 2.4, 25, S.steelDark, { bevel: 0.4 });
        m.detail(() => {
            for (const y of [-8.1, 8.1]) { m.box(-2.6, y - 0.4, 9, 2.6, y + 0.4, 15, S.louvre); K.bolts(m, [-4, y, 17], [4, y, 17], 4, [0, Math.sign(y), 0]); }
            K.rail(m, [[-4.6, -7], [4.4, -7], [4.4, 7], [-4.6, 7]], 27, 3, S.white, { gap: 5 });
            m.box(-2.4, -2.2, 27, 2, 2.2, 29.4, S.steelDark, { bevel: 0.4 });
        });
        K.fusebox(m, '+y', -5, 8.2, 4.4, 3.4, 4.4); K.fusebox(m, '-y', 1, -8.2, 4.4, 3.4, 4.4);
        K.ladder(m, '-y', -4.4, -8.3, 3.4, 26, { cage: false }); K.downpipe(m, '+y', 3, 8.2, 3.4, 24);
        m.pop();
        K.spotlight(m, x + s * 2, 28, 27, [s * 0.6, 1, -0.7]);
        beacon(m, `lamp${s > 0 ? 0 : 1}`, x - s * 2, 15, 27, { r: 1.3, mat: S.amber, seconds: 1.2, offset: s > 0 ? 0 : 0.5 });
    }
    K.antenna(m, 4, 25, 27, 12, { bars: 1 }); K.antenna(m, 116, 25, 27, 9, { bars: 1 });
    K.sign(m, '+y', 19, 31, 0, 8, 4, S.hazard, { post: 5 });
    // Both leaves sink into the ground
    [[13, 59.8], [60.2, 107]].forEach(([x0, x1], k) => {
        const name = `leaf${k}`, w = x1 - x0;
        m.part(name, { parent: 'base', pivot: [(x0 + x1) / 2, C, 0] });
        m.box(x0, 18.6, -1, x1, 21.4, HIGH, S.steel, { top: S.steelDark });
        for (const [a, b] of [[0, 2.4], [w / 2 - 1.2, w / 2 + 1.2], [w - 2.4, w]]) m.box(x0 + a, 18, -1, x0 + b, 22, HIGH + 0.8, S.steelDark, { bevel: 0.3 });
        m.box(x0, 17.9, 2.4, x1, 22.1, 6, S.house); m.box(x0, 17.9, HIGH - 2.6, x1, 22.1, HIGH - 0.6, S.steelDark);
        m.detail(() => {
            for (const [y, s] of [[18.6, -1], [21.4, 1]]) for (const a of [3.4, w / 2 + 2]) {
                const b = a + w / 2 - 5.6;
                m.box(x0 + a, y - 0.35, 7.6, x0 + b, y + 0.35, 14.8, S.white); m.box(x0 + a + 1, y - 0.5, 9.4, x0 + b - 1, y + 0.5, 13, chevron);
                K.bolts(m, [x0 + a + 0.8, y + s * 0.35, 8.4], [x0 + b - 0.8, y + s * 0.35, 8.4], 5, [0, s, 0], 0.4); K.bolts(m, [x0 + a + 0.8, y + s * 0.35, 14], [x0 + b - 0.8, y + s * 0.35, 14], 5, [0, s, 0], 0.4);
            }
            for (let i = 0; i < 9; i++) m.lathe(x0 + 3 + (i * (w - 6)) / 8, C, [[0.8, HIGH], [0, HIGH + 3.4]], S.steelLight, { n: 4 });
        });
        m.anim(k ? 'GAGATE_A.1' : 'GAGATE_A', { kind: 'slide', part: name, way: [0, 0, -HIGH - 4], seconds: 3 });
        m.part('base');
    });
    m.group('yard', 0.6);
    for (const [x, y] of [[15, 7], [105, 7], [15, 33], [105, 33]]) K.bollard(m, x, y, 0, 5);
    m.point('fire', 9, 24, 27).point('door', 60, 34, 0);
    for (const hole of [[110, 27, 20, 7], [8, 13, 9, 6], [44, 21, 12, 5]]) m.hole(...hole);
}
