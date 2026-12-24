// People in aircraft and what they sit at, seen through clear glass from near only: everything here belongs to the level fine.
// A person who stands is 15 units high; seated, the helmet ends 7.3 above the cushion.
import { tiny } from '../lib/gear.mjs';
import { add, lerp, norm, scale, sub } from '../lib/math.mjs';
import { M, RING, S } from './kit.mjs';

Object.assign(S, {
    overall: M.paint('olive:3.2', { kind: 'none', surface: 'cloth' }), overallRed: M.paint('sand:3', { kind: 'none', surface: 'cloth' }), vest: M.paint('ink:6', { kind: 'none', surface: 'cloth' }), glove: M.paint('ink:4', { kind: 'none', surface: 'leather' }), face: M.paint('skin:4.6', { kind: 'none' }),
    helmetWhite: M.paint('white:5.6', { kind: 'none', surface: 'none' }), helmetTeam: M.paint('team:5', { kind: 'none', surface: 'none' }), helmetDark: M.paint('gun:4.4', { kind: 'none', surface: 'none' }), visor: M.make((o, s, t, w, h) => M.set(o, t > h * 0.6 && s > w * 0.5 ? 'glass:5' : 'ink:4'), { edge: 0, kind: 'none', surface: 'glass' }),
    cushion: M.paint('ink:5.4', { kind: 'none', surface: 'cloth' }), belt: M.paint('sand:4.6', { edge: 0.4, kind: 'none', surface: 'none' }), net: M.paint('red:3', { kind: 'none', surface: 'canvas' }),
    // Panel of a cockpit: round gauges in rows, two screens, lamps
    dials: M.make((o, s, t, w, h) => {
        const i = Math.floor(s / 0.62), j = Math.floor(t / 0.62), u = (s / 0.62 - i - 0.5) * 2, v = (t / 0.62 - j - 0.5) * 2, q = Math.hypot(u, v), seed = M.H(i, j, 5);
        if (s > w * 0.36 && s < w * 0.64 && t > h * 0.3 && t < h * 0.9) { M.set(o, M.H(s * 4, t * 3, 2) > 0.72 ? 'leaf:5.6' : 'teal:1.6'); return; }
        if (seed > 0.86 && q < 0.5) o.index = seed > 0.94 ? M.GLOW.flame : M.GLOW.acid;
        else M.set(o, q < 0.2 ? 'white:6' : q < 0.62 ? 'ink:2' : q < 0.82 ? 'steel:5' : 'ink:5');
    }, { edge: 0, kind: 'none', surface: 'none' }),
});

const limb = (m, a, b, c, r, mat) => m.pipe([a, b, c], r, mat, { n: 5, r1: r * 0.7, open: true });
const chest = (rows, n = 7) => rows.map(([x, z, a, b]) => Array.from({ length: n }, (_, i) => { const t = (Math.PI * 2 * (i + 0.5)) / n; return [x + Math.cos(t) * a, Math.sin(t) * b, z]; }));
/**
 * Somebody who sits with the cushion at (x, y, z) and looks along yaw. hands, feet = places in his own frame (x to his front, y to his right), the left one has the
 * other sign of y. mask = with an oxygen mask, gaze = turn of the head. 0 / 0 / 420
 */
