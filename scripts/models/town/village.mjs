// Village: houses with gardens, farms, silos, the water tower, huts.
import {
    DARKWOOD, IRON, K, M, OAK, S, TAU, TRIM, beams, bench, bin, boards, brick, bush, butt, canopy, car, circle, clap, dish, dormer, fence, gabled, garden, hash, hedge, hipped, laundry,
    ledge, letterBox, lime, lit, logPile, logs, metal, parasol, path, place, porch, pot, script, shingle, shutters, slopes, smallTree, soil, stack, stone, storeys, structure, television, thatch,
    tiles, tin, tub, wall, well, wood,
} from './kit.mjs';

const red = tiles('terracotta:4'), brown = shingle('wood:3.6'), hay = M.paint('gold:4.6', { grain: 0.5, spread: 4, kind: 'none' });
export const bale = (m, x, y, z = 0, yaw = 0) => m.push().move(x, y, z).rotZ(yaw).box(-4, -2.4, 0, 4, 2.4, 4, hay, { bevel: 0.6 }).detail(() => { for (const q of [-1.8, 1.8]) m.box(q - 0.2, -2.6, 0, q + 0.2, 2.6, 4.2, S.sack); }).pop();
export const roll = (m, x, y, yaw = 0, r = 4) => m.push().move(x, y, r).rotZ(yaw).rotX(TAU / 4).lathe(0, 0, [[r * 0.94, -3.4], [r, -3], [r, 3], [r * 0.94, 3.4]], hay, { n: 12 }).pop();
const ROUND = (r, n = 12) => Array.from({ length: n + 1 }, (_, i) => [r * Math.cos((i / n) * TAU), r * Math.sin((i / n) * TAU)]);

