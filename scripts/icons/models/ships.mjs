// Ships for the icons: +x bow, +y port, z = 0 water line, a destroyer is about 130 units long.
import { T, aerial, block, both, disc, drum, lamp, metal, plate, slab, tower } from './armor.mjs';
import { allied, red } from './details.mjs';
import { AIRCRAFT } from './aircraft.mjs';

const HALF = Math.PI / 2;
const steel = plate('#b4b8b6', { mud: 0, px: 14, py: 7 }), steelDark = plate('#7e848c', { mud: 0, px: 14, py: 7 }), deck = plate('#6e7680', { mud: 0, px: 12, py: 6, bolts: false });
const cream = plate('#dfd8c4', { mud: 0, px: 9, py: 7, bolts: false }), warm = plate('#a59a86', { mud: 0, px: 12, py: 7 }), warmDark = plate('#726a60', { mud: 0, px: 12, py: 7 });
const foot = metal('#5e2622', 0.2), runway = plate('#4a505c', { mud: 0, px: 22, py: 0, bolts: false });
const windows = (m, x0, x1, y0, y1, z0, z1) => {
    // Row of panes around a deckhouse, a little in front of its walls.
    m.box(x0 - 0.2, y0 - 0.2, z0, x1 + 0.2, y1 + 0.2, z1, T.black);
    const n = Math.max(2, Math.round((y1 - y0) / 3.6)), l = (y1 - y0) / n;
    for (let i = 0; i < n; i++) {
        m.box(x1 + 0.1, y0 + i * l + 0.4, z0 + 0.3, x1 + 0.6, y0 + (i + 1) * l - 0.4, z1 - 0.3, T.glassCyan);
    }
    const k = Math.max(2, Math.round((x1 - x0) / 3.6)), d = (x1 - x0) / k;
    for (let i = 0; i < k; i++) {
        both((s) => {
            const y = s > 0 ? y1 : y0;
            m.box(x0 + i * d + 0.4, y, z0 + 0.3, x0 + (i + 1) * d - 0.4, y + s * 0.6, z1 - 0.3, T.glassCyan);
        });
    }
};
/** Hull from stations [x, half width of the deck, half width at the water, height of the deck], stern to bow. */
const hull = (m, stations, mat, { floor = deck, band = T.team, high = 0.3, rail = true } = {}) => {
    for (let i = 1; i < stations.length; i++) {
        const [xa, wa, va, za] = stations[i - 1], [xb, wb, vb, zb] = stations[i];
        both((s) => {
            const line = (x, w, v, z, t) => [x, s * (v + (w - v) * t), z * t];
            const steps = [-0.25, 0.1, 1 - high, 1], mats = [foot, mat, band];
            for (let k = 0; k < 3; k++) {
                const a = line(xa, wa, va, za, steps[k]), b = line(xb, wb, vb, zb, steps[k]), c = line(xb, wb, vb, zb, steps[k + 1]), d = line(xa, wa, va, za, steps[k + 1]);
                const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
                let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
                const l = Math.hypot(...n) || 1;
                n = n.map((v) => (n[1] * s < 0 ? -v : v) / l);
                m.poly([a, b, c, d], n, mats[k]);
            }
            m.poly([[xa, 0, za], [xb, 0, zb], [xb, s * wb, zb], [xa, s * wa, za]], [0, 0, 1], floor);
            if (rail && wb > 0.6) {
                m.beam([xa, s * (wa - 0.3), za + 3], [xb, s * (wb - 0.3), zb + 3], 0.4, 0.4, T.whitePlain);
                m.beam([xb, s * (wb - 0.3), zb], [xb, s * (wb - 0.3), zb + 3], 0.4, 0.4, T.whitePlain);
            }
        });
    }
    const [x, w, v, z] = stations[0];
    m.poly([[x, -v, -z * 0.25], [x, v, -z * 0.25], [x, w, z], [x, -w, z]], [-1, 0, 0], mat);
};
const gunTurret = (m, x, z, { k = 1, turn = 0, pitch = 0.14, barrels = 1, mat = T.team } = {}) => {
    const tips = [];
    m.push().move(x, 0, z).rotZ(turn).scale(k, k, k);
    m.cyl(0, 0, 0, 2, 6.6, 6.2, T.darkPlain, { n: 22 });
    tower(m, [[-7, -5], [2, -6], [7, -3.6], [7, 3.6], [2, 6], [-7, 5]], 2, 10.4, mat, { taper: 0.8, ox: -0.6 });
    for (let i = 0; i < barrels; i++) {
        const y = (i - (barrels - 1) / 2) * 4;
        m.push().move(5, y, 6.4).rotY(HALF - pitch);
        m.lathe(0, 0, [[1.5, 0], [1.5, 5], [0.95, 6], [0.85, 22], [1.2, 22.2], [1.2, 24], [0.6, 24]], T.gun, { n: 12, open: true });
        tips.push(m.tf([0, 0, 24]));
        m.pop();
    }
    m.pop();
    return tips;
};
const radarMast = (m, x, z, h, { mat = cream, dish = 0.5 } = {}) => {
    m.mast(x, 0, z, z + h, 7, 2, T.steel, { r: 0.5, bays: 4 });
    m.box(x - 1, -8, z + h * 0.7, x + 1, 8, z + h * 0.7 + 1, mat);
    both((s) => m.ball(x, s * 8, z + h * 0.7 + 1.8, 1.4, T.whitePlain, { n: 12, rows: 8 }));
    m.push().move(x, 0, z + h).rotZ(dish);
    m.cyl(0, 0, 0, 2, 1.4, 1, T.gun, { n: 10 });
    m.push().rotY(-0.2);
    m.box(-0.6, -7, 1.6, 0.8, 7, 5.4, T.slats);
    m.pop().pop();
    aerial(m, x - 2, 0, z + h, 12, { lean: 0 });
};
const funnel = (m, x, z, r, h, mat) => {
    m.push().move(x, 0, z).scale(1.5, 1, 1);
    m.lathe(0, 0, [[r, 0], [r * 0.88, h * 0.62], [r * 0.86, h * 0.86], [r * 0.9, h], [r * 0.68, h], [r * 0.66, h - 2]], mat, { n: 22, open: true, bands: [mat, T.teamClean, T.gun] });
    m.cyl(0, 0, h - 2, h - 1.9, r * 0.7, r * 0.7, T.inside, { n: 18 });
    m.pop();
};
const LONG = (k, h, w) => [[-64, w * 0.86, w * 0.74, h], [-40, w, w * 0.86, h], [10, w, w * 0.84, h], [34, w * 0.8, w * 0.58, h * 1.06], [52, w * 0.5, w * 0.28, h * 1.18], [66, w * 0.1, w * 0.02, h * 1.34]].map(([x, a, b, z]) => [x * k, a, b, z]);

