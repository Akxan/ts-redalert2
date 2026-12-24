// Allied structures. Each entry: base(m, st) builds the model; st.open = gate open, st.part = 'inside' for the
// picture behind a gate. anims: image name -> draw(m, f) with f = { i, k, n, t, dmg } (absolute frame, step in its
// loop, steps, phase 0..1, damaged). bib(m) = ground slab drawn below vehicles.
import { K, M, S } from './kit.mjs';
import { smoke } from './parts.mjs';
import { clamp, ease } from './Model.mjs';

const TAU = Math.PI * 2;
const wall = M.concrete('#b4aea0', { px: 18, py: 13 });
const wallBand = M.bands(wall, [[2.5, 6.5, S.house], [-3.2, -1.4, S.steelDark]]);
const white = M.steel('#ccd2d6', { px: 18, py: 14, gloss: 0.25, seam: 0.74 });
const blueGlass = M.glass('#3f6690', { px: 7, py: 7 });
const strip = M.glass('#35587c', { px: 6, py: 20 });
const blink = (f, phase = 0) => (f.k + phase) % f.n === 0;
const fan = (m, r, n, a, mat = S.steelLight) => { for (let i = 0; i < n; i++) { m.push().rotZ(a + (i * TAU) / n); m.poly([[1, -0.6, 0], [r, -r * 0.2, 0.6], [r, r * 0.16, -0.4], [1, 0.8, 0]], [0, 0, 1], mat); m.pop(); } };

