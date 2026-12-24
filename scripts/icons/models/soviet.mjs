// Soviet structures: brick, weathered concrete, ribbed iron and copper. Same format as _allied.mjs.
import { K, M, S, TAU, bolt, clamp, crane, ease, hash, lattice, oct, onion, ring, smoke, sparks, star, swirl } from './parts.mjs';
import { flag } from './allied.mjs';
import { LOOKS, POSE, figure } from './people.mjs';
import { Model } from './Model.mjs';

const brick = M.brick('#8c4632');
const stone = M.concrete('#91877a', { px: 16, py: 10, stain: 0.5 }), stoneDark = S.sovietDark;
const iron = M.steel('#70695f', { px: 16, py: 12, gloss: 0.12 }), ironDark = M.steel('#4a463f', { px: 14, py: 10, gloss: 0.14 });
const trim = M.bands(brick, [[0, 4, stoneDark], [-6, -2.6, S.house], [-2.6, 0, stone]]);
const hall = M.windows(trim, { bw: 12, rows: 1, ww: 0.5, wh: 0.5, base: 6, lit: 0.22, glass: '#2a3038', frame: '#8a8070' });
const copper = M.paint('#a8653a', { gloss: 0.5, grain: 0.25 }), verdigris = M.paint('#5f9484', { gloss: 0.3, grain: 0.3 }), bronze = M.paint('#8a6a3e', { gloss: 0.5, grain: 0.2 });
const nose = M.paint('#b02c1e', { gloss: 0.35 });
const ceramic = M.paint('#7c3c28', { gloss: 0.5 }), chrome = S.chrome, redRoof = S.ribbedRed, dirt = M.apron('#6b645a', { slab: 20 });
const trefoil = { shade(o, s, t, w, h, X, Y, Z, seed) { const x = s - w / 2, y = t - h / 2, r = Math.hypot(x, y) / (Math.min(w, h) / 2), a = Math.atan2(y, x), leaf = Math.cos(3 * (a - Math.PI / 2)) > 0; if (r > 1) { stone.shade(o, s, t, w, h, X, Y, Z, seed); return; } const on = r < 0.18 || (r > 0.28 && r < 0.84 && leaf); M.set(o, on ? [24, 22, 20] : [222, 178, 36]); } };
// A row of merlons along a wall top.
const teeth = (m, x0, y0, x1, y1, z, mat = stone) => { const l = Math.hypot(x1 - x0, y1 - y0), n = Math.round(l / 7); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n; m.box(x - 1.9, y - 1.4, z, x + 1.9, y + 1.4, z + 3.2, mat); } };
const buttress = (m, x, y, z, w = 5, d = 4) => m.box(x - w / 2, y - d / 2, 0, x + w / 2, y + d / 2, z, stone, { bevel: 1 });
// Arched hall roof along x (axis 'x') or y.
const vault = (m, axis, a0, a1, b0, b1, z, h, mat, opt = {}) => { const n = 7, p = [[a0, z]]; for (let i = 1; i < n; i++) { const q = Math.PI * (i / n); p.push([(a0 + a1) / 2 - Math.cos(q) * ((a1 - a0) / 2), z + Math.sin(q) * h]); } p.push([a1, z]); m.extrude(axis, p, b0, b1, mat, opt); };
const teslaTower = (m, x, y, z, h, r) => {
    m.prism(oct(x, y, r + 5), z, z + 6, stoneDark, { taper: 0.9 }); m.prism(oct(x, y, r + 1), z + 6, z + 11, S.house, { taper: 0.85 });
    const n = Math.round((h - 16) / 6), k = (h - 16) / n;
    m.cyl(x, y, z + 11, z + h - 4, r * 0.5, r * 0.36, ironDark, { n: 14 });
    for (let i = 0; i < n; i++) { const R = r * (1 - 0.4 * (i / n)), a = z + 11 + i * k; m.lathe(x, y, [[R * 0.6, a], [R, a + k * 0.3], [R, a + k * 0.5], [R * 0.6, a + k * 0.8]], i % 2 ? copper : ceramic, { n: 20, open: true, smooth: true }); }
    m.cyl(x, y, z + h - 5, z + h - 3, r * 0.6, r * 0.6, S.steelLight, { n: 16 }); m.ball(x, y, z + h + r * 0.35, r * 0.62, chrome, { n: 18, rows: 12 });
};
let bronzeMan;
const statue = (m, x, y, z, k, yaw) => {
    if (!bronzeMan) { bronzeMan = new Model('statue'); const L = { ...LOOKS.CONS, head: 'helmet', band: null, back: null, gun: 'rifle', k: 1 }; figure(bronzeMan, L, { ...POSE.ready(L), z: 11.6, lean: -0.04, L: [1.6, -2.6], R: [-1.8, 2.6], hl: [1.6, -4.4, 15.6], gun: { at: [3.2, 4.6, 5.4], dir: [0.12, 0.05, 1], one: true } }); }
    const q = bronzeMan, P = (t, i) => [q.pos[t * 9 + i * 3], q.pos[t * 9 + i * 3 + 1], q.pos[t * 9 + i * 3 + 2]], N = (t, i) => [q.nrm[t * 9 + i * 3], q.nrm[t * 9 + i * 3 + 1], q.nrm[t * 9 + i * 3 + 2]], U = (t, i) => [q.uv[t * 6 + i * 2], q.uv[t * 6 + i * 2 + 1]];
    m.push().move(x, y, z).rotZ(yaw).scale(k, k, k);
    for (let t = 0; t < q.mat.length; t++) m.tri(P(t, 0), P(t, 1), P(t, 2), N(t, 0), N(t, 1), N(t, 2), U(t, 0), U(t, 1), U(t, 2), q.size[t * 2], q.size[t * 2 + 1], bronze);
    m.pop();
};