export const village = {
    // Villa with a pool behind the house
    CAHSE03: structure(3, 4, (m) => {
        const w = lime('white:5.6'), main = [16, 76, 104, 124], wing = [16, 34, 52, 76], st = { shutter: shutters('teal:4'), foot: S.concreteDark, box: 0.5, door: wood('teal:3.6'), lintel: null };
        m.group('house');
        storeys(m, main, 0, [14, 13], w, { '+y': ['w w D w w', 'w w b w w'], '-y': ['. . v v v w', '. . . w l w'], '+x': ['w w w', 'w w'], '-x': ['w w w', 'w w w'] }, { ...st, canopy: null });
        storeys(m, wing, 0, [13], w, { '+x': ['v v v'], '-y': ['w w'], '-x': ['w w w'] }, st);
        m.group('roof', 0.35);
        hipped(m, main, 27, 17, { roof: red }); hipped(m, wing, 13, 11, { roof: red });
        stack(m, 30, 96, 34, 53, { mat: lime('white:5') }); stack(m, 86, 96, 34, 53, { mat: lime('white:5'), smoke: false });
        for (const x of [38, 82]) wall(m, '+y', main, x, 30, () => dormer(m, 8, 8, 10, { roof: red, wall: w, y: -4, k: x / 90 }));
        dish(m, 24, 40, 20, 0.6);
        m.group('garden', 0.6);
        path(m, 53, 120, 67, 158); path(m, 53, 20, 112, 75, stone('sand:5', 6, 6), 0.8);
        // Pool with a ladder and a board to jump from
        m.box(62, 28, 0, 104, 58, 1.6, S.concreteLight, { bevel: 0.4 });
        m.poly([[65, 31, 1.7], [101, 31, 1.7], [101, 55, 1.7], [65, 55, 1.7]], [0, 0, 1], M.make((o, s, t) => M.set(o, M.mod(s + Math.sin(t * 0.8) * 1.4, 6) < 0.8 || M.mod(t + Math.sin(s * 0.7) * 1.2, 5) < 0.7 ? 'glass:6.4' : 'teal:6'), { gloss: 0.9, kind: 'none', edge: 0 }));
        m.box(101, 40, 2.8, 109, 44, 3.4, TRIM); m.box(106, 40.6, 0, 108, 43.4, 2.8, S.steelDark);
        m.detail(() => {
            for (const y of [46, 49]) m.pipe([[104.5, y, 1.6], [104.5, y, 5.4], [101.6, y, 5.4], [101.6, y, 2]], 0.35, S.chrome, { n: 4 });
            m.torus(82, 42, 2, 2.6, 0.9, M.make((o, s, t, a) => M.set(o, Math.floor((s / a) * 6) & 1 ? 'red:4.4' : 'white:6'), { kind: 'none' }), { n: 10, k: 5 });
        });
        for (const x of [70, 84]) { m.push().move(x, 64, 1.4).box(-2.4, -5, 0, 2.4, 2, 1.2, wood('white:6')).move(0, 2, 0.6).rotX(0.6).box(-2.4, 0, 0, 2.4, 5, 1, M.paint('teal:5', { kind: 'none' })).pop(); }
        parasol(m, 98, 66, 0.8, 'orange:4.4');
        hedge(m, 4, 4, 116, 8); hedge(m, 4, 8, 8, 140); hedge(m, 112, 8, 116, 100); hedge(m, 4, 152, 48, 156); hedge(m, 72, 152, 116, 156);
        smallTree(m, 24, 140, 28, 9); smallTree(m, 94, 140, 26, 8, 'blossom:6'); smallTree(m, 24, 20, 24, 7);
        bush(m, 40, 132, 3.4, { c: 'red:4.6' }); bush(m, 80, 132, 3.4, { c: 'gold:5' }); bush(m, 48, 145, 3, { c: 'white:6' }); bush(m, 72, 145, 3, { c: 'white:6' });
        tub(m, 50, 129, 0, 2.6, { tree: true }); tub(m, 70, 129, 0, 2.6, { tree: true }); letterBox(m, 50, 154, '+y', 'red:4');
        m.hole(92, 118, 24, 13).hole(26, 44, 14, 9).hole(48, 100, 42, 10);
    }, { men: 5, ruin: 'brick' }),
    // Tall green wooden house, porch to the side, flower garden
    CAHSE07: structure(2, 3, (m) => {
        const w = clap('field:6'), main = [12, 14, 56, 88], st = { shutter: shutters('teal:3'), corner: TRIM, foot: stone('stone:4'), box: 0.6, door: wood('gold:4.4') };
        m.group('house');
        storeys(m, main, 0, [14, 13], w, { '+x': ['w w d w w', 'w w w l w'], '-x': ['w w w w', 'w w w w'], '+y': ['. .', 'w w'], '-y': ['w d', 'w w'] }, st);
        wall(m, '+y', main, 34, 0, () => {
            m.box(-9, 0, 0, 9, 5, 3.4, stone('stone:4')); m.box(-8.4, 0, 3.4, 8.4, 4.4, 12, M.glass('glass:3.4', { px: 5.6, py: 8.6, frame: 'white:6', lit: 0.4 }));
            m.extrude('x', [[0, 15], [6, 12], [6, 13], [0, 16.4]], -10, 10, brown, { end: TRIM });
        });
        m.group('roof', 0.35);
        gabled(m, main, 27, 22, 'y', { roof: brown, wall: w, attic: { w: 7, h: 7, z: 4 } });
        for (const y of [32, 70]) for (const side of ['+x', '-x']) wall(m, side, main, y, 31, () => dormer(m, 9, 9, 10, { roof: brown, wall: w, y: -4, k: y / 80 }));
        stack(m, 20, 60, 36, 58, { w: 5, d: 6 }); television(m, 34, 24, 50);
        m.group('garden', 0.6);
        wall(m, '+x', main, 0, 0, () => porch(m, 22, 68, { roof: brown, door: 51, posts: 5 }));
        fence(m, [[4, 116], [30, 116]]); fence(m, [[40, 116], [76, 116], [76, 74]]); fence(m, [[4, 116], [4, 96]]); path(m, 31, 93, 39, 118);
        garden(m, 42, 98, 72, 113, ['red', 'cabbage', 'blossom']); garden(m, 8, 100, 28, 112, ['gold', 'tomato']);
        smallTree(m, 68, 84, 24, 7, 'blossom:6'); bush(m, 62, 92, 3.2, { c: 'white:6' }); bush(m, 16, 94, 3.2); bush(m, 50, 94, 3);
        laundry(m, [64, 8], [64, 32], 0, 9); butt(m, 60, 18); letterBox(m, 28, 116, '+y', 'teal:4'); logPile(m, 32, 8, 0, 0, { l: 13 }); pot(m, 64, 40, 2); pot(m, 64, 58, 2, 1.6, 'violet:5');
        m.hole(40, 70, 46, 13).hole(56, 34, 16, 10);
    }, { men: 5, ruin: 'wood' }),
    // White farmhouse with a green roof
    CAFRMA: structure(2, 2, (m) => {
        const w = clap('white:5.6'), main = [14, 10, 64, 46], st = { shutter: shutters('conifer:3.6'), corner: TRIM, foot: stone('stone:4.2', 5, 3), box: 0.5, door: wood('red:3.4') };
        m.group('house');
        storeys(m, main, 0, [14, 12], w, { '+y': ['w d w', 'w w w'], '-y': ['w w d', 'w w w'], '+x': ['w w', 'w w'], '-x': ['w w', 'l w'] }, st);
        m.group('roof', 0.35);
        const roof = tin('conifer:3.6', 5);
        gabled(m, main, 26, 17, 'x', { roof, wall: w, attic: { w: 5.4, h: 5.4, z: 4 } });
        stack(m, 48, 20, 30, 52, { mat: stone('stone:4', 4, 2.5) });
        m.group('yard', 0.55);
        wall(m, '+y', main, 0, 0, () => porch(m, 12, 66, { roof, door: 39, posts: 5, out: 11 }));
        m.box(70, 14, 0, 77, 26, 0.6, S.slab); garden(m, 5, 66, 34, 77, ['cabbage', 'red', 'tomato']); fence(m, [[3, 64], [3, 78], [36, 78]]); fence(m, [[46, 78], [77, 78], [77, 62]]); path(m, 37, 60, 45, 79);
        laundry(m, [70, 28], [70, 56], 0, 9); butt(m, 68, 12); logPile(m, 9, 30, 0, TAU / 4, { l: 12, r: 2 }); bench(m, 56, 49, 2, 0, 7); pot(m, 18, 55, 2); pot(m, 62, 55, 2, 1.6, 'gold:5.4');
        bush(m, 68, 70, 3.4, { c: 'blossom:5' }); bush(m, 54, 71, 3); K.lamp(m, 48, 74, 0, 14, IRON, { side: '-x', reach: 3 }); bin(m, 72, 20, 0.6); bale(m, 26, 5, 0, 0.1);
        m.hole(40, 34, 36, 12).hole(62, 40, 12, 8);
    }, { men: 5, ruin: 'wood' }),
    // Little house at the end of the garden, with a heart in the door
    CAFRMB: structure(1, 1, (m) => {
        const w = boards('wood:4', 2.5), hut = [11, 11, 28, 28];
        m.group('hut');
        m.box(7, 7, 0, 32, 33, 1.6, stone('stone:4.4', 5, 5), { bevel: 0.4 });
        m.box(11, 11, 1.6, 28, 28, 20, w);
        for (const [x, y] of [[11, 11], [28, 11], [11, 28], [28, 28]]) m.box(x - 1, y - 1, 1.6, x + 1, y + 1, 20, OAK);
        wall(m, '+y', hut, 14.6, 1.6, () => {
            m.box(-0.8, 0, 0, 10.6, 0.8, 15.6, DARKWOOD); m.box(0, 0.8, 0.4, 9.8, 1.4, 14.8, boards('timber:4', 2));
            m.detail(() => { for (const z of [3, 11.4]) m.box(0.2, 1.4, z, 9.6, 1.8, z + 1.2, OAK); m.beam([0.8, 1.6, 4], [9, 1.6, 11.6], 0.4, 1, OAK); m.box(8.4, 1.4, 7, 9.2, 2.2, 8.4, IRON); });
            m.poly([[4.9, 1.95, 11], [6.9, 1.95, 13], [6.4, 1.95, 14.2], [5.5, 1.95, 14.2], [4.9, 1.95, 13.6], [4.3, 1.95, 14.2], [3.4, 1.95, 14.2], [2.9, 1.95, 13]], [0, 1, 0], S.dark);
        });
        K.window(m, '+x', 28, 16.4, 11, 6, 4.4, { frame: OAK, pane: M.light('window'), sill: false, bars: [2, 1] });
        m.detail(() => { for (const z of [15.4, 16.6, 17.8]) for (const s of ['-x', '-y']) wall(m, s, hut, 15, z, () => m.box(0, 0, 0, 9, 0.3, 0.5, S.dark)); });
        m.group('roof', 0.5);
        m.extrude('x', [[7.4, 24.6], [32, 18.6], [32, 20.4], [7.4, 26.4]], 7.6, 31.4, brown, { sides: [OAK, TRIM, brown, TRIM], end: OAK });
        m.poly([[11, 11, 20], [11, 28, 20], [11, 11, 24]], [-1, 0, 0], w); m.poly([[28, 11, 20], [28, 28, 20], [28, 11, 24]], [1, 0, 0], w); m.box(11, 11, 20, 28, 11.6, 24, w);
        m.rod([14, 13, 20], [14, 13, 31], 0.9, metal('steel:4.6'), { n: 6 }); m.lathe(14, 13, [[1.8, 31], [0, 32.8]], metal('steel:3.6'), { n: 6 });
        m.group('yard', 0.7);
        for (const x of [9, 30.6]) m.lathe(x, 34.6, [[1.4, 0], [1.6, 2.4]], M.paint('terracotta:4', { kind: 'masonry' }), { n: 7, top: soil });
        bush(m, 34.6, 12, 3.4); bush(m, 6, 20, 3, { c: 'violet:5' }); bush(m, 9, 34.6, 1.8, { c: 'red:4.6', z: 2 }); bush(m, 30.6, 34.6, 1.8, { c: 'gold:5.4', z: 2 });
        logPile(m, 20, 5.4, 0, 0, { l: 10, r: 1.5, rows: [3, 2] }); K.tools(m, '+x', 28.2, 11.4, 2);
        m.hole(26, 24, 20, 8);
    }, { men: 1 }),
    // Red barn with a loft
    CAFARM01: structure(2, 2, (m) => {
        const w = boards('red:3', 2.6), rect = [12, 10, 62, 54], roof = tin('steel:4', 5);
        m.group('barn');
        ledge(m, 12, 10, 62, 54, 0, 2.4, 0.6, stone('stone:4', 5, 3));
        storeys(m, rect, 0, [20], w, { '+y': ['w w . w'], '-y': ['w w w w'], '-x': ['. g .'], '+x': ['.'] }, { sill: 8, h: 6, bars: [2, 2], corner: TRIM, garage: boards('white:5', 3), doorFrame: TRIM });
        for (const s of ['+x', '-x']) m.extrude('x', [[10, 20], [54, 20], [49, 33], [32, 43], [15, 33]], s === '+x' ? 60 : 12, s === '+x' ? 62 : 14, w);
        // Gates with white crosses
        wall(m, '+x', rect, 32, 0, () => {
            m.box(-13.4, 0, 0, 13.4, 0.7, 17.4, TRIM);
            for (const s of [-1, 1]) {
                m.box(s * 0.5, 0.7, 0.6, s * 12.4, 1.3, 16.4, w);
                for (const [a, b] of [[[s * 1, 1.5, 1], [s * 12, 1.5, 8.2]], [[s * 12, 1.5, 1], [s * 1, 1.5, 8.2]], [[s * 1, 1.5, 9], [s * 12, 1.5, 16]], [[s * 12, 1.5, 9], [s * 1, 1.5, 16]]]) m.beam(a, b, 0.5, 1, TRIM);
                m.box(s * 0.5, 1.2, 8, s * 12.4, 1.8, 9.2, TRIM);
            }
            m.box(-5, 0, 24, 5, 0.8, 34, TRIM); m.box(-4, 0.8, 25, 4, 1, 33, S.dark); m.beam([0, 0, 38], [0, 7, 38], 1.4, 1.6, OAK);
            m.detail(() => { m.rod([0, 6, 37.4], [0, 6, 28], 0.25, S.sack, { n: 3 }); m.cyl(0, 6, 25.4, 28, 1.2, 1.2, IRON, { n: 6 }); m.box(-3.6, 0.6, 25, 3.6, 2.4, 28, hay, { bevel: 0.5 }); });
        });
        m.group('roof', 0.4);
        m.extrude('x', [[7, 17.4], [15, 33], [32, 43], [49, 33], [57, 17.4], [57, 19.4], [50, 34.8], [32, 45], [14, 34.8], [7, 19.4]], 9, 65, roof, { sides: [OAK, OAK, OAK, OAK, TRIM, roof, roof, roof, roof, TRIM], end: TRIM });
        m.box(9, 31, 44.4, 65, 33, 45.6, roof);
        m.box(32, 27.6, 40, 41, 36.4, 49, w, { front: S.louvre, side: S.louvre, back: S.louvre }); m.push().move(36.5, 32, 0); slopes(m, [-6, -6, 6, 6], 49, 54, 5.4, roof); m.pop();
        m.rod([36.5, 32, 53], [36.5, 32, 61], 0.4, IRON, { n: 4 });
        m.part('vane', { pivot: [36.5, 32, 59] }); m.box(32.5, 31.8, 58.4, 40.5, 32.2, 59, IRON); m.box(31, 31.7, 57.4, 33.4, 32.3, 60, S.yellow);
        m.part('roof'); m.anim('vane', { kind: 'swing', part: 'vane', axis: [0, 0, 1], angle: 0.9, seconds: 7 });
        m.group('yard', 0.6);
        // Lean-to with a cart under it
        m.extrude('x', [[54, 16.4], [71, 10.4], [71, 11.6], [54, 17.8]], 16, 52, roof, { end: OAK }); for (const x of [18, 34, 50]) m.box(x - 0.8, 68, 0, x + 0.8, 69.6, 11, OAK);
        bale(m, 24, 60, 0, 0); bale(m, 24, 65, 0, 0.1); bale(m, 24, 62.4, 4, 0.05); K.crate(m, 38, 58, 0, 7, 7, 6); m.box(17, 54, 0, 33, 68, 0.4, hay);
        roll(m, 71, 60, 0.4); roll(m, 72, 70, 0.1); roll(m, 63, 72, 1.2); fence(m, [[66, 6], [77, 6], [77, 50]], { mat: OAK, h: 6 }); K.drums(m, 68, 14, 0, [[0, 0, metal('teal:4')], [4, 1]]); butt(m, 65, 53);
        m.hole(42, 44, 36, 12).hole(16, 20, 22, 9);
    }, { men: 4, ruin: 'wood' }),
    // Steel silo with a cage ladder and a chute
    CAFARM02: structure(1, 1, (m) => {
        const w = tin('steel:5', 2.5);
        m.group('foot');
        m.cyl(20, 20, 0, 3, 15.4, 14.6, S.concrete, { n: 16 });
        m.group('silo', 0.15);
        m.lathe(20, 20, [[13, 3], [13, 58]], w, { n: 18, open: true });
        m.detail(() => { for (let z = 3; z <= 58; z += 11) m.lathe(20, 20, [[13, z - 0.5], [13.7, z], [13.7, z + 0.8], [13, z + 1.3]], S.steelDark, { n: 18, open: true, bottom: null }); });
        m.lathe(20, 20, [[13.8, 57.6], [12.6, 61], [8.6, 65], [2.6, 67.4]], tin('steel:4.4', 4), { n: 18, open: true, smooth: true });
        K.vent(m, 20, 20, 66.6, 1.8, 4);
        K.ladder(m, '+x', 33, 18.5, 3, 58);
        m.box(16.6, 31, 3, 23.4, 35, 60, metal('steel:3.6')); m.detail(() => { for (let z = 8; z < 58; z += 6) m.box(17.6, 35, z, 22.4, 35.5, z + 3.6, S.steelLight); });
        m.extrude('x', [[31, 60], [35, 60], [31, 64]], 16.6, 23.4, metal('steel:3.6'));
        m.group('yard', 0.6);
        m.extrude('x', [[34, 6], [39, 3], [39, 2], [34, 2]], 17, 23, S.steelDark); m.lathe(20, 37.4, [[2.6, 0], [1, 2], [0, 2.4]], hay, { n: 8 }); K.fusebox(m, '-x', 7.4, 18, 6); K.drums(m, 5, 36, 0, [[0, 0, metal('red:3.6')]]);
        m.hole(29, 28, 38, 9);
    }, { ruin: 'steel' }),
    // Lighthouse on rocks with the keeper's cottage
    CAFARM06: structure(2, 2, (m) => {
        const cx = 48, cy = 34, r = (z) => 14.4 - (z / 114) * 6.6, white = lime('white:6'), band = M.paint('red:3.8', { kind: 'masonry' });
        m.group('rocks');
        for (let i = 0; i < 13; i++) {
            const a = (i / 13) * TAU, d = 24 + hash(i, 1, 1) * 5;
            m.push().move(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0).rotZ(a * 3).loft([[1, 0], [0.92, 0.5], [0.5, 1]].map(([k, z]) => circle(0, 0, (4 + hash(i, 2, 1) * 3) * k, 6, 0.3).map(([x, y]) => [x, y, z * (3 + hash(i, 4, 1) * 4)])), M.paint('stone:4', { grain: 0.4, spread: 2 }), { crease: 12 }).pop();
        }
        m.cyl(cx, cy, 0, 6, 22, 19.6, stone('stone:4.4', 6, 3), { n: 18, top: S.slab });
        m.group('tower', 0.15);
        m.lathe(cx, cy, [6, 24, 42, 60, 78, 96, 114].map((z) => [r(z), z]), white, { n: 18, open: true, bands: [white, band, white, band, white, band] });
        for (const [z, a] of [[30, 0.25], [54, 1.3], [78, 0.25], [50, 3.6], [84, 4.4]]) m.push().move(cx, cy, z).rotZ(a).detail(() => {
            m.box(r(z) - 1.4, -2.2, 0, r(z) + 0.5, 2.2, 8, S.concreteLight); m.box(r(z), -1.4, 0.8, r(z) + 0.7, 1.4, 7.2, M.light('window'));
        }).pop();
        wall(m, '+y', [0, 0, 80, cy + r(8) - 0.6], cx - 3, 6, () => { K.door(m, '+y', 0, 0, 0, 6, 11, wood('teal:3.6'), { frame: S.concreteLight }); });
        m.lathe(cx, cy, [[r(114), 111], [11.6, 114], [12.4, 115], [12.4, 117]], S.steelDark, { n: 18 });
        K.rail(m, ROUND(11.8).map(([x, y]) => [cx + x, cy + y]), 117, 4.4, TRIM, { gap: 6 });
        m.group('lantern', 0.7);
        m.lathe(cx, cy, [[6.8, 117], [6.8, 119]], S.steelDark, { n: 12 }); m.lathe(cx, cy, [[6.4, 119], [6.4, 128]], M.mesh('gun:3', { pitch: 3.4, py: 4.5 }), { n: 12, open: true, bottom: null });
        m.ball(cx, cy, 123.4, 3.4, M.light('hot'), { n: 8, rows: 5 }); m.lathe(cx, cy, [[8.8, 128], [8.2, 129.4], [5, 133], [1.6, 136], [0, 136.4]], metal('red:3.8'), { n: 12, smooth: true });
        m.rod([cx, cy, 136], [cx, cy, 144], 0.45, IRON, { n: 4 }); m.ball(cx, cy, 137.4, 1.4, metal('red:3.8'), { n: 6, rows: 4 });
        m.part('beam', { pivot: [cx, cy, 123.4], casts: false }); m.box(cx - 0.6, cy - 5.4, 120.6, cx + 0.6, cy + 5.4, 126.4, S.steelDark); m.box(cx + 0.6, cy - 3, 121.4, cx + 1.6, cy + 3, 125.6, M.light('hot'));
        m.anim('beam', { kind: 'spin', part: 'beam', axis: [0, 0, 1], turnsPerSecond: 0.16 });
        m.group('cottage', 0.4);
        const c = [8, 46, 34, 68], w = lime('white:5.6');
        storeys(m, c, 0, [13], w, { '+y': ['w d'], '-x': ['w w'], '+x': ['w'], '-y': ['w .'] }, { shutter: shutters('teal:4'), foot: stone('stone:4'), door: wood('teal:3.6'), box: 0.7 });
        gabled(m, c, 13, 11, 'x', { roof: red, wall: w }); stack(m, 12, 54, 16, 31, { w: 4, pots: 1 });
        m.group('yard', 0.7);
        bush(m, 38, 72, 3, { c: 'violet:5' }); bush(m, 6, 74, 3); m.push().move(62, 66, 0).rotZ(-0.5);
        m.extrude('y', [[-11, 5], [11, 5], [8, 0.6], [-9, 0.6]], -3.6, 3.6, wood('teal:4'), { bevel: 1.2, sides: [boards('timber:4', 2)] }); m.box(-6, -3, 5, -4.4, 3, 5.7, OAK); m.box(3, -3, 5, 4.6, 3, 5.7, OAK); m.pop();
        fence(m, [[74, 62], [74, 76], [54, 76]], { mat: OAK, gap: 7 });
        m.hole(59, 42, 66, 10).hole(20, 60, 15, 9);
    }, { men: 4, ruin: 'stone' }),
    // Old wooden barn under a tin roof
    CABARN02: structure(2, 2, (m) => {
        const w = boards('wood:4', 3), rect = [10, 12, 66, 60], roof = tin('brick:3.6', 5);
        m.group('barn');
        storeys(m, rect, 0, [17], w, { '+y': ['w w w w'], '-y': ['w . w w'], '-x': ['w w'], '+x': ['.'] }, { sill: 7, h: 5.4, frame: OAK, corner: OAK, foot: stone('stone:4', 5, 3), lit: 0.3 });
        wall(m, '+x', rect, 36, 0, () => {
            m.box(-15, 0, 0, 15, 0.7, 15.4, OAK); m.box(-13.6, 0.7, 0.4, 0, 1, 14.4, S.dark);
            m.box(0.4, 1.2, 0.4, 14, 1.9, 14.6, boards('timber:3.4', 3)); m.box(-28, 1.2, 0.4, -14.4, 1.9, 14.6, boards('timber:3.4', 3));
            for (const x of [0.4, -28]) { m.beam([x + 0.8, 2.1, 1.4], [x + 12.8, 2.1, 13.6], 0.5, 1.2, OAK); m.box(x, 1.9, 0.8, x + 13.6, 2.4, 2, OAK); m.box(x, 1.9, 13, x + 13.6, 2.4, 14.2, OAK); }
            m.box(-29, 0.6, 15, 15, 1.8, 16, IRON); m.box(-4, 0, 22, 4, 0.8, 29, OAK); m.box(-3, 0.8, 23, 3, 1, 28, S.dark);
        });
        m.group('roof', 0.4);
        gabled(m, rect, 17, 19, 'x', { roof, wall: w, trim: OAK, over: 4 });
        m.box(30, 33, 33, 42, 39, 39, OAK, { front: S.louvreDark, back: S.louvreDark }); m.gable(30, 32, 42, 40, 39, 4, 'x', roof, OAK, 1);
        m.group('yard', 0.6);
        bale(m, 18, 66, 0, 0); bale(m, 27, 66.4, 0, 0.1); bale(m, 22, 66, 4, -0.05); roll(m, 73, 66, 0.5); roll(m, 64, 72, 1.3);
        fence(m, [[36, 76], [77, 76], [77, 62]], { mat: OAK, h: 6 }); K.crate(m, 42, 64, 0, 7, 7, 6); K.drums(m, 52, 66, 0, [[0, 0, metal('red:3.6')], [4, 0.6]]); logPile(m, 6, 36, 0, TAU / 4, { l: 16, r: 2 });
        m.detail(() => {
            const q = 76, wh = (y) => m.push().move(q, y, 4).rotY(TAU / 4).torus(0, 0, 0, 3.4, 0.5, OAK, { n: 10, k: 4 }).box(-3.4, -0.3, -0.3, 3.4, 0.3, 0.3, OAK).box(-0.3, -3.4, -0.3, 0.3, 3.4, 0.3, OAK).pop(); wh(18); wh(27);
        });
        m.hole(40, 46, 30, 13).hole(14, 18, 14, 9);
    }, { men: 5, ruin: 'wood' }),
    // Two silos with an elevator between them
    CATS01: structure(2, 2, (m) => {
        const w = tin('white:4.6', 2.5);
        m.group('foot');
        m.box(4, 4, 0, 76, 76, 2, S.slab, { bevel: 0.6 });
        m.group('silos', 0.15);
        for (const [x, y] of [[24, 24], [56, 56]]) {
            m.lathe(x, y, [[15.6, 2], [15.6, 5], [14.6, 5]], S.concrete, { n: 18, open: true }); m.lathe(x, y, [[14.6, 5], [14.6, 34]], w, { n: 18, open: true });
            m.lathe(x, y, [[15.8, 33.6], [3, 43], [3, 45], [0, 45.6]], tin('steel:4.6', 5), { n: 18, open: true });
            m.detail(() => { for (const z of [12, 19.5, 27]) m.lathe(x, y, [[14.6, z - 0.5], [15.2, z], [15.2, z + 0.7], [14.6, z + 1.2]], S.steelDark, { n: 18, open: true, bottom: null }); });
        }
        K.ladder(m, '+x', 38.6, 22.5, 2, 34); K.ladder(m, '+y', 54.5, 70.6, 2, 34);
        wall(m, '+x', [0, 0, 70.4, 80], 53, 5, () => { m.box(0, -0.6, 0, 6, 0.8, 9, S.steelDark); m.box(0.6, 0.8, 0.6, 5.4, 1.2, 8.4, S.steelLight); });
        m.group('elevator', 0.5);
        for (const [a, b] of [[36.6, 40], [40, 43.4]]) m.box(a, a, 2, b, b, 58, S.steel); m.box(33, 33, 56, 47, 47, 63, metal('red:3.4'), { bevel: 0.8 }); m.gable(33, 33, 47, 47, 63, 4, 'x', S.steelDark, metal('red:3.4'), 1);
        for (const [x, y] of [[24, 24], [56, 56]]) K.run(m, [[40, 40, 57], [x, y, 45]], 1.6, S.steelLight, { gap: 30 });
        K.ladder(m, '-y', 38.6, 36, 2, 56, { cage: true });
        m.group('yard', 0.65);
        K.fusebox(m, '+y', 38, 47, 6); m.box(30, 62, 2, 40, 74, 6, S.steelDark, { top: hay }); K.drums(m, 68, 26, 2, [[0, 0, metal('gold:4')], [4, 1]]); K.crate(m, 60, 14, 2, 8, 8, 7); K.crate(m, 69, 13, 2, 6, 6, 5);
        bale(m, 14, 56, 2, 0.7); bale(m, 12, 66, 2, 0.2); fence(m, [[4, 46], [4, 76], [26, 76]], { mat: OAK }); K.lamp(m, 74, 40, 2, 17, IRON, { side: '-x' });
        m.hole(34, 34, 22, 9).hole(66, 64, 26, 9);
    }),
    // Water tower on a lattice, as the towns of the prairie have it
    CAWT01: structure(1, 1, (m) => {
        const steel = metal('cloth:5.6'), blue = metal('teal:5'), leg = (t) => 12.6 - t * 3.6;
        m.group('legs');
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            m.box(20 + a * 12.6 - 2.6, 20 + b * 12.6 - 2.6, 0, 20 + a * 12.6 + 2.6, 20 + b * 12.6 + 2.6, 2.4, S.concrete, { bevel: 0.6 }); m.beam([20 + a * 12.6, 20 + b * 12.6, 2], [20 + a * 9, 20 + b * 9, 44], 1.9, 1.9, steel);
        }
        const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        for (let i = 0; i < 4; i++) {
            const p = ring[i], q = ring[(i + 1) % 4], at = (c, z) => { const s = leg((z - 2) / 42); return [20 + c[0] * s, 20 + c[1] * s, z]; };
            for (const [a, b] of [[4, 17], [17, 30], [30, 43]]) { m.beam(at(p, b), at(q, b), 1.1, 1.1, steel); m.beam(at(p, a), at(q, b), 0.9, 0.9, steel); m.beam(at(q, a), at(p, b), 0.9, 0.9, steel); }
        }
        m.lathe(20, 20, [[3, 0], [3, 2], [2, 3], [2, 44]], S.steelLight, { n: 8 });
        m.group('tank', 0.4);
        m.lathe(20, 20, [[3, 40], [8, 41.6], [13, 45], [15, 49], [15, 53], [15, 58], [15, 62]], steel, { n: 18, open: true, smooth: true, bands: [S.steelDark, steel, steel, steel, blue, steel] });
        m.lathe(20, 20, [[16.2, 61.6], [8, 69], [1.6, 73], [0, 73.4]], tin('red:3.6', 5), { n: 18, open: true });
        m.lathe(20, 20, [[15, 48], [18.6, 48], [18.6, 49], [15, 49]], S.steelDark, { n: 18, open: true, bottom: null });
        K.rail(m, ROUND(18).map(([x, y]) => [20 + x, 20 + y]), 49, 4, S.yellow, { gap: 10 });
        m.ball(20, 20, 74.4, 1.1, S.red, { n: 6, rows: 4 }); K.ladder(m, '+x', 32.6, 18.5, 2, 49, { cage: true });
        m.detail(() => { for (const z of [53, 61.4]) m.lathe(20, 20, [[15, z - 0.4], [15.5, z], [15, z + 0.4]], S.steelDark, { n: 18, open: true, bottom: null }); });
        wall(m, '+x', [0, 0, 35, 40], 20, 53.4, () => m.poly([[-5.4, 0.35, 0], [5.4, 0.35, 0], [5.4, 0.35, 4.4], [-5.4, 0.35, 4.4]], [0, 1, 0], script('white:6', 'teal:5')));
        m.group('yard', 0.7);
        K.fusebox(m, '+y', 17, 36, 3, 6, 6); K.run(m, [[22, 20, 4], [30, 26, 4], [30, 38, 4], [30, 38, 0.6]], 1, S.pipeDark); bush(m, 7, 36, 2.6); K.valve(m, 30, 32, 4, 1.1, [1, 0, 0]);
        m.hole(31, 30, 57, 8);
    }),
    CAEUR1: structure(2, 2, (m) => cottage(m, { plaster: 'cream:5.8', roof: tiles('terracotta:3.8'), shut: 'conifer:3.6', turn: false }), { men: 3, ruin: 'wood' }),
    CAEUR2: structure(2, 2, (m) => cottage(m, { plaster: 'white:5.8', roof: thatch, shut: 'red:3.4', turn: true }), { men: 3, ruin: 'wood' }),
    // Half-timbered inn with a yard
    CAEUR04: structure(4, 3, (m) => {
        const base = stone('stone:4.6', 6, 4), w = lime('cream:5.8'), front = [10, 12, 104, 48], wing = [10, 48, 46, 108], roof = tiles('terracotta:3.6'), st = { shutter: null, box: 0.8, frame: TRIM, door: wood('conifer:3.6'), foot: S.concreteDark, lit: 0.36 };
        m.group('house');
        storeys(m, front, 0, [14, 13], [base, w], { '+y': ['. . . w D w w', '. . . w w w w'], '-y': ['w w d w w w', 'w w w w w w'], '+x': ['w w', 'w w'], '-x': ['w w', 'w w'] }, st);
        storeys(m, wing, 0, [14, 13], [base, w], { '+x': ['w g w', 'w w w w'], '+y': ['w w', 'w w'], '-x': ['w w w w', 'w w w w'] }, { ...st, garage: boards('wood:4', 3), doorFrame: OAK });
        for (const [r, side, a, b, n] of [[front, '+y', 46, 104, 4], [front, '-y', 10, 104, 6], [front, '+x', 12, 48, 2], [front, '-x', 12, 48, 2], [wing, '+x', 48, 108, 4], [wing, '+y', 10, 46, 2], [wing, '-x', 48, 108, 4]]) wall(m, side, r, 0, 14, () => beams(m, a, b, 0, 13, n));
        m.group('roof', 0.35);
        gabled(m, front, 27, 20, 'x', { roof, wall: w, trim: OAK, attic: { w: 6, h: 6, z: 4 } }); gabled(m, wing, 27, 19, 'y', { roof, wall: w, trim: OAK, attic: { w: 6, h: 6, z: 4 } });
        for (const x of [62, 84]) wall(m, '+y', front, x, 31, () => dormer(m, 8, 8, 9, { roof, wall: w, trim: OAK, y: -4, k: x / 90 }));
        for (const y of [66, 90]) wall(m, '+x', wing, y, 31, () => dormer(m, 8, 8, 9, { roof, wall: w, trim: OAK, y: -4, k: y / 100 }));
        stack(m, 90, 26, 38, 60, { w: 6 }); stack(m, 24, 88, 38, 58, { w: 5, smoke: false });
        m.group('yard', 0.6);
        path(m, 46, 48, 118, 112, stone('stone:4.8', 4, 4), 0.6);
        // Sign on an iron arm, a well, tables in front of the door
        wall(m, '+y', front, 58, 11, () => { m.beam([0, 0, 4], [0, 9, 4], 0.7, 0.7, IRON); m.box(-0.5, 3.4, -2, 0.5, 9, 3.2, script('gold:5.4', 'conifer:3')); });
        well(m, 104, 96); parasol(m, 66, 66, 0.6, 'red:4.2'); parasol(m, 86, 62, 0.6, 'red:4.2'); parasol(m, 76, 80, 0.6, 'red:4.2'); tub(m, 72, 53, 0.6, 2.8, { c: 'red:4.6' }); tub(m, 90, 53, 0.6, 2.8, { c: 'red:4.6' });
        K.drums(m, 52, 100, 0.6, [[0, 0, boards('wood:4', 1.4)], [4.2, 0, boards('wood:4', 1.4)], [2, 3.8, boards('wood:4', 1.4)]]); logPile(m, 56, 88, 0.6, 0, { l: 12, r: 2 }); bench(m, 98, 53, 0.6, 0);
        fence(m, [[118, 50], [150, 50], [150, 112], [118, 112]], { mat: OAK }); garden(m, 122, 54, 146, 80, ['cabbage', 'red', 'tomato', 'cabbage']); smallTree(m, 134, 96, 30, 10, 'blossom:6'); smallTree(m, 126, 24, 30, 10);
        bush(m, 144, 90, 3.4); bush(m, 112, 20, 3.6); bush(m, 112, 42, 3, { c: 'white:6' });
        car(m, 140, 32, 0.2, 'conifer:4', 'van'); K.lamp(m, 114, 60, 0.6, 16, IRON, { side: '-x', reach: 3 });
        m.hole(80, 40, 40, 14).hole(44, 80, 26, 12).hole(14, 14, 24, 10);
    }, { men: 10, ruin: 'wood' }),
    CAMSC07: structure(2, 2, (m) => {
        m.group('hut');
        hut(m, 36, 36, 24, 15, 24);
        m.group('yard', 0.6);
        // Totem and a fire in front of the hut of the chief
        for (const [z, c, r] of [[0, 'red:3.6', 2.6], [6, 'gold:4.4', 2.8], [12, 'teal:4', 2.6], [18, 'red:3.6', 2.8]]) {
            m.lathe(70, 60, [[r * 0.86, z], [r, z + 1], [r, z + 5], [r * 0.86, z + 6]], wood(c), { n: 8 });
            m.detail(() => {
                for (const s of [-1, 1]) m.box(70 + s - 0.5, 60 + r - 0.3, z + 3, 70 + s + 0.5, 60 + r + 0.3, z + 4.2, wood('white:6')); m.box(68.8, 60 + r - 0.3, z + 1.4, 71.2, 60 + r + 0.3, z + 2.2, wood('white:6'));
            });
        }
        m.box(62, 59, 19, 78, 61, 23, wood('gold:4.4'), { bevel: 0.8 }); m.lathe(70, 60, [[2.4, 24], [0, 28]], wood('red:3.6'), { n: 8 });
        campfire(m, 54, 70); for (const [x, y, a] of [[44, 72, 0.4], [62, 73, 2.6]]) m.push().move(x, y, 1.2).rotZ(a).rotY(TAU / 4).lathe(0, 0, [[1.4, -4.4], [1.4, 4.4]], boards('wood:3.6', 1.4), { n: 7 }).pop();
        for (const [x, y, r] of [[8, 66, 2.6], [13, 71, 2], [7, 73, 1.8]]) m.lathe(x, y, [[r * 0.6, 0], [r, r * 0.8], [r * 0.9, r * 1.6], [r * 0.5, r * 2], [r * 0.7, r * 2.4]], M.paint('terracotta:3.6', { kind: 'masonry' }), { n: 8, top: S.dark, smooth: true });
        m.detail(() => { for (const x of [66, 69, 72]) m.rod([x, 24, 0], [x + 1, 20, 17], 0.35, OAK, { n: 4 }); m.box(64, 21, 9, 76, 21.8, 10, OAK); });
        m.hole(52, 48, 22, 11);
    }, { men: 4 }),
    CAMSC08: structure(1, 1, (m) => {
        m.group('hut'); hut(m, 19, 19, 13.6, 12, 16); m.lathe(35, 34, [[1, 0], [1.8, 1.4], [1.6, 3], [1, 3.8]], M.paint('terracotta:3.6', { kind: 'masonry' }), { n: 8, top: S.dark });
        logPile(m, 34, 8, 0, TAU / 4, { l: 9, r: 1.4, rows: [2, 1] }); m.hole(29, 27, 16, 7);
    }, { men: 2 }),
    CAMSC09: structure(1, 1, (m) => {
        const w = logs('sand:3.6'), rect = [7, 9, 33, 30];
        m.group('hut');
        for (const x of [9, 31]) for (const y of [11, 28]) m.box(x - 1, y - 1, 0, x + 1, y + 1, 4, DARKWOOD);
        storeys(m, rect, 4, [11], w, { '+y': ['w d'], '+x': ['w'], '-x': ['w'], '-y': ['w w'] }, { frame: OAK, door: boards('wood:3.4', 1.8), doorFrame: DARKWOOD, corner: DARKWOOD, lamp: null, sill: 3.6, h: 5 });
        gabled(m, rect, 15, 13, 'x', { roof: thatch, wall: w, trim: thatch, over: 4, end: 3, thick: 2.6, gutters: false });
        m.box(18, 30, 3, 33, 36, 4, OAK); K.stairs(m, 23, 36, 0, 3.6, 6, '+y', OAK); K.rail(m, [[18, 30.6], [18, 35.4], [22, 35.4]], 4, 4, DARKWOOD, { gap: 3 });
        bush(m, 36, 10, 2.8); m.hole(28, 26, 22, 7);
    }, { men: 2 }),
};

