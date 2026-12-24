// Scaffolding that stands around a structure while it is being built, for w x d cells.
import { S, climb, finish, hash, later, teamCloth } from './kit.mjs';

export const scaffold = (w, d) => (m) => {
    const W = w * 40, D = d * 40, floors = w * d === 1 ? [13] : [16, 32], top = floors[floors.length - 1] + 9;
    m.group('frame');
    // Every side: x along it, y inwards. Two rows of poles, boards between them, braces and rails outside, sheets here and there.
    for (const [k, x, y, turn, long] of [[0, 0, 0, 0, W], [1, W, 0, 1, D], [2, W, D, 2, W], [3, 0, D, 3, D]]) {
        const n = Math.max(2, Math.round(long / 20)), step = (long - 2) / n;
        m.push().move(x, y, 0).rotZ((turn * Math.PI) / 2);
        for (let i = 0; i < n; i++) {
            const a = 1 + i * step;
            m.box(a - 0.6, 0.4, 0, a + 0.6, 1.6, top, S.steel);
            m.detail(() => m.box(a - 0.6, 5.4, 0, a + 0.6, 6.6, top - 6, S.steel).box(a - 1.6, -0.6, 0, a + 1.6, 2.6, 0.8, S.wood));
            if ((i + k) % 2 === 0) m.beam([a, 0.6, 0.5], [a + step, 0.6, floors[0]], 0.8, 0.8, S.steelDark);
            const z = floors[(i + k) % floors.length];
            if (hash(i, k, w * 7 + d) < 0.34) m.poly([[a + 0.8, 0.2, z - 12], [a + step - 0.8, 0.2, z - 12], [a + step - 0.8, 0.2, z + 5], [a + 0.8, 0.2, z + 5]], [0, -1, 0], teamCloth);
        }
        for (const z of floors) {
            m.box(1, 1.2, z, long - 1, 6, z + 0.9, S.timber);
            m.detail(() => { m.beam([1, 1, z + 5], [long - 1, 1, z + 5], 0.8, 0.8, S.steel); m.beam([1, 1, z - 0.6], [long - 1, 1, z - 0.6], 0.8, 0.8, S.steelDark); });
        }
        m.pop();
    }
    climb(m, '+x', 6.6, D / 2 - 2, 0, floors[floors.length - 1], { cage: false });
    m.detail(() => { for (let i = 0; i < w + d; i++) m.box(W * 0.2 + i * 5, 1.6, floors[0] + 0.9, W * 0.2 + i * 5 + 3, 4.6, floors[0] + 3, i % 2 ? S.wood : S.house); });
    later(m, 'lamp', W / 2, 1, top);
    finish(m);
};
