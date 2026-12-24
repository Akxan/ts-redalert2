// Walls and fences that join their neighbours: model <NAME>_<n>, n = sum of the sides with a neighbour (1 = -y, 2 = +x, 4 = +y, 8 = -x),
// which is `value & 15` of the overlay. The stages of damage `value >> 4` are the states normal, `damaged`, `ruin`.
import { K, M, S, TAU, brick, hash, metal, thing, wood } from '../town/kit.mjs';

const ARMS = [[1, -TAU / 4], [2, 0], [4, TAU / 4], [8, TAU / 2]], STAGES = ['normal', 'damaged', 'ruin'];
const isStraight = (n) => n === 5 || n === 10;
// draw(m, a, b, stage, seed) draws a piece along x from a to b; knot(m, stage, n) what stands in the middle of ends, corners and crossings.
const joined = (name, half, draw, knot) => Object.fromEntries(Array.from({ length: 16 }, (_, n) => [`${name}_${n}`, {
    kind: 'wall', pack: name, states: ['damaged', 'ruin'],
    build(m) {
        const stage = STAGES.indexOf(m.state), piece = (a, from, seed) => { m.push().rotZ(a); draw(m, from, 20, stage, seed); m.pop(); };
        if (isStraight(n)) return piece(n === 5 ? TAU / 4 : 0, -20, n);
        for (const [bit, a] of ARMS) if (n & bit) piece(a, half, n * 5 + bit);
        knot(m, stage, n);
    },
}]));
// Pieces of a run that still stand in full height, and its upper edge from b back to a: straight, broken in the middle, torn down to stumps.
const sound = (a, b, stage) => (stage === 0 ? [[a, b]] : stage === 1 ? [[a, a + (b - a) * 0.3], [b - (b - a) * 0.24, b]] : []);
const crest = (a, b, h, stage, seed) => {
    if (!stage) return [[b, h], [a, h]];
    if (stage === 1) {
        const [[, p], [q]] = sound(a, b, 1), n = Math.max(3, Math.round((q - p) / 3.6));
        return [[b, h], [q, h], ...Array.from({ length: n }, (_, i) => [q - ((q - p) * (i + 0.5)) / n, h * (0.42 + hash(i, seed, 1) * 0.42)]), [p, h], [a, h]];
    }
    const n = Math.max(3, Math.round((b - a) / 4.2));
    return Array.from({ length: n + 1 }, (_, i) => [b - ((b - a) * i) / n, h * (i % n ? 0.14 + hash(i, seed, 2) * 0.56 : 0.46)]);
};
const rubble = (m, a, b, stage, seed, mat, wide = 9) => { for (let i = 0; i < stage * 4; i++) {
    const s = 0.8 + hash(i, seed, 5) * 1.4, y = (hash(i, seed, 6) - 0.5) * 2;
    m.with('small', i > 1, () => m.push().move(a + (b - a) * hash(i, seed, 7), Math.sign(y) * (5 + Math.abs(y) * wide * 0.6), s * 0.5).rotZ(i * 1.7).rotX(0.3 * y).box(-s, -s * 0.7, -s * 0.5, s, s * 0.7, s * 0.6, mat).pop());
} };

