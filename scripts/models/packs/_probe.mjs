// Tries every call of the tools once. Only for tests of the tools, never part of the game.
import { K, M, S } from '../lib/kit.mjs';
import { TAU, UNIT } from '../lib/math.mjs';

const PITCH = 1.2;
// Links on a plain oval. Every link is a part of its own here; real belts share parts between links that move alike.
function belt(m, side, y) {
    const R = 3.4, L = 30, way = 2 * L + TAU * R, count = Math.round(way / PITCH), step = way / count, parts = [], moves = [];
    const at = (s) => {
        const u = ((s % way) + way) % way;
        if (u < L) return [L / 2 - u, 0, 0];
        if (u < L + Math.PI * R) { const a = (u - L) / R; return [-L / 2 - R * Math.sin(a), R - R * Math.cos(a), -a]; }
        if (u < 2 * L + Math.PI * R) return [-L / 2 + (u - L - Math.PI * R), 2 * R, -Math.PI];
        const a = (u - 2 * L - Math.PI * R) / R;
        return [L / 2 + R * Math.sin(a), R + R * Math.cos(a), -Math.PI - a];
    };
    for (let i = 0; i < count; i++) {
        const [x, z, a] = at(i * step), [x1, z1, a1] = at((i + 1) * step), name = `link${side}${i}`;
        m.part(name, { parent: null, pivot: [x, y, z + 0.3] });
        m.push().move(x, y, z + 0.3).rotY(-a);
        m.surface('tread', () => m.box(-PITCH * 0.45, -2, -0.3, PITCH * 0.45, 2, 0.2, S.gun));
        m.pop();
        parts.push(name);
        const turn = ((a1 - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
        moves.push([(x1 - x) * UNIT, (z1 - z) * UNIT, 0, turn]);
    }
    m.anim(`tracks${side}`, { kind: 'belt', parts, way: step * UNIT, moves });
}
function cart(m) {
    m.part('body');
    m.chamfer(-18, -8, 5, 18, 8, 11, 0.4, S.house);
    m.surface('cast', () => m.round(2.4, (n) => m.cyl(-8, 0, 11, 14, 2.4, 2.4, S.steel, { n })));
    m.detail(() => m.box(4, -7, 11, 12, -4, 12.4, S.gun));
    m.fine(() => { for (let i = 0; i < 6; i++) m.cyl(4 + i * 1.6, 6, 11, 11.24, 0.2, 0.2, S.steel, { n: 6 }); });
    m.part('hatch0', { parent: 'body', pivot: [6, 2, 11.1], open: { axis: [1, 0, 0], angle: -1.9 } });
    m.box(3.6, -2.4, 11, 8.4, 2, 11.3, S.house);
    m.part('garrison', { parent: 'body' });
    m.surface('canvas', () => m.box(-17, -6, 11, -13, 6, 14, S.sack));
    belt(m, 'L', -11);
    belt(m, 'R', 11);
    m.part('body');
    m.point('hatch', 6, 0, 11);
    m.part('hatch0');
    m.point('hatch', 6, 0, 11.3);
}
function hut(m) {
    m.group('hut');
    m.box(4, 4, 0, 36, 36, 24, S.brick, { top: S.roof, bevel: 0.2 });
    m.part('door0', { pivot: [36, 24, 0], open: { axis: [0, 0, 1], angle: 1.6 } });
    m.box(35.8, 16.4, 0.2, 36.2, 24, 17, S.wood);
    m.group('mast', 0.5);
    m.level(() => m.beam([20, 20, 24], [20, 20, 48], 0.6, 0.6, S.steel), () => K.antenna(m, 20, 20, 24, 24, { guys: 9 }));
}
export const models = {
    CART: { kind: 'vehicle', real: true, states: ['damaged'], build: cart },
    HUT: { kind: 'building', real: true, foundation: [1, 1], build: hut },
};