export const ALLIED = {
    GAPOWR: {
        base(m) {
            K.plinth(m, 2, 2, 78, 78, 3);
            m.group('hall', 0.1);
            m.box(7, 8, 3, 50, 70, 29, wallBand, { top: S.roof, bevel: 1 });
            K.parapet(m, 7, 8, 50, 70, 29);
            m.box(13, 70, 5, 44, 72.4, 21, blueGlass);
            K.door(m, 'x', 50, 14, 3, 7, 10);
            m.box(50, 27, 12, 51.6, 62, 20, strip);
            K.aircon(m, 11, 12, 29); K.aircon(m, 24, 12, 29);
            m.group('turbine', 0.3);
            m.box(18, 26, 29, 40, 66, 33, S.steelDark);
            m.push().move(29, 28, 37);
            m.rod([0, 0, 0], [0, 7, 0], 8, S.steelDark, { n: 24, r1: 9.5 });
            m.rod([0, 7, 0], [0, 30, 0], 9.5, S.steelLight, { n: 26 });
            m.rod([0, 30, 0], [0, 34, 0], 10.6, S.house, { n: 26 });
            m.rod([0, 34, 0], [0, 41, 0], 9.4, S.steelLight, { n: 26, open: true });
            m.rod([0, 40.4, 0], [0, 40.6, 0], 9, S.dark, { n: 22 });
            m.pop();
            m.group('stack', 0.5);
            K.chimney(m, 64, 24, 0, 60, 9.4, { rings: 2 });
            K.chimney(m, 64, 52, 0, 60, 9.4, { rings: 2 });
            m.pipe([[50, 24, 24], [57, 24, 24]], 2.4, S.pipe); m.pipe([[50, 52, 24], [57, 52, 24]], 2.4, S.pipe);
            K.tank(m, 70, 71, 3, 4, 10);
            K.crate(m, 54, 68, 3, 6, 6, 5);
        },
        holes: [[48, 66, 27, 14], [64, 52, 58, 9], [20, 72, 12, 7]],
        anims: {
            GAPOWR_A(m, f) {
                m.push().move(29, 69.4, 37).rotX(-Math.PI / 2);
                fan(m, 8.4, 7, (f.t * TAU) / 7, f.dmg ? S.rust : S.chrome);
                m.cyl(0, 0, -0.4, 2.2, 2.6, 1.4, S.house, { n: 12 });
                m.pop();
                for (const [x, y, p] of [[64, 24, 0], [64, 52, 0.5]]) smoke(m, x, y, 61, f.t + p, f.dmg ? 'soot' : 'steam', { n: 3, rise: 30, r0: 5, r1: 9 });
            },
        },
    },
    GAREFN: {
        base(m) {
            K.plinth(m, 2, 2, 118, 118, 3);
            m.group('hall', 0.08);
            m.box(8, 8, 3, 70, 60, 33, wallBand, { top: S.roof, bevel: 1 });
            K.parapet(m, 8, 8, 70, 60, 33);
            m.box(16, 60, 8, 62, 62, 24, blueGlass);
            m.box(14, 14, 33, 40, 34, 43, white, { bevel: 1.2, front: M.bands(white, [[3, 6, S.house]]) });
            K.aircon(m, 46, 14, 33); K.aircon(m, 57, 14, 33); K.vent(m, 50, 40, 33); K.vent(m, 60, 40, 33);
            m.group('tower', 0.3);
            m.box(74, 38, 3, 112, 84, 26, M.bands(white, [[3, 7, S.hazard], [-6, -2, S.house]]), { top: S.grille, bevel: 1.4, side: M.fields(M.bands(white, [[-6, -2, S.house]]), [[0.16, 0, 0.84, 17, S.dark]]) });
            m.box(80, 44, 26, 104, 78, 46, white, { top: S.steelDark, bevel: 2, front: M.bands(white, [[6, 14, strip]]), side: M.bands(white, [[6, 14, strip]]) });
            m.prism([[84, 48], [100, 48], [100, 74], [84, 74]], 46, 54, S.steelDark, { taper: 1.25, top: S.dark });
            m.beam([112, 41, 22], [124, 41, 26], 2, 2, S.steelDark); m.beam([112, 81, 22], [124, 81, 26], 2, 2, S.steelDark);
            m.box(110, 40, 24, 126, 82, 27, S.house, { bevel: 0.8 });
            m.group('silo', 0.45);
            for (const [x, y] of [[26, 88], [58, 94]]) {
                m.cyl(x, y, 3, 6, 15, 15, S.concreteDark, { n: 26 });
                m.lathe(x, y, [[13.4, 6], [13.4, 22], [13.4, 27], [13.4, 34]], S.steelLight, { n: 28, bands: [S.steelLight, S.house, S.steelLight], open: true });
                m.dome(x, y, 34, 13.4, 7, S.steelLight, { n: 28 });
                m.cyl(x, y, 40, 43, 2.4, 2.4, S.steelDark, { n: 10 });
            }
            m.pipe([[26, 88, 44], [26, 88, 48], [58, 94, 48], [58, 94, 42]], 1.7, S.pipe);
            m.pipe([[58, 94, 48], [86, 70, 48]], 1.7, S.pipe);
            m.group('flare', 0.65);
            m.mast(104, 100, 3, 62, 11, 4, S.steelDark, { bays: 7 });
            m.rod([104, 100, 3], [104, 100, 66], 1.3, S.pipe);
            m.cyl(104, 100, 64, 68, 2.4, 1.6, S.house, { n: 12 });
            K.drums(m, 82, 104, 3, [[0, 0], [4, 1, S.house], [1, 4.4]]);
        },
        bib(m) { m.box(114, 30, 0, 164, 92, 0.7, M.apron('#77746d', { mark: (s, t, w, h) => ((Math.abs(t - 10) < 0.8 || Math.abs(t - h + 10) < 0.8) && s % 9 < 6 ? '#c8a838' : null) })); },
        holes: [[68, 56, 30, 15], [100, 80, 44, 10], [28, 98, 26, 9]],
        anims: {
            GAREFNL1(m, f) { m.ball(108, 41, 28, 1.3, blink(f) ? S.amber : S.black, { n: 8, rows: 6 }); },
            GAREFNL2(m, f) { m.ball(108, 81, 28, 1.3, blink(f, 1) ? S.amber : S.black, { n: 8, rows: 6 }); },
            GAREFNL3(m, f) { m.ball(104, 100, 69 + (f.k & 1), 2 + (f.k % 3) * 0.5, S.amber, { n: 9, rows: 7 }); m.ball(104, 100, 72, 1.4, S.red, { n: 8, rows: 6 }); },
            GAREFNL4(m, f) { m.ball(58, 94, 44, 1.2, blink(f, 2) ? S.red : S.black, { n: 8, rows: 6 }); m.ball(26, 88, 49.6, 1.2, blink(f) ? S.red : S.black, { n: 8, rows: 6 }); },
            GAREFNOR(m, f) {
                const gold = M.light('#ffd24a', 0.8), spark = M.light('#fff2b0');
                for (let j = 0; j < 9; j++) { const q = f.t * 1.5 - j * 0.07; if (q > 0 && q < 1) m.box(124 - q * 18 - 1.4, 50 + ((j * 7) % 22), 8 + q * 17, 124 - q * 18 + 1.4, 53 + ((j * 7) % 22), 10.6 + q * 17, j % 3 ? gold : spark); }
                m.box(111.4, 48, 5 + f.t * 6, 112.4, 74, 6.4 + f.t * 6, gold);
            },
        },
    },
    GAPILE: {
        base(m) {
            K.plinth(m, 2, 2, 118, 78, 2.4, S.apron);
            m.group('house', 0.1);
            m.box(10, 8, 2.4, 92, 40, 19, M.windows(wall, { cols: 8, rows: 1, wh: 0.4, ww: 0.55, lit: 0.3 }));
            m.gable(10, 8, 92, 40, 19, 15, 'x', M.tiles('#5d646b'), wall, 3);
            m.box(44, 38, 2.4, 60, 48, 17, M.bands(wall, [[-4, -1, S.house]]), { top: S.house, bevel: 1 });
            K.door(m, 'y', 47.4, 48, 2.4, 9, 10.5);
            m.group('tower', 0.35);
            m.box(94, 10, 2.4, 114, 34, 40, M.bands(wall, [[3, 7, S.house]]), { top: S.roof, bevel: 0.8 });
            m.box(91.5, 7.5, 40, 116.5, 36.5, 49, M.bands(S.concreteLight, [[2.4, 7, strip]]), { top: S.roof, bevel: 1 });
            m.hip(91.5, 7.5, 116.5, 36.5, 49, 8, S.house, 2);
            m.group('yard', 0.5);
            K.sandbags(m, [[8, 74], [36, 74]]); K.sandbags(m, [[66, 74], [112, 74], [112, 44]]);
            for (const x of [70, 80, 90]) { m.box(x, 56, 2.4, x + 7, 62, 5.6, S.wood); m.beam([x + 3.5, 58, 5], [x + 3.5, 58, 11], 1, 1, S.black); m.box(x + 1, 57.6, 9, x + 6, 58.6, 15, S.houseLight); }
            K.crate(m, 14, 52, 2.4, 8, 8, 6.4); K.crate(m, 23, 53, 2.4, 6, 7, 5); K.crate(m, 15.5, 53, 8.8, 6, 6, 5);
            K.lamp(m, 40, 66, 2.4, 20); K.lamp(m, 62, 66, 2.4, 20);
            m.rod([104, 48, 2.4], [104, 48, 58], 0.7, S.steelLight, { n: 8 });
        },
        holes: [[88, 38, 22, 12], [104, 34, 46, 10], [30, 40, 18, 9]],
        anims: { GAPILE_A(m, f) { flag(m, 104, 48, 57, 22, 13, f.t, f.dmg); } },
    },
    GADEPT: {
        base(m) {
            const oct = (r, c = 60) => Array.from({ length: 8 }, (_, i) => { const a = TAU * ((i + 0.5) / 8); return [c + r * Math.cos(a), c + r * Math.sin(a)]; });
            m.prism(oct(60), 0, 3, S.slab, { taper: 0.985 });
            m.prism(oct(48), 3, 4.2, S.hazard);
            m.prism(oct(44.5), 4.2, 5, S.steelDark, { top: M.steel('#6c757d', { px: 22, py: 22 }) });
            m.prism(oct(17), 5, 5.5, S.house, { top: S.grille });
            m.group('bay', 0.2);
            m.box(6, 6, 3, 46, 20, 21, wallBand, { top: S.roof, bevel: 1 }); m.box(6, 20, 3, 20, 46, 21, wallBand, { top: S.roof, bevel: 1 });
            K.aircon(m, 12, 10, 21); K.vent(m, 34, 13, 21); K.vent(m, 12, 34, 21);
            m.box(26, 20, 5, 40, 21.4, 15, S.louvre);
            for (const [x, y] of [[104, 22], [22, 104], [98, 98]]) { m.box(x - 5, y - 5, 3, x + 5, y + 5, 9, S.steelLight, { bevel: 1.2, front: S.house, side: S.house }); m.cyl(x, y, 9, 11, 3, 3, S.steelDark, { n: 14 }); }
            K.drums(m, 92, 8, 3, [[0, 0, S.house], [4, 1], [8, 0, S.rust]]);
        },
        holes: [[44, 18, 18, 9], [60, 60, 4, 9], [14, 44, 18, 8]],
        bib(m) { m.box(112, 34, 0, 136, 86, 0.7, S.apron); m.box(34, 112, 0, 86, 136, 0.7, S.apron); },
        anims: {
            GADEPT_A(m, f) { arms(m, ease(f.t)); }, GADEPT_B(m, f) { arms(m, 1, f.k + 1); }, GADEPT_C(m, f) { arms(m, 1 - ease(f.t)); }, GADEPT_D(m) { arms(m, 0); },
        },
    },
    GATECH: {
        base(m) {
            K.plinth(m, 2, 2, 118, 78, 3);
            m.group('wing', 0.08);
            m.box(8, 10, 3, 70, 70, 32, M.windows(M.bands(wall, [[-4, -1, S.house]]), { cols: 6, rows: 2, ww: 0.66, wh: 0.5, lit: 0.25 }), { top: S.roof, bevel: 1 });
            K.parapet(m, 8, 10, 70, 70, 32);
            m.dome(28, 30, 32, 15, 13, M.glass('#4a7a9c', { px: 6, py: 5 }), { n: 26, rows: 8 });
            m.cyl(28, 30, 32, 34, 16.2, 16.2, S.house, { n: 28 });
            K.aircon(m, 46, 16, 32); K.aircon(m, 58, 16, 32); K.vent(m, 52, 44, 32); K.vent(m, 60, 44, 32);
            m.box(22, 70, 3, 46, 76, 16, M.bands(S.concreteLight, [[0, 11, blueGlass]]), { top: S.house, bevel: 1 });
            m.group('tower', 0.35);
            const g = M.bands(M.glass('#3b6088', { px: 6, py: 9, lit: 0.12 }), [[0, 7, wall], [44, 48, S.house], [88, 92, S.house]]);
            m.prism([[76, 14], [104, 14], [112, 22], [112, 58], [104, 66], [76, 66]], 3, 132, g, { top: S.roof, taper: 0.93 });
            for (const [x, y] of [[111.6, 24], [111.6, 56], [105, 65.6], [77, 65.6]]) m.beam([x, y, 3], [94 + (x - 94) * 0.93, 40 + (y - 40) * 0.93, 134], 2.2, 2.2, S.concreteLight);
            m.group('crown', 0.55);
            m.prism([[78, 18], [106, 18], [110, 24], [110, 56], [104, 63], [78, 63]], 132, 137, S.house, { top: S.roof });
            m.cyl(94, 40, 137, 143, 12, 9, S.steelLight, { n: 24 });
            m.cyl(94, 40, 143, 160, 2.2, 1.4, S.steelDark, { n: 10 });
            K.antenna(m, 82, 24, 137, 26); K.antenna(m, 104, 56, 137, 18, { bars: 1 });
        },
        holes: [[110, 60, 74, 14], [66, 66, 28, 13], [98, 20, 128, 12]],
        anims: {
            GATECH_A(m, f) {
                const a = f.t * TAU, c = f.dmg ? S.red : S.blue;
                m.ball(94, 40, 164, 5.4, c, { n: 16, rows: 10 });
                for (let r = 0; r < 3; r++) {
                    m.push().move(94, 40, 164).rotZ(a + (r * TAU) / 3).rotX(1.05);
                    for (let i = 0; i < 18; i++) { const p = (i / 18) * TAU, q = ((i + 1) / 18) * TAU; m.rod([12 * Math.cos(p), 12 * Math.sin(p), 0], [12 * Math.cos(q), 12 * Math.sin(q), 0], 0.75, S.steelLight, { n: 5, open: true }); }
                    m.ball(12 * Math.cos(a * 2 + r), 12 * Math.sin(a * 2 + r), 0, 2, S.house, { n: 8, rows: 6 });
                    m.pop();
                }
            },
        },
    },
    GAWEAP: {
        base(m, st) {
            const inside = st.part === 'inside', open = st.open;
            if (inside) {
                m.box(8, 40, 0, 200, 80, 0.8, M.apron('#4c4b48'));
                m.box(8, 38, 0, 10, 82, 40, S.steelDark); m.box(8, 37, 0, 132, 40, 40, M.bands(S.ribbedDark, [[22, 26, S.hazard]]));
                m.box(20, 40, 0.8, 128, 41.5, 12, S.louvreDark);
                for (const x of [30, 62, 94]) m.box(x, 57, 1, x + 16, 63, 1.4, S.hazard);
                return;
            }
            if (st.part === 'shaft') { m.box(30, 38, 0, 110, 82, 30, S.grille, { top: S.dark }); m.box(38, 46, 30, 102, 74, 30.6, S.hazard); return; }
            K.plinth(m, 2, 2, 134, 38, 3); K.plinth(m, 2, 82, 134, 118, 3);
            if (!open) m.box(2, 38, 0, 134, 82, 1.4, S.apronDark);
            m.group('hall', 0.08);
            const big = M.bands(wall, [[3, 8, S.house], [22, 34, M.glass('#3f6690', { px: 9, py: 12 })]]);
            m.box(6, 8, 3, 132, 38, 50, big, { top: S.roof, bevel: 1 });
            m.box(6, 82, 3, 132, 112, 50, big, { top: S.roof, bevel: 1 });
            m.box(6, 38, open ? 36 : 1, 14, 82, 50, wall);
            // front of the hall: the gate is cut out, frame and lintel stay
            m.box(126, 36, 36, 134, 84, 52, M.bands(white, [[4, 10, S.hazard]]), { bevel: 1, front: white });
            m.box(126, 34, 1, 135, 40, 40, S.house, { bevel: 0.8 }); m.box(126, 80, 1, 135, 86, 40, S.house, { bevel: 0.8 });
            if (!open) m.box(127, 40, 1, 131, 80, 36, M.ribbed('#7f8a92', { pitch: 5, dir: 1, depth: 0.4 }));
            m.group('roof', 0.35);
            if (st.roofOpen) { m.box(6, 38, 50, 30, 82, 53, S.steelDark); m.box(110, 38, 50, 132, 82, 53, S.steelDark); m.box(28, 26, 53, 112, 38, 56, S.house, { bevel: 1 }); m.box(28, 82, 53, 112, 94, 56, S.house, { bevel: 1 }); }
            else {
                m.extrude('x', [[34, 50], [86, 50], [80, 60], [70, 65], [50, 65], [40, 60]], 8, 130, M.ribbed('#a9b1b6', { pitch: 6, depth: 0.22 }), { end: M.glass('#35587c', { px: 8, py: 6 }), sides: [null, null, null, S.house] });
            }
            K.aircon(m, 16, 14, 50, 11, 8, 6); K.aircon(m, 32, 14, 50, 11, 8, 6); K.vent(m, 54, 20, 50, 3, 6); K.vent(m, 66, 20, 50, 3, 6);
            K.aircon(m, 20, 92, 50, 11, 8, 6); K.vent(m, 44, 100, 50, 3, 6);
            m.group('mast', 0.6);
            m.box(96, 90, 50, 120, 108, 64, M.bands(white, [[5, 11, strip]]), { top: S.roof, bevel: 1.2 });
            K.antenna(m, 102, 96, 64, 24);
            for (const y of [30, 90]) K.lamp(m, 146, y, 0.6, 18);
        },
        bib(m) { m.box(130, 32, 0, 202, 90, 0.7, M.apron('#77746d', { mark: (s, t, w, h) => (Math.abs(t - h / 2) < 0.9 && s % 11 < 7 ? '#d8d2c4' : (Math.abs(t - 6) < 0.9 || Math.abs(t - h + 6) < 0.9) ? '#c8a838' : null) })); },
        holes: [[128, 108, 46, 15], [60, 36, 50, 13], [132, 60, 48, 9], [30, 112, 24, 10]],
        gate: { closed: 'GAWEAP', open: 'GAWEAP_2', inside: 'GAWEAP_1', roof: 'GAWEAP_3', shaft: 'GAWEAP_4' },
        anims: {
            GAWEAP_A(m, f) { for (let i = 0; i < 5; i++) m.box(135, 43 + i * 7.4, 47, 135.8, 46 + i * 7.4, 49.4, f.k % 5 === i ? S.amber : S.black); m.ball(102, 96, 89, 1.2, f.k % 8 < 4 ? S.red : S.black, { n: 8, rows: 6 }); },
            GAWEAP_B(m, f) { for (const y of [37, 83]) m.ball(130.5, y, 41.6, 1.8, (f.k + (y > 60 ? 2 : 0)) % 5 < 2 ? S.amber : S.black, { n: 9, rows: 7 }); },
        },
    },
    GAAIRC: {
        base(m) {
            K.plinth(m, 1, 1, 40, 79, 3);
            m.group('hall', 0.15);
            m.box(4, 6, 3, 36, 74, 24, M.windows(wallBand, { cols: 6, rows: 1, base: 8, ww: 0.7, wh: 0.55, lit: 0.3 }), { top: S.roof, bevel: 1, side: M.fields(wallBand, [[0.1, 0, 0.42, 14, S.ribbedDark], [0.58, 0, 0.9, 14, S.ribbedDark]]) });
            K.parapet(m, 4, 6, 36, 74, 24);
            K.aircon(m, 9, 12, 24); K.aircon(m, 21, 12, 24);
            m.group('tower', 0.35);
            m.prism(oct(20, 52, 10), 24, 78, wall, { taper: 0.8 });
            m.prism(oct(20, 52, 10.6), 46, 51, S.house, {});
            m.prism(oct(20, 52, 11), 78, 82, S.house, { taper: 1.34 });
            m.prism(oct(20, 52, 14.4), 82, 92, M.glass('#3d6a94', { px: 6, py: 12, lit: 0.2 }), { taper: 1.08 });
            m.prism(oct(20, 52, 16.4), 92, 95, S.concreteLight, { taper: 0.9 });
            K.antenna(m, 14, 48, 95, 16, { light: null });
        },
        flat: true,
        holes: [[34, 70, 22, 12], [28, 56, 84, 9], [80, 60, 3, 9]],
        // The deck belongs to the slab: aircraft stand on it.
        bib(m) {
            const pad = M.apron('#6d6f70', { slab: 40, mark: (s, t) => { const x = s % 40 - 20, y = (t % 40) - 20, r = Math.hypot(x, y); return Math.abs(r - 15) < 0.9 ? '#d8d2c4' : (Math.abs(Math.abs(x) - 4) < 0.9 && Math.abs(y) < 7) || (Math.abs(y) < 0.9 && Math.abs(x) < 4) ? '#e0c040' : null; } });
            m.box(40, 0, 0, 120, 80, 1.2, S.concreteDark, { top: pad, front: S.house, side: S.house });
            m.box(118, 10, 0, 130, 70, 0.6, S.apron);
        },
        anims: {
            GAAIRC_A(m, f) { for (const [x, y] of [[42.5, 2.5], [117.5, 2.5], [42.5, 77.5], [117.5, 77.5], [80, 2.5], [80, 77.5]]) m.box(x - 1.2, y - 1.2, 1.2, x + 1.2, y + 1.2, 2.4, (f.k + ((x + y) / 20 | 0)) % f.n < 2 ? S.green : S.black); },
            GAAIRC_B(m, f) { m.push().move(24, 56, 98).rotZ((f.t * Math.PI)); m.rod([0, 0, -3], [0, 0, 3], 0.8, S.pipeDark); m.box(-9, -0.9, 2, 9, 0.9, 6, S.house, { bevel: 0.6 }); m.pop(); },
            GAAIRC_C(m, f) { m.ball(14, 48, 112, 1.2, f.k < 4 ? S.red : S.black, { n: 8, rows: 6 }); },
        },
    },
    GASPST: {
        base(m) {
            K.plinth(m, 2, 2, 78, 78, 3);
            m.group('hall', 0.1);
            m.box(6, 8, 3, 40, 72, 22, M.windows(wallBand, { cols: 5, rows: 1, base: 7, ww: 0.7, wh: 0.5, lit: 0.3 }), { top: S.roof, bevel: 1 });
            K.parapet(m, 6, 8, 40, 72, 22);
            K.aircon(m, 11, 12, 22); K.vent(m, 30, 18, 22);
            K.antenna(m, 12, 62, 22, 34); K.antenna(m, 20, 66, 22, 24, { bars: 1 });
            m.group('mount', 0.4);
            m.cyl(56, 40, 3, 10, 19, 17, S.concrete, { n: 26 });
            m.cyl(56, 40, 10, 13, 17.4, 17.4, S.house, { n: 26 });
            m.cyl(56, 40, 13, 30, 9, 7, S.steelLight, { n: 20 });
            K.drums(m, 70, 70, 3, [[0, 0, S.house], [-4, 2]]);
        },
        holes: [[38, 68, 20, 12], [60, 52, 12, 10]],
        anims: { GASPST_A(m, f) { m.box(50, 34, 30, 62, 46, 36, S.steelDark, { bevel: 1 }); K.dish(m, 56, 40, 40, 25, f.t * TAU, 0.75 + (f.dmg ? -0.5 : 0), S.steelLight); } },
    },
    GAGAP: {
        base(m) {
            m.prism(oct(20, 20, 19), 0, 5, S.concrete, { taper: 0.9 });
            m.group('leg', 0.2);
            for (let i = 0; i < 4; i++) { const a = TAU * (i / 4) + 0.4; m.beam([20 + 15 * Math.cos(a), 20 + 15 * Math.sin(a), 4], [20 + 5 * Math.cos(a), 20 + 5 * Math.sin(a), 58], 3, 3, S.steelDark); }
            m.lathe(20, 20, [[8, 5], [7, 16], [7, 20], [6, 40], [6, 44], [5, 60]], white, { n: 20, bands: [white, S.house, white, S.house, white] });
            m.group('head', 0.45);
            m.lathe(20, 20, [[5, 60], [10, 66], [10, 69], [4, 72]], S.house, { n: 22 });
        },
        holes: [[24, 26, 40, 8]],
        anims: {
            GAGAP_A(m, f) {
                m.ball(20, 20, 84, 9.4, M.paint('#23262c', { gloss: 0.9, grain: 0.05 }), { n: 22, rows: 14 });
                for (let r = 0; r < 2; r++) {
                    m.push().move(20, 20, 84).rotZ(f.t * Math.PI + r * 1.57).rotX(0.5 + r * 0.9);
                    for (let i = 0; i < 22; i++) { const p = (i / 22) * TAU, q = ((i + 1) / 22) * TAU; m.rod([13.4 * Math.cos(p), 13.4 * Math.sin(p), 0], [13.4 * Math.cos(q), 13.4 * Math.sin(q), 0], 1, i % 11 < 2 ? S.blue : r ? S.house : S.steelLight, { n: 6, open: true }); }
                    m.pop();
                }
            },
        },
    },
    GAPRIS: {
        base(m) {
            m.prism(oct(20, 20, 19), 0, 4, S.concrete, { taper: 0.94 });
            m.prism(oct(20, 20, 15), 4, 10, S.house, { taper: 0.86 });
            m.group('shaft', 0.2);
            m.prism([[11, 11], [29, 11], [29, 29], [11, 29]], 10, 64, M.bands(white, [[8, 30, strip], [34, 37, S.house]]), { taper: 0.55, top: S.steelDark });
            for (const [x, y] of [[11, 29], [29, 29], [29, 11]]) m.beam([x, y, 8], [20 + (x - 20) * 0.6, 20 + (y - 20) * 0.6, 66], 2, 2, S.concreteLight);
            m.group('head', 0.45);
            m.prism(oct(20, 20, 7), 64, 69, S.house, { taper: 1.3 });
            for (let i = 0; i < 4; i++) { const a = TAU * (i / 4) + 0.785; m.beam([20 + 8 * Math.cos(a), 20 + 8 * Math.sin(a), 68], [20 + 5.5 * Math.cos(a), 20 + 5.5 * Math.sin(a), 88], 1.2, 1.2, S.steelLight); }
        },
        holes: [[26, 26, 44, 7], [16, 30, 12, 6]],
        anims: { GAPRIS_B(m, f) { prism(m, 0.35 + 0.2 * Math.sin(f.t * TAU)); }, GAPRIS_A(m, f) { prism(m, 0.4 + f.t * 0.6, f.t); } },
    },
    GAPILL: {
        base(m) {
            m.cyl(20, 20, 0, 2.4, 19, 18, S.slab, { n: 26 });
            m.group('bunker', 0.2);
            const c = M.concrete('#aaa496', { px: 12, py: 8 });
            m.lathe(20, 20, [[16, 2.4], [15.4, 8], [15.4, 12], [16.4, 12.6], [15.6, 16], [11, 19.4], [3, 21]], c, { n: 28, bands: [c, S.dark, c, c, S.house, c] });
            for (const a of [0.3, 1.3, 2.4, -0.7]) m.box(20 + 15.6 * Math.cos(a) - 1.6, 20 + 15.6 * Math.sin(a) - 1.6, 7.4, 20 + 15.6 * Math.cos(a) + 1.6, 20 + 15.6 * Math.sin(a) + 1.6, 12.6, c);
            m.rod([33, 27, 10], [40, 31, 10], 0.9, S.gun); m.rod([27, 33, 10], [31, 40, 10], 0.9, S.gun);
            K.sandbags(m, [[4, 34], [14, 39]], 0, 2);
            K.antenna(m, 13, 13, 18, 12, { bars: 0 });
        },
        holes: [[28, 28, 16, 8]],
        anims: {},
    },
    NASAM: {
        base(m) {
            m.prism(oct(20, 20, 19.4), 0, 4, S.concrete, { taper: 0.95 });
            m.group('base', 0.2);
            m.prism(oct(20, 20, 13), 4, 9, white, { taper: 0.9, sides: [white, S.house] });
            m.cyl(20, 20, 9, 12, 8, 8, S.steelDark, { n: 20 });
            K.crate(m, 3, 26, 4, 6, 6, 5, S.steelDark);
        },
        holes: [[26, 28, 8, 7]],
        anims: {},
    },
    GTGCAN: {
        base(m) {
            m.cyl(40, 40, 0, 4, 40, 39, S.slab, { n: 36 });
            m.group('drum', 0.15);
            m.lathe(40, 40, [[35, 4], [33, 12], [33, 16], [31, 24], [26, 26]], S.concrete, { n: 36, bands: [S.concrete, S.house, S.concrete, S.concreteLight], top: S.steelDark });
            for (let i = 0; i < 8; i++) { const a = TAU * ((i + 0.5) / 8); m.push().move(40 + 33 * Math.cos(a), 40 + 33 * Math.sin(a), 4).rotZ(a); m.prism([[-4, -5], [5, -5], [5, 5], [-4, 5]], 0, 18, S.concreteLight, { taper: 0.7 }); m.pop(); }
            K.stairs(m, 34, 70, 0, 14, 12, '+y');
            m.box(8, 64, 0, 16, 72, 9, S.house, { bevel: 1 }); K.drums(m, 68, 66, 0, [[0, 0], [4, 1, S.rust]]);
        },
        holes: [[62, 58, 20, 12], [24, 66, 14, 9]],
        anims: {},
    },
    GAWALL: { wall: 'allied' },
};
function oct(x, y, r, n = 8) { return Array.from({ length: n }, (_, i) => { const a = TAU * ((i + 0.5) / n); return [x + r * Math.cos(a), y + r * Math.sin(a)]; }); }
// Waving flag, pole top at (x, y, z); cloth hangs towards +x.
export function flag(m, x, y, z, w, h, t, torn) {
    const n = 9, P = (i) => { const u = i / n; return [x + u * w * 0.94, y + Math.sin((u * 1.3 - t) * TAU) * 2.4 * u ** 0.7 + u * 3, z - u * 1.5 + Math.sin((u * 1.1 - t) * TAU + 1) * 0.8 * u]; };
    const lit = M.house({ shade: 230, px: 99, py: 99, gloss: 0.05 }), dim = M.house({ shade: 170, px: 99, py: 99, gloss: 0 });
    for (const q of [lit, dim]) { q.double = true; q.clean = true; }
    const end = torn ? n - 3 : n;
    for (let i = 0; i < end; i++) {
        const a = P(i), b = P(i + 1), s = b[1] - a[1];
        m.poly([[a[0], a[1], a[2]], [b[0], b[1], b[2]], [b[0], b[1], b[2] - h], [a[0], a[1], a[2] - h]], [-s * 0.3, 1, 0.1], s > 0 ? dim : lit);
    }
}
function prism(m, glow, flash = 0) {
    const g = M.glass('#8fd0ff', { px: 5, py: 6, frame: '#e8f6ff' }), lit = M.light(flash > 0.5 ? '#ffffff' : '#9fdcff', clamp(glow));
    m.push().move(20, 20, 70).rotZ(0.4);
    m.prism([[-4.6, -4.6], [4.6, -4.6], [4.6, 4.6], [-4.6, 4.6]], 0, 12, glow > 0.55 ? lit : g, { taper: 1.25 });
    m.prism([[-5.7, -5.7], [5.7, -5.7], [5.7, 5.7], [-5.7, 5.7]], 12, 24, glow > 0.3 ? lit : g, { taper: 0.05 });
    m.pop();
    if (flash > 0) for (let i = 0; i < 6; i++) { const a = i * 1.05 + flash * 3, r = 16 * (1 - flash * 0.6); m.ball(20 + r * Math.cos(a), 20 + r * Math.sin(a), 82 + Math.sin(a * 2) * 6, 0.8 + flash * 0.9, M.light('#c8ecff'), { n: 6, rows: 4 }); }
}
// Two welding arms of the repair bay. reach 0 = folded, 1 = over the pad. spark: frame number of the shower.
function arms(m, reach, spark = 0) {
    for (const [x, y, yaw, p] of [[104, 22, 2.55, 0], [22, 104, -0.98, 7]]) {
        const w = spark ? Math.sin((spark + p) * 0.7) * 0.22 : 0;
        const a = yaw + (1 - reach) * 1.5 + w, up = 1.1 - reach * 0.55, l = 26;
        const e = [x + Math.cos(a) * l * Math.cos(up), y + Math.sin(a) * l * Math.cos(up), 12 + l * Math.sin(up)];
        const b = 0.2 - reach * 1.0, f = [e[0] + Math.cos(a) * 20 * Math.cos(b), e[1] + Math.sin(a) * 20 * Math.cos(b), e[2] + 20 * Math.sin(b)];
        m.cyl(x, y, 11, 15, 3.4, 3, S.house, { n: 14 });
        m.beam([x, y, 13], e, 3, 3.4, S.yellow);
        m.ball(e[0], e[1], e[2], 2.5, S.steelDark, { n: 12, rows: 8 });
        m.beam(e, f, 2.2, 2.6, S.yellow);
        m.rod(f, [f[0], f[1], f[2] - 4], 1.2, S.steelDark, { r1: 0.6 });
        if (spark && (spark + p) % 5 < 3) {
            m.ball(f[0], f[1], f[2] - 5, 1.8, M.light('#fdfdff'), { n: 8, rows: 6 });
            for (let i = 0; i < 7; i++) { const q = ((spark * 0.37 + i * 0.61) % 1), c = i * 2.4 + spark; m.ball(f[0] + Math.cos(c) * q * 8, f[1] + Math.sin(c) * q * 8, f[2] - 5 - q * q * 8 + q * 3, 0.55, i % 2 ? S.amber : S.blue, { n: 5, rows: 4 }); }
        }
    }
}
