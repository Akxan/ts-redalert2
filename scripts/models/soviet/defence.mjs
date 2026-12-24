// Tesla coil, sentry gun, flak cannon, battle bunker and gates.
import { K, M, S, TAU, arcs, brass, brick, chrome, coil, copper, cream, facing, finish, iron, ironDark, later, medal, oct, resting, spotlight, star, starOn, stone, stoneDark, stoneLight, vent, wallStar } from './kit.mjs';
import { cutRect } from '../lib/Model.mjs';

const ring = (r, k, z) => [20 + r * Math.cos((TAU * k) / 4 + TAU / 8), 20 + r * Math.sin((TAU * k) / 4 + TAU / 8), z];

// ---------------------------------------------------------------- tesla coil
export function NATSLA(m) {
    const top = 70;
    m.group('base');
    m.prism(oct(20, 20, 19.4), 0, 3.6, stoneDark, { taper: 0.95, bevel: 0.8 });
    m.prism(oct(20, 20, 15), 3.6, 5.6, S.hazard, { taper: 0.98, top: stone });
    m.prism(oct(20, 20, 12.6), 5.6, 13, S.house, { taper: 0.82, bevel: 0.6, top: ironDark });
    for (let i = 0; i < 4; i++) {
        const a = (TAU * i) / 4 + TAU / 8;
        m.push().move(20, 20, 0).rotZ(a);
        m.extrude('y', [[9, 3], [18, 3], [18, 6.4], [11.6, 13], [9, 24], [7, 24], [7, 3]], -2, 2, iron, { bevel: 0.4 });
        m.detail(() => { m.box(12.4, -2.5, 3.4, 17, 2.5, 5, S.pipeDark); for (const y of [-1.4, 1.4]) m.cyl(16.6, y, 6, 7.4, 0.6, 0.6, S.pipe, { n: 5 }); });
        m.pop();
    }
    m.detail(() => {
        K.fusebox(m, '+y', 17.4, 31.2, 5.6, 5.2, 6);
        K.fusebox(m, '-x', 8.8, 17.4, 5.6, 5.2, 6);
        m.box(19, 31.2, 13, 21, 32.4, 14, S.red);
        for (const [a, b] of [[4.2, 1], [5.7, -1]]) { const c = Math.cos(a), s = Math.sin(a); m.pipe([[20 + c * 17, 20 + s * 17, 3.6], [20 + c * 16.4, 20 + s * 16.4, 8], [20 + c * 10, 20 + s * 10, 15 + b], [20 + c * 5, 20 + s * 5, 17]], 0.8, S.black, { n: 5 }); }
    });

    m.group('coil', 0.3);
    coil(m, 20, 20, 13, top - 12, 9.4, 5.6, 6, { n: 14 });
    m.detail(() => { for (let i = 0; i < 4; i++) m.beam(ring(8.2, i, 24), ring(5, i, top - 13), 0.9, 0.9, S.pipeDark); });

    m.group('head', 0.6);
    m.lathe(20, 20, [[3, top - 12.4], [5.4, top - 11], [5.4, top - 9.6], [2.6, top - 8.4], [2.6, top - 5]], S.steelLight, { n: 12, open: true });
    m.torus(20, 20, top - 8.4, 8, 1.3, copper, { n: 14, k: 6 });
    m.detail(() => { for (let i = 0; i < 4; i++) m.beam(ring(2.4, i, top - 8.4), ring(7.4, i, top - 8.4), 0.9, 0.9, S.steelDark); });
    m.ball(20, 20, top, 6.8, chrome, { n: 16, rows: 9 });
    m.point('muzzle', 20, 20, top);

    arcs(m, 'NATSLA_A', [20 + 6, 20, top], [20 + 5.6, 20 + 3, 34], { count: 4, seconds: 0.6, amp: 4, r: 0.5, steps: 5 });
    // Charging: the windings light up one after the other, then the ball
    const glow = M.light('tesla'), hot = M.light('hot'), now = m.now, parts = [];
    for (let k = 0; k < 5; k++) {
        m.now = now;
        m.part(`charge${k}`, { casts: false });
        parts.push(`charge${k}`);
        const step = (top - 25) / 6;
        for (let i = 0; i <= k + 1 && i < 6; i++) { const R = 9.7 + ((5.9 - 9.7) * i) / 5, z = 13 + i * step; m.oneSided(() => m.cyl(20, 20, z + step * 0.26, z + step * 0.56, R, R, i === k + 1 ? hot : glow, { n: 14, open: true, bottom: null })); }
        if (k > 2) m.oneSided(() => m.ball(20, 20, top, 6.9 + (k - 2) * 0.3, k === 4 ? hot : glow, { n: 12, rows: 7 }));
    }
    m.now = now;
    m.anim('NATSLA_B', { kind: 'frames', parts, seconds: 0.9 });
    resting(m, 'NATSLA_B', [20, 20, top + 6.8]);
    finish(m, { fire: [[27, 27, 14], [20, 26, 40]], holes: [[27, 27, 18, 7], [14, 16, 44, 5]] });
}

