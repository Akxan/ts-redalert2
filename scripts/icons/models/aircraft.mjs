// Aircraft for the icons: +x front, +y left, z up, a fighter is about 70 units long.
import { T, block, both, disc, gun, lamp, plate, slab, star, team } from './armor.mjs';
import { allied } from './details.mjs';

const HALF = Math.PI / 2;
/** Body from rings [x, radius, z, squash?] from the tail to the nose. */
const body = (m, rings, mat, { bands, n = 22, squash = 1 } = {}) => {
    for (let i = 1; i < rings.length; i++) {
        const [x0, r0, z0 = 0] = rings[i - 1], [x1, r1, z1 = z0] = rings[i];
        const mat2 = bands?.[i - 1] ?? mat;
        for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2, b = ((k + 1) / n) * Math.PI * 2;
            const at = (x, r, z, q) => [x, Math.cos(q) * r, z + Math.sin(q) * r * squash];
            const slope = (r0 - r1) / (x1 - x0);
            const N = (q) => { const l = Math.hypot(slope, Math.cos(q), Math.sin(q) / squash); return [slope / l, Math.cos(q) / l, Math.sin(q) / squash / l]; };
            const wide = Math.max(r0, r1) * Math.PI * 2, uv = (x, q) => [x - rings[0][0], (q / (Math.PI * 2)) * wide];
            const long = rings.at(-1)[0] - rings[0][0];
            m.tri(at(x0, r0, z0, a), at(x1, r1, z1, a), at(x1, r1, z1, b), N(a), N(a), N(b), uv(x0, a), uv(x1, a), uv(x1, b), long, wide, mat2);
            m.tri(at(x0, r0, z0, a), at(x1, r1, z1, b), at(x0, r0, z0, b), N(a), N(b), N(b), uv(x0, a), uv(x1, b), uv(x0, b), long, wide, mat2);
        }
    }
    return m;
};
/** Flat wing on both sides: root and tip as [back, front, y, z]. */
const wing = (m, root, tip, thick, mat, { edge = mat, sides = [1, -1] } = {}) => {
    for (const s of sides) {
        const p = [[root[0], s * root[2], root[3]], [root[1], s * root[2], root[3]], [tip[1], s * tip[2], tip[3]], [tip[0], s * tip[2], tip[3]]];
        const thin = [1, 1, 0.4, 0.4];
        const up = p.map(([x, y, z], i) => [x, y, z + (thick * thin[i]) / 2]), low = p.map(([x, y, z], i) => [x, y, z - (thick * thin[i]) / 2]);
        m.poly(up, undefined, mat);
        m.poly(low, [0, 0, -1], mat);
        for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4, a = p[i], b = p[j], n = [(b[1] - a[1]) * s, -(b[0] - a[0]) * s, 0], l = Math.hypot(...n) || 1;
            m.poly([low[i], low[j], up[j], up[i]], n.map((v) => v / l), edge);
        }
    }
};
/** Upright fin: outline [[x, z], ...] at y, leaning outwards. */
const fin = (m, outline, y, lean, mat, thick = 1) => {
    m.push().move(0, y, 0).rotX(-lean);
    slab(m, outline, -thick / 2, thick / 2, mat, { c: 0.2 });
    m.pop();
};
const missile = (m, x, y, z, l, r, tip = T.red) => {
    m.push().move(x, y, z).rotY(HALF);
    m.lathe(0, 0, [[r * 0.7, -l / 2], [r, -l / 2 + r], [r, l / 2 - r * 3], [r * 0.7, l / 2 - r], [0.02, l / 2]], T.whitePlain, { n: 12, open: true, bands: [T.gun, T.whitePlain, tip, tip] });
    for (let i = 0; i < 4; i++) {
        m.push().rotZ(i * HALF + HALF / 2);
        m.poly([[r, 0, -l / 2], [r * 2.6, 0, -l / 2], [r * 2.6, 0, -l / 2 + r * 1.6], [r, 0, -l / 2 + r * 4]], [0, 1, 0], T.teamClean);
        m.pop();
    }
    m.pop();
};
const nozzle = (m, x, y, z, r) => {
    m.push().move(x, y, z).rotY(-HALF);
    m.lathe(0, 0, [[r * 1.1, -3], [r * 1.12, 0], [r * 0.92, 3], [r * 0.78, 2.4], [r * 0.7, -1]], T.gun, { n: 18, open: true });
    m.cyl(0, 0, -1, -0.8, r * 0.7, r * 0.7, T.amber, { n: 16 });
    m.pop();
};
const canopy = (m, x0, x1, z, r, high, mat = T.glass) => {
    m.push().move((x0 + x1) / 2, 0, z).scale((x1 - x0) / 2, r, high);
    m.dome(0, 0, 0, 1, 1, mat, { n: 24, rows: 8 });
    m.pop();
};
const night = plate('#3d4254', { mud: 0, bolts: false, gloss: 0.4 }), nightPlain = plate('#3d4254', { px: 0, py: 0, mud: 0, bolts: false, gloss: 0.4 });
const hullTeam = team({ mud: 0 });
const clean = plate('#dcd6c4', { mud: 0, bolts: false });
const ribs = (color, dark, count, house) => {
    const base = plate(color, { px: 0, py: 0, mud: 0, bolts: false, house });
    const line = plate(dark, { px: 0, py: 0, mud: 0, bolts: false, house: false });
    return { clean: true, shade(o, s, t, w, h, x, y, z, seed) {
        base.shade(o, s, t, w, h, x, y, z, seed);
        const u = ((s / w) * count) % 1, v = ((t / h) * 18) % 1;
        if (u < 0.05 || v < 0.05) {
            line.shade(o, s, t, w, h, x, y, z, seed);
        }
        else if (u < 0.1 || v < 0.1) {
            o.r *= 1.12;
            o.g *= 1.12;
            o.b *= 1.12;
        }
    } };
};

