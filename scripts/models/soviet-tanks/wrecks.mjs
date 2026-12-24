// Pieces that fly off when a vehicle blows up and lie burnt on the ground. (0, 0, 0) is the middle around which they tumble.
import { M, RING, S, TAU, WINDING, barrelled, circle, gaping, small } from './common.mjs';
import { scorch } from './states.mjs';
import { hash } from '../lib/noise.mjs';

const burnt = (colour, share) => M.make((o, s, t, w, h, X, Y, Z) => { if (scorch(o, share, X, Y, Z)) M.set(o, colour); }, { kind: 'metal' });
const HIDE = burnt('cream:4.4', 0.46), FLAG = burnt('team:4.4', 0.56), IRON = burnt('steel:3.4', 0.4), CHAR = burnt('copper:2.8', 0.26), TORN = M.paint('steel:5.4', { edge: 0.7, kind: 'metal' });

// Hole a shell has left in a plate that lies in the XY plane: a dark mouth, tongues of steel around it.
const burst = (m, x, y, z, r, seed = 1, count = 6) => {
    m.push().move(x, y, z);
    m.oneSided(() => m.poly(circle(0, 0, r, 7).map(([a, b]) => [a, b, 0.06]), [0, 0, 1], S.dark));
    m.detail(() => { for (let i = 0; i < count; i++) { const a = ((i + hash(i, 1, seed) * 0.5) * TAU) / count, w = 0.5 * TAU / count, p = (q, k, h) => [Math.cos(a + k * w) * q, Math.sin(a + k * w) * q, h]; m.poly([p(r, -1, 0), p(r, 1, 0), p(r * (1.3 + hash(i, 2, seed) * 0.5), 0.2, r * (0.5 + hash(i, 3, seed) * 0.5))], [-Math.cos(a) * 0.3, -Math.sin(a) * 0.3, 1], TORN); } });
    return m.pop();
};
// Torn lead, closed at both ends
const lead = (m, points, r, mat) => m.pipe(points, r, mat, { n: 4 });
const piece = (draw) => ({ kind: 'prop', build: (m) => draw(m.part('body')) });

// Two turrets that were thrown off their hulls: the ring below shows its teeth and the torn cables
function thrown(m, r, z, plan, high, roof) {
    m.lathe(0, 0, [[r * 0.8, z - 1.8], [r, z - 1.8], [r, z + 0.1]], S.gun, { n: 12, bottom: S.dark, open: true });
    m.prism(plan, z, z + high, HIDE, { taper: 0.82, ox: -0.6, bevel: 0.6, top: roof, bottom: CHAR });
    small(m, () => {
        for (let i = 0; i < 8; i++) m.push().rotZ((i * TAU) / 8).box(r - 0.1, -0.5, z - 1.7, r + 0.5, 0.5, z - 0.7, S.steelLight).pop();
        lead(m, [[r * 0.4, 1, z - 1.6], [r * 0.6, 2.6, z - 3.4], [r * 0.2, 3.4, z - 4.6]], 0.36, S.copper);
        lead(m, [[-r * 0.3, -1, z - 1.6], [-r * 0.2, -2.4, z - 3.8], [-r * 0.6, -2, z - 5]], 0.4, S.black);
    });
}

export const wrecks = {
    // Turret of a machine with a dish, which has lost a piece of its rim
    SONICTURRET: piece((m) => {
        thrown(m, 5, -2.4, [[6.8, -3], [6.8, 3], [2.4, 5.6], [-5.8, 5.4], [-7.4, 2.8], [-7.4, -2.8], [-5.8, -5.4], [2.4, -5.6]], 5, FLAG);
        gaping(m, -3, -1.6, 2.6, 1.6, IRON, FLAG);
        burst(m, 1.6, 2, 2.62, 1.2, 5);
        barrelled(m, 5.6, 0, 0, [[0, 1.9], [2.6, 1.6], [3.4, 1.6]], IRON, { n: 8 });
        barrelled(m, 5.6, 0, 0, [[3, 1.4], [4, 3.2], [6.2, 4.2]], CHAR, { n: 8, ...RING, from: 0.5, to: 5.4 });
        m.detail(() => m.rod([8, 0, 0], [12.4, 0.4, 0.6], 0.5, S.copper, { n: 5 }));
    }),
    // Turret of a heavy tank: one gun whole, the other snapped off, mount of a rack torn from its side
    '4TNKTURRET': piece((m) => {
        thrown(m, 7, -3.4, [[9.4, -5], [9.4, 5], [3.4, 9.4], [-7.6, 9.2], [-11.4, 6], [-11.4, -6], [-7.6, -9.2], [3.4, -9.4]], 6.2, HIDE);
        gaping(m, -5, 2.8, 2.8, 2, IRON, FLAG);
        burst(m, 2.4, -3, 2.82, 1.7, 9);
        for (const s of [-1, 1]) m.push().move(6, s * 7, -2.8).rotZ(-s * 0.68).box(-3.4, s > 0 ? 0 : -1.2, 0, 3.4, s > 0 ? 1.2 : 0, 4.6, FLAG).pop();
        m.extrude('y', [[7.4, -2.4], [10.4, -2.2], [12, -1], [12, 1], [10, 2.4], [7.4, 2.4]], -4.6, 4.6, IRON);
        barrelled(m, 11.6, 2.6, 0, [[0, 1.7], [16, 1.2]], IRON, { n: 8, top: S.dark });
        barrelled(m, 11.6, -2.6, 0, [[0, 1.7], [4.4, 1.4]], IRON, { n: 7, top: S.dark });
        m.detail(() => { barrelled(m, 11.6, 2.6, 0, [[14, 1.2], [14.2, 1.9], [16.6, 1.9], [16.8, 1.3]], S.gun, { n: 8, top: S.dark }); for (let i = 0; i < 4; i++) m.push().move(16, -2.6, 0).rotX((i * TAU) / 4 + 0.4).poly([[0, -0.9, 1.1], [0, 0.9, 1.1], [1.9, 0.2, 2]], [0.4, 0, 1], TORN).pop(); m.beam([-6, 8, -1], [-6.4, 11, 0.6], 1.6, 1.6, IRON); });
    }),
    // Electric motor of a turret with its burnt winding
    DMOTOR: piece((m) => {
        barrelled(m, 0, 0, 0, [[-3.4, 1.6], [-2.8, 2.6], [2.4, 2.6], [3, 1.7]], IRON, { n: 10 });
        small(m, () => { barrelled(m, 0, 0, 0, [[-1.8, 2.62], [-1.8, 2.9], [1.2, 2.9], [1.2, 2.62]], WINDING, { n: 10, ...RING }); m.rod([2.9, 0, 0], [5, 0, 0], 0.6, S.pipe, { n: 5 }); lead(m, [[-1, 1, 2.4], [-2.4, 2, 4], [-4, 1, 4.4]], 0.36, S.copper); });
        m.box(-2.4, -2.2, -3.2, 1.8, 2.2, -2.3, IRON);
    }),
};