// ---------------------------------------------------------------- sentry gun
export function NALASR(m) {
    m.group('base');
    m.prism(oct(20, 20, 17.4), 0, 2.4, stoneDark, { taper: 0.95, bevel: 0.6 });
    m.lathe(20, 20, [[12.6, 2.4], [11.4, 6.4], [11.4, 8]], stone, { n: 14, bands: [S.house, stone], top: ironDark });
    for (let i = 0; i < 4; i++) { m.push().move(20, 20, 0).rotZ((TAU * i) / 4 + TAU / 8); m.extrude('y', [[9, 2], [16.4, 2], [16.4, 4], [12.4, 8], [9, 8]], -2.2, 2.2, iron, { bevel: 0.4 }); m.detail(() => { for (const y of [-1.3, 1.3]) m.cyl(15, y, 4, 5.4, 0.6, 0.6, S.pipe, { n: 5 }); }); m.pop(); }
    m.detail(() => {
        m.lathe(20, 20, [[9.4, 8], [9.4, 8.8], [8.4, 8.8]], S.hazard, { n: 14, open: true, bottom: null });
        K.sandbags(m, [[4.6, 33], [12, 37.4], [20, 38]], 0, 2);
        m.box(29.6, 31, 0, 35, 35, 4, S.olive, { bevel: 0.4 });
        for (const x of [30.4, 32, 33.6]) m.rod([x, 31.6, 4.4], [x, 34.4, 4.4], 0.5, brass, { n: 5 });
        K.fusebox(m, '-y', 17.6, 8.6, 2.4, 4.8, 5.4);
        m.pipe([[20, 6.6, 3], [20, 3, 3], [20, 1.4, 1]], 0.7, S.black, { n: 5 });
    });

    m.part('turret', { pivot: [20, 20, 9] });
    m.cyl(20, 20, 8.4, 10.6, 6.4, 5.8, S.gun, { n: 12 });
    m.prism([[12, 14.6], [22, 13], [27, 16], [27, 24], [22, 27], [12, 25.4]], 10.6, 17.4, cream, { taper: 0.84, ox: -0.5, bevel: 0.7 });
    for (const s of [1, -1]) {
        m.push().move(20, 20, 0).scale(1, s, 1);
        // Side plates in the colour of the player, drums with belts
        m.extrude('y', [[-7.4, 10.4], [4.4, 10.4], [6.4, 13], [3.4, 17], [-6.4, 17]], 6.2, 7.6, S.house, { bevel: 0.4 });
        m.push().move(-1, 9.8, 14).rotX(TAU / 4).cyl(0, 0, -2, 2.2, 3.4, 3.4, ironDark, { n: 10 }).pop();
        m.detail(() => { m.beam([1.6, 9.6, 15.6], [6, 4.6, 15.4], 2.4, 0.7, brass); m.box(-1.8, 11.9, 13.4, -0.2, 12.4, 14.8, S.pipe); });
        m.pop();
    }
    m.box(9.4, 16.4, 11.4, 12.8, 23.6, 16, S.louvreDark, { bevel: 0.5 });
    m.detail(() => {
        K.lid(m, 16.6, 20, 17.2, 2.4);
        m.box(20.6, 18.4, 17.2, 23.4, 21.6, 19.4, ironDark, { bevel: 0.5, side: S.glassDark });
        spotlight(m, 21.6, 24.6, 16.6, [1, 0, -0.12], 1.4);
        K.aerial(m, 12.4, 16.6, 16, 10);
    });

    m.part('barrel', { parent: 'turret', pivot: [25, 20, 14.4] });
    m.box(23.6, 15.4, 12, 28.4, 24.6, 16.8, S.gun, { bevel: 0.9 });
    for (const y of [17.4, 22.6]) {
        K.barrel(m, 28, 43, y, 14.4, 1.05, { sleeve: 0.62, brake: false });
        m.detail(() => { for (let i = 0; i < 3; i++) m.rod([31 + i * 2.6, y, 14.4], [31.8 + i * 2.6, y, 14.4], 2.1, S.steelDark, { n: 8 }); m.rod([41, y, 14.4], [43, y, 14.4], 1.6, S.gun, { n: 6, r1: 1.3 }); });
    }
    m.part('base');
    finish(m, { fire: [[14, 27, 8]], holes: [[27, 27, 6, 6]] });
}