// ---- soviet: brick between dark stone, coping with spikes, pyramids in the colour of the player
const red = brick('brick:3.7'), dark = S.sovietDark, coping = M.concrete('stone:3.6', { px: 10, py: 8 }), spike = metal('gun:2.8');
function sovietWall(m, a, b, stage, seed) {
    m.box(a, -5.6, 0, b, 5.6, 3.6, dark);
    m.extrude('y', [[a, 3.6], [b, 3.6], ...crest(a, b, 14, stage, seed)], -3.9, 3.9, red, { sides: [red] });
    for (const [p, q] of sound(a, b, stage)) m.extrude('x', [[-5.2, 14], [5.2, 14], [5.2, 15.4], [0, 17.4], [-5.2, 15.4]], p, q, coping);
    m.detail(() => {
        for (const x of [-10, 10]) if (x > a + 1) for (const s of [-1, 1]) m.box(x - 1.7, s > 0 ? 3.9 : -4.8, 3.6, x + 1.7, s > 0 ? 4.8 : -3.9, stage ? 8 : 14, red, { top: coping });
        if (!stage) for (let x = a + 2.5; x < b; x += 5) m.rod([x, 0, 17], [x, 0, 21], 0.45, spike, { n: 4, r1: 0.05 });
    });
    rubble(m, a, b, stage, seed, red);
}
function sovietPost(m, stage, n) {
    const h = stage === 2 ? 10 : 19;
    m.box(-8, -8, 0, 8, 8, 4, dark, { bevel: 0.7 }); m.box(-6.4, -6.4, 4, 6.4, 6.4, h, coping, { bevel: 0.8 });
    if (stage === 2) return rubble(m, -8, 8, 2, n + 60, coping, 6);
    m.box(-7.4, -7.4, h, 7.4, 7.4, h + 1.6, dark, { bevel: 0.6 }); m.prism([[-6.2, -6.2], [6.2, -6.2], [6.2, 6.2], [-6.2, 6.2]], h + 1.6, h + 8.6, S.house, { taper: 0.06 }); m.box(-6.7, -6.7, 14, 6.7, 6.7, 16.6, S.houseDark);
    m.detail(() => {
        m.ball(0, 0, h + 9, 1, S.yellow, { n: 6, rows: 4 });
        for (const [bit, a] of ARMS) if (!(n & bit)) m.push().rotZ(a).move(6.45, 0, 9).rotY(TAU / 4).rotZ(TAU / 8).at(0, 0, 0, () => K.emblem(m, 0, 0, 0, 2.8, metal('red:4.2'), 0.4)).pop();
    });
    if (stage) rubble(m, -8, 8, 1, n, coping, 6);
}
// ---- fences: iron with spear heads, white pickets, wire of a camp
const iron = metal('gun:2.7'), white = wood('white:6');
function ironFence(m, a, b, stage, seed) {
    const bent = (x) => (stage ? (hash(Math.round(x), seed, 4) - 0.5) * stage * 5 : 0), left = (x) => !stage || hash(Math.round(x), seed, 5) > stage * 0.24;
    if (stage < 2) for (const z of [3, 13]) m.box(a, -0.6, z, b, 0.6, z + 1.2, iron); else m.beam([a, 0, 3], [b - 4, 2, 2], 1.2, 1.2, iron);
    for (let x = a + 1.67, i = 0; x < b; x += 3.33, i++) if (left(x)) m.with('small', i & 1, () => {
        m.beam([x, 0, 0], [x + bent(x) * 0.3, bent(x), 16], 0.8, 0.8, iron); m.detail(() => m.rod([x + bent(x) * 0.3, bent(x), 15.8], [x + bent(x) * 0.4, bent(x) * 1.2, 19], 1, iron, { n: 4, r1: 0.05 }));
    });
    m.detail(() => { if (!stage) for (let x = a + 3.33; x < b; x += 6.67) m.lathe(x, 0, [[1.1, 9.4], [0.4, 10.4], [1.1, 11.4]], iron, { n: 6 }); });
}
const ironPost = (m, stage) => {
    const s = M.concrete('stone:3.6', { px: 8, py: 6, ties: false, kind: 'masonry' }), h = stage === 2 ? 8 : 20; m.box(-3.6, -3.6, 0, 3.6, 3.6, 3, dark, { bevel: 0.5 }); m.box(-2.8, -2.8, 3, 2.8, 2.8, h, s, { bevel: 0.4 });
    if (stage < 2) { m.box(-3.6, -3.6, h, 3.6, 3.6, h + 1.4, s, { bevel: 0.5 }); m.ball(0, 0, h + 3.4, 2.1, s, { n: 8, rows: 5 }); }
};
function pickets(m, a, b, stage, seed) {
    if (stage < 2) for (const z of [3.4, 8.6]) m.box(a, -0.9, z, b, 0, z + 1.4, white); else m.beam([a, -0.4, 1.4], [b - 3, 1.4, 1], 0.9, 1.4, white);
    for (let x = a + 1.67, i = 0; x < b; x += 3.33, i++) {
        const k = hash(Math.round(x), seed, 5); if (stage && k < stage * 0.32) continue; const h = stage === 2 ? 4 + k * 6 : 12;
        m.push().move(x, 0, 0).rotX(stage ? (k - 0.6) * 0.5 * stage : 0).rotY(stage ? (k - 0.5) * 0.4 : 0).extrude('y', [[-1.15, 0.6], [1.15, 0.6], [1.15, h - 1.6], [0, h], [-1.15, h - 1.6]], 0, 0.7, white).pop();
    }
    if (stage) m.detail(() => { for (let i = 0; i < stage * 2; i++) m.push().move(a + (b - a) * hash(i, seed, 2), (i & 1 ? 1 : -1) * 4, 0.4).rotZ(i * 1.9).box(-4, -1, -0.3, 4, 1, 0.4, white).pop(); });
}
const picketPost = (m, stage) => {
    const h = stage === 2 ? 6 : 14; m.box(-1.8, -1.8, 0, 1.8, 1.8, h, white, { bevel: 0.3 }); if (stage < 2) m.prism([[-2.4, -2.4], [2.4, -2.4], [2.4, 2.4], [-2.4, 2.4]], h, h + 2.2, white, { taper: 0.1 });
};
const net = M.mesh('steel:4.8', { pitch: 3, frame: false, kind: 'metal' }), concretePost = M.concrete('stone:4.4', { px: 9, py: 9, ties: false });
const campPost = (m, x, h = 25) => { m.box(x - 1.1, -1.1, 0, x + 1.1, 1.1, h - 4, concretePost); m.beam([x, 0, h - 4.6], [x, 4.6, h], 1.6, 1.6, concretePost); };
function campFence(m, a, b, stage, seed) {
    const sagging = stage * 4, h = 20 - stage * 5, tilt = stage ? (hash(seed, stage, 3) - 0.3) * 3 * stage : 0;
    if (a < 0 && stage < 2) campPost(m, 0);
    m.poly([[a, 0, 0.4], [b, 0, 0.4], [b, tilt, h], [(a + b) / 2, tilt * 1.4, h - sagging], [a, 0, 20 - (stage === 2 ? 8 : 0)]], [0, 1, 0], net);
    if (stage < 2) m.detail(() => {
        for (const [y, z] of [[1.6, 21.8], [3, 23.2], [4.4, 24.6]]) {
            m.cable([a, y, z], [b, y, z], 0.4 + sagging * 0.8, 0.22, spike, { steps: 4, n: 3 }); for (let x = a + 2.5; x < b; x += 5) m.push().move(x, y, z - 0.3).rotX(0.8).box(-0.2, -1, -0.16, 0.2, 1, 0.16, spike).pop();
        }
        m.beam([a, 0, 19.8], [b, 0, 19.8 - stage * 2], 0.4, 0.4, spike);
    });
}
// ---- wall of the Kremlin: high, with swallow-tail merlons
const kremlin = brick('brick:4.2'), edge = M.concrete('cream:5.4', { px: 9, py: 6, ties: false, kind: 'masonry' });
function kremlinWall(m, a, b, stage, seed) {
    m.box(a, -8, 0, b, 8, 4, dark); m.extrude('y', [[a, 4], [b, 4], ...crest(a, b, 26, stage, seed)], -6.4, 6.4, kremlin, { sides: [kremlin] });
    for (const [p, q] of sound(a, b, stage)) { m.box(p, -7.4, 21, q, 7.4, 23, edge); m.box(p, -7, 26, q, 7, 27.4, edge); }
    if (stage) return rubble(m, a, b, stage, seed, kremlin, 11);
    for (let x = a + 5; x < b; x += 10) m.extrude('y', [[x - 3.2, 27.4], [x + 3.2, 27.4], [x + 3.2, 37], [x, 33.4], [x - 3.2, 37]], 3.6, 6.6, kremlin, { sides: [kremlin, kremlin, edge, edge, kremlin] });
    m.detail(() => {
        for (let x = a + 5; x < b; x += 10) for (const s of [-1, 1]) m.box(x - 1, s * 6.6 - 0.3, 11, x + 1, s * 6.6 + 0.3, 17, S.dark);
        for (let x = a + 10; x <= b; x += 20) for (const s of [-1, 1]) m.box(x - 1.6, s > 0 ? 6.4 : -7.4, 4, x + 1.6, s > 0 ? 7.4 : -6.4, 21, kremlin);
    });
}
function kremlinTower(m, stage, n) {
    const h = stage === 2 ? 15 : 31; m.box(-10, -10, 0, 10, 10, 5, dark, { bevel: 0.8 }); m.box(-8.6, -8.6, 5, 8.6, 8.6, h, kremlin, { top: edge });
    if (stage === 2) return rubble(m, -10, 10, 2, n + 60, kremlin, 7);
    m.box(-9.6, -9.6, 21, 9.6, 9.6, 23, edge); m.box(-9.6, -9.6, h, 9.6, 9.6, h + 2, edge, { bevel: 0.6 });
    m.prism([[-8.6, -8.6], [8.6, -8.6], [8.6, 8.6], [-8.6, 8.6]], h + 2, h + 16, M.tiles('conifer:3.8', { pitch: 3, tw: 3, kind: 'none' }), { taper: 0.05 });
    m.detail(() => { m.ball(0, 0, h + 16.6, 1.5, S.yellow, { n: 8, rows: 5 }); for (const [bit, a] of ARMS) if (!(n & bit)) m.push().rotZ(a).box(8.5, -1.4, 10, 8.9, 1.4, 17, S.dark).pop(); });
}
// ---- loose pieces of fence
const pieces = Object.fromEntries(Array.from({ length: 22 }, (_, i) => [`FENCE${String(i + 1).padStart(2, '0')}`, { pack: 'FENCES', ...thing((m) => {
    if (i % 2 === 0) m.rotZ(TAU / 4);
    if (i < 11) { pickets(m, -20, 20, 0, i); return; }
    for (const x of [-18, 0, 18]) m.box(x - 1, -1, 0, x + 1, 1, 14, wood('wood:3.4'), { bevel: 0.3 });
    for (const z of [4, 8, 12]) m.cable([-20, 0, z], [20, 0, z], 0.5, 0.3, S.pipeDark, { steps: 4, n: 3 });
}, 'overlay') }]));

export const models = {
    ...joined('NAWALL', 5, sovietWall, sovietPost),
    ...joined('CAFNCB', 1.6, ironFence, ironPost),
    ...joined('CAFNCW', 1.4, pickets, picketPost),
    ...joined('CAFNCP', 0, campFence, (m, stage) => campPost(m, 0, stage === 2 ? 11 : 25)),
    ...joined('CAKRMW', 8, kremlinWall, kremlinTower),
    ...pieces,
};
