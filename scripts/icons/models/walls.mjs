// Walls of both sides, 40 units to a cell.
import { M, S } from './kit.mjs';

const grey = M.concrete('#b0aa9c', { px: 13, py: 9 }), brick = M.brick('#8c4632'), stone = M.concrete('#91877a', { px: 12, py: 9, stain: 0.5 });
export const LOOK = {
    GAWALL: {
        h: 17,
        w: 9,
        wall: M.bands(grey, [[2, 4.6, S.steelDark], [-5.4, -2.4, S.house]]),
        top: S.concreteLight,
        post: 7,
        postWall: M.bands(grey, [[-6, -2, S.house]]),
        cap: (m, x, y, z) => m.box(x - 5, y - 5, z, x + 5, y + 5, z + 2, S.steelLight, { bevel: 1, top: S.house }),
    },
    NAWALL: {
        h: 17,
        w: 9,
        wall: M.bands(brick, [[0, 3, S.sovietDark], [-4, 0, stone]]),
        top: stone,
        post: 7.4,
        postWall: M.bands(stone, [[3, 7, S.house]]),
        cap: (m, x, y, z) => m.prism([[x - 6, y - 6], [x + 6, y - 6], [x + 6, y + 6], [x - 6, y + 6]], z, z + 6, S.house, { taper: 0.1 }),
    },
};
/** `type`: the neighbours it connects to, 1 = -y, 2 = +x, 4 = +y, 8 = -x. Corners and ends get a post. */
export function wall(m, look, type) {
    const s = look.w / 2, straight = type === 5 || type === 10, start = straight ? 0 : 5;
    for (const [bit, dx, dy] of [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]]) {
        if (type & bit) {
            const x = [20 + dx * start - (dx ? 0 : s), 20 + dx * 20 + (dx ? 0 : s)], y = [20 + dy * start - (dy ? 0 : s), 20 + dy * 20 + (dy ? 0 : s)];
            m.box(Math.min(...x), Math.min(...y), 0, Math.max(...x), Math.max(...y), look.h, look.wall, { top: look.top });
        }
    }
    if (!straight) {
        const p = look.post, h = look.h + 2;
        m.box(20 - p, 20 - p, 0, 20 + p, 20 + p, h, look.postWall, { top: look.top, bevel: 0.8 });
        look.cap(m, 20, 20, h);
    }
}