// ---------------------------------------------------------------- flak cannon
export function NAFLAK(m) {
    m.group('base');
    m.prism(oct(20, 20, 19.4), 0, 2.6, stoneDark, { taper: 0.96, bevel: 0.6 });
    m.group('drum', 0.2);
    m.prism(oct(20, 20, 15.4), 2.6, 12.4, M.bands(brick, [[0, 2.4, stoneDark], [-3, 0, stone]]), { taper: 0.94, top: stone });
    m.lathe(20, 20, [[14.6, 9.4], [15.4, 9.6], [15.4, 11.4], [14.6, 11.6]], S.house, { n: 8, from: TAU / 16, to: TAU * 17 / 16, open: true, bottom: null });
    for (let i = 0; i < 4; i++) { m.push().move(20, 20, 0).rotZ((TAU * i) / 4 + TAU / 8); m.extrude('y', [[12.4, 2], [18.6, 2], [18.6, 5], [15.6, 13.6], [12.4, 13.6]], -2.4, 2.4, stone, { bevel: 0.5 }); m.pop(); }
    m.detail(() => {
        // Way up at the back, ammunition at the front
        for (let i = 0; i < 4; i++) m.box(3.4 + i * 1.8, 16.6, 2.4, 5.4 + i * 1.8, 23.4, 4.6 + i * 2.6, S.grille, { bottom: S.steelDark });
        K.sandbags(m, [[22, 38], [31, 36], [36.6, 30]], 0, 2);
        for (let i = 0; i < 3; i++) m.rod([8.6 + i * 2, 33.4, 4], [8.6 + i * 2, 39, 4], 0.95, brass, { n: 6, r1: 0.95 });
        m.box(7.2, 34, 2.2, 14, 38.4, 3, S.wood);
        K.fusebox(m, '+x', 33.8, 17.6, 3, 5, 6);
        wallStar(m, '+y', 20, 34.3, 6.2, 2.8, S.houseLight, 0.5);
    });

    m.part('turret', { pivot: [20, 20, 12.4] });
    m.cyl(20, 20, 12.4, 14.4, 10.4, 10, S.gun, { n: 14 });
    m.lathe(20, 20, [[8, 14.4], [6.6, 17]], ironDark, { n: 12 });
    // Cradle: two cheeks, seat, shield
    for (const s of [1, -1]) {
        m.push().move(20, 20, 0).scale(1, s, 1);
        m.extrude('y', [[-6, 14.4], [6, 14.4], [3, 26], [-3, 26]], 5.6, 7.4, S.house, { bevel: 0.4 });
        m.push().move(0, 7.4, 22.6).rotX(-TAU / 4).cyl(0, 0, 0, 1, 2.2, 1.8, S.steelDark, { n: 8 }).pop();
        m.extrude('z', [[6.6, 1.6], [8, 1.6], [6.4, 10.4], [5.2, 10.4]], 15, 24.4, cream);
        m.detail(() => { m.box(-8.6, 6.8, 15, -4.4, 10.4, 19, S.olive, { bevel: 0.4 }); m.box(-8.4, 7.2, 19, -4.6, 10, 19.6, brass); m.torus(8.8, 9.4, 17, 1.7, 0.3, S.pipe, { n: 8, k: 4 }); });
        m.pop();
    }
    m.box(8.4, 17.4, 14.4, 12, 22.6, 16.2, S.steelDark);
    m.detail(() => { m.box(9, 18, 17.6, 12, 22, 18.4, S.rubber); m.box(8.4, 18, 18.4, 9.2, 22, 22, S.rubber); m.rod([10.4, 20, 16.2], [10.4, 20, 17.6], 0.6, S.pipe, { n: 5 }); });

    // Four barrels, raised: the gun only fires at aircraft
    m.part('barrel', { parent: 'turret', pivot: [20, 20, 22.6] });
    m.push().move(20, 20, 22.6).rotY(-0.62);
    m.box(-8.4, -5, -4.4, 6, 5, 4.4, ironDark, { bevel: 1 });
    m.box(-10.6, -3.4, -2.8, -8.4, 3.4, 2.8, S.gun, { bevel: 0.6 });
    m.box(-4, -3.6, 4.4, 2, 3.6, 6.6, S.house, { bevel: 0.6 });
    for (const y of [-2.7, 2.7]) for (const z of [-2.3, 2.3]) {
        m.push().rotY(TAU / 4);
        m.lathe(-z, y, [[1.7, 6], [1.7, 12], [1.05, 12.8], [0.95, 22.4], [1.7, 22.8], [1.6, 25.4]], S.gun, { n: 7, top: S.dark });
        m.pop();
        m.point('muzzle', 25.4, y, z);
    }
    m.detail(() => { for (const x of [9.4, 17.4]) m.box(x, -4.2, -3.8, x + 1.4, 4.2, 3.8, S.steelDark, { bevel: 0.4 }); m.torus(3, 5.8, 6.4, 1.6, 0.25, S.pipe, { n: 8, k: 3 }); m.rod([-2, -3, 6.6], [-2, -3, 8.6], 0.4, S.pipe, { n: 4 }); });
    m.pop();
    m.part('drum');
    finish(m, { fire: [[27, 29, 12]], holes: [[28, 30, 9, 7]] });
}