// Half-timbered cottage, one storey and a steep roof.
function cottage(m, { plaster, roof, shut, turn }) {
    const w = lime(plaster), rect = turn ? [16, 10, 56, 62] : [10, 16, 62, 56], axis = turn ? 'y' : 'x', front = turn ? '+x' : '+y', back = turn ? '-x' : '-y', ends = turn ? ['-y', '+y'] : ['-x', '+x'], [a0, a1] = turn ? [10, 62] : [10, 62], over = roof === thatch ? 4 : 3, thick = roof === thatch ? 3 : 1.8;
    m.group('house');
    storeys(m, rect, 0, [14], w, { [front]: ['w d w w'], [back]: ['w w d w'], [ends[0]]: ['w w'], [ends[1]]: ['w w'] }, { shutter: shutters(shut), foot: stone('stone:4.4', 5, 3), footHigh: 3, box: 0.8, door: wood(shut), lit: 0.4, sill: 4.6, h: 6.8 });
    for (const s of [front, back]) wall(m, s, rect, 0, 3, () => beams(m, a0, a1, 0, 11, 4));
    const mid = turn ? 36 : 36;
    for (const s of ends) wall(m, s, rect, 0, 14, () => {
        m.box(turn ? 16 : 16, 0, -0.8, turn ? 56 : 56, 0.7, 0.6, DARKWOOD); m.box(mid - 0.7, 0, 0.6, mid + 0.7, 0.6, 20, DARKWOOD);
        m.detail(() => { for (const q of [-1, 1]) m.beam([mid + q * 14, 0.3, 0.6], [mid + q * 1, 0.3, 11], 0.9, 1.2, DARKWOOD); });
    });
    m.group('roof', 0.35);
    gabled(m, rect, 14, 23, axis, { roof, wall: w, trim: roof === thatch ? thatch : OAK, over, thick, gutters: roof !== thatch });
    for (const s of ends) for (const q of [-6.6, 2.4]) wall(m, s, rect, mid + q, 18, () => K.window(m, '+y', 0, 0, 0, 4.2, 5, { frame: TRIM, pane: lit('window'), bars: [2, 2] }));
    wall(m, front, rect, mid + 4, 18, () => dormer(m, 9, 8.4, 10, { roof, wall: w, trim: OAK, y: -4, k: 0.2 }));
    stack(m, ...(turn ? [31, 20] : [48, 28]), 28, 50, { w: 5, d: 5, mat: stone('stone:4', 3, 2) });
    m.group('garden', 0.6);
    const door = 10 + 1.5 + (49 * 1.5) / 4, P = turn ? (a, q) => [56 + q, a] : (a, q) => [a, 56 + q];
    path(m, ...P(door - 3.6, 0), ...P(door + 3.6, 23), stone('stone:4.8', 4, 4));
    wall(m, front, rect, door, 0, () => canopy(m, -5, 5, 13.4, 6, roof));
    fence(m, [P(2, 21), P(door - 5, 21)]); fence(m, [P(door + 5, 21), P(76, 21), P(76, -46)]);
    garden(m, ...P(38, 6), ...P(60, 17), ['red', 'cabbage', 'gold']); tub(m, ...P(door - 7, 4), 0, 2.4, { c: 'red:4.6' }); tub(m, ...P(door + 7, 4), 0, 2.4, { c: 'red:4.6' });
    bush(m, ...P(8, 14), 3.4, { c: 'blossom:5' }); smallTree(m, ...P(70, 8), 22, 7, turn ? undefined : 'blossom:6'); logPile(m, ...P(68, -22), 0, turn ? 0 : TAU / 4, { l: 12, r: 2 }); bush(m, ...P(70, -40), 3);
    bench(m, ...P(50, 3), 0, turn ? -TAU / 4 : 0, 8); butt(m, ...P(5, -4)); letterBox(m, ...P(door + 7, 21), front);
    m.hole(...P(46, -10), 26, 12).hole(...P(14, -2), 10, 8);
}
// Round hut of clay under a cone of straw.
function hut(m, x, y, r, high, cone) {
    const clay = lime('sand:4.4');
    m.lathe(x, y, [[r + 0.8, 0], [r, 1.6], [r * 0.96, high]], clay, { n: 16, open: true });
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; m.rod([x + Math.cos(a) * (r + 0.3), y + Math.sin(a) * (r + 0.3), 0], [x + Math.cos(a) * r, y + Math.sin(a) * r, high + 2], 0.8, DARKWOOD, { n: 5 }); }
    for (const [a, w, z, h, dark] of [[TAU / 8, 7, 0, 10, true], [-0.35, 5, 4.4, 5, false], [TAU / 4 + 0.35, 5, 4.4, 5, false], [Math.PI + 0.3, 5, 4.4, 5, false]]) m.push().move(x, y, 0).rotZ(a).box(r - 1.4, -w / 2 - 1, z, r + 1.3, w / 2 + 1, z + h + 1, DARKWOOD).box(r, -w / 2, z + 0.4, r + 1.6, w / 2, z + h, dark ? S.dark : lit('window')).pop();
    for (const a of [-0.35, TAU / 4 + 0.35, Math.PI + 0.3, TAU / 8]) place(m, 'window', x + Math.cos(a) * (r + 2), y + Math.sin(a) * (r + 2), 7);
    m.lathe(x, y, [[r + 5.4, high - 2], [r + 5, high], [r * 0.62, high + cone * 0.52], [r * 0.18, high + cone * 0.94], [0, high + cone]], thatch, { n: 16, bottom: OAK, open: true });
    m.detail(() => m.lathe(x, y, [[r * 0.72, high + cone * 0.42], [r * 0.74, high + cone * 0.47], [r * 0.6, high + cone * 0.56]], thatch, { n: 16, open: true, bottom: null }));
    m.lathe(x, y, [[r * 0.24, high + cone * 0.84], [r * 0.26, high + cone * 0.95], [r * 0.1, high + cone * 1.08]], S.sack, { n: 8 });
}
export function campfire(m, x, y, z = 0, flames = true) {
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; m.push().move(x + Math.cos(a) * 4, y + Math.sin(a) * 4, z).rotZ(a).box(-1, -1.3, 0, 1, 1.3, 1.6, M.paint('stone:4.4'), { bevel: 0.5 }).pop(); }
    for (const a of [0.3, 1.4, 2.4]) m.push().move(x, y, z + 1).rotZ(a).rotY(TAU / 4 - 0.16).lathe(0, 0, [[0.9, -3.6], [0.9, 3.6]], DARKWOOD, { n: 6 }).pop();
    if (flames) m.lathe(x, y, [[1.9, z + 1.4], [1.4, z + 3.6], [0, z + 7]], M.make((o, s, t, w, h) => { o.index = t < h * 0.35 ? M.GLOW.hot : t < h * 0.7 ? M.GLOW.flame : M.GLOW.fire; }, { edge: 0, casts: false }), { n: 6, open: true });
    return m;
}
