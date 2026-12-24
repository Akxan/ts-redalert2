// Allied structures, second half: construction yard, shipyard, super weapons, ore purifier.
import { K, M, S, TAU, bolt, crane, ease, hash, lattice, oct, ring, smoke, sparks } from './parts.mjs';
import { flag } from './allied.mjs';

const wall = M.concrete('#b4aea0', { px: 18, py: 13 });
const wallBand = M.bands(wall, [[2.5, 6.5, S.house], [-3.2, -1.4, S.steelDark]]);
const white = M.steel('#ccd2d6', { px: 18, py: 14, gloss: 0.25, seam: 0.74 });
const blueGlass = M.glass('#3f6690', { px: 7, py: 7 });
const strip = M.glass('#35587c', { px: 6, py: 20 });
const pier = M.concrete('#99958a', { px: 20, py: 9, stain: 0.6 });
const deck = M.apron('#87837a', { slab: 20 });
const pile = S.pipeDark;

export const ALLIED2 = {
    GACNST: {
        base(m, st) {
            K.plinth(m, 2, 2, 158, 158, 3, S.slab);
            m.group('hall', 0.06);
            m.box(8, 8, 3, 94, 82, 33, M.bands(wall, [[3, 7, S.house], [13, 24, blueGlass], [-3, -1, S.steelDark]]), { top: S.roof, bevel: 1.2 });
            m.extrude('y', [[14, 33], [88, 33], [80, 42], [66, 48], [36, 48], [22, 42]], 12, 78, M.ribbed('#aab2b7', { pitch: 7, depth: 0.2 }), { end: M.glass('#35587c', { px: 8, py: 7 }), sides: [null, null, S.house] });
            K.vent(m, 30, 30, 47, 3, 6); K.vent(m, 30, 56, 47, 3, 6); K.aircon(m, 56, 20, 47); K.aircon(m, 56, 44, 47);
            m.group('office', 0.3);
            m.box(98, 8, 3, 152, 54, 23, M.windows(wallBand, { cols: 6, rows: 1, base: 8, ww: 0.72, wh: 0.55, lit: 0.3 }), { top: S.roof, bevel: 1 });
            K.parapet(m, 98, 8, 152, 54, 23);
            m.cyl(116, 28, 23, 27, 8, 7, S.steelLight, { n: 18 }); K.dish(m, 116, 28, 32, 13, 0.7, 0.7, S.steelLight); K.antenna(m, 140, 18, 23, 26); K.antenna(m, 146, 42, 23, 18, { bars: 1 });
            m.group('gate', 0.2);
            m.box(94, 58, 3, 97, 80, 24, S.house); m.box(96, 60, 3, 98, 78, 21, M.ribbed('#7f8a92', { pitch: 4, dir: 1, depth: 0.4 }));
            m.group('yard', 0.45);
            m.prism(oct(112, 108, 38, 16), 3, 5, S.hazard); m.prism(oct(112, 108, 34, 16), 5, 6, S.steelDark, { top: M.steel('#79828a', { px: 17, py: 17 }) });
            m.prism(oct(112, 108, 15, 12), 6, 7, S.house, { top: S.grille });
            m.box(10, 92, 3, 60, 126, 17, white, { top: S.roofDark, bevel: 1, side: M.fields(white, [[0.12, 0, 0.46, 11, S.ribbedDark], [0.54, 0, 0.88, 11, S.ribbedDark]]), front: M.bands(white, [[3, 6, S.house]]) });
            K.aircon(m, 16, 98, 17); K.vent(m, 42, 104, 17); K.tank(m, 20, 142, 3, 8, 16); K.tank(m, 40, 144, 3, 8, 16);
            for (let i = 0; i < 4; i++) m.beam([62, 136 + i * 4, 4 + (i & 1)], [92, 136 + i * 4, 4 + (i & 1)], 2.4, 2.4, i % 2 ? S.rust : S.steelLight);
            K.crate(m, 140, 142, 3, 9, 9, 7); K.crate(m, 130, 146, 3, 7, 7, 6); K.crate(m, 142, 132, 3, 6, 6, 5, S.steelLight);
            for (const [x, y] of [[152, 70], [152, 152], [70, 154]]) K.lamp(m, x, y, 3, 20);
            void st;
        },
        holes: [[84, 74, 40, 14], [130, 50, 20, 11], [50, 124, 14, 9], [112, 108, 5, 10]],
        anims: {
            GACNST_A(m, f) { for (let i = 0; i < 8; i++) { const a = TAU * (i / 8); m.box(112 + 36 * Math.cos(a) - 1.4, 108 + 36 * Math.sin(a) - 1.4, 5, 112 + 36 * Math.cos(a) + 1.4, 108 + 36 * Math.sin(a) + 1.4, 7, (i + f.k) % 3 === 0 ? S.amber : S.black); } },
            GACNST_B(m, f) {
                // an assembly arm comes out of the turntable, works and folds again
                const up = ease(Math.min(1, Math.min(f.t, 1 - f.t) * 5)), a = 0.5 + Math.sin(f.t * TAU * 1.5) * 1.5, z = 7 + up * 16;
                m.cyl(112, 108, 7, z, 7, 6, S.steelLight, { n: 18 }); m.cyl(112, 108, z, z + 4, 8, 8, S.house, { n: 18 });
                for (const s of [0, Math.PI]) {
                    const e = [112 + Math.cos(a + s) * 20 * up, 108 + Math.sin(a + s) * 20 * up, z + 6 + 20 * up], g = [112 + Math.cos(a + s) * 32 * up, 108 + Math.sin(a + s) * 32 * up, z + 6 - 12 * up];
                    m.beam([112, 108, z + 3], e, 4, 4.6, S.yellow); m.ball(e[0], e[1], e[2], 3.2, S.steelDark, { n: 12, rows: 8 }); m.beam(e, g, 3, 3.4, S.yellow); m.rod(g, [g[0], g[1], g[2] - 4], 1.4, S.steelDark, { r1: 0.6 });
                    if (up > 0.95 && (f.k + (s ? 3 : 0)) % 6 < 4) sparks(m, g[0], g[1], g[2] - 5, f.k);
                }
            },
        },
    },
    GAYARD: {
        base(m) {
            // piers on piles, hall across the end of the basin
            for (const [x0, y0, x1, y1] of [[2, 2, 158, 26], [2, 26, 58, 100], [2, 100, 158, 158]]) m.box(x0, y0, 0, x1, y1, 7, pier, { top: deck, bevel: 0.8 });
            for (let x = 66; x < 156; x += 14) { m.rod([x, 27, -1], [x, 27, 8], 1.7, pile); m.rod([x, 159, -1], [x, 159, 8], 1.7, pile); }
            for (let y = 106; y < 156; y += 12) m.rod([159, y, -1], [159, y, 8], 1.7, pile);
            m.box(58, 26, 6.6, 158, 28, 8.4, S.hazard); m.box(58, 98, 6.6, 158, 100, 8.4, S.hazard);
            m.group('hall', 0.1);
            m.box(6, 8, 7, 54, 108, 47, M.bands(wall, [[3, 8, S.house], [20, 32, blueGlass]]), { top: S.roof, bevel: 1, side: M.fields(M.bands(wall, [[3, 8, S.house], [-7, -3, S.hazard]]), [[0.24, 0, 0.88, 33, S.dark]]) });
            m.extrude('y', [[4, 47], [56, 47], [50, 56], [40, 61], [20, 61], [10, 56]], 6, 110, M.ribbed('#a9b1b6', { pitch: 6, depth: 0.22 }), { end: M.glass('#35587c', { px: 8, py: 6 }), sides: [null, S.house] });
            K.vent(m, 30, 24, 60, 3, 7); K.vent(m, 30, 86, 60, 3, 7); K.antenna(m, 14, 16, 58, 30);
            m.group('tower', 0.4);
            m.prism(oct(26, 134, 12), 7, 42, M.bands(wall, [[6, 11, S.house]]), { taper: 0.86 });
            m.prism(oct(26, 134, 13.4), 42, 52, M.glass('#3d6a94', { px: 6, py: 12, lit: 0.2 }), { taper: 1.08 }); m.prism(oct(26, 134, 15.4), 52, 55, S.concreteLight, { taper: 0.9 }); K.antenna(m, 24, 130, 55, 16);
            m.group('stores', 0.3);
            m.box(46, 122, 7, 84, 150, 21, white, { top: S.roofDark, bevel: 1, front: M.fields(white, [[0.1, 0, 0.44, 10, S.ribbedDark], [0.56, 0, 0.9, 10, S.ribbedDark]]), side: M.bands(white, [[3, 6, S.house]]) }); K.aircon(m, 52, 128, 21);
            for (const [x, y, c] of [[98, 142, S.house], [98, 150, S.steelLight], [110, 146, S.rust]]) m.box(x, y - 3, 7, x + 10, y + 3, 13, M.bands(c, [[0, 0.6, S.black]]));
            K.drums(m, 148, 108, 7, [[0, 0], [4, 1, S.house]]); K.rail(m, [[60, 4], [156, 4]], 7); K.rail(m, [[60, 156], [156, 156], [156, 104]], 7);
        },
        holes: [[52, 96, 50, 14], [90, 130, 8, 10], [36, 128, 34, 8], [100, 14, 7, 9]],
        anims: {
            GAYARD_A(m, f) { crane(m, 126, 126, 7, -2.5 + Math.sin(f.t * TAU) * 0.12, { h: 44, len: 58, drop: 26 + Math.sin(f.t * TAU) * 2, up: 0.1 }); },
            GAYARD_D(m, f) {
                const a = -2.5 + 1.9 * (0.5 - 0.5 * Math.cos(f.t * TAU)), d = 26 + 22 * Math.max(0, Math.sin(f.t * TAU * 2));
                crane(m, 126, 126, 7, a, { h: 44, len: 58, drop: d, up: 0.1, load: f.t > 0.2 && f.t < 0.75 ? (q, h) => q.box(h[0] - 9, h[1] - 3, h[2] - 8, h[0] + 9, h[1] + 3, h[2] - 2, S.steelLight) : undefined });
            },
            GAYARD_C(m, f) { for (const [x, y] of [[157, 27], [157, 99], [59, 27], [59, 99]]) m.ball(x, y, 11, 1.7, f.t < 0.5 ? S.green : S.black, { n: 8, rows: 6 }); m.ball(24, 130, 72, 1.3, f.t < 0.5 ? S.red : S.black, { n: 8, rows: 6 }); },
            GAYARD_S(m, f) { const q = f.key === 'SpecialAnimThree' ? 1 - f.t : 1, e = 100 - 22 * (f.key === 'SpecialAnim' ? ease(f.t) : q); m.beam([140, 104, 8], [140, 96, 22], 3, 3, S.yellow); m.beam([140, 96, 22], [140, e, 14], 2.4, 2.4, S.yellow); if (f.key === 'SpecialAnimTwo' && f.k % 5 < 3) sparks(m, 140, e, 12, f.k); },
        },
    },
    GACSPH: {
        base(m) {
            m.prism([[2, 14], [14, 2], [146, 2], [158, 14], [158, 106], [146, 118], [14, 118], [2, 106]], 0, 4, S.concrete, { taper: 0.985, top: S.apron });
            m.prism(oct(80, 60, 54, 16), 4, 8, S.steelDark, { taper: 0.97, top: M.steel('#6c757d', { px: 20, py: 20 }) }); m.prism(oct(80, 60, 45, 16), 8, 10, S.house, { taper: 0.98, top: M.steel('#8b969f', { px: 16, py: 16 }) });
            m.group('ring', 0.3);
            for (let i = 0; i < 8; i++) {
                const a = TAU * ((i + 0.5) / 8), x = 80 + 48 * Math.cos(a), y = 60 + 48 * Math.sin(a);
                m.push().move(x, y, 8).rotZ(a); m.box(-5, -5, 0, 5, 5, 6, S.steelDark, { bevel: 1 }); m.beam([0, 0, 5], [4, 0, 22], 4, 4, white); m.beam([4, 0, 22], [-6, 0, 38], 3, 3, white); m.ball(-6, 0, 38, 2.6, S.house, { n: 10, rows: 7 }); m.box(4.6, -2, 0, 5.4, 2, 5, S.blue); m.pop();
            }
            m.group('annex', 0.2);
            m.box(6, 84, 4, 36, 110, 20, wallBand, { top: S.roof, bevel: 1 }); K.aircon(m, 11, 90, 20); m.box(128, 84, 4, 152, 110, 16, M.bands(wall, [[4, 11, blueGlass]]), { top: S.house, bevel: 1 }); K.antenna(m, 140, 92, 16, 22);
            m.cyl(80, 60, 10, 16, 16, 12, S.steelLight, { n: 24 });
        },
        holes: [[36, 96, 14, 10], [110, 90, 10, 9], [60, 90, 8, 9]],
        anims: {
            GACSPH_E(m, f) { sphere(m, 0, 0, f.dmg); }, GACSPH_F(m, f) { sphere(m, f.t, f.k, f.dmg); }, GACSPH_G(m, f) { sphere(m, 1, f.k + 30, f.dmg); }, GACSPH_H(m, f) { sphere(m, 1 - f.t, f.k + 60, f.dmg); },
        },
    },
    GAWETH: {
        base(m) {
            m.prism(oct(60, 60, 60), 0, 4, S.concrete, { taper: 0.985, top: S.apron });
            m.group('hall', 0.1);
            m.prism(oct(60, 60, 46), 4, 24, M.bands(wall, [[2, 6, S.house], [9, 16, strip]]), { taper: 0.94, top: S.roof });
            for (let i = 0; i < 8; i++) { const a = TAU * ((i + 0.5) / 8); m.beam([60 + 50 * Math.cos(a), 60 + 50 * Math.sin(a), 3], [60 + 38 * Math.cos(a), 60 + 38 * Math.sin(a), 34], 4, 4, S.concreteLight); }
            m.group('tower', 0.35);
            m.prism(oct(60, 60, 24), 24, 44, white, { taper: 0.8, sides: [white, M.bands(white, [[5, 13, strip]])], top: S.steelDark });
            m.cyl(60, 60, 44, 48, 21, 21, S.house, { n: 28 }); K.aircon(m, 24, 56, 24); K.aircon(m, 54, 92, 24); K.antenna(m, 92, 44, 24, 30);
            m.cyl(60, 60, 48, 54, 9, 7, S.steelLight, { n: 20 });
        },
        holes: [[92, 78, 16, 11], [66, 100, 14, 10], [70, 74, 40, 9]],
        anims: { GAWETH_E(m, f) { globe(m, 0, 0, f.dmg); }, GAWETH_F(m, f) { globe(m, f.t, f.k, f.dmg); }, GAWETH_G(m, f) { globe(m, 1, f.k + 40, f.dmg); }, GAWETH_H(m, f) { globe(m, 1 - f.t, f.k + 80, f.dmg); } },
    },
    GAOREP: {
        base(m) {
            K.plinth(m, 2, 2, 118, 118, 3);
            m.group('hall', 0.08);
            m.box(8, 8, 3, 60, 112, 28, wallBand, { top: S.roof, bevel: 1 }); K.parapet(m, 8, 8, 60, 112, 28); K.aircon(m, 14, 14, 28); K.aircon(m, 14, 30, 28); K.vent(m, 44, 20, 28); K.vent(m, 44, 32, 28);
            m.box(60, 70, 6, 61.6, 108, 20, blueGlass);
            m.group('drums', 0.3);
            for (const y of [30, 60]) { m.box(68, y - 11, 3, 112, y + 11, 8, S.steelDark); for (const x of [74, 104]) m.box(x - 2, y - 12, 8, x + 2, y + 12, 14, S.concreteDark); }
            m.box(62, 80, 3, 112, 112, 12, S.steelDark, { top: S.dark, front: S.hazard, side: S.hazard });
            m.beam([34, 60, 40], [70, 96, 16], 9, 3, S.steelLight); m.box(22, 48, 28, 46, 72, 44, white, { bevel: 1.4, front: M.bands(white, [[4, 8, S.house]]) });
            m.group('stack', 0.5); K.chimney(m, 24, 94, 28, 62, 7, { rings: 1 });
        },
        holes: [[56, 104, 22, 12], [100, 40, 12, 10], [36, 66, 36, 9]],
        anims: {
            GAOREP_A(m, f) {
                for (const y of [30, 60]) {
                    m.rod([70, y, 18], [110, y, 18], 9.6, S.steelLight, { n: 22 }); for (const x of [76, 88, 100]) m.rod([x, y, 18], [x + 4, y, 18], 10.4, S.house, { n: 22 });
                    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + (f.t * TAU) / 6; m.push().move(90, y, 18).rotX(a); m.box(-19, -1, 9, 19, 1, 11, S.steelDark); m.pop(); }
                    m.rod([110, y, 18], [111, y, 18], 7, S.dark, { n: 18 });
                }
                const gold = M.light('#f4c030', 0.5);
                for (let i = 0; i < 26; i++) m.ball(66 + hash(i, 1, 1) * 42, 84 + hash(i, 2, 1) * 24, 12 + hash(i, 3, 1) * 5, 1.8 + hash(i, 4, 1) * 1.6, i % 3 ? gold : M.light('#ffe690', 0.7), { n: 7, rows: 5 });
                for (let j = 0; j < 7; j++) { const q = (f.t + j / 7) % 1; m.box(34 + q * 36 - 1.6, 60 + q * 36 - 1.6, 42 - q * 24, 34 + q * 36 + 1.6, 60 + q * 36 + 1.6, 45 - q * 24, gold); }
                smoke(m, 24, 94, 64, f.t, 'steam', { n: 3, rise: 26, r0: 3, r1: 7 });
            },
        },
    },
};
// Chronosphere core: glass sphere in turning rings. p = charge 0..1, k = frame.
function sphere(m, p, k, hurt) {
    const z = 40 + p * 8, r = 15;
    m.ball(80, 60, z, r, p > 0.5 ? M.light(p > 0.9 && k % 3 ? '#e8f8ff' : '#8fd0ff', 0.5 + p * 0.5) : M.glass('#4a86b8', { px: 6, py: 6, frame: '#a8c8dc', gloss: 0.9 }), { n: 26, rows: 16 });
    for (let i = 0; i < 3; i++) { m.push().move(80, 60, z).rotZ(k * 0.16 * (i + 1) * (0.3 + p) + i).rotX(0.35 + i * 0.5 + p * k * 0.05); ring(m, 20 + i * 5, 1.5, i === 1 ? S.house : hurt ? S.rust : S.steelLight, { n: 28, mat2: p > 0.4 ? S.blue : undefined }); m.pop(); }
    if (p > 0.35) for (let i = 0; i < 8; i++) if ((k + i * 3) % 4 < 2) { const a = TAU * ((i + 0.5) / 8); bolt(m, [80 + 42 * Math.cos(a), 60 + 42 * Math.sin(a), 46], [80 + r * Math.cos(a), 60 + r * Math.sin(a), z], k * 7 + i, { amp: 4, n: 5, r: 0.5 + p * 0.25 }); }
    if (p > 0.6) for (let i = 0; i < 10; i++) { const q = (k * 0.09 + i * 0.37) % 1, a = i * 2.1 + k * 0.1; m.ball(80 + Math.cos(a) * (18 + q * 26), 60 + Math.sin(a) * (18 + q * 26), 12 + q * 60, 0.9, S.blue, { n: 6, rows: 4 }); }
}
// Weather control: dark globe between three masts. p = charge 0..1.
function globe(m, p, k, hurt) {
    const z = 70 + p * 10;
    m.rod([60, 60, 54], [60, 60, z], 2.6, S.steelLight, { n: 10 });
    m.ball(60, 60, z, 12, p > 0.7 ? M.light(k % 4 < 2 ? '#f0f8ff' : '#a8d4ff') : M.glass('#3a5a86', { px: 5, py: 5, frame: '#c4d4e0', gloss: 0.9 }), { n: 24, rows: 14 });
    m.push().move(60, 60, z).rotZ(k * 0.2 * (0.25 + p)).rotX(0.4); ring(m, 17, 1.4, S.house, { n: 26 }); m.pop();
    for (let i = 0; i < 3; i++) {
        const a = TAU * (i / 3) + 0.5 + p * 0.3, o = 26 + p * 12, x = 60 + o * Math.cos(a), y = 60 + o * Math.sin(a), T = 84 + p * 8;
        m.beam([60 + 18 * Math.cos(a), 60 + 18 * Math.sin(a), 48], [x, y, 66], 2.6, 2.6, hurt ? S.rust : S.steelLight); m.beam([x, y, 66], [x, y, T], 2, 2, S.steelLight); m.ball(x, y, T, 2.4, p > 0.3 && (k + i) % 3 ? S.blue : S.houseLight, { n: 9, rows: 6 });
        if (p > 0.3 && (k + i) % 3) bolt(m, [x, y, T], [60, 60, z], k * 5 + i, { amp: 5, n: 6, r: 0.55 });
    }
    if (p > 0.85 && k % 3) for (let i = 0; i < 2; i++) bolt(m, [60, 60, z + 10], [60 + (hash(k, i, 1) - 0.5) * 30, 60 + (hash(k, i, 2) - 0.5) * 30, z + 62], k * 11 + i, { amp: 8, n: 9, r: 0.8 });
}
export { flag, lattice };