// ---------------------------------------------------------------- battle bunker
export function NABNKR(m) {
    const shell = M.concrete('stone:4.3', { px: 15, py: 11 });
    m.group('base');
    m.prism(cutRect(2, 2, 78, 78, 14), 0, 3, stoneDark, { taper: 0.98, bevel: 0.7 });
    m.group('walls', 0.12);
    m.prism(cutRect(8, 8, 72, 72, 17), 3, 11, M.bands(shell, [[0, 2.4, stoneDark]]), { taper: 0.95 });
    // Ring of loopholes between two slabs, then the roof
    m.prism(cutRect(12.4, 12.4, 67.6, 67.6, 15.4), 11, 18, M.fields(S.dark, [[0.44, 0.3, 0.56, 0.7, S.warm]]));
    for (let i = 0; i < 8; i++) { m.push().move(40, 40, 0).rotZ((TAU * i) / 8); for (const y of [-11.4, 11.4]) m.box(23, y - 2, 11, 30, y + 2, 18, shell); m.detail(() => { for (const y of [-5.4, 4.6]) m.box(27, y, 11, 29, y + 0.8, 18, S.steelDark); m.box(27, -9.4, 11, 29.6, 9.4, 12.2, S.steel); }); m.pop(); }
    m.prism(cutRect(7, 7, 73, 73, 17), 18, 24, M.bands(shell, [[1.4, 4.2, S.house]]), { taper: 0.94, top: shell });
    m.prism(cutRect(17, 17, 63, 63, 12), 24, 27, shell, { taper: 0.9, top: starOn(M.concrete('stone:4.6', { px: 15, py: 15 }), 'team:4.4', { r: 0.4 }) });
    // Entrances on two sides
    for (const [side, x, y] of [['+y', 40, 70], ['-x', 10, 40]]) facing(m, side, x, y, 0, () => { m.box(-7, -4, 3, 7, 6, 14, stone, { bevel: 0.7 }); m.box(-8, -4, 14, 8, 7, 16, S.house, { bevel: 0.6 }); m.box(-3.4, 6, 3, 3.4, 6.3, 12, S.steelDark); m.detail(() => { m.box(-2.8, 6.3, 3.4, 2.8, 6.8, 11.4, iron); m.box(1.4, 6.8, 7, 2.2, 7.4, 8.2, brass); }); later(m, 'door', 0, 8, 3); });
    m.group('roof', 0.4);
    K.lid(m, 54, 54, 27, 3.4);
    vent(m, 26, 26, 27, 2, 4.4);
    m.box(24, 50, 27, 32, 57, 31, S.olive, { bevel: 0.6 });
    K.aerial(m, 56, 26, 27, 18);
    spotlight(m, 66, 40, 24, [1, 0, -0.4], 1.6);
    spotlight(m, 40, 66, 24, [0, 1, -0.4], 1.6);
    m.group('yard', 0.6);
    K.sandbags(m, [[74, 52], [74, 62], [62, 74], [52, 74]], 0, 3);
    K.sandbags(m, [[54, 5], [66, 7], [75, 18]], 0, 2);
    m.detail(() => { for (const [x, y] of [[8, 12], [14, 7]]) for (const [a, b] of [[[-4, -3, 0], [4, 3, 7]], [[-4, 3, 0], [4, -3, 7]], [[0, -5, 6], [0, 5, 1]]]) m.beam([x + a[0], y + a[1], a[2]], [x + b[0], y + b[1], b[2]], 1.4, 1.4, iron); });
    K.crate(m, 6, 62, 0, 6, 6, 6);
    finish(m, { fire: [[56, 60, 24], [24, 30, 28]], holes: [[64, 62, 19, 11], [20, 14, 14, 8]] });
}