export const SHIPS = {
    /** One gun in front, helicopter deck behind. */
    destroyer(m) {
        hull(m, LONG(1, 13, 14), steel);
        const tips = gunTurret(m, 33, 13.4, { k: 1.25 });
        block(m, -30, -10.4, 13, 20, 10.4, 21, cream, { c: 1 });
        slab(m, [[0, 21], [18, 21], [14, 33], [0, 33]], -8.4, 8.4, cream, { c: 1 });
        windows(m, 1, 14.6, -8.4, 8.4, 27, 30.4);
        block(m, -1, -10, 33, 13, 10, 34.6, T.teamPlain, { c: 0.4 });
        radarMast(m, 3, 34.6, 22);
        funnel(m, -16, 21, 5.2, 16, cream);
        both((s) => {
            for (let i = 0; i < 2; i++) {
                m.push().move(-24, s * 7.4, 24.4 + i * 4).rotZ(s * 0.5).rotY(HALF - 0.2);
                m.lathe(0, 0, [[1.8, -7], [1.8, 7], [1.3, 7], [1.3, 4]], T.gunLight, { n: 14, open: true });
                m.pop();
            }
            allied(m, -10, 13.7, 7, 4.6, s);
            m.push().move(8, s * 11.8, 17).rotY(HALF);
            m.lathe(0, 0, [[0.1, -5], [1.6, -3], [1.9, 0], [1.6, 3], [0.1, 5]], T.amber, { n: 12, smooth: true });
            m.pop();
        });
        disc(m, -47, 0, 13.1, 9.6, T.teamClean);
        disc(m, -47, 0, 13.3, 8.2, deck);
        m.box(-50, -4.4, 13.2, -48.4, 4.4, 13.7, T.whitePlain);
        m.box(-45.6, -4.4, 13.2, -44, 4.4, 13.7, T.whitePlain);
        m.box(-50, -0.8, 13.2, -44, 0.8, 13.7, T.whitePlain);
        return { tips };
    },
    /** Tall deckhouse with flat radar faces, rows of rocket hatches. */
    aegis(m) {
        hull(m, LONG(1.02, 15, 16), cream);
        for (const [x0, n] of [[28, 4], [-46, 5]]) {
            block(m, x0 - 1, -9, 14.6, x0 + n * 5 + 1, 9, 17, steelDark, { c: 0.6 });
            for (let i = 0; i < n; i++) {
                for (let k = 0; k < 4; k++) {
                    block(m, x0 + i * 5 + 0.4, -8 + k * 4.1, 17, x0 + i * 5 + 4.4, -8 + k * 4.1 + 3.6, 17.8, k % 3 ? T.whitePlain : T.teamPlain, { c: 0.3 });
                }
            }
        }
        tower(m, [[-20, -11.6], [16, -11.6], [22, -6], [22, 6], [16, 11.6], [-20, 11.6]], 15, 40, cream, { taper: 0.72, c: 1.4, sides: [undefined, T.team, undefined, T.team] });
        // radar faces
        both((s) => {
            m.push().move(14.8, s * 7.6, 27).rotZ(s * 0.76).rotY(HALF - 0.2);
            m.prism(Array.from({ length: 8 }, (_, i) => [Math.cos((i + 0.5) * 0.785) * 5.6, Math.sin((i + 0.5) * 0.785) * 5.6]), 0.6, 1.8, T.glassCyan);
            m.prism(Array.from({ length: 8 }, (_, i) => [Math.cos((i + 0.5) * 0.785) * 6.4, Math.sin((i + 0.5) * 0.785) * 6.4]), 0.2, 1.2, T.gun);
            m.pop();
            allied(m, -4, 11, 24, 4.4, s);
        });
        windows(m, -8, 12.4, -8.4, 8.4, 35, 38.4);
        block(m, -10, -8.6, 39.6, 11, 8.6, 41.4, T.teamPlain, { c: 0.5 });
        m.push().move(-1, 0, 41);
        m.lathe(0, 0, [[4, 0], [3.4, 5], [5.4, 7], [6.4, 10], [5.4, 14], [3, 16], [0.02, 16.6]], T.whitePlain, { n: 24, smooth: true });
        m.pop();
        radarMast(m, -13, 41, 18, { dish: 1.1 });
        return { launch: [40, 2, 18] };
    },
    /** Flight deck with angled runway, island and parked aircraft. */
    carrier(m) {
        hull(m, [[-78, 17, 13, 15], [-50, 19, 14, 15], [30, 19, 13, 15], [58, 14, 7, 15], [80, 6, 0.6, 16]], steel, { rail: false, high: 0.24 });
        tower(m, [[-80, -21], [-60, -27], [30, -27], [52, -20], [82, -11], [82, 9], [56, 16], [20, 24], [-80, 21]], 14, 18.4, steelDark, { taper: 1, c: 0.7, top: runway });
        // markings
        const line = (x0, y0, x1, y1, w, mat, z = 18.5) => {
            const l = Math.hypot(x1 - x0, y1 - y0), nx = (-(y1 - y0) / l) * w, ny = ((x1 - x0) / l) * w;
            m.poly([[x0 + nx, y0 + ny, z], [x1 + nx, y1 + ny, z], [x1 - nx, y1 - ny, z], [x0 - nx, y0 - ny, z]], [0, 0, 1], mat);
        };
        for (let i = 0; i < 9; i++) {
            line(-70 + i * 16, 9 - i * 1.4, -61 + i * 16, 8.2 - i * 1.4, 0.8, T.whitePlain);
        }
        line(-78, 18, 74, 5.4, 0.6, T.craneYellow);
        line(-78, 0.4, 78, -12, 0.6, T.craneYellow);
        m.box(80, -9, 18.2, 82, 8, 18.6, T.hazard);
        // island
        block(m, -26, -25.6, 18, 6, -14.6, 33, cream, { c: 1 });
        slab(m, [[-14, 33], [4, 33], [1, 44], [-12, 44]], -24, -15.6, cream, { c: 0.8 });
        m.box(-13, -24.2, 38, 2.6, -15.4, 41.6, T.glassCyan);
        block(m, -24, -26, 24, 4, -14.2, 27, T.teamPlain, { c: 0.4 });
        block(m, -14, -25, 44, 3, -14.8, 46, T.teamPlain, { c: 0.4 });
        m.push().move(0, -20, 0);
        radarMast(m, -7, 46, 18, { dish: 0.9 });
        m.pop();
        m.push().move(-20, -20, 33);
        m.lathe(0, 0, [[3, 0], [2.6, 7], [3.2, 9], [2, 9], [1.9, 6]], T.gun, { n: 18, open: true });
        m.pop();
        // aircraft
        for (const [x, y, turn] of [[-52, -13, 0.5], [-62, 8, -0.3], [22, -16, 0.7], [44, -9, 0.6]]) {
            m.push().move(x, y, 21.6).rotZ(turn).scale(0.36, 0.36, 0.36);
            AIRCRAFT.hornet(m);
            m.pop();
        }
        both((s) => m.beam([80, s * 3, 18], [84, s * 3, 20], 1, 1, T.gun));
        return { start: [70, 3, 24] };
    },
    /** Turtle-backed boat with two rocket racks and a flak gun. */
    seaScorpion(m) {
        hull(m, [[-46, 14, 12, 11], [-24, 16, 14, 11], [10, 16, 13, 11], [32, 11, 7, 13], [50, 1.4, 0.4, 16]], warm, { floor: warmDark });
        slab(m, [[-22, 11], [16, 11], [8, 23], [-18, 23]], -10, 10, warm, { c: 1.4 });
        windows(m, -8, 9.4, -9.4, 9.4, 16.6, 20);
        block(m, -19, -11, 22.6, 9, 11, 24.4, T.teamPlain, { c: 0.5 });
        m.push().move(-10, 0, 24);
        m.cyl(0, 0, 0, 4, 6.6, 6, T.darkPlain, { n: 20 });
        const tips = [];
        m.push().move(0, 0, 8).rotY(-0.6);
        block(m, -8, -6, -4, 6, 6, 4, T.team, { c: 1 });
        for (const y of [-3.4, 3.4]) {
            for (const z of [-1.9, 1.9]) {
                m.push().move(6, y, z).rotY(HALF);
                m.lathe(0, 0, [[1.5, 0], [1.5, 6], [0.95, 6.6], [0.85, 26], [1.6, 27], [1.6, 30], [0.7, 30]], T.gun, { n: 12, open: true });
                tips.push(m.tf([0, 0, 30]));
                m.pop();
            }
        }
        m.pop().pop();
        // ram and search light at the bow, depth charges at the stern
        slab(m, [[26, 12], [50, 15.4], [58, 15], [52, 18], [28, 17]], -4.6, 4.6, T.teamPlain, { c: 1 });
        lamp(m, 40, 0, 20.4, 2.6, T.whitePlain);
        both((s) => {
            for (let i = 0; i < 4; i++) {
                drum(m, -40 + i * 5.4, s * 9, 13.6, 2.4, 7, { mat: i & 1 ? T.teamPlain : T.gunLight });
            }
            slab(m, [[-46, 11], [-20, 11], [-20, 13], [-46, 13]], s > 0 ? 5 : -13.4, s > 0 ? 13.4 : -5, warmDark, { c: 0.4 });
            red(m, -4, 14.8, 6.6, 4, s);
        });
        aerial(m, 4, -7, 24, 20);
        return { tips };
    },
    /** Attack submarine with its bow above the waves. */
    submarine(m) {
        const skin = plate('#5c6474', { mud: 0, px: 16, py: 8, gloss: 0.45 });
        const ring = (x, r) => [r, x];
        m.push().rotY(HALF);
        m.lathe(0, 0, [ring(-70, 1), ring(-58, 6), ring(-40, 10.4), ring(-10, 12.4), ring(28, 12.6), ring(36, 12.3), ring(52, 10.8), ring(62, 8), ring(67, 4.6), ring(69, 0.4)], skin, { n: 30, smooth: true, open: true, bands: [T.teamClean, skin, skin, skin, T.teamClean, skin, skin, skin, skin] });
        m.pop();
        block(m, -44, -4.6, 9.4, 46, 4.6, 12.8, steelDark, { c: 1.4 });
        slab(m, [[-17, 11], [15, 11], [11, 33], [-12, 33]], -5.4, 5.4, T.teamPlain, { c: 2.2 });
        slab(m, [[-13, 25.6], [12.4, 25.6], [11.8, 28.6], [-12.6, 28.6]], -5.7, 5.7, skin, { c: 1 });
        for (const x of [6, 12, 18, 24]) {
            both((s) => m.cyl(x + 14, s * 2, 12.8, 13.3, 1.7, 1.7, T.gun, { n: 14 }));
        }
        both((s) => {
            red(m, 0, 5.5, 18.6, 5.4, s);
            slab(m, [[0, 24], [10, 24], [7, 25.4], [-2, 25.4]], s > 0 ? 5 : -14, s > 0 ? 14 : -5, skin, { c: 0.3 });
            m.box(3, s * 1.6 - 0.8, 31, 5, s * 1.6 + 0.8, 40 + s * 3, T.gun);
            // torpedo tubes
            for (const z of [0, 5]) {
                m.push().move(54, s * 5.2, z).rotZ(s * 0.3).rotY(HALF - 0.1);
                m.lathe(0, 0, [[2.6, 0], [2.6, 5.4], [1.9, 5.8], [1.8, 4]], T.gunLight, { n: 16, open: true });
                m.cyl(0, 0, 4.4, 4.5, 1.9, 1.9, T.inside, { n: 14 });
                m.pop();
            }
            slab(m, [[-66, 2], [-52, 2], [-58, 4], [-66, 4]], s > 0 ? 3 : -16, s > 0 ? 16 : -3, T.teamClean, { c: 0.3 });
        });
        m.box(10.6, -4, 25.8, 12.8, 4, 28.4, T.glassCyan);
        slab(m, [[-68, 3], [-54, 5], [-60, 18], [-68, 18]], -0.8, 0.8, T.teamClean, { c: 0.3 });
        aerial(m, -6, 0, 31, 16, { lean: 0 });
        return {};
    },
    /** Heavy ship with two big rockets on its deck. */
    dreadnought(m) {
        hull(m, LONG(1.1, 16, 18), warm, { floor: warmDark });
        block(m, -58, -13, 15.6, -14, 13, 27, warm, { c: 1.2 });
        slab(m, [[-48, 27], [-18, 27], [-22, 47], [-44, 47]], -10, 10, warm, { c: 1.2 });
        windows(m, -43, -21.6, -9.6, 9.6, 39, 43);
        block(m, -46, -12, 46.6, -19, 12, 48.6, T.teamPlain, { c: 0.5 });
        both((s) => {
            red(m, -34, 10.6, 33, 5, s);
            funnel(m, -52, 27, 3.8, 13, warm);
        });
        radarMast(m, -32, 48.6, 20, { mat: warm });
        const rockets = [];
        both((s) => {
            m.push().move(-8, s * 7.4, 20).rotY(-0.34);
            both((k) => m.beam([-4, k * 4, 0], [46, k * 4, 0], 1.6, 2, T.craneYellow));
            for (let i = 0; i < 5; i++) {
                m.beam([i * 10, -4, 0], [i * 10, 4, 0], 1.2, 1.2, T.craneYellow);
            }
            m.push().move(-4, 0, 6.4).rotY(HALF);
            m.lathe(0, 0, [[2.6, -3], [3.8, 0], [5, 4], [5.2, 34], [5, 42], [3.6, 51], [1.6, 58], [0.02, 62]], T.whitePlain, { n: 24, smooth: true, open: true, bands: [T.gun, T.gun, T.whitePlain, T.whitePlain, T.teamPlain, T.teamPlain, T.teamPlain] });
            m.lathe(0, 0, [[5.3, 9], [5.4, 9.2], [5.4, 12], [5.3, 12.2]], T.teamPlain, { n: 24, open: true });
            for (let i = 0; i < 4; i++) {
                m.push().rotZ(i * HALF + HALF / 2);
                slab(m, [[4, -2], [11, -3], [11, 3], [4, 11]], -0.6, 0.6, T.teamPlain, { c: 0.2 });
                m.pop();
            }
            rockets.push(m.tf([0, 0, -4]));
            m.pop();
            m.rod([26, 0, 0], [20, 0, -10], 1.6, T.chrome, { n: 10 });
            m.pop();
        });
        gunTurret(m, 52, 17, { k: 1.05, barrels: 2 });
        return { rockets, back: [-Math.cos(0.34), 0, -Math.sin(0.34)] };
    },
};