export const SOVIET = {
    NAPOWR: {
        base(m) {
            K.plinth(m, 2, 2, 118, 78, 3, S.sovietDark);
            m.group('hall', 0.08);
            m.box(6, 6, 3, 70, 48, 26, hall, { top: S.roofDark, bevel: 1 });
            vault(m, 'x', 7, 47, 8, 68, 26, 17, redRoof, { end: S.glassDark });
            for (const x of [14, 38, 62]) { m.push().move(x, 0, 0); vault(m, 'x', 6, 48, 0, 4, 26, 18.4, S.house); m.pop(); }
            for (const x of [6, 27, 48, 70]) buttress(m, x, 48, 24); for (const y of [16, 36]) buttress(m, 70, y, 24, 4, 5);
            m.group('annex', 0.25);
            m.box(8, 52, 3, 60, 74, 15, iron, { top: S.grille, front: S.louvreDark, side: S.louvreDark, bevel: 1 }); for (const x of [18, 34, 50]) m.cyl(x, 63, 15, 17, 5, 5, ironDark, { n: 16, top: S.dark });
            m.pipe([[66, 62, 3], [66, 62, 20], [80, 62, 20]], 2.2, copper); m.pipe([[62, 68, 3], [62, 68, 11], [84, 68, 11]], 1.8, S.pipeDark);
            m.group('coil', 0.45);
            teslaTower(m, 94, 20, 3, 62, 12); teslaTower(m, 94, 58, 3, 62, 12);
            m.box(108, 32, 3, 117, 46, 13, S.house, { side: S.louvreDark, front: S.louvreDark, bevel: 1 });
        },
        holes: [[60, 46, 22, 13], [94, 62, 24, 8], [28, 66, 14, 9]],
        anims: { NAPOWR_A(m, f) { const a = [94, 20, 69], b = [94, 58, 69], k = f.k; if (k % 9 < 6) bolt(m, a, b, k >> 0, { amp: 6, n: 7, r: 0.7 }); if (k % 7 < 4) bolt(m, a, b, k + 50, { amp: 9, n: 8, r: 0.45, mat: S.white }); if (k % 11 < 4) bolt(m, b, [66, 40, 44], k + 90, { amp: 6, n: 7, r: 0.5 }); if (k % 13 < 4) bolt(m, a, [66, 14, 42], k + 130, { amp: 6, n: 7, r: 0.5 }); for (const p of [a, b]) if (k % 3) m.ball(p[0], p[1], p[2], 3.4, f.dmg ? S.amber : S.blue, { n: 10, rows: 7 }); } },
    },
    NAREFN: {
        base(m) {
            K.plinth(m, 2, 2, 118, 118, 3, S.sovietDark);
            m.group('hall', 0.08);
            m.box(8, 8, 3, 68, 58, 30, hall, { top: S.roofDark, bevel: 1 }); m.gable(8, 8, 68, 58, 30, 15, 'x', redRoof, brick, 2);
            for (const x of [8, 28, 48, 68]) buttress(m, x, 58, 27);
            m.box(30, 28, 40, 50, 38, 50, iron, { top: S.house, front: S.louvreDark, side: S.louvreDark });
            m.group('stack', 0.5); K.chimney(m, 82, 16, 3, 88, 8.4, { mat: brick, rings: 2, rim: stoneDark }); K.chimney(m, 102, 18, 3, 70, 7, { mat: brick, rings: 1, rim: stoneDark });
            m.group('tower', 0.25);
            m.box(74, 36, 3, 112, 86, 25, M.bands(iron, [[3, 7, S.hazard], [-5, -1.5, S.house]]), { top: S.grille, bevel: 1.2, side: M.fields(M.bands(iron, [[-5, -1.5, S.house]]), [[0.14, 0, 0.86, 17, S.dark]]) });
            m.box(80, 42, 25, 106, 80, 40, S.ribbedDark, { top: ironDark, bevel: 1.4 }); m.prism([[82, 46], [102, 46], [102, 76], [82, 76]], 40, 51, S.rust, { taper: 1.3, top: S.dark });
            m.box(110, 40, 22, 126, 82, 25.4, S.house, { bevel: 0.8 }); for (const y of [42, 80]) m.beam([112, y, 14], [124, y, 22], 2.2, 2.2, ironDark);
            m.group('silo', 0.35);
            for (const [x, y] of [[24, 84], [54, 92]]) { m.cyl(x, y, 3, 6, 15.4, 15.4, stoneDark, { n: 24 }); m.lathe(x, y, [[13.6, 6], [13.6, 16], [13.6, 20], [13.6, 36]], S.rust, { n: 26, bands: [S.rust, S.house, S.rust], open: true }); m.lathe(x, y, [[14.6, 36], [2, 46]], redRoof, { n: 26 }); m.cyl(x, y, 45, 49, 2.6, 2.6, ironDark, { n: 10 }); for (const z of [10, 27, 33]) m.cyl(x, y, z, z + 0.9, 14, 14, ironDark, { n: 26, open: true }); }
            m.pipe([[24, 84, 48], [24, 84, 53], [54, 92, 53], [54, 92, 48]], 2, copper); m.pipe([[54, 92, 53], [92, 66, 53]], 2, copper);
            K.crate(m, 84, 100, 3, 8, 8, 7); K.drums(m, 100, 104, 3, [[0, 0, S.rust], [4.4, 1, S.house], [1, 5, S.rust]]);
        },
        bib(m) { m.box(114, 30, 0, 164, 92, 0.7, M.apron('#6b645a', { mark: (s, t, w, h) => ((Math.abs(t - 10) < 0.8 || Math.abs(t - h + 10) < 0.8) && s % 9 < 6 ? '#b89030' : null) })); },
        holes: [[60, 54, 28, 14], [100, 80, 40, 10], [54, 96, 28, 9]],
        anims: {
            NAREFNL1(m, f) { m.ball(112, 41, 27.6, 1.5, f.k % 2 ? S.amber : S.black, { n: 8, rows: 6 }); }, NAREFNL2(m, f) { m.ball(112, 81, 27.6, 1.5, f.k % 2 ? S.black : S.amber, { n: 8, rows: 6 }); },
            NAREFNL3(m, f) { m.ball(82, 16, 90 + (f.k & 1), 3 + (f.k % 3) * 0.7, S.amber, { n: 10, rows: 7 }); m.ball(82 + (f.k % 2), 15, 95, 2, S.red, { n: 8, rows: 6 }); smoke(m, 102, 18, 72, f.t, 'soot', { n: 2, rise: 20, r0: 3, r1: 6 }); },
            NAREFNL4(m, f) { m.ball(24, 84, 54.6, 1.4, f.k % 3 ? S.black : S.red, { n: 8, rows: 6 }); m.ball(54, 92, 54.6, 1.4, f.k % 3 === 1 ? S.red : S.black, { n: 8, rows: 6 }); },
            NAREFNOR(m, f) { const gold = M.light('#f4c030', 0.7), hot = M.light('#fff0b0'); for (let j = 0; j < 10; j++) { const q = f.t * 1.5 - j * 0.065; if (q > 0 && q < 1) m.box(123 - q * 16 - 1.5, 49 + ((j * 7) % 24), 7 + q * 16, 123 - q * 16 + 1.5, 52 + ((j * 7) % 24), 9.8 + q * 16, j % 3 ? gold : hot); } },
        },
    },
    NAHAND: {
        base(m) {
            K.plinth(m, 2, 2, 78, 78, 3, dirt);
            m.group('house', 0.1);
            const w = M.windows(trim, { bw: 11, rows: 1, ww: 0.42, wh: 0.46, base: 7, lit: 0.35, glass: '#2a3038', frame: '#8a8070' });
            m.box(5, 5, 3, 75, 30, 27, w, { top: S.roofDark, bevel: 0.8 }); m.box(5, 30, 3, 28, 75, 27, w, { top: S.roofDark, bevel: 0.8 });
            teeth(m, 28, 30, 74, 30, 27); teeth(m, 28, 34, 28, 74, 27); teeth(m, 75, 6, 75, 29, 27); teeth(m, 6, 75, 27, 75, 27);
            for (const [x, y] of [[75, 30], [28, 75]]) { m.box(x - 5, y - 5, 3, x + 3, y + 3, 33, stone, { bevel: 1 }); m.hip(x - 5, y - 5, x + 3, y + 3, 33, 6, S.house, 1); }
            m.box(48, 29, 3, 62, 33, 18, stone); m.box(50, 32, 3, 60, 33.8, 15, S.dark); m.box(28, 44, 3, 32, 58, 18, stone); m.box(31, 46, 3, 32.8, 56, 15, S.dark);
            m.box(10, 10, 27, 24, 24, 34, iron, { front: S.louvreDark, side: S.louvreDark, bevel: 1 }); K.vent(m, 42, 16, 27); K.vent(m, 52, 16, 27);
            m.group('statue', 0.4);
            m.prism(oct(55, 55, 17), 3, 7, stoneDark, { taper: 0.94 }); m.prism(oct(55, 55, 13, 4, 0.5), 7, 27, stone, { taper: 0.84, top: stoneDark }); m.prism(oct(55, 55, 12, 4, 0.5), 27, 30, S.house, {}); star(m, 63, 63, 17, 6, S.house);
            statue(m, 55, 55, 30, 2.9, Math.PI / 4);
        },
        holes: [[70, 28, 22, 10], [28, 66, 18, 10], [16, 16, 30, 8]],
        anims: {},
    },
    NAWEAP: {
        base(m, st) {
            const open = st.open;
            if (st.part === 'inside') { m.box(8, 40, 0, 200, 80, 0.8, M.apron('#4a453f')); m.box(8, 38, 0, 10, 82, 40, ironDark); m.box(8, 37, 0, 132, 40, 40, M.bands(S.ribbedDark, [[22, 26, S.hazard]])); m.box(20, 40, 0.8, 128, 41.5, 12, S.louvreDark); for (const x of [30, 62, 94]) m.box(x, 57, 1, x + 16, 63, 1.4, S.hazard); return; }
            if (st.part === 'shaft') { m.box(30, 38, 0, 110, 82, 30, S.grille, { top: S.dark }); m.box(38, 46, 30, 102, 74, 30.6, S.hazard); return; }
            K.plinth(m, 2, 2, 134, 38, 3, S.sovietDark); K.plinth(m, 2, 82, 134, 118, 3, S.sovietDark);
            if (!open) m.box(2, 38, 0, 134, 82, 1.4, S.apronDark);
            m.group('hall', 0.08);
            const w = M.windows(M.bands(brick, [[0, 4, stoneDark], [6, 10, S.house], [-4, 0, stone]]), { bw: 14, rows: 1, ww: 0.56, wh: 0.42, base: 14, lit: 0.25, glass: '#2a3038', frame: '#8a8070' });
            m.box(6, 8, 3, 130, 38, 46, w, { top: S.roofDark, bevel: 1 }); m.box(6, 82, 3, 130, 112, 46, w, { top: S.roofDark, bevel: 1 });
            m.box(6, 38, open ? 36 : 1, 14, 82, 46, brick); for (const x of [16, 44, 72, 100, 126]) buttress(m, x, 112, 42, 5, 5);
            m.box(124, 36, 35, 134, 84, 54, M.bands(iron, [[3, 9, S.hazard]]), { bevel: 1, front: iron }); m.box(124, 33, 1, 135, 40, 48, stone, { bevel: 1 }); m.box(124, 80, 1, 135, 87, 48, stone, { bevel: 1 });
            m.box(134.4, 50, 44.6, 135.2, 70, 52, S.house); if (!open) m.box(126, 40, 1, 130, 80, 35, M.ribbed('#6a5444', { pitch: 5, dir: 1, depth: 0.4 }));
            m.group('roof', 0.35);
            if (st.roofOpen) { m.box(6, 38, 46, 30, 82, 50, ironDark); m.box(110, 38, 46, 130, 82, 50, ironDark); m.box(28, 24, 50, 112, 38, 53, S.house, { bevel: 1 }); m.box(28, 82, 50, 112, 96, 53, S.house, { bevel: 1 }); }
            else for (let i = 0; i < 4; i++) { const x = 10 + i * 28.6; m.extrude('y', [[x, 46], [x + 28, 46], [x + 28, 63], [x + 25, 63]], 37, 83, redRoof, { sides: [null, M.glass('#3a4a50', { px: 7, py: 8, frame: '#6a6254' }), S.house, redRoof], end: brick }); }
            m.group('stack', 0.5); K.chimney(m, 20, 22, 46, 96, 7.4, { mat: brick, rings: 2, rim: stoneDark }); K.chimney(m, 44, 22, 46, 88, 7.4, { mat: brick, rings: 2, rim: stoneDark });
            m.box(70, 14, 46, 116, 32, 56, iron, { top: S.grille, front: S.louvreDark, side: S.louvreDark, bevel: 1 }); K.vent(m, 30, 98, 46, 3, 7); K.vent(m, 46, 98, 46, 3, 7);
            m.box(92, 90, 46, 120, 108, 58, M.bands(stone, [[4, 9, S.glassDark]]), { top: S.house, bevel: 1.2 }); star(m, 118, 104, 72, 8, S.houseLight); m.rod([114, 100, 58], [114, 100, 70], 1, ironDark);
            for (const y of [28, 92]) K.lamp(m, 146, y, 0.6, 18);
        },
        bib(m) { m.box(130, 32, 0, 202, 90, 0.7, M.apron('#6b645a', { mark: (s, t, w, h) => (Math.abs(t - h / 2) < 0.9 && s % 11 < 7 ? '#c8bfae' : (Math.abs(t - 6) < 0.9 || Math.abs(t - h + 6) < 0.9) ? '#b89030' : null) })); },
        holes: [[126, 108, 42, 15], [60, 36, 48, 13], [130, 60, 46, 9], [30, 112, 24, 10]],
        gate: { closed: 'NAWEAP', open: 'NAWEAP_2', inside: 'NAWEAP_1', roof: 'NAWEAP_4', shaft: 'NAWEAP_3' },
        anims: { NAWEAP_A(m, f) { smoke(m, 20, 22, 98, f.t, 'soot', { n: 3, rise: 34, r0: 4, r1: 10 }); smoke(m, 44, 22, 90, f.t + 0.4, 'soot', { n: 3, rise: 32, r0: 4, r1: 9 }); for (const y of [37, 83]) m.ball(135.6, y, 42, 1.8, (f.k + (y > 60 ? 6 : 0)) % 12 < 6 ? S.amber : S.black, { n: 9, rows: 7 }); } },
    },
    NATECH: {
        base(m) {
            m.box(4, 4, 0, 116, 116, 5, S.sovietDark, { bevel: 1 }); m.box(10, 10, 5, 110, 110, 11, stone, { bevel: 1 });
            m.group('hall', 0.08);
            const w = M.windows(trim, { bw: 13, rows: 2, ww: 0.4, wh: 0.56, base: 5, lit: 0.3, glass: '#2a3038', frame: '#a89a80' });
            m.box(20, 20, 11, 100, 100, 52, w, { top: S.roofDark, bevel: 1.2 }); teeth(m, 24, 100, 98, 100, 52); teeth(m, 100, 24, 100, 98, 52);
            for (const [side, x, y] of [['y', 60, 100], ['x', 100, 60]]) { if (side === 'y') { m.box(x - 14, y, 5, x + 14, y + 8, 36, stone, { bevel: 1 }); m.gable(x - 14, y, x + 14, y + 8, 36, 9, 'y', S.house, stone, 1); m.box(x - 7, y + 7, 11, x + 7, y + 8.6, 28, S.dark); m.box(x - 10, y + 8, 0, x + 10, y + 14, 5, stoneDark); } else { m.box(x, y - 14, 5, x + 8, y + 14, 36, stone, { bevel: 1 }); m.gable(x, y - 14, x + 8, y + 14, 36, 9, 'x', S.house, stone, 1); m.box(x + 7, y - 7, 11, x + 8.6, y + 7, 28, S.dark); m.box(x + 8, y - 10, 0, x + 14, y + 10, 5, stoneDark); } }
            m.group('corner', 0.3);
            for (const [x, y] of [[20, 20], [100, 20], [20, 100], [100, 100]]) { m.prism(oct(x, y, 10), 5, 60, M.bands(brick, [[0, 8, stoneDark], [-7, -3, stone]]), { taper: 0.92 }); m.cyl(x, y, 60, 63, 11, 11, stone, { n: 20 }); onion(m, x, y, 63, 10, 24, swirl(S.house, S.houseLight, 7, 0.12), { n: 20 }); }
            m.group('dome', 0.45);
            m.prism(oct(60, 60, 30, 12), 52, 58, stone, { taper: 0.96 }); m.cyl(60, 60, 58, 72, 25, 25, M.windows(stone, { cols: 16, rows: 1, ww: 0.5, wh: 0.7, lit: 0.4, glass: '#2a3038', frame: '#a89a80' }), { n: 32 }); m.cyl(60, 60, 72, 75, 27, 27, S.house, { n: 32 });
            onion(m, 60, 60, 75, 28, 62, swirl(copper, verdigris, 12, 0.03), { n: 36 });
        },
        holes: [[96, 84, 40, 13], [40, 100, 34, 11], [74, 74, 96, 12]],
        anims: {},
    },
    NARADR: {
        base(m) {
            K.plinth(m, 2, 2, 78, 78, 3, S.sovietDark);
            m.group('hall', 0.1); m.box(6, 6, 3, 74, 74, 20, hall, { top: S.roofDark, bevel: 1 }); teeth(m, 8, 74, 72, 74, 20); teeth(m, 74, 8, 74, 72, 20); m.box(48, 74, 3, 62, 77, 14, stone); m.box(50, 76, 3, 60, 77.6, 12, S.dark);
            m.group('tower', 0.3); m.prism(oct(36, 36, 25), 20, 50, M.bands(stone, [[4, 8, S.house], [15, 21, S.glassDark]]), { taper: 0.66, top: ironDark }); for (let i = 0; i < 4; i++) { const a = (TAU * i) / 4 + TAU / 8; m.beam([36 + 26 * Math.cos(a), 36 + 26 * Math.sin(a), 19], [36 + 15 * Math.cos(a), 36 + 15 * Math.sin(a), 54], 4, 4, stoneDark); }
            m.cyl(36, 36, 50, 55, 15, 15, S.house, { n: 24 }); m.cyl(36, 36, 55, 60, 8, 7, iron, { n: 18 }); K.aircon(m, 56, 56, 20); K.antenna(m, 64, 14, 20, 34); K.antenna(m, 14, 64, 20, 28, { bars: 3 });
        },
        holes: [[66, 60, 18, 11], [44, 52, 38, 10]],
        anims: { NARADR_A(m, f) { const a = f.t * TAU + 0.6; m.push().move(36, 36, 60).rotZ(a); m.box(-6, -5, 0, 6, 5, 7, iron, { bevel: 1 }); m.beam([-3, 0, 5], [-15, 0, 9], 4, 4, ironDark); m.box(-20, -5, 6, -13, 5, 14, S.house, { bevel: 1 }); m.pop(); K.dish(m, 36 + Math.cos(a) * 7, 36 + Math.sin(a) * 7, 72, 25, a, f.dmg ? 0.15 : 0.5, S.rust); } },
    },
    NAPSIS: {
        base(m) {
            m.prism(oct(40, 40, 40), 0, 4, S.sovietDark, { taper: 0.97 }); m.prism(oct(40, 40, 31), 4, 15, M.bands(brick, [[0, 3, stoneDark], [-4, -1, S.house]]), { taper: 0.9, top: ironDark });
            m.group('column', 0.25); m.lathe(40, 40, [[15, 15], [11, 24], [8, 34], [8, 40], [13, 46]], iron, { n: 22, bands: [iron, S.house, iron, iron] });
            m.group('claw', 0.45);
            for (let i = 0; i < 4; i++) { const a = (TAU * i) / 4 + 0.45, P = (r, z) => [40 + r * Math.cos(a), 40 + r * Math.sin(a), z], p = [P(24, 12), P(33, 32), P(33, 56), P(25, 78), P(12, 94)]; for (let k = 1; k < p.length; k++) { m.beam(p[k - 1], p[k], 5.6 - k, 5.6 - k, k === 2 ? S.house : ironDark); m.ball(...p[k], 3.4 - k * 0.45, copper, { n: 10, rows: 7 }); } }
        },
        holes: [[58, 58, 14, 9], [40, 44, 34, 8]],
        anims: {
            NAPSIS_A(m, f) {
                const k = f.k * 0.16, glow = 0.5 + 0.5 * Math.sin(f.t * TAU * 4), z = 64 + Math.sin(f.t * TAU * 2) * 1.6;
                m.ball(40, 40, z, 11, M.light(glow > 0.5 ? '#e0a0ff' : '#b868f0', 0.75), { n: 22, rows: 14 }); for (let i = 0; i < 9; i++) { const a = i * 2.4 + k, b = i * 1.3 + k * 0.6; m.ball(40 + Math.cos(a) * Math.cos(b) * 11, 40 + Math.sin(a) * Math.cos(b) * 11, z + Math.sin(b) * 11, 1.5, S.white, { n: 6, rows: 4 }); }
                for (let i = 0; i < 2; i++) { m.push().move(40, 40, z).rotZ(k * (i ? -1 : 1)).rotX(0.5 + i * 0.7); ring(m, 17 + i * 4, 1.1, i ? S.house : copper, { n: 26 }); m.pop(); }
                if (!f.dmg) for (let i = 0; i < 4; i++) if ((f.k + i * 5) % 11 < 4) { const a = (TAU * i) / 4 + 0.45; bolt(m, [40 + 12 * Math.cos(a), 40 + 12 * Math.sin(a), 94], [40, 40, z + 9], f.k + i, { amp: 3, n: 5, r: 0.5, mat: M.light('#d8a0ff') }); }
            },
        },
    },
    NADEPT: {
        flat: true,
        base(m) {
            m.prism(oct(100, 60, 60), 0, 3, S.sovietDark, { taper: 0.985 }); m.prism(oct(100, 60, 50), 3, 4.2, S.hazard); m.prism(oct(100, 60, 46), 4.2, 5, ironDark, { top: M.steel('#6e675d', { px: 22, py: 22 }) }); m.prism(oct(100, 60, 17), 5, 5.6, S.house, { top: S.grille });
            m.box(2, 4, 0, 52, 116, 3, S.sovietDark);
            m.group('hall', 0.1); m.box(6, 10, 3, 38, 110, 30, hall, { top: S.roofDark, bevel: 1, side: M.fields(trim, [[0.08, 0, 0.3, 17, S.ribbedDark], [0.36, 0, 0.62, 17, S.ribbedDark], [0.7, 0, 0.92, 17, S.ribbedDark]]) }); vault(m, 'y', 6, 38, 12, 108, 30, 11, redRoof, { end: S.glassDark }); for (const y of [30, 60, 90]) { m.push().move(0, y, 0); vault(m, 'y', 5, 39, -2, 2, 30, 12.4, S.house); m.pop(); }
            K.chimney(m, 14, 20, 40, 74, 5.4, { mat: brick, rim: stoneDark }); star(m, 38, 60, 48, 7, S.houseLight);
            K.drums(m, 146, 100, 3, [[0, 0, S.rust], [4.4, 1, S.house]]); for (let i = 0; i < 3; i++) m.lathe(140 + i * 4, 14 + i * 2, [[4, 3 + (i === 2 ? 2.4 : 0)], [4, 5.4 + (i === 2 ? 2.4 : 0)]], S.black, { n: 14 });
            m.box(150, 94, 0, 158, 102, 9, S.house, { bevel: 1 }); m.box(58, 104, 3, 72, 116, 11, iron, { front: S.house, bevel: 1 });
        },
        holes: [[36, 84, 26, 12], [100, 60, 4, 10], [30, 30, 30, 10]],
        bib(m) { m.box(152, 34, 0, 176, 86, 0.7, S.apron); m.box(74, 112, 0, 126, 136, 0.7, S.apron); },
        anims: {
            NADEPT_B(m, f) { depotArm(m, 0.12 + Math.sin(f.t * TAU) * 0.04, 0); },
            NADEPT_C(m, f) { depotArm(m, f.key === 'SpecialAnim' ? 0.12 + 0.88 * ease(f.t) : f.key === 'SpecialAnimThree' ? 1 - 0.88 * ease(f.t) : 1, f.key === 'SpecialAnimTwo' ? f.k + 1 : 0); },
        },
    },
    NAYARD: {
        base(m) {
            const pier = M.concrete('#7a7266', { px: 20, py: 9, stain: 0.7 });
            for (const [x0, y0, x1, y1] of [[2, 2, 158, 26], [2, 26, 58, 100], [2, 100, 158, 158]]) m.box(x0, y0, 0, x1, y1, 7, pier, { top: dirt, bevel: 0.8 });
            for (let x = 66; x < 156; x += 14) { m.rod([x, 27, -1], [x, 27, 9], 2, S.wood); m.rod([x, 159, -1], [x, 159, 9], 2, S.wood); } for (let y = 106; y < 156; y += 12) m.rod([159, y, -1], [159, y, 9], 2, S.wood);
            m.box(58, 26, 6.6, 158, 28, 8.4, S.hazard); m.box(58, 98, 6.6, 158, 100, 8.4, S.hazard);
            m.group('hall', 0.1); m.box(6, 8, 7, 54, 108, 44, hall, { top: S.roofDark, bevel: 1, side: M.fields(M.bands(trim, [[-10, -6.4, S.hazard]]), [[0.24, 0, 0.88, 30, S.dark]]) });
            for (let i = 0; i < 4; i++) { const y = 10 + i * 24.4; m.extrude('x', [[y, 44], [y + 24, 44], [y + 24, 58], [y + 21, 58]], 5, 55, redRoof, { sides: [null, M.glass('#3a4a50', { px: 7, py: 8, frame: '#6a6254' }), S.house, redRoof], end: brick }); }
            for (const y of [8, 108]) buttress(m, 54, y, 42, 5, 6);
            m.group('stack', 0.4); K.chimney(m, 18, 126, 7, 74, 7.6, { mat: brick, rings: 2, rim: stoneDark }); K.chimney(m, 38, 130, 7, 62, 6.4, { mat: brick, rings: 1, rim: stoneDark });
            m.box(8, 140, 7, 48, 154, 20, trim, { top: redRoof, bevel: 1 }); m.box(58, 122, 7, 88, 150, 24, iron, { top: S.house, front: S.louvreDark, side: S.louvreDark, bevel: 1.4 }); star(m, 80, 144, 32, 7, S.houseLight);
            for (let i = 0; i < 4; i++) m.beam([66 + i * 3, 8, 8 + (i & 1)], [66 + i * 3, 22, 8 + (i & 1)], 2, 2, S.rust); K.crate(m, 92, 8, 7, 9, 9, 7); K.drums(m, 148, 108, 7, [[0, 0, S.rust], [4, 1, S.house]]); K.rail(m, [[60, 156], [156, 156], [156, 106]], 7, 4, ironDark);
        },
        holes: [[52, 96, 46, 14], [74, 130, 12, 10], [100, 14, 7, 9]],
        anims: {
            NAYARD_A(m, f) { crane(m, 126, 126, 7, -2.5 + Math.sin(f.t * TAU) * 0.12, { h: 46, len: 58, drop: 28 + Math.sin(f.t * TAU) * 2, mat: S.rust, up: 0.14 }); },
            NAYARD_D(m, f) { crane(m, 126, 126, 7, -2.5 + 1.9 * (0.5 - 0.5 * Math.cos(f.t * TAU)), { h: 46, len: 58, drop: 28 + 22 * Math.max(0, Math.sin(f.t * TAU * 2)), mat: S.rust, up: 0.14, load: f.t > 0.2 && f.t < 0.75 ? (q, h) => q.box(h[0] - 9, h[1] - 3, h[2] - 8, h[0] + 9, h[1] + 3, h[2] - 2, iron) : undefined }); },
            NAYARD_B(m, f) { for (const [x, y] of [[157, 27], [157, 99], [59, 27], [59, 99]]) m.ball(x, y, 11, 1.8, f.t < 0.5 ? S.red : S.black, { n: 8, rows: 6 }); },
            NAYARD_C(m, f) { smoke(m, 18, 126, 76, f.t, 'soot', { n: 3, rise: 32, r0: 4, r1: 10 }); smoke(m, 38, 130, 64, f.t + 0.5, 'soot', { n: 3, rise: 28, r0: 3.4, r1: 8 }); },
            NAYARD_S(m, f) { const e = 100 - 22 * (f.key === 'SpecialAnim' ? ease(f.t) : f.key === 'SpecialAnimThree' ? 1 - f.t : 1); m.beam([140, 104, 8], [140, 96, 22], 3.4, 3.4, S.rust); m.beam([140, 96, 22], [140, e, 14], 2.6, 2.6, S.rust); if (f.key === 'SpecialAnimTwo' && f.k % 5 < 3) sparks(m, 140, e, 12, f.k); },
        },
    },
    NAIRON: {
        base(m) {
            m.prism(oct(60, 60, 59), 0, 5, S.sovietDark, { taper: 0.97 }); m.prism(oct(60, 60, 46, 16), 5, 11, stone, { taper: 0.95, top: ironDark }); m.prism(oct(60, 60, 38, 16), 11, 13, S.house, { taper: 0.97, top: M.steel('#4c4640', { px: 14, py: 14 }) });
            m.group('pylon', 0.25);
            for (let i = 0; i < 6; i++) { const a = (TAU * i) / 6 + 0.3, x = 60 + 50 * Math.cos(a), y = 60 + 50 * Math.sin(a); m.push().move(x, y, 4).rotZ(a); m.box(-6, -6, 0, 6, 6, 9, stoneDark, { bevel: 1.4 }); m.beam([0, 0, 8], [2, 0, 34], 5, 5, iron); m.beam([2, 0, 34], [-9, 0, 50], 3.6, 3.6, iron); m.box(-1.4, -3.4, 16, 5.4, 3.4, 21, S.house); m.ball(-9, 0, 50, 3, copper, { n: 10, rows: 7 }); m.pop(); }
            m.group('core', 0.45); m.lathe(60, 60, [[27, 13], [27, 19], [24, 32], [17, 43], [8, 49]], ironDark, { n: 32, bands: [S.house, ironDark, S.ribbedDark, ironDark] }); for (let i = 0; i < 8; i++) { const a = (TAU * i) / 8, P = (r, z) => [60 + r * Math.cos(a), 60 + r * Math.sin(a), z]; m.beam(P(28, 13), P(25, 33), 3, 3, copper); m.beam(P(25, 33), P(9, 50), 2.6, 2.6, copper); }
            m.cyl(60, 60, 49, 56, 7, 5, iron, { n: 18 });
        },
        holes: [[90, 84, 10, 11], [72, 76, 26, 10]],
        anims: { NAIRON_A(m, f) { curtain(m, 0, f.k, f.t, f.dmg); }, NAIRON_F(m, f) { curtain(m, f.key === 'SuperAnimTwo' ? f.t : 1, f.k + 20, f.t, f.dmg); }, NAIRON_H(m, f) { curtain(m, 1 - f.t, f.k + 60, f.t, f.dmg); } },
    },
    NAMISL: {
        base(m) {
            K.plinth(m, 2, 2, 118, 118, 3, dirt);
            m.group('silo', 0.12); m.lathe(74, 74, [[40, 3], [38, 14]], stone, { n: 32, top: M.concrete('#7d7468', { px: 14, py: 14 }) }); m.lathe(74, 74, [[31, 14], [31, 17], [27, 17]], S.hazard, { n: 32, open: true }); for (let i = 0; i < 8; i++) { const a = (TAU * (i + 0.5)) / 8; m.push().move(74 + 36 * Math.cos(a), 74 + 36 * Math.sin(a), 3).rotZ(a); m.box(-4, -4, 0, 5, 4, 12, stoneDark, { bevel: 1.4 }); m.pop(); }
            m.cyl(74, 74, 14, 14.4, 27, 27, S.dark, { n: 30 });
            m.group('bunker', 0.2); m.box(6, 6, 3, 60, 32, 32, hall, { top: S.roofDark, bevel: 1 }); teeth(m, 8, 32, 58, 32, 32); teeth(m, 60, 8, 60, 30, 32); m.box(12, 10, 32, 36, 28, 41, M.bands(stone, [[3, 7, S.glassDark]]), { top: S.house, bevel: 1 }); K.dish(m, 48, 18, 41, 9, 0.8, 0.6, S.rust); m.rod([48, 18, 32], [48, 18, 41], 1.4, ironDark);
            m.group('gantry', 0.4); m.box(12, 50, 3, 28, 66, 9, stoneDark, { bevel: 1 }); lattice(m, [20, 58, 9], [20, 58, 112], 9, S.rust, 11, 1); for (const z of [42, 72, 100]) { m.box(12, 50, z, 28, 66, z + 2, S.grille); K.rail(m, [[28, 50], [28, 66], [12, 66]], z + 2, 4, ironDark); } lattice(m, [24, 60, 82], [48, 68, 82], 5, S.rust, 4, 0.8); m.box(13, 51, 102, 27, 65, 108, S.house, { bevel: 1 }); K.antenna(m, 20, 58, 112, 14, { bars: 0 });
            K.tank(m, 20, 98, 3, 10, 20, S.rust); K.tank(m, 40, 110, 3, 7, 14, S.rust); m.pipe([[30, 100, 8], [44, 92, 8]], 1.6, copper);
        },
        holes: [[56, 30, 26, 11], [98, 92, 12, 10], [24, 98, 18, 8]],
        anims: { NAMISL_E(m) { missile(m, 0); }, NAMISL_F(m, f) { missile(m, f.t, f.k); }, NAMISL_G(m) { missile(m, 1); }, NAMISL_H(m, f) { missile(m, 1 - f.t, f.k); } },
    },
    NANRCT: {
        base(m) {
            K.plinth(m, 2, 2, 158, 158, 3, S.sovietDark);
            m.group('tower', 0.2); const shell = M.bands(M.concrete('#a59c8e', { px: 12, py: 12, stain: 0.6 }), [[8, 14, S.house], [-9, -3, S.house]]);
            for (const [x, y, r, h] of [[44, 44, 35, 92], [118, 40, 27, 72]]) { const p = [[1, 0], [0.86, 0.18], [0.74, 0.38], [0.66, 0.6], [0.65, 0.76], [0.7, 0.92], [0.74, 1]]; m.lathe(x, y, p.map(([a, b]) => [a * r, 3 + b * h]), shell, { n: 40, open: true, smooth: true }); m.lathe(x, y, [[r * 0.74, 3 + h], [r * 0.7, 3 + h], [r * 0.64, 3 + h * 0.8], [0.1, 3 + h * 0.8]], S.dark, { n: 36, open: true }); for (let i = 0; i < 14; i++) { const a = (TAU * i) / 14; m.beam([x + r * 1.04 * Math.cos(a), y + r * 1.04 * Math.sin(a), 2], [x + r * 0.97 * Math.cos(a), y + r * 0.97 * Math.sin(a), 10], 2, 2, stoneDark); } }
            m.group('reactor', 0.35); m.prism(oct(112, 106, 34, 12), 3, 20, M.bands(stone, [[3, 7, S.hazard]]), { taper: 0.95 }); m.dome(112, 106, 20, 29, 25, M.steel('#8d877c', { px: 13, py: 9, gloss: 0.35 }), { n: 34, rows: 9 }); m.cyl(112, 106, 20, 24, 30, 30, S.house, { n: 34, open: true }); m.cyl(112, 106, 43, 49, 7, 6, ironDark, { n: 18 });
            m.group('hall', 0.15); m.box(10, 92, 3, 66, 150, 27, hall, { top: S.roofDark, bevel: 1 }); vault(m, 'y', 11, 65, 94, 148, 27, 15, redRoof, { end: trefoil }); m.box(66, 112, 6, 67, 132, 24, trefoil);
            m.pipe([[66, 100, 14], [84, 100, 14]], 3, copper); m.pipe([[66, 142, 9], [98, 142, 9], [98, 134, 9]], 3, S.pipeDark); K.drums(m, 142, 146, 3, [[0, 0, S.yellow], [5, 0, S.yellow], [2, 4.6, S.yellow], [-4, 3, S.yellow]]); K.rail(m, [[84, 154], [154, 154], [154, 142]], 3);
        },
        holes: [[60, 146, 22, 12], [128, 124, 28, 11], [58, 66, 40, 11]],
        anims: {
            NANRCT_A(m, f) { smoke(m, 44, 44, 94, f.t, 'steam', { n: 5, rise: 46, r0: 12, r1: 21, drift: [16, -18] }); smoke(m, 118, 40, 74, f.t + 0.3, 'steam', { n: 4, rise: 36, r0: 9, r1: 15, drift: [12, -14] }); const g = 0.5 + 0.5 * Math.sin(f.t * TAU); for (let i = 0; i < 9; i++) { const a = 0.75 + (i - 4) * 0.36; m.box(112 + 30.4 * Math.cos(a) - 1.8, 106 + 30.4 * Math.sin(a) - 1.8, 25.4, 112 + 30.4 * Math.cos(a) + 1.8, 106 + 30.4 * Math.sin(a) + 1.8, 29, M.light(g > 0.5 ? '#b8ff70' : '#6cd048', 0.9)); } m.ball(112, 106, 50, 2.4, g > 0.5 ? S.green : S.red, { n: 9, rows: 6 }); },
        },
    },
    NACLON: {
        base(m) {
            K.plinth(m, 2, 2, 78, 78, 3, S.sovietDark);
            m.group('base', 0.1); m.box(6, 6, 3, 74, 74, 13, M.bands(iron, [[2, 5, S.house]]), { top: S.grille, bevel: 1.4 }); m.box(8, 8, 13, 44, 40, 44, trim, { top: S.roofDark, bevel: 1, front: M.fields(trim, [[0.2, 0.2, 0.8, 0.7, S.glassDark]]) }); K.vent(m, 18, 18, 44); K.aircon(m, 28, 14, 44); K.chimney(m, 14, 34, 44, 66, 4, { mat: brick, rim: stoneDark });
            m.group('vat', 0.4); for (const [x, y] of VATS) { m.cyl(x, y, 13, 18, 12, 11.4, ironDark, { n: 24 }); m.cyl(x, y, 50, 57, 11.6, 9, S.house, { n: 24 }); m.cyl(x, y, 57, 60, 4, 4, ironDark, { n: 12 }); for (let i = 0; i < 4; i++) { const a = (TAU * i) / 4 + 0.2; m.beam([x + 11 * Math.cos(a), y + 11 * Math.sin(a), 18], [x + 11 * Math.cos(a), y + 11 * Math.sin(a), 50], 1.2, 1.2, iron); } }
            m.pipe([[24, 58, 60], [24, 58, 66], [60, 58, 66], [60, 24, 66], [60, 24, 60]], 1.8, copper); m.pipe([[60, 58, 60], [60, 58, 66]], 1.8, copper);
        },
        holes: [[42, 38, 36, 10], [70, 70, 9, 8]],
        anims: {
            NACLON_A(m, f) {
                const glow = M.light('#7ae05a', 0.55), body = M.paint('#2c5a2a');
                for (const [i, [x, y]] of VATS.entries()) {
                    m.cyl(x, y, 18, 50, 9.8, 9.8, { shade(o, s, t, w) { const u = s / w * TAU - 0.78, c = Math.cos(u), bob = Math.sin(f.t * TAU + i * 2) * 1.6, d = Math.abs(Math.sin(u)) * 9.8, zz = t - 14 - bob; const man = c > 0 && ((d < 2.2 && Math.abs(zz - 11) < 2.4) || (d < 3.4 && zz > 0 && zz < 9) || (d > 0.5 && d < 2.4 && zz <= 0 && zz > -9)); if (man) { body.shade(o, s, t, w, 32, x, y, t, 1); return; } glow.shade(o); const q = 0.72 + 0.34 * Math.max(0, c) - (d > 7.6 ? 0.2 : 0); o.r *= q; o.g *= q; o.b *= q; } }, { n: 24, open: true });
                    for (let j = 0; j < 6; j++) { const q = (f.t + j / 6 + i * 0.13) % 1, a = 0.78 + (hash(i, j, 2) - 0.5) * 2; m.ball(x + 9.6 * Math.cos(a), y + 9.6 * Math.sin(a), 19 + q * 29, 0.9, S.white, { n: 6, rows: 4 }); }
                }
            },
        },
    },
    NATSLA: {
        base(m) {
            m.prism(oct(20, 20, 19.6), 0, 4, S.sovietDark, { taper: 0.93 }); m.prism(oct(20, 20, 13.6), 4, 11, S.house, { taper: 0.8 }); for (let i = 0; i < 4; i++) { const a = (TAU * i) / 4 + TAU / 8; m.beam([20 + 15 * Math.cos(a), 20 + 15 * Math.sin(a), 3], [20 + 5 * Math.cos(a), 20 + 5 * Math.sin(a), 34], 2.6, 2.6, ironDark); }
            m.group('coil', 0.3); m.cyl(20, 20, 11, 66, 4.4, 2.8, ironDark, { n: 14 });
            for (let i = 0; i < 6; i++) { const z = 15 + i * 8, r = 9.4 - i * 0.85; m.lathe(20, 20, [[r * 0.62, z], [r, z + 1.6], [r, z + 3.2], [r * 0.62, z + 4.8]], i % 3 === 1 ? S.houseLight : copper, { n: 20, open: true, smooth: true }); }
            m.group('ball', 0.6); m.cyl(20, 20, 63, 65, 5, 5, S.steelLight, { n: 16 }); m.ball(20, 20, 71, 7, chrome, { n: 20, rows: 13 });
        },
        holes: [[26, 26, 26, 7]],
        anims: {
            NATSLA_A(m, f) { if (f.k % 6 < 3) { const a = hash(f.k >> 2, 1, 1) * TAU; bolt(m, [20 + 6.6 * Math.cos(a), 20 + 6.6 * Math.sin(a), 73], [20 + 13 * Math.cos(a), 20 + 13 * Math.sin(a), 62], f.k, { amp: 3, n: 5, r: 0.45 }); } if (f.k % 9 > 6) bolt(m, [20, 26, 66], [22, 28, 44], f.k + 9, { amp: 3, n: 5, r: 0.4 }); },
            NATSLA_B(m, f) { const n = Math.floor(f.t * 7); for (let i = 0; i < 6; i++) if (i <= n) { const z = 15 + i * 8, r = 9.6 - i * 0.85; m.cyl(20, 20, z + 1.4, z + 3.4, r, r, S.blue, { n: 20, open: true }); } const g = 7 + f.t * 2.4; if (f.t > 0.45) m.ball(20, 20, 71, g, f.k % 2 || f.t > 0.8 ? S.white : S.blue, { n: 20, rows: 13 }); for (let j = 0; j < 2 + n; j++) { const a = hash(f.k, j, 1) * TAU, e = hash(f.k, j, 2) * 16; bolt(m, [20, 20, 71], [20 + (9 + e) * Math.cos(a), 20 + (9 + e) * Math.sin(a), 62 + hash(f.k, j, 3) * 22], f.k * 9 + j, { amp: 4, n: 5, r: 0.5 }); } },
        },
    },
    NAFLAK: {
        base(m) { m.prism(oct(20, 20, 19.6), 0, 3, S.sovietDark, { taper: 0.95 }); m.group('drum', 0.2); m.prism(oct(20, 20, 15), 3, 13, M.bands(brick, [[0, 2, stoneDark], [-4, -1.4, S.house]]), { taper: 0.92, top: ironDark }); m.cyl(20, 20, 13, 15, 8, 8, iron, { n: 20 }); K.sandbags(m, [[6, 36], [20, 40], [34, 36]], 0, 2); K.sandbags(m, [[36, 32], [40, 20]], 0, 2); K.crate(m, 2, 24, 3, 6, 6, 5); },
        holes: [[28, 30, 10, 7]], anims: {},
    },
    NALASR: {
        base(m) { m.prism(oct(20, 20, 16), 0, 3, S.sovietDark, { taper: 0.94 }); m.group('drum', 0.2); m.lathe(20, 20, [[10, 3], [8, 8], [8, 9.6], [6, 10.4]], iron, { n: 22, bands: [iron, S.house, iron] }); for (let i = 0; i < 4; i++) { const a = (TAU * i) / 4 + TAU / 8; m.beam([20 + 14 * Math.cos(a), 20 + 14 * Math.sin(a), 2], [20 + 6 * Math.cos(a), 20 + 6 * Math.sin(a), 8], 2.4, 2.4, ironDark); } },
        holes: [[26, 26, 7, 6]], anims: {},
    },
    NACNST: {
        base(m) {
            K.plinth(m, 2, 2, 158, 158, 3, dirt);
            m.group('hall', 0.06); const w = M.windows(trim, { bw: 15, rows: 1, ww: 0.56, wh: 0.6, base: 8, lit: 0.25, glass: '#2a3038', frame: '#8a8070' });
            m.box(8, 8, 3, 92, 88, 42, w, { top: S.roofDark, bevel: 1 }); for (let i = 0; i < 3; i++) { const x = 9 + i * 27.6; m.extrude('y', [[x, 42], [x + 27, 42], [x + 27, 59], [x + 24, 59]], 7, 89, redRoof, { sides: [null, M.glass('#3a4a50', { px: 7, py: 8, frame: '#6a6254' }), S.house, redRoof], end: brick }); }
            for (const x of [10, 36, 62, 90]) buttress(m, x, 88, 38); for (const y of [12, 36, 62]) buttress(m, 92, y, 38, 5, 5); m.box(92, 40, 3, 95, 58, 28, stone); m.box(94, 42, 3, 96, 56, 25, S.ribbedDark);
            m.group('tower', 0.3); m.box(104, 8, 3, 142, 46, 68, M.windows(M.bands(brick, [[0, 6, stoneDark], [-9, -5, S.house], [-3, 0, stone]]), { cols: 3, rows: 4, ww: 0.42, wh: 0.5, base: 8, lit: 0.3, glass: '#2a3038', frame: '#8a8070' }), { top: S.roofDark, bevel: 1 }); for (const [x, y] of [[104, 46], [142, 46], [142, 8]]) m.box(x - 3, y - 3, 3, x + 3, y + 3, 74, stone, { bevel: 1 }); m.prism(oct(123, 27, 15), 68, 80, stone, { taper: 0.9 }); m.lathe(123, 27, [[15, 80], [11, 86], [3, 98]], S.house, { n: 20 }); star(m, 123, 27, 106, 8, S.houseLight); m.rod([123, 27, 97], [123, 27, 102], 1, ironDark);
            m.group('stack', 0.4); K.chimney(m, 20, 104, 3, 82, 8, { mat: brick, rings: 2, rim: stoneDark }); K.chimney(m, 42, 104, 3, 70, 7, { mat: brick, rings: 1, rim: stoneDark }); m.box(8, 118, 3, 56, 150, 21, trim, { top: S.roofDark, bevel: 1, side: M.fields(trim, [[0.14, 0, 0.86, 13, S.ribbedDark]]) }); K.vent(m, 22, 130, 21); K.vent(m, 36, 130, 21);
            m.group('yard', 0.5); m.prism(oct(112, 104, 12), 3, 9, stoneDark, { taper: 0.9 }); for (let i = 0; i < 3; i++) m.box(70 + i * 4, 112, 3 + i * 3, 92 - i * 2, 146, 6 + i * 3, stone); for (let i = 0; i < 5; i++) m.beam([100, 140 + i * 3.4, 4.4 + (i & 1)], [146, 140 + i * 3.4, 4.4 + (i & 1)], 2.6, 2.6, i % 2 ? S.rust : iron); K.crate(m, 138, 60, 3, 10, 10, 8); K.crate(m, 126, 58, 3, 8, 8, 7); K.drums(m, 146, 78, 3, [[0, 0, S.rust], [4, 1, S.house], [1, 5, S.rust]]); K.lamp(m, 152, 152, 3, 20); K.lamp(m, 62, 154, 3, 20);
        },
        holes: [[86, 80, 34, 15], [136, 44, 40, 11], [50, 146, 16, 10], [28, 92, 24, 9]],
        anims: {
            NACNST_A(m, f) { smoke(m, 20, 104, 84, f.t, 'soot', { n: 4, rise: 40, r0: 4.6, r1: 12 }); smoke(m, 42, 104, 72, f.t + 0.5, 'soot', { n: 3, rise: 32, r0: 4, r1: 9 }); },
            NACNST_C(m) { crane(m, 112, 104, 9, 2.35, { h: 40, len: 52, drop: 22, mat: S.rust, up: 0.1 }); },
            NACNST_B(m, f) { const a = 2.35 - 1.9 * (0.5 - 0.5 * Math.cos(f.t * TAU)), d = 22 + 18 * Math.max(0, Math.sin(f.t * TAU * 2)); crane(m, 112, 104, 9, a, { h: 40, len: 52, drop: d, mat: S.rust, up: 0.1, load: f.t > 0.18 && f.t < 0.6 ? (q, h) => { q.beam([h[0] - 11, h[1], h[2] - 5], [h[0] + 11, h[1], h[2] - 5], 3, 3, iron); q.beam([h[0], h[1], h[2] - 2], [h[0] - 8, h[1], h[2] - 4], 0.5, 0.5, S.black); q.beam([h[0], h[1], h[2] - 2], [h[0] + 8, h[1], h[2] - 4], 0.5, 0.5, S.black); } : undefined }); },
        },
    },
};
const VATS = [[24, 58], [60, 58], [60, 24]];
// Repair arm on a rail along the depot hall. reach 0 = parked, 1 = over the pad.
function depotArm(m, reach, spark) {
    const w = spark ? Math.sin(spark * 0.21) * 16 : 0, y = 60 + w, e = [40 + 34 * reach, y, 34 + 12 * reach], g = [e[0] + 26 * reach, y + (spark ? Math.cos(spark * 0.3) * 4 : 0), 34 - 14 * reach];
    m.box(37, y - 8, 24, 44, y + 8, 33, S.house, { bevel: 1 }); m.box(37, 14, 22, 40, 106, 24, ironDark); m.beam([41, y, 30], e, 4.4, 5, S.yellow); m.ball(...e, 3.6, ironDark, { n: 12, rows: 8 }); m.beam(e, g, 3.4, 4, S.yellow); m.rod(g, [g[0], g[1], g[2] - 5], 1.6, ironDark, { r1: 0.7 });
    if (spark && spark % 5 < 3) sparks(m, g[0], g[1], g[2] - 6, spark);
}
// Iron curtain core. p = charge 0..1
function curtain(m, p, k, t, hurt) {
    const z = 62 + p * 6, hot = M.light(p > 0.8 ? '#ffb0a0' : '#ff4030', 0.5 + p * 0.5);
    m.ball(60, 60, z, 8.6, p > 0.3 ? hot : M.paint('#5a1a16', { gloss: 0.8 }), { n: 20, rows: 13 });
    m.push().move(60, 60, z).rotZ(k * 0.12 * (0.5 + p)).rotX(0.45); ring(m, 13, 1.3, hurt ? S.rust : S.house, { n: 24 }); m.pop();
    for (let i = 0; i < 16; i++) { const a = (TAU * i) / 16, on = p > 0.5 || (i + k) % 8 === 0; m.box(60 + 41 * Math.cos(a) - 1.6, 60 + 41 * Math.sin(a) - 1.6, 11, 60 + 41 * Math.cos(a) + 1.6, 60 + 41 * Math.sin(a) + 1.6, 13.4, on ? S.red : S.black); }
    if (p > 0.25) for (let i = 0; i < 6; i++) if ((k + i * 2) % 5 < 3) { const a = (TAU * i) / 6 + 0.3; bolt(m, [60 + 41 * Math.cos(a), 60 + 41 * Math.sin(a), 54], [60, 60, z], k * 3 + i, { amp: 5, n: 6, r: 0.5 + p * 0.35, mat: i % 2 ? S.red : M.light('#ff9a80') }); }
    void t; void clamp;
}
// Silo doors and the rising missile. p = 0 closed, 1 open with the missile up.
function missile(m, p, k = 0) {
    const open = ease(clamp(p * 2.4)), up = ease(clamp(p * 1.7 - 0.7));
    if (open > 0.3) { m.cyl(74, 74, 14.4, 15, 26, 26, S.dark, { n: 28 }); for (let i = 0; i < 8; i++) { const a = (TAU * i) / 8 + k * 0.4; m.ball(74 + 23 * Math.cos(a), 74 + 23 * Math.sin(a), 16, 1.2, (i + k) % 2 ? S.red : S.amber, { n: 7, rows: 5 }); } }
    if (up > 0) {
        const T = 15 + up * 62, body = M.bands(M.steel('#c8c4b8', { px: 12, py: 16, gloss: 0.3 }), []);
        const z = (v) => Math.max(15, T - v); // the part below the rim is not drawn
        if (T > 15) { m.lathe(74, 74, [[9, z(62)], [9, z(40)], [9, z(34)], [9, z(20)], [7.4, z(11)], [3.6, z(3)], [0.4, T]].filter((q, i, l) => i === 0 || q[1] > l[i - 1][1]), body, { n: 24, bands: up > 0.6 ? [body, S.house, body, nose, nose, nose] : undefined, smooth: false }); }
    }
    for (const s of [1, -1]) {
        m.push().move(74, 74, 17.6).rotZ(Math.PI / 4).move(0, s * open * 25, 0);
        const n = 12, p2 = Array.from({ length: n + 1 }, (_, i) => { const a = (Math.PI * i) / n; return [28 * Math.cos(a), s * 28 * Math.sin(a)]; });
        m.prism(p2, 0, 3.4, S.house, { taper: 0.97, top: M.steel('#8a8276', { px: 12, py: 12 }) }); m.box(-20, s * 2 - 1.2, 3.4, 20, s * 2 + 1.2, 4.6, S.hazard);
        m.pop();
    }
}
export { flag };
