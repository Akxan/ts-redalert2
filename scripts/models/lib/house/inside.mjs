// Furniture and stairs for the rooms behind windows and doors. Every piece stands with its back at y = 0 of its frame, centred on x, and reaches to +y.
import { dice, sideOf, LIT, M, MAT, SIZE, TAU, WARM, bar, canvas, ceramic, cloth, inner, isTorn, lamp, louvre, on, planks, plate, post, stand, wood } from './base.mjs';

const box = (m, x0, y0, z0, x1, y1, z1, mat, opt) => m.box(x0, y0, z0, x1, y1, z1, mat, opt);
const legs = (m, x, y0, y1, z, r = 0.24, mat = MAT.oak) => { for (const s of [-x, x]) for (const y of [y0, y1]) box(m, s - r, y - r, 0, s + r, y + r, z, mat); };
// Row of books in one block: every back has its own width, height and colour, above the shorter ones it is dark.
const BOOKS = M.make((o, s, t, w, h, X, Y, Z, seed) => {
    const i = Math.floor(s / 0.7 + 0.3 * M.H(Math.floor(s / 2.1), 3, seed)), q = M.H(i, 1, seed);
    if (t > h * (0.7 + 0.3 * M.H(i, 2, seed))) M.set(o, 'ink:3'); else M.set(o, ['red:3.6', 'teal:3.6', 'sand:4.6', 'olive:3.6', 'brick:3.8', 'white:5'][Math.floor(q * 6)], M.mod(s, 0.7) < 0.14 ? 0.7 : 1);
}, { surface: 'none', edge: 0 });
export const FURNITURE = {
    bed(m, { wide = 7.6, colour = 'teal:4', mat = MAT.oak } = {}) { const w = wide / 2; box(m, -w, 0, 0, w, 0.5, 6.4, mat); box(m, -w, 0.5, 1, w, 16, 2.6, mat); legs(m, w - 0.4, 1, 15.6, 1); box(m, -w + 0.2, 0.6, 2.6, w - 0.2, 15.8, 4, cloth('white:5.8')); box(m, -w - 0.12, 5, 2.3, w + 0.12, 16.1, 4.3, cloth(colour), { bevel: 0.4 }); box(m, -w * 0.7, 1, 4, w * 0.7, 3.8, 5, cloth('white:6.4'), { bevel: 0.4 }); box(m, -w, 16, 0, w, 16.4, 4.8, mat); },
    bunk(m, { colour = 'olive:4', mat = MAT.steelDark } = {}) {
        for (const x of [-3.6, 3.6]) for (const y of [0.3, 15.7]) bar(m, [x, y, 0], [x, y, 14], 0.22, mat);
        for (const z of [3, 10]) { box(m, -3.6, 0.3, z, 3.6, 15.7, z + 0.5, mat); box(m, -3.3, 0.6, z + 0.5, 3.3, 15.4, z + 1.7, cloth('white:5.6')); box(m, -3.5, 4.4, z + 0.4, 3.5, 15.5, z + 1.95, cloth(colour), { bevel: 0.3 }); box(m, -2.4, 0.9, z + 1.7, 2.4, 3.6, z + 2.5, cloth('white:6.2'), { bevel: 0.3 }); }
        for (const y of [0.3, 15.7]) bar(m, [-3.6, y, 13.6], [3.6, y, 13.6], 0.18, mat);
        for (const y of [11.6, 14.4]) bar(m, [3.8, y, 0], [3.8, y, 11.6], 0.14, mat);
        for (let z = 2; z < 11; z += 2.2) bar(m, [3.8, 11.6, z], [3.8, 14.4, z], 0.12, mat);
    },
    locker(m, { n = 3, mat = plate('steel:4.4') } = {}) { for (let i = 0; i < n; i++) { const x = (i - n / 2) * 3.3; box(m, x + 0.05, 0, 0.1, x + 3.25, 3.8, 14.6, mat); box(m, x + 0.3, 3.8, 0.8, x + 3, 3.95, 14.2, mat, { front: mat }); box(m, x + 2.4, 3.95, 7, x + 2.65, 4.2, 8, MAT.zinc); box(m, x + 0.9, 3.95, 11.6, x + 2.4, 4.08, 13, louvre('gun:4', 0.5)); } },
    table(m, { w = 9.6, l = 6.4, mat = MAT.oak, dressed = true } = {}) { box(m, -w / 2, 0.4, 5.6, w / 2, l + 0.4, 6, mat); legs(m, w / 2 - 0.5, 0.9, l - 0.1, 5.6); if (dressed) { box(m, -w * 0.3, 1.2, 6, w * 0.3, l - 0.4, 6.1, cloth('red:4.4')); m.cyl(0.6, l * 0.5, 6.06, 6.9, 0.4, 0.5, MAT.ceramic, { n: 7 }); m.cyl(-w * 0.3, l * 0.6, 6.06, 6.2, 0.9, 0.95, MAT.ceramic, { n: 8 }); } },
    chair(m, { mat = MAT.oak } = {}) { box(m, -1.7, 0.2, 3.4, 1.7, 3.6, 3.8, mat); legs(m, 1.4, 0.5, 3.3, 3.4, 0.2, mat); for (const x of [-1.4, 1.4]) box(m, x - 0.2, 0.2, 3.8, x + 0.2, 0.6, 7.4, mat); box(m, -1.2, 0.3, 5.4, 1.2, 0.5, 7.2, mat); },
    cupboard(m, { w = 9.6, h = 16, d = 4.6, mat = MAT.oak } = {}) { box(m, -w / 2, 0, 0, w / 2, d, h, mat); for (const s of [0, 1]) { box(m, -w / 2 + 0.3 + (s * w) / 2, d, 1, (s * w) / 2 - 0.3, d + 0.16, h - 0.6, mat, { bevel: 0.1 }); box(m, s ? 0.5 : -0.75, d + 0.16, h * 0.5, s ? 0.75 : -0.5, d + 0.4, h * 0.5 + 1, MAT.brass); } box(m, -w / 2 - 0.2, 0, h, w / 2 + 0.2, d + 0.3, h + 0.5, mat); },
    shelf(m, { w = 8, h = 15, books = true, mat = MAT.oak } = {}) { for (const s of [-w / 2, w / 2 - 0.3]) box(m, s, 0, 0, s + 0.3, 2.8, h, mat); for (let z = 0.4; z < h; z += 3.4) { box(m, -w / 2 + 0.3, 0, z, w / 2 - 0.3, 2.7, z + 0.3, mat); if (books) box(m, -w / 2 + 0.4, 0.4, z + 0.3, w / 2 - 1 - ((z * 5) % 2), 2.2, z + 2.7, BOOKS); } },
    sofa(m, { w = 14, colour = 'brick:4' } = {}) { const c = cloth(colour); box(m, -w / 2, 0, 0.1, w / 2, 6.4, 3.2, c); box(m, -w / 2, 0, 3.2, w / 2, 1.8, 6.6, c, { bevel: 0.4 }); for (const s of [-w / 2, w / 2 - 1.4]) box(m, s, 1.8, 3.2, s + 1.4, 6.4, 4.8, c, { bevel: 0.4 }); for (const s of [0, 1]) box(m, -w / 2 + 1.5 + s * (w / 2 - 1.5), 1.8, 3.2, s * (w / 2 - 1.5), 6.6, 4, cloth('sand:5'), { bevel: 0.3 }); },
    kitchen(m, { w = 16 } = {}) { box(m, -w / 2, 0, 0, w / 2, 4.8, 6.8, wood('white:5')); box(m, -w / 2 - 0.1, 0, 6.8, w / 2 + 0.1, 5, 7.2, MAT.lino); for (let x = -w / 2, n = Math.max(1, Math.round((w - 5) / 4.8)), q = (w - 5) / n, i = 0; i < n; i++) box(m, x + i * q + 0.2, 4.8, 1.2, x + (i + 1) * q - 0.2, 4.95, 6.5, wood('white:5.6'), { bevel: 0.1 }); box(m, -w / 2 + 1, 1, 7.2, -w / 2 + 5, 4, 7.3, MAT.chrome); bar(m, [-w / 2 + 3, 0.6, 7.2], [-w / 2 + 3, 0.6, 9], 0.14, MAT.chrome); box(m, w / 2 - 4.9, 0.2, 0, w / 2 - 0.2, 5.12, 7.3, plate('white:6')); for (const [x, y] of [[-4, 1.6], [-1.4, 1.6], [-4, 3.6], [-1.4, 3.6]]) m.cyl(w / 2 + x, y, 7.3, 7.42, 0.8, 0.8, MAT.black, { n: 8 }); box(m, -w / 2, 0, 12, w / 2 - 5.4, 2.6, 17, wood('white:5.4')); },
    stove(m) { box(m, -3, 0.6, 1, 3, 5.4, 8, MAT.iron, { bevel: 0.2 }); legs(m, 2.6, 1, 5, 1, 0.24, MAT.iron); box(m, -1.8, 5.4, 3, 1.8, 5.6, 6, MAT.black); box(m, -1.2, 5.6, 3.6, 1.2, 5.66, 4.8, lamp('amber')); m.cyl(0, 2, 8, 21, 0.7, 0.7, MAT.iron, { n: 8 }); },
    desk(m, { lampOn = true } = {}) { box(m, -6, 0.3, 5.6, 6, 6, 6, MAT.oak); box(m, -5.8, 0.6, 0, -2.6, 5.6, 5.6, MAT.oak); box(m, 5.2, 0.6, 0, 5.8, 5.6, 5.6, MAT.oak); box(m, -1, 2, 6, 2.6, 4.6, 6.1, cloth('white:6.4')); box(m, 2.8, 0.8, 6, 5, 2.4, 6.6, MAT.black); if (lampOn) { bar(m, [-4.4, 1.4, 6], [-3.4, 2, 9], 0.12, MAT.brass); m.cyl(-3.4, 2.2, 8.4, 9.4, 1, 0.4, plate('teal:3.6'), { n: 8, bottom: WARM }); } },
    bath(m) { box(m, -3, 0, 0, 3, 13.6, 4.6, MAT.ceramic, { top: MAT.ceramic, bevel: 0.3 }); box(m, -2.4, 0.8, 4.3, 2.4, 12.8, 4.7, M.dark('glass:4.4')); },
    basin(m) { box(m, -2.4, 0, 5.4, 2.4, 3.6, 6.8, MAT.ceramic, { bevel: 0.3 }); box(m, -0.6, 0, 0, 0.6, 1.4, 5.4, MAT.ceramic); box(m, -2, 0, 10, 2, 0.2, 15, MAT.chrome); },
    toilet(m) { box(m, -1.6, 0, 0, 1.6, 1.6, 7.6, MAT.ceramic); m.cyl(0, 3.4, 0, 3.4, 1.1, 1.6, MAT.ceramic, { n: 9 }); m.cyl(0, 3.4, 3.4, 3.7, 1.7, 1.7, wood('wood:4'), { n: 9 }); },
    radiator(m, { w = 7 } = {}) { box(m, -w / 2, 0.2, 1, w / 2, 1, 5.6, plate('white:6'), { front: louvre('white:5.6', 0.5) }); },
    rug(m, { w = 11, l = 8, colour = 'red:3.8' } = {}) { box(m, -w / 2, 0, 0, w / 2, l, 0.1, cloth('sand:5')); box(m, -w / 2 + 0.7, 0.7, 0.1, w / 2 - 0.7, l - 0.7, 0.2, cloth(colour)); },
    rack(m, { n = 6 } = {}) { box(m, -n * 0.7 - 0.4, 0, 0, n * 0.7 + 0.4, 2, 0.6, MAT.oak); box(m, -n * 0.7 - 0.4, 0, 7, n * 0.7 + 0.4, 1, 7.6, MAT.oak); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 1.4; m.beam([x, 1.4, 0.6], [x, 0.8, 5], 0.5, 0.9, MAT.oak); m.rod([x, 1, 4], [x, 0.5, 9.4], 0.16, MAT.black, { n: 5 }); } },
    crates(m, { n = 3 } = {}) { for (let i = 0; i < n; i++) { const [x, y, z] = [[-3.4, 0.4, 0], [3.6, 0.6, 0], [-2.8, 0.8, 5.1]][i % 3]; box(m, x - 3, y, z, x + 3, y + 5, z + 5, MAT.board); box(m, x - 3.12, y - 0.12, z + 4.2, x + 3.12, y + 5.12, z + 5.1, MAT.oak); } },
    coats(m) { box(m, -4, 0, 12.6, 4, 0.4, 13.4, MAT.oak); for (const [x, c] of [[-2.6, 'olive:3.6'], [0.2, 'teal:3.4'], [2.6, 'brick:3.8']]) box(m, x - 1, 0.4, 6, x + 1, 1.4, 13, cloth(c), { bevel: 0.4 }); },
    bench(m, { l = 13, mat = MAT.oak } = {}) { box(m, -l / 2, 0.2, 3.4, l / 2, 2.8, 3.8, mat); for (const x of [-l / 2 + 1, l / 2 - 1.4]) box(m, x, 0.5, 0, x + 0.4, 2.5, 3.4, mat); },
};
export const put = (m, name, x, y, turn = 0, opt) => { if (!FURNITURE[name]) throw new Error(`there is no furniture "${name}": ${Object.keys(FURNITURE).join(' ')}`); return isTorn(m, x, y, 3, -2) ? m : stand(m, x, y, 0, turn, () => FURNITURE[name](m, opt)); };
// Lamp hanging from the ceiling at height `top`.
export const pendant = (m, x, y, top, { colour = 'warm', drop = 5 } = {}) => { if (isTorn(m, x, y, top, 1)) return m; m.rod([x, y, top - drop], [x, y, top], 0.07, MAT.black, { n: 3 }); m.lathe(x, y, [[1.5, top - drop - 0.6], [0.4, top - drop + 0.5]], plate('white:5'), { n: 8, bottom: null }); return m.ball(x, y, top - drop - 0.6, 0.6, lamp(colour), { n: 6, rows: 3 }); };
// Straight flight with solid sides: from (x, y, z) up to z + high, going to +y; n steps of 17 cm and 28 cm.
export function flight(m, x, y, z, high, { wide = 7.2, mat = MAT.oak, rail = MAT.oak, side = 1, open = false } = {}) {
    const n = Math.max(1, Math.round(high / SIZE.rise)), rise = high / n, run = SIZE.run;
    for (let i = 0; i < n; i++) m.box(x, y + i * run, open ? z + (i + 1) * rise - 0.4 : z, x + wide, y + (i + 1) * run + (open ? 0.3 : 0), z + (i + 1) * rise, mat);
    const q = side > 0 ? x + wide - 0.3 : x + 0.3;
    if (rail) { m.beam([q, y, z + 8], [q, y + n * run, z + high + 8], 0.4, 0.5, rail); for (let i = 0; i < n; i += 2) m.rod([q, y + (i + 0.5) * run, z + (i + 1) * rise], [q, y + (i + 0.5) * run, z + (i + 0.5) * rise + 8], 0.14, rail, { n: 4 }); }
    return n * run;
}
const OPPOSITE = { '+y': '-y', '-y': '+y', '+x': '-x', '-x': '+x' };
// Frame of a room: x along the wall with the windows from 0 to w, y from that wall into the room, z from the floor.
export function inRoom(m, { rect: [x0, y0, x1, y1], z, face }, fn) {
    const alongX = face[1] === 'y', at = { '+y': y1, '-y': y0, '+x': x1, '-x': x0 }[face];
    return on(m, OPPOSITE[face], at, alongX ? x0 : y0, z, () => fn(m, alongX ? x1 - x0 : y1 - y0, alongX ? y1 - y0 : x1 - x0));
}
const PLANS = { home: [['living', 'kitchen', 'dining', 'study'], ['bed', 'bath', 'child', 'study']], barracks: [['mess', 'office', 'arms', 'store'], ['bunks', 'bunks', 'bunks', 'office']], office: [['desks', 'desks', 'files', 'meeting']], hall: [['store', 'arms', 'store', 'office']] };
const ROOMS = {
    living(m, w, h, d) { if (h > 12) { put(m, 'rug', w / 2, 3.4); put(m, 'sofa', w / 2, h - 0.3, 2, { w: Math.min(13, w - 3), colour: d.pick(['brick:4', 'teal:4', 'olive:4.4']) }); } put(m, 'shelf', 0.3, Math.min(h - 5, 7), -1, { w: 7 }); put(m, 'table', w - 3, 2.4, 0, { w: 5, l: 4 }); },
    kitchen(m, w, h) { put(m, 'kitchen', 0.2, Math.min(h - 8.4, 9.4), -1, { w: Math.min(15, h - 2) }); put(m, 'table', w - 4.4, 4, 0, { w: 7, l: 6 }); put(m, 'chair', w - 4.4, 3.6, 2); put(m, 'chair', w - 4.4, 11, 0); },
    dining(m, w, h) { put(m, 'rug', w / 2, 3); put(m, 'table', w / 2, 4, 0, { w: 8.4, l: 6.4 }); for (const s of [-1, 1]) { put(m, 'chair', w / 2 + s * 2.4, 3.6, 2); put(m, 'chair', w / 2 + s * 2.4, 11.2, 0); } put(m, 'cupboard', w / 2, h - 0.2, 2, { h: 12 }); },
    study(m, w, h) { put(m, 'desk', w / 2, 1.4); put(m, 'chair', w / 2 + 1, 8, 0); if (w > 19) put(m, 'shelf', w - 0.3, Math.min(h - 5, 9), 1); else if (h > 16) put(m, 'shelf', w / 2, h - 0.2, 2, { w: Math.min(8, w - 2) }); },
    bed(m, w, h, d) { put(m, 'bed', 0.3, Math.min(h - 6, 7.4), -1, { wide: w > 18 ? 11.2 : 7.6, colour: d.pick(['teal:4', 'red:4', 'gold:4.6', 'cloth:4.4']) }); put(m, 'cupboard', w - 0.2, Math.min(h - 6, 9), 1, { w: 9, h: 15 }); if (w > 21) put(m, 'rug', w - 7, 2, 0, { w: 6, l: 9 }); },
    child(m, w, h, d) { const c = { colour: d.pick(['blossom:4.6', 'glass:4.6', 'gold:5']) }; if (h > 17) put(m, 'bed', w - 4.4, h - 0.2, 2, c); else if (w > 29) put(m, 'bed', w - 0.3, 5, 1, c); put(m, 'desk', 6.4, 0.6, 0); put(m, 'shelf', 0.2, h - 6, -1, { w: 7, h: 9 }); },
    bath(m, w, h) { put(m, 'bath', 3.4, h - 0.2, 2); put(m, 'basin', w - 4, h - 0.2, 2); put(m, 'toilet', w - 0.2, 6, 1); },
    // Bunks with their heads at the back wall, or along it where the room is narrow; lockers beside them.
    bunks(m, w, h, d) {
        const c = { colour: d.pick(['olive:4', 'olive:4.4']) }, n = Math.floor((w - 1) / 10);
        if (h > 20 && n) { for (let i = 0; i < n; i++) put(m, 'bunk', 4.4 + i * 10, h - 0.2, 2, c); if (w - 1 - n * 10 > 2) put(m, 'locker', w - 0.2, 7, 1, { n: 2 }); }
        else if (w > 17) { put(m, 'bunk', 0.4, h - 4.2, -1, c); if (w > 34) put(m, 'bunk', w - 0.4, h - 4.2, 1, c); else if (w > 21) put(m, 'locker', w - 0.2, h - 4, 1, { n: 2 }); }
        else put(m, 'locker', w / 2, h - 0.2, 2, { n: Math.max(1, Math.floor((w - 1) / 3.3)) });
    },
    mess(m, w, h) { for (let y = 3.2; y < h - 8.6; y += 12.6) { put(m, 'table', w / 2, y, 0, { w: Math.min(16, w - 5), l: 5 }); put(m, 'bench', w / 2, y - 0.2, 2, { l: Math.min(15, w - 5) }); put(m, 'bench', w / 2, y + 5.8, 0, { l: Math.min(15, w - 5) }); } },
    office(m, w, h) { put(m, 'desk', w / 2, 2.4); put(m, 'chair', w / 2, 9, 0); put(m, 'locker', w - 0.2, Math.min(h - 6, 9), 1, { n: 3 }); if (h > 14) put(m, 'shelf', w / 2, h - 0.2, 2); },
    arms(m, w, h) { put(m, 'rack', w / 2, h - 0.2, 2, { n: Math.min(8, Math.floor(w / 2)) }); put(m, 'crates', 4, 2, -1); put(m, 'locker', w - 0.2, 6, 1, { n: 3 }); },
    store(m, w, h) { put(m, 'crates', w * 0.3, 1.4, 0); put(m, 'crates', w * 0.72, h - 0.4, 2, { n: 3 }); put(m, 'shelf', 0.2, h - 6, -1, { books: false }); },
    desks(m, w, h) { for (let x = 7; x < w - 5; x += 14) { put(m, 'desk', x, 2.2); put(m, 'chair', x, 8.8, 0); } put(m, 'shelf', w / 2, h - 0.2, 2, { w: Math.min(14, w - 2) }); },
    files(m, w, h) { put(m, 'shelf', w / 2, h - 0.2, 2, { w: Math.min(16, w - 2) }); put(m, 'desk', w / 2, 2.4); },
    meeting(m, w, h) { put(m, 'table', w / 2, 4, 0, { w: Math.min(18, w - 5), l: 7, dressed: false }); for (let x = 4; x < w - 3; x += 4.4) { put(m, 'chair', x, 3.8, 2); put(m, 'chair', x, 12, 0); } },
};
// One furnished room by its name (living kitchen dining study bed child bath bunks mess office arms store desks files meeting): rect = inside, z = floor,
// face = the wall with the windows. For sources that lay out the inside of storeys() themselves.
export const room = (m, name, rect, z, face, d = dice(m, `${name} ${rect.join()}`)) => { if (!ROOMS[name]) throw new Error(`there is no room "${name}": ${Object.keys(ROOMS).join(' ')}`); return inRoom(m, { rect, z, face: sideOf(face) }, (_, w, h) => m.texels(2, () => ROOMS[name](m, w, h, d))); };
// Fills a room of rooms() for its kind of house; the room behind an entrance gets coats, a rug and the stairs.
export function furnish(m, room, inside, d, i) {
    const plans = PLANS[inside];
    if (!plans) return m;
    return inRoom(m, room, (_, w, h) => m.texels(2, () => {
        const top = room.top - room.z;
        if (w < 5 || h < 7) return;
        if (room.entry) {
            const x = room.entry.mid - (room.face[1] === 'y' ? room.rect[0] : room.rect[1]), left = x > w / 2, deep = 9 * SIZE.run;
            put(m, 'rug', x, 1.4, 0, { w: 6, l: Math.min(12, h - 4), colour: d.pick(['red:3.4', 'teal:3.6', 'brick:3.6']) });
            if (h > deep + 3 && (left ? x - 4.4 : w - x - 4.4) > 5.4) { const wide = Math.min(7.2, (left ? x : w - x) - 4.4); flight(m, left ? 0.1 : w - wide - 0.1, h - deep - (h > deep + 9 ? 7 : 0.2), 0, 12, { wide, side: left ? 1 : -1 }); if (h > deep + 9) m.box(left ? 0.1 : w - wide, h - 7, 11.4, left ? wide : w - 0.1, h - 0.1, 12, MAT.oak); }
            else put(m, 'coats', left ? 0.2 : w - 0.2, h / 2, left ? -1 : 1);
            pendant(m, x, h / 2, top);
            return;
        }
        const list = plans[Math.min(room.level, plans.length - 1)];
        ROOMS[list[i % list.length]](m, w, h, d);
        if (room.windows.length) { pendant(m, w / 2, h / 2, top, { colour: inside === 'home' ? 'warm' : 'white' }); for (const o of room.windows.filter((o) => o.side === room.face).slice(0, 2)) if (o.sill > 6) put(m, 'radiator', o.mid - (room.face[1] === 'y' ? room.rect[0] : room.rect[1]), 0, 0, { w: Math.min(o.w, 8) }); }
    }));
}