export const AIRCRAFT = {
    /** Light attack jet with wide air intakes and bombs. */
    harrier(m) {
        body(m, [[-36, 1.4, 3], [-24, 3.4, 2], [-8, 5.4, 0.6], [8, 5.6, 0.4], [18, 4.4, 0], [28, 2.6, -0.8], [35, 0.4, -1.4]], clean, { bands: [clean, clean, clean, clean, hullTeam, hullTeam], squash: 1.05 });
        canopy(m, 10, 24, 3.2, 3, 4.2);
        both((s) => {
            // intakes and rotating nozzles
            slab(m, [[-10, -4], [9, -4], [11, 0], [9, 4.4], [-10, 3.6]], s > 0 ? 4 : -9.4, s > 0 ? 9.4 : -4, clean, { c: 1.2, sides: [undefined, T.inside, T.inside] });
            for (const x of [-9, 3]) {
                m.push().move(x, s * 9.2, -2).rotX((-s * HALF)).rotZ(0);
                m.cyl(0, 0, -1, 1.6, 2.6, 2.2, T.gun, { n: 14 });
                m.pop();
            }
            missile(m, 2, s * 16, -1.4, 15, 1.2);
            missile(m, -4, s * 22.6, -1.8, 15, 1.2);
            block(m, -4, s * 16 - 0.5, -0.4, 6, s * 16 + 0.5, 1.8, T.gun, { c: 0.2 });
            block(m, -9, s * 22.6 - 0.5, -0.8, 1, s * 22.6 + 0.5, 1.4, T.gun, { c: 0.2 });
            disc(m, -9, s * 14, 3.5, 3.6, T.teamClean);
            star(m, -9, s * 14, 3.8, 3.3, T.whitePlain);
        });
        wing(m, [-16, 8, 4.6, 3.2], [-21, -11, 31, 0.2], 1.8, clean);
        wing(m, [-21.4, -11, 27, 0.7], [-22, -14, 32, 0], 1.9, T.teamClean);
        wing(m, [-37, -27, 2, 3], [-42, -36, 14, 1.4], 1.2, T.teamClean);
        fin(m, [[-37, 4], [-22, 4], [-33, 19], [-40, 19]], 0, 0, T.teamClean, 1.2);
        star(m, -34, 0.7, 11.4, 3, T.whitePlain, 1);
        star(m, -34, -0.7, 11.4, 3, T.whitePlain, -1);
        m.rod([35, 0, -1.4], [42, 0, -1.6], 0.3, T.gun);
        return { nozzles: [[-9, 10.4, -3], [-9, -10.4, -3]], tail: [-37, 0, 3] };
    },
    /** Dark twin tailed fighter. */
    blackEagle(m) {
        body(m, [[-34, 4, 0], [-14, 5.6, 0], [8, 5, 0.4], [20, 3.8, 0.2], [32, 2, -0.8], [40, 0.3, -1.6]], night, { bands: [night, night, night, hullTeam, night], squash: 0.9 });
        canopy(m, 12, 27, 2.8, 2.8, 4.4, T.glassCyan);
        both((s) => {
            slab(m, [[-34, -3.8], [10, -3.8], [14, 0.6], [12, 3.8], [-34, 3.6]], s > 0 ? 3.4 : -10, s > 0 ? 10 : -3.4, night, { c: 1.2, sides: [undefined, T.inside, T.inside] });
            nozzle(m, -36, s * 6, 0, 4);
            fin(m, [[-38, 3], [-18, 3], [-31, 21], [-39, 21]], s * 9, s * 0.24, T.teamClean, 1.1);
            missile(m, -4, s * 17, -2.4, 18, 1.3, T.amber);
            missile(m, -10, s * 25, -2.4, 18, 1.3, T.amber);
            block(m, -8, s * 17 - 0.5, -1.4, 2, s * 17 + 0.5, 1, T.gun, { c: 0.2 });
            block(m, -15, s * 25 - 0.5, -1.4, -5, s * 25 + 0.5, 1, T.gun, { c: 0.2 });
        });
        wing(m, [-26, 10, 9, 1.4], [-27, -16, 34, 0.6], 1.7, night);
        wing(m, [-26.8, -13, 28.4, 0.9], [-27.4, -17, 35, 0.6], 1.9, T.teamClean);
        wing(m, [-41, -28, 9, 0], [-45, -38, 21, -0.6], 1.2, nightPlain);
        both((s) => {
            // eagle head lines on the nose
            m.push().move(28, s * 2.6, 0.4).rotX((-s * HALF)).rotZ(s * 0.1);
            m.poly([[-4, -1, 0.2], [6, 0, -0.6], [-4, 1, 0.2]], [0, 0, 1], T.craneYellow);
            m.pop();
        });
        m.rod([40, 0, -1.6], [46, 0, -1.8], 0.28, T.gun);
        return { nozzles: [[-39, 6, 0], [-39, -6, 0]] };
    },
    /** Folding wing attack plane of the carriers. */
    hornet(m) {
        body(m, [[-30, 2.6, 0], [-12, 4.6, 0], [8, 4.6, 0], [20, 3.4, -0.4], [30, 1.6, -1], [35, 0.3, -1.4]], clean, { bands: [clean, clean, clean, clean, hullTeam], squash: 0.95 });
        canopy(m, 10, 22, 2.6, 2.4, 3.6, T.glassCyan);
        both((s) => {
            slab(m, [[-28, -3], [4, -3], [7, 0], [4, 2.8], [-28, 2.6]], s > 0 ? 2.8 : -7.6, s > 0 ? 7.6 : -2.8, clean, { c: 1, sides: [undefined, T.inside, T.inside] });
            nozzle(m, -30, s * 4.6, 0, 3);
            fin(m, [[-30, 2.4], [-16, 2.4], [-26, 15], [-32, 15]], s * 6.6, s * 0.34, T.teamClean, 0.9);
            missile(m, -5, s * 14, -1.6, 14, 1.1);
            missile(m, -10, s * 25.4, 0.2, 13, 1);
            disc(m, -11, s * 14, 1.7, 3, T.teamClean);
            star(m, -11, s * 14, 2, 2.8, T.whitePlain);
        });
        wing(m, [-20, 2, 7, 1], [-18, -9, 25, 0.6], 1.5, clean);
        wing(m, [5, 18, 2.6, 1], [-1, 1, 8, 1], 0.8, clean);
        wing(m, [-34, -23, 7, 0], [-38, -31, 17, -0.4], 1, T.teamClean);
        return { nozzles: [[-33, 4.6, 0], [-33, -4.6, 0]] };
    },
    /** Transport helicopter at rest in the air. `turn` = angle of the rotor. */
    nighthawk(m, { turn = 0.5 } = {}) {
        slab(m, [[-14, -8], [20, -8], [29, -4], [30, 0], [22, 8.6], [-14, 9]], -8.4, 8.4, night, { c: 2.6 });
        slab(m, [[16, 7.6], [22.6, 7.4], [29.4, 0.6], [27, -0.6], [18, 1]], -7.4, 7.4, T.glassCyan, { c: 1 });
        both((s) => {
            m.poly([[19, s * 8.45, 1], [27, s * 7.6, 0], [21.6, s * 8, 6.4], [17, s * 8.45, 6.6]], [0, s, 0], T.glassCyan);
            m.box(-7, s * 8.3, -5.6, 9, s * 8.7, 6, T.inside);
            m.box(9.4, s * 8.3, -6, 10.6, s * 9.4, 6.6, nightPlain);
            block(m, -14, s * 8.2, -6, -8, s * 9, 6.6, T.teamClean, { c: 0.3 });
            // engines
            m.push().move(-3, s * 5, 12).rotY(HALF);
            m.lathe(0, 0, [[2, -12], [3.4, -9], [3.6, 6], [2.8, 9], [2, 8], [1.9, 2]], nightPlain, { n: 16, open: true });
            m.pop();
            // wings with rockets
            block(m, -4, s * 8, 6.4, 5, s * 20, 7.8, nightPlain, { c: 0.4 });
            m.push().move(1, s * 16, 3.4).rotY(HALF);
            m.lathe(0, 0, [[2.4, -8], [3, -6], [3, 6], [2.4, 8], [0.02, 8]], T.teamClean, { n: 16, open: true });
            for (let i = 0; i < 6; i++) {
                m.cyl(Math.cos(i * 1.047) * 1.6, Math.sin(i * 1.047) * 1.6, 7.8, 8.3, 0.6, 0.6, T.black, { n: 8 });
            }
            m.pop();
            m.beam([6, s * 7, -7], [8, s * 9.6, -12], 1.2, 1.2, T.gun);
            m.push().move(8, s * 10, -12.6).rotX(-s * HALF);
            m.cyl(0, 0, -1.2, 1.2, 2.8, 2.8, T.rubber, { n: 16 });
            m.pop();
            lamp(m, 28.4, s * 4, -4.4, 1.2);
        });
        m.push().move(0, 0, 0);
        body(m, [[-52, 1.6, 6], [-34, 2.6, 5], [-13, 6, 2.6]], night, { bands: [T.teamClean, night], squash: 1.1 });
        m.pop();
        fin(m, [[-52, 4], [-43, 4.4], [-53, 21], [-60, 21]], 0, 0, T.teamClean, 1.3);
        wing(m, [-58, -51, 0.6, 7], [-59, -54, 11, 7], 0.9, nightPlain);
        m.push().move(-56, 1.8, 18).rotX(HALF);
        for (let i = 0; i < 4; i++) {
            m.push().rotZ(i * HALF + 0.4);
            m.box(0.6, -0.7, -0.2, 9, 0.7, 0.2, T.steel);
            m.pop();
        }
        m.cyl(0, 0, -1, 1, 1.2, 1.2, T.gun, { n: 12 });
        m.pop();
        m.cyl(0, 0, 10, 17, 2.4, 1.6, T.gun, { n: 14 });
        m.cyl(0, 0, 16.4, 18.6, 3.2, 2.6, nightPlain, { n: 16 });
        for (let i = 0; i < 4; i++) {
            m.push().rotZ(turn + i * HALF);
            m.poly([[2.6, -0.6, 17.4], [44, -2, 16.2], [44, 1.6, 16.9], [2.6, 0.8, 18]], undefined, T.black);
            m.poly([[2.6, -0.6, 17], [44, -2, 15.8], [44, 1.6, 16.5], [2.6, 0.8, 17.6]], undefined, T.black);
            m.poly([[36, -1.82, 16.6], [44.4, -2.05, 16.4], [44.4, 1.65, 17.1], [36, 1.5, 17.3]], undefined, T.craneYellow);
            m.pop();
        }
        m.rod([28, 0, -5], [38, 0, -5.4], 0.5, T.gun);
        return {};
    },
    /** Giant airship: ribbed hull, fins and a gondola in the colour of the player. */
    kirov(m) {
        const skin = ribs('#b3b0a6', '#6c6e76', 12), nose = ribs(undefined, '#7a1a1a', 12, true);
        body(m, [[-92, 1.4], [-84, 9], [-70, 17], [-46, 24.6], [-18, 28], [14, 28.4], [44, 25], [66, 18.6], [80, 11.4], [89, 4.6], [93, 0.4]], skin, { bands: [nose, nose, skin, skin, skin, skin, skin, nose, nose, nose], n: 36 });
        // band around the middle
        body(m, [[-6, 28.7], [-5, 29.2], [6, 29.4], [7, 28.9]], T.teamClean, { n: 36 });
        for (let i = 0; i < 4; i++) {
            m.push().rotX(i * HALF + HALF / 2);
            slab(m, [[-92, 6], [-70, 15], [-60, 19], [-82, 40], [-100, 40]], -1.4, 1.4, T.teamClean, { c: 0.5 });
            slab(m, [[-101, 8], [-93, 6], [-101, 38], [-107, 38]], -1.1, 1.1, T.whitePlain, { c: 0.4 });
            m.pop();
        }
        both((s) => {
            m.push().rotX(s * 0.24);
            star(m, 26, s * 27.6, 0, 11.6, T.brass, s, 0);
            m.pop();
            // engines on arms
            for (const x of [-34, 26]) {
                m.beam([x, s * 20, -14], [x, s * 33, -21], 2, 5, T.dark);
                m.push().move(x, s * 35, -22).rotY(HALF);
                m.lathe(0, 0, [[2, -10], [4.4, -7], [5, 0], [4.4, 7], [2.4, 9.6]], T.teamClean, { n: 18, smooth: true });
                m.lathe(0, 0, [[9, -10], [9.8, -10], [9.8, -7.4], [9, -7.4]], T.gun, { n: 22, open: true });
                for (let i = 0; i < 4; i++) {
                    m.push().rotZ(i * HALF + 0.5);
                    m.poly([[1.4, -1, -9.4], [8.8, -1.8, -9.8], [8.8, 1.8, -8.4], [1.4, 1, -9]], undefined, T.steel);
                    m.pop();
                }
                m.pop();
            }
        });
        // gondola
        slab(m, [[-32, -39], [26, -39], [38, -33], [39, -29], [32, -25], [-32, -25]], -8.6, 8.6, T.dark, { c: 1.6, sides: [undefined, undefined, T.glass, T.glass] });
        both((s) => {
            m.box(-30, s * 8.4, -34.4, 30, s * 8.8, -30.4, T.amber);
            for (let i = 0; i < 9; i++) {
                m.box(-31 + i * 7, s * 8.4, -35, -29.6 + i * 7, s * 9.2, -30, T.gun);
            }
            block(m, -33, s * 8.2, -39, 28, s * 9.6, -36, T.teamClean, { c: 0.4 });
        });
        m.box(-20, -5, -40.4, 14, 5, -39, T.inside);
        for (const x of [-22, 18]) {
            m.beam([x, -5, -26], [x, -5, -20], 2, 2, T.gun);
            m.beam([x, 5, -26], [x, 5, -20], 2, 2, T.gun);
        }
        return { bay: [-4, 0, -42] };
    },
    /** Four engined cargo plane with an open tail. */
    transport(m) {
        body(m, [[-52, 3, 7], [-34, 7.6, 3], [-12, 9.4, 0], [22, 9.4, 0], [36, 7.6, -0.8], [45, 4.4, -2.4], [49, 1, -3.4]], clean, { bands: [clean, clean, clean, clean, hullTeam, hullTeam], n: 26 });
        slab(m, [[37, 2], [43, 0.6], [40, 5], [34, 7.6]], -5.6, 5.6, T.glass, { c: 0.4 });
        wing(m, [-14, 8, 6, 8], [-10, 0, 66, 9], 2.6, clean);
        wing(m, [-10.4, 1, 54, 8.9], [-10, 0, 67, 9], 2.9, T.teamClean);
        both((s) => {
            for (const y of [24, 43]) {
                m.push().move(6, s * y, 6.6).rotY(HALF);
                m.lathe(0, 0, [[1.4, -14], [3.2, -9], [3.6, 2], [2.8, 6], [1.6, 7]], T.teamClean, { n: 16, smooth: true });
                m.lathe(0, 0, [[1.5, 7], [1.4, 9], [0.02, 10.4]], T.gun, { n: 12, open: true });
                for (let i = 0; i < 4; i++) {
                    m.push().rotZ(i * HALF + y * 0.1);
                    m.poly([[1, -0.8, 7.6], [10, -1.3, 7.2], [10, 1.3, 8.6], [1, 0.8, 8.2]], undefined, T.black);
                    m.pop();
                }
                m.pop();
            }
            disc(m, -4, s * 58, 10.4, 5, T.whitePlain);
            star(m, -4, s * 58, 10.7, 4.4, T.teamClean);
            wing(m, [-56, -46, 1, 10], [-56, -50, 22, 10.6], 1.6, clean, { sides: [s] });
            for (let i = 0; i < 5; i++) {
                m.box(4 + i * 6, s * 9, 1.6, 6.6 + i * 6, s * 9.6, 4.2, T.glass);
            }
        });
        fin(m, [[-58, 8], [-34, 8.6], [-51, 34], [-60, 34]], 0, 0, T.teamClean, 2);
        star(m, -52, 1.2, 24, 5, T.whitePlain, 1);
        star(m, -52, -1.2, 24, 5, T.whitePlain, -1);
        // cargo door
        slab(m, [[-52, -3], [-34, -9], [-33, -8], [-51, -2]], -6, 6, T.dark, { c: 0.2 });
        return {};
    },
};
export { allied, gun, missile };
