// Motorcycle of the seventies: 2.1 m long, two cylinders, long seat, chrome.
import { H, MAT, TAU } from '../../lib/house.mjs';

const R = 2.6, REAR = [-5.6, 0, R], FRONT = [5.9, 0, R], FINS = H.louvre('steel:4.8', 0.5);
// Wheel in the plane x z of its frame, its middle at the origin.
export const bikeWheel = (m) => m.detail(() => {
    m.push().rotX(TAU / 4);
    m.level(() => { m.torus(0, 0, 0, R - 0.4, 0.4, MAT.rubber, { n: 11, k: 4 }); m.cyl(0, 0, -0.12, 0.12, 1.1, 1.1, MAT.zinc, { n: 6 }); }, () => { m.torus(0, 0, 0, R - 0.42, 0.42, MAT.rubber, { n: 20, k: 6 }); m.torus(0, 0, 0, R - 0.85, 0.13, MAT.chrome, { n: 20, k: 4 }); m.cyl(0, 0, -0.4, 0.4, 0.7, 0.7, MAT.zinc, { n: 9 }); });
    for (let i = 0; i < 5; i++) { const a = (TAU * i) / 10; m.rod([-1.9 * Math.cos(a), -1.9 * Math.sin(a), 0], [1.9 * Math.cos(a), 1.9 * Math.sin(a), 0], 0.07, MAT.zinc, { n: 3 }); }
    m.pop();
});
// Sheet over a wheel from angle a to b (0 = forwards, a quarter = up).
const guard = (m, [x, , z], a, b, mat) => { const n = 5, at = (r, i) => { const q = TAU * (a + ((b - a) * i) / n); return [x + r * Math.cos(q), z + r * Math.sin(q)]; }, arc = (r) => Array.from({ length: n + 1 }, (_, i) => at(r, i)); m.extrude('y', [...arc(R + 0.55), ...arc(R + 0.35).reverse()], -0.6, 0.6, mat, { crease: 50 }); };
// Its front at +x, leaning on its stand; front = false: the front wheel is taken out and the frame stands upright on a crate.
export const motorbike = (m, x, y, z = 0, { turn = 0, c = 'teal:4', front = true } = {}) => H.stand(m, x, y, z, turn, () => {
    const paint = H.plate(c, { gloss: 0.6 }), dark = MAT.steelDark, pair = (y0, fn) => { for (const s of [-1, 1]) fn(s * y0); };
    if (front) m.rotX(0.13);
    m.core(() => { m.box(-7.6, -0.9, 0.4, 7.6, 0.9, 5.4, MAT.black); m.box(-4.6, -1, 5.4, 4, 1, 7.4, paint); });
    m.detail(() => {
        for (const p of front ? [REAR, FRONT] : [REAR]) { m.push().move(...p); bikeWheel(m); m.pop(); }
        // Frame, fork with the lamp, handlebar, swing arm and springs.
        m.pipe([[4.1, 0, 7.6], [0.8, 0, 6.1], [-5, 0, 5.8]], 0.26, dark, { n: 4 }); m.pipe([[3.9, 0, 6.9], [2.6, 0, 2], [-1.8, 0, 1.8], [-2.6, 0, 5.8]], 0.24, dark, { n: 4 });
        pair(0.75, (q) => { m.rod([6.1, q, 2], [3.7, q, 8.4], 0.22, MAT.chrome, { n: 5 }); m.rod([-1.8, q * 1.2, 2.6], [-5.8, q * 1.2, R], 0.2, dark, { n: 4 }); m.rod([-5.4, q * 1.3, R], [-4.2, q * 1.3, 6], 0.3, MAT.chrome, { n: 5 }); });
        m.level(() => m.pipe([[2.4, -3.1, 9], [3.6, -1, 9.2], [3.6, 1, 9.2], [2.4, 3.1, 9]], 0.16, MAT.chrome, { n: 3 }), () => { m.pipe([[2.4, -3.1, 9], [3, -2.2, 9.1], [3.6, -1, 9.2], [3.7, 0, 8.7], [3.6, 1, 9.2], [3, 2.2, 9.1], [2.4, 3.1, 9]], 0.16, MAT.chrome, { n: 6 }); pair(2.8, (q) => { m.rod([2.4, q * 1.12, 9], [2.9, q * 0.78, 9.12], 0.26, MAT.rubber, { n: 6 }); m.rod([3.1, q * 0.7, 9.1], [2.8, q * 0.95, 10.6], 0.06, MAT.chrome, { n: 3 }); m.ball(2.7, q, 10.8, 0.42, MAT.chrome, { n: 6, rows: 4 }); }); });
        m.push().move(4.4, 0, 7.9).rotY(TAU / 4); m.round(1, (n) => { m.lathe(0, 0, [[0.4, -0.5], [0.95, 0.2], [0.95, 0.9]], paint, { n: Math.min(n, 12), smooth: true }); m.cyl(0, 0, 0.8, 1, 0.8, 0.7, H.plate('glass:6.4', { gloss: 0.7 }), { n: Math.min(n, 10) }); }); m.pop();
        guard(m, REAR, 0.18, 0.46, paint); if (front) guard(m, FRONT, 0.12, 0.42, paint);
        // Tank, seat, engine with two cylinders, the pipes to the back.
        m.push().move(1.4, 0, 7).scale(2.7, 1.2, 1.05); m.level(() => m.ball(0, 0, 0, 1, paint, { n: 8, rows: 4 }), () => m.ball(0, 0, 0, 1, paint, { n: 14, rows: 8 })); m.pop();
        m.box(-5.6, -0.95, 6.1, -0.9, 0.95, 7, MAT.black, { bevel: 0.3 }); m.box(-6.9, -0.4, 4.8, -6.4, 0.4, 5.5, H.plate('red:4'));
        m.box(-1.5, -1.1, 1.8, 2, 1.1, 3.8, MAT.zinc, { bevel: 0.3 }); pair(0.6, (q) => m.box(-0.1, q - 0.5, 3.7, 1.7, q + 0.5, 5.6, MAT.zinc, { front: FINS, back: FINS, side: FINS }));
        pair(1.3, (q) => m.pipe([[1.7, q * 0.5, 4.8], [2.9, q * 0.8, 3.6], [1.8, q, 1.7], [-7.2, q * 1.1, 2]], 0.32, MAT.chrome, { n: 5 }));
        if (front) m.rod([-1.4, 0.4, 1.9], [-1.9, 2.2, 0.1], 0.14, dark, { n: 4 }); else m.box(-2.4, -2, 0, 2.6, 2, 1.7, MAT.board);
    });
});