export function sitting(m, x, y, z, { yaw = 0, lean = 0.1, suit = S.overall, helmet = S.helmetWhite, hands = [[3.1, 0.5, 2.3], [2.4, -2, 1.8]], feet = [[5, 0.9, -1.8], [5, -0.9, -1.8]], mask = false, gaze = 0, k = 1 } = {}) {
    return tiny(m, () => {
        m.push().move(x, y, z).rotZ(yaw).scale(k);
        for (const [i, s] of [[0, 1], [1, -1]]) {
            const foot = feet[i], knee = [foot[0] * 0.62 + 0.2, foot[1] * 1.15, 1.35];
            limb(m, [0.2, s * 0.75, 0.75], knee, foot, 0.72, suit);
            m.box(foot[0] - 0.7, foot[1] - 0.42, foot[2] - 0.7, foot[0] + 1.4, foot[1] + 0.42, foot[2] + 0.1, S.glove);
        }
        m.push().rotY(-lean);
        m.loft(chest([[0, 0, 0.95, 1.35], [0.05, 1.5, 0.85, 1.2], [0.15, 3.1, 1.05, 1.6], [0, 4.2, 0.85, 1.7], [-0.05, 4.75, 0.45, 0.6]]), suit, { crease: 60 });
        // Vest with pouches and the belts of the seat
        m.loft(chest([[0.1, 1.3, 1, 1.32], [0.2, 2.9, 1.2, 1.55], [0.05, 3.9, 1, 1.3]]), S.vest, { crease: 60 });
        for (const s of [-1, 1]) { m.box(1, s * 0.85 - 0.45, 1.5, 1.5, s * 0.85 + 0.45, 2.5, S.vest); m.beam([1.32, s * 0.62, 2.6], [0.5, s * 0.8, 4.55], 0.34, 0.1, S.belt); }
        m.pop();
        const up = (p) => [p[0] - Math.sin(lean) * p[2], p[1], p[2]];
        for (const [i, s] of [[0, 1], [1, -1]]) { const shoulder = up([0, s * 1.62, 4]), hand = hands[i], elbow = add(lerp(shoulder, hand, 0.5), [-0.3, s * 0.7, -0.75]); limb(m, shoulder, elbow, hand, 0.52, suit); m.push().move(...hand).box(-0.3, -0.36, -0.45, 0.55, 0.36, 0.45, S.glove).pop(); }
        // Head
        m.push().move(...up([0.1, 0, 5.9])).rotZ(gaze);
        m.rod([-0.1, 0, -1.3], [0, 0, -0.4], 0.5, S.face, { n: 6, ...RING });
        m.lathe(0.12, 0, [[0.5, -0.75], [0.8, -0.2]], S.face, { n: 7, ...RING, bottom: S.face });
        m.lathe(0, 0, [[1, -0.45], [1.18, 0.2], [0.8, 1], [0, 1.26]], helmet, { n: 7, smooth: true, ...RING, from: 0.75, to: Math.PI * 2 - 0.75 });
        m.lathe(0, 0, [[1.18, 0.02], [1.17, 0.34], [0.8, 1.02], [0, 1.28]], helmet, { n: 3, smooth: true, ...RING, from: -0.76, to: 0.76 });
        m.lathe(0.03, 0, [[1.1, -0.32], [1.19, 0.3]], S.visor, { n: 4, ...RING, from: -0.78, to: 0.78 });
        for (const s of [-1, 1]) m.box(-0.35, s * 1.06 - 0.14, -0.62, 0.35, s * 1.06 + 0.14, 0.1, S.vest);
        if (mask) { m.box(0.6, -0.42, -0.85, 1.35, 0.42, -0.2, S.vest, { bevel: 0.2 }); m.pipe([[1.1, 0.2, -0.8], [1.3, 0.7, -1.8], [0.9, 1.1, -2.9]], 0.2, S.hose, { n: 5 }); }
        else m.pipe([[0.1, -1.1, -0.4], [0.8, -1, -0.62], [1.12, -0.25, -0.6]], 0.07, S.vest, { n: 4 });
        m.pop().pop();
    });
}
/** Seat with its cushion at z: pan, back that leans, armoured sides, head rest, legs down to the floor. 0 / 0 / 110 */
export function crewSeat(m, x, y, z, { yaw = 0, lean = 0.12, floor = z - 2.2, sides = true, mat = S.panelBlack, high = 5.4, w = 1.9 } = {}) {
    return tiny(m, () => {
        m.push().move(x, y, 0).rotZ(yaw);
        m.box(-1.2, -w, z - 0.7, 2.1, w, z - 0.3, mat); m.box(-1, -w + 0.2, z - 0.35, 2, w - 0.2, z, S.cushion);
        for (const s of [-1, 1]) m.box(-1, s * w * 0.7 - 0.16, floor, 1.7, s * w * 0.7 + 0.16, z - 0.6, mat);
        m.push().move(-1.1, 0, z).rotY(-lean);
        m.box(-0.5, -w, -0.5, -0.1, w, high, mat); m.box(-0.15, -w + 0.25, 0, 0.15, w - 0.25, high - 0.6, S.cushion); m.box(-0.35, -0.8, high - 0.1, 0.15, 0.8, high + 1.2, S.cushion, { bevel: 0.2 });
        if (sides) for (const s of [-1, 1]) m.extrude('y', [[-0.1, -0.4], [2.2, -0.2], [1.5, 1.6], [0.7, 4], [-0.1, high - 0.4]], s * w - 0.12, s * w + 0.12, mat);
        m.pop().pop();
    });
}
/** Seat of canvas on tubes for soldiers, `n` side by side along X, looking to the side s. 0 / 0 / 36 each */
export function benchSeat(m, x0, x1, y, z, s, { floor = z - 3, back = 5.6, n = 4, mat = S.net } = {}) {
    return tiny(m, () => {
        const d = (x1 - x0) / n;
        for (let i = 0; i < n; i++) { const a = x0 + i * d + 0.18, b = a + d - 0.36; m.box(a, y, z - 0.16, b, y + s * 3, z, mat, { bevel: 0.06 }); m.box(a, y - 0.08, z, b, y + 0.08, z + back, mat); m.beam([a + 0.6, y + s * 0.14, z + back], [b - 0.6, y + s * 1.2, z + 0.1], 0.24, 0.06, S.belt); }
        for (const [v, h] of [[y + s * 3, z - 0.1], [y, z + back]]) m.rod([x0, v, h], [x1, v, h], 0.14, S.alloy, { n: 4 });
        for (const x of [x0, x1]) m.rod([x, y + s * 3, z - 0.1], [x, y + s * 2.4, floor], 0.12, S.alloy, { n: 4, ...RING });
    });
}
/** Panel of instruments that looks to the rear, below a hood: its foot at (x, y, z), w wide, h high. 0 / 0 / 40 */
export function instruments(m, x, y, z, w, h, { lean = 0.25, hood = 1.4 } = {}) {
    return tiny(m, () => {
        m.push().move(x, y, z).rotY(lean);
        m.box(0, -w / 2, 0, 1.1, w / 2, h, S.panelBlack, { bevel: 0.1 });
        m.texels(9, () => m.poly([[-0.05, w * 0.47, h * 0.1], [-0.05, -w * 0.47, h * 0.1], [-0.05, -w * 0.47, h * 0.94], [-0.05, w * 0.47, h * 0.94]], [-1, 0, 0], S.dials, [[0, 0], [w * 0.94, 0], [w * 0.94, h * 0.84], [0, h * 0.84]], [w * 0.94, h * 0.84]));
        if (hood) m.extrude('y', [[-hood * 0.5, h + 0.12], [1.2, h - 0.1], [1.4, h + 0.2], [0.6, h + 0.42], [-hood * 0.5, h + 0.3]], -w / 2 - 0.2, w / 2 + 0.2, S.panelBlack);
        m.pop();
    });
}
/** Stick between the knees with its grip and a sleeve of leather at the foot. 0 / 0 / 40 */
export const stick = (m, x, y, z, tip) => tiny(m, () => { const way = norm(sub(tip, [x, y, z])); m.lathe(x, y, [[0.55, z], [0.34, z + 0.3], [0.2, z + 0.9]], S.glove, { n: 7, bottom: null }); m.rod([x, y, z + 0.6], sub(tip, scale(way, 0.8)), 0.12, S.alloy, { n: 5, ...RING }); m.rod(sub(tip, scale(way, 0.9)), add(tip, scale(way, 0.5)), 0.24, S.panelBlack, { n: 6 }); });