// ---------------------------------------------------------------- gates
// Gate between two towers, `along` x or y; the leaf sinks into the ground.
const gate = (name, along) => (m) => {
    const P = (a, b, c, d) => (along === 'x' ? [a, b, c, d] : [b, a, d, c]), box = (a0, b0, z0, a1, b1, z1, mat, opt) => { const [x0, y0, x1, y1] = P(a0, b0, a1, b1); return m.box(x0, y0, z0, x1, y1, z1, mat, opt); };
    m.group('base');
    box(1, 9, 0, 119, 31, 0.8, stoneDark);
    m.group('towers', 0.2);
    for (const a of [12, 108]) {
        box(a - 11, 8, 0, a + 11, 32, 4, stoneDark, { bevel: 0.8 });
        box(a - 9, 10, 4, a + 9, 30, 27, M.bands(brick, [[8, 11, S.house], [-2.4, 0, stone]]), { top: stoneDark });
        box(a - 10.4, 8.6, 27, a + 10.4, 31.4, 30, stoneLight, { bevel: 0.7 });
        const [x, y] = P(a, 20, 0, 0);
        m.prism([[x - 8, y - 8], [x + 8, y - 8], [x + 8, y + 8], [x - 8, y + 8]], 30, 41, S.house, { taper: 0.1 });
        star(m, x, y, 45, 3.4, brass, along === 'x' ? TAU / 4 : 0);
        for (const side of along === 'x' ? ['+y', '-y'] : ['+x', '-x']) { const s = side[0] === '+' ? 1 : -1; medal(m, side, along === 'x' ? x : x + s * 10, along === 'x' ? y + s * 10 : y, 20, 3.4); m.detail(() => m.box(...(along === 'x' ? [x - 3, y + s * 10 - 0.4, 5.6, x + 3, y + s * 10 + 0.4, 13] : [x + s * 10 - 0.4, y - 3, 5.6, x + s * 10 + 0.4, y + 3, 13]), S.louvreDark)); }
        // Lamps, camera and the housing of the hoist towards the passage
        const inner = a < 60 ? 1 : -1, face = `${inner > 0 ? '+' : '-'}${along}`, [lx, ly] = P(a + inner * 9, 20, 0, 0);
        m.detail(() => facing(m, face, lx, ly, 0, () => { m.box(-4.6, 0, 21, 4.6, 3, 26, iron, { bevel: 0.5 }); for (const q of [-7.6, 7.6]) m.box(q - 1, 0, 14, q + 1, 1.6, 17, S.amber); }));
        for (const b of [11.6, 28.4]) { const [sx, sy] = P(a + inner * 7, b, 0, 0); spotlight(m, sx, sy, 30, along === 'x' ? [inner, 0, -0.7] : [0, inner, -0.7], 1.3); }
    }
    m.detail(() => { for (const a of [22.4, 96.6]) box(a, 16, 0, a + 1.4, 24, 21, S.steelDark); box(23, 15.4, 0.8, 97, 24.6, 1.2, S.hazard); });
    const home = m.now, [px, py] = P(60, 20, 0, 0);
    m.part('leaf', { pivot: [px, py, 0] });
    const plate = M.steel('steel:3.8', { px: 12, py: 9 });
    box(23.4, 18, 1, 96.6, 22, 18, M.bands(plate, [[0, 4, S.hazard]]), { top: S.steelDark });
    box(23.4, 17.2, 18, 96.6, 22.8, 20, S.house, { bevel: 0.5 });
    for (const a of [35, 47.4, 60, 72.6, 85]) m.detail(() => box(a - 0.8, 17.2, 1.6, a + 0.8, 22.8, 18, S.steelDark));
    m.now = home;
    m.anim(name, { kind: 'slide', part: 'leaf', way: [0, 0, -18.6], seconds: 5 });
    finish(m, { fire: [[...P(14, 24, 0, 0).slice(0, 2), 30]], holes: [[...P(16, 28, 0, 0).slice(0, 2), 20, 9], [...P(106, 12, 0, 0).slice(0, 2), 14, 7]] });
};
export const NAGATE_A = gate('NAGATE_A', 'x'), NAGATE_B = gate('NAGATE_B', 'y');
