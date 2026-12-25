// Houses for every footprint from 1 x 1 to 5 x 5 in three styles, for buildings of maps that have no model of their own:
// HOUSE_<w>x<h>_1 = village (timber, plaster, gardens), _2 = town (brick and stone, shops, flat roofs with clutter), _3 = modern (offices, workshops, warehouses).
// Everything is chosen by numbers from the name, so that every size has a face of its own and always the same one.
import {
    FELT, IRON, K, M, PAVE, S, TAU, TRIM, awning, beams, bench, bicycle, bin, board, boards, brick, bush, butt, car, clap, dish, fence, flatRoof, gabled, garden, goods, hash, hedge, hipped, laundry, ledge, letterBox,
    lime, logPile, mansard, metal, panels, parasol, path, porch, quoins, script, shingle, smallTree, spanOf, stack, stairHead, stone, storeys, stripes, structure, television, tiles, tin, tub, wall, waterTank,
    well, wood,
} from './kit.mjs';
import { vault } from '../lib/parts.mjs';

const dice = (w, h, style) => { let i = 0; return { k: () => hash(i++ * 3 + w * 11, h * 17 + style * 5, 77), pick(list) { return list[Math.floor(this.k() * list.length) % list.length]; } }; };
const row = (letters, n) => Array.from({ length: n }, (_, i) => letters[i % letters.length]).join(' ');
// Windows stand further apart on big houses, or they would cost too much.
const apart = (w, h) => 11.5 + Math.max(0, w + h - 5) * 1.3;
const bays = (length, pitch) => Math.max(1, Math.floor((length - 3) / pitch));

// ---------------------------------------------------------------- village
const VILLAGE = [
    { wall: () => clap('white:5.8'), roof: () => shingle('asphalt:3.6'), gable: () => clap('white:5.8'), shutter: 'cloth:3.6', door: 'red:3.6' },
    { wall: () => lime('cream:5.6'), roof: () => tiles('terracotta:4'), gable: () => lime('cream:5.6'), shutter: 'conifer:3.6', door: 'conifer:3.4', beams: true },
    { wall: () => brick('brick:4.2'), roof: () => shingle('wood:3.4'), gable: () => panels('cream:5'), shutter: 'white:5.6', door: 'gold:3.6' },
    { wall: () => clap('gold:5.2'), roof: () => shingle('wood:3'), gable: () => clap('gold:5.2'), shutter: 'red:3.4', door: 'wood:3' },
    { wall: () => lime('white:5.8'), roof: () => tiles('brick:4'), gable: () => boards('wood:3.6', 3), shutter: 'teal:3.6', door: 'teal:3.4', beams: true },
    { wall: () => clap('teal:4.6'), roof: () => tin('steel:4.6', 4), gable: () => clap('teal:4.6'), shutter: 'white:6', door: 'white:5.4' },
];
function village(w, h) {
    return structure(w, h, (m) => {
        const pitch = apart(w, h), d = dice(w, h, 1), W = w * 40, H = h * 40, look = VILLAGE[(w * 2 + h * 3) % VILLAGE.length], big = Math.min(w, h) > 1, high = w * h > 2 ? 2 : 1, st = { shutter: wood(look.shutter), door: wood(look.door), box: 0.5, lit: 0.34, foot: S.concreteDark, corner: look.beams ? undefined : TRIM }, roof = look.roof(), gable = look.gable();
        const along = w >= h ? 'x' : 'y', deep = Math.min(44, (along === 'x' ? H : W) - (big ? 26 : 12)), x0 = 7, y0 = 7, x1 = along === 'x' ? W - (w > 1 ? 14 : 8) : x0 + deep, y1 = along === 'x' ? y0 + deep : H - (h > 1 ? 14 : 8), rect = [x0, y0, x1, y1], levels = high === 2 ? [14, 12] : [14];
        m.group('house', 0.1);
        const front = (l) => { const n = bays(l, pitch), g = Array.from({ length: n }, () => 'w'); if (n > 1) g[n >> 1] = 'd'; return g.join(' '); }, side = (l) => row('w', bays(l, pitch + 0.5));
        const ends = along === 'x' ? ['+y', '-y', '+x', '-x'] : ['+x', '-x', '+y', '-y'], len = (s) => { const [a, b] = spanOf(s, rect); return b - a; };
        const plan = { [ends[0]]: [front(len(ends[0])), side(len(ends[0]))], [ends[1]]: [len(ends[1]) > 40 ? `${side(len(ends[1]) - 12)} d` : side(len(ends[1])), side(len(ends[1]))], [ends[2]]: [side(len(ends[2]))], [ends[3]]: [side(len(ends[3]))] };
        const lone = w * h === 1; if (lone) plan['+y'] = ['d w'];
        const top = storeys(m, rect, 0, levels, look.wall(), plan, { ...st, w: lone ? 4.4 : 5.6 }), rise = deep * (d.k() * 0.14 + 0.36);
        if (look.beams) for (const s of ['+x', '-x', '+y', '-y']) {
            const [a, b] = spanOf(s, rect); wall(m, s, rect, 0, high === 2 ? 14 : 0, () => beams(m, a, b, high === 2 ? 0 : 1, high === 2 ? 12 : 14, Math.max(2, bays(b - a, 12))));
        }
        m.group('roof', 0.35);
        if (w === h && w > 2) hipped(m, rect, top, rise * 0.9, { roof, over: 3 }); else gabled(m, rect, top, rise, along, { roof, wall: gable, over: 3, attic: rise > 11 && { w: 5, h: 6, z: 2 } });
        const mid = [(x0 + x1) / 2, (y0 + y1) / 2], c = along === 'x' ? [x0 + (x1 - x0) * 0.26, mid[1] - 8] : [mid[0] - 8, y0 + (y1 - y0) * 0.26];
        stack(m, c[0], c[1], top + 2, top + rise + 6, { mat: brick(d.pick(['brick:3.4', 'brick:4'])) }); if (d.k() > 0.4) television(m, along === 'x' ? x1 - 9 : mid[0], along === 'x' ? mid[1] : y1 - 9, top + rise);
        else dish(m, x1 - 6, y1 - 3, top + 1, 0.8);
        if (w * h > 3) { // a wing that looks to the street
            const wide = 30, r = along === 'x' ? [x1 - wide - 4, y1 - 2, x1 - 4, Math.min(H - 14, y1 + 26)] : [x1 - 2, y1 - wide - 4, Math.min(W - 14, x1 + 26), y1 - 4], out = along === 'x' ? '+y' : '+x', other = along === 'x' ? ['+x', '-x'] : ['+y', '-y'];
            if ((along === 'x' ? r[3] - r[1] : r[2] - r[0]) > 12) {
                const t = storeys(m, r, 0, [14], look.wall(), { [out]: ['w w'], [other[0]]: ['w'], [other[1]]: ['w'] }, st);
                gabled(m, r, t, 11, along === 'x' ? 'y' : 'x', { roof, wall: gable, over: 2.6, attic: { w: 4.4, h: 5, z: 1.4 } });
            }
        }
        m.group('garden', 0.6);
        const s = along === 'x' ? '+y' : '+x', [a0, a1] = spanOf(s, rect), n = bays(a1 - a0, pitch), door = a0 + 1.5 + ((n >> 1) + 0.5) * ((a1 - a0 - 3) / n);
        if (big && high === 2) wall(m, s, rect, door, 0, () => porch(m, -12, 12, { out: 9, high: 11, roof, posts: 2, door: 0 }));
        else if (n > 1) wall(m, s, rect, door, 0, () => { m.extrude('x', [[0, 13], [5, 10.8], [5, 11.8], [0, 14.2]], -5, 5, roof, { end: TRIM }); });
        const yard = along === 'x' ? H - y1 : W - x1, lane = (p, q, r, t) => (along === 'x' ? path(m, p, q, r, t) : path(m, q, p, t, r)), at = (u, v) => (along === 'x' ? [u, v] : [v, u]);
        const base = along === 'x' ? y1 : x1, edge = (along === 'x' ? H : W) - 3, L = along === 'x' ? W : H;
        lane(door - 3.6, base + (big && high === 2 ? 11 : 1), door + 3.6, edge + 2);
        if (yard > 10) {
            const soft = d.k() > 0.5, line = (a, b, c2, e) => (soft ? hedge(m, ...(along === 'x' ? [Math.min(a, c2), Math.min(b, e), Math.max(a, c2), Math.max(b, e)] : [Math.min(b, e), Math.min(a, c2), Math.max(b, e), Math.max(a, c2)])) : fence(m, [at((a + c2) / 2 === a ? a : a, (b + e) / 2), at(c2, (b + e) / 2)]));
            line(3, edge - 1.6, door - 6, edge + 1.6); line(door + 6, edge - 1.6, L - 3, edge + 1.6); letterBox(m, ...at(door + 5, edge - 4), s, d.pick(['red:4', 'cloth:4', 'gold:4.4']));
            if (yard > 20) {
                const [gx, gy] = at(6, base + 6), [hx, hy] = at(Math.min(door - 8, 34), Math.min(edge - 6, base + 22));
                if (hx - gx > 8 && hy - gy > 8) garden(m, gx, gy, hx, hy, ['cabbage', d.pick(['red', 'gold', 'blossom']), 'tomato']);
                if (w * h < 4) { const [tx, ty] = at(L - 12, base + yard * 0.5); smallTree(m, tx, ty, 21, 7, d.pick([undefined, 'blossom:5.6', 'white:6'])); }
            }
            else for (const u of [10, L - 12]) { const [bx, by] = at(u, base + yard * 0.45); bush(m, bx, by, 3, { c: d.pick(['red:4.6', 'gold:5.4', undefined]) }); }
        }
        for (const [i, u] of [[0, 0.18], [1, 0.82]]) { const [bx, by] = at(a0 + (a1 - a0) * u, base + 3); if (i || !lone) bush(m, bx, by, 2.4, { c: d.pick(['red:4.6', 'gold:5.4', 'white:6', 'blossom:5']) }); }
        if (w > 2 && h > 2) {
            smallTree(m, W - 12, H - 14, 24, 8, d.pick([undefined, 'blossom:5.6'])); car(m, W - 14, y1 + 16, TAU / 4, d.pick(['red:3.8', 'teal:4', 'gold:4.4']), 'sedan'); laundry(m, [x0 + 4, H - 14], [x0 + 26, H - 14], 0, 9);
        }
        if (w * h > 8) { well(m, x1 - 8, H - 22); logPile(m, 14, H - 26, 0, TAU / 4); bench(m, x0 + 26, y1 + 14, 0, 0); smallTree(m, 14, H - 44, 22, 7, 'blossom:5.6'); hedge(m, W - 5, y1 + 4, W - 2, H - 5); }
        if (!lone) butt(m, ...at(a1 - 5, 4));
        m.hole(x1 - 10, y1 - 4, top - 2, 9).hole(x0 + 8, mid[1], top + 3, 8);
    }, { men: Math.min(10, 2 + w * h), ruin: 'wood' });
}

// ---------------------------------------------------------------- town
const TOWN = [
    { wall: () => brick('brick:4.2'), cap: S.concreteLight, trim: 'cream:5.8', cloth: ['red:4', 'white:6'] },
    { wall: () => lime('cream:5.4'), cap: stone('cream:5', 10, 5), trim: 'white:6', cloth: ['conifer:4', 'white:6'], mansard: 'asphalt:3.4' },
    { wall: () => stone('sand:4.8', 9, 5), cap: S.concreteLight, trim: 'wood:3', cloth: ['cloth:4', 'white:6'] },
    { wall: () => brick('brick:5'), cap: stone('stone:5', 10, 5), trim: 'conifer:3.4', cloth: ['gold:4.8', 'white:6'] },
    { wall: () => lime('blossom:4'), cap: S.concreteLight, trim: 'white:6', cloth: ['teal:4', 'white:6'], mansard: 'teal:3' },
    { wall: () => brick('wood:4.6'), cap: S.concreteLight, trim: 'cream:5.8', cloth: ['violet:4', 'white:6'] },
];
const HEIGHTS = [2, 3, 3, 4, 5, 4, 3, 4, 3];
function town(w, h) {
    return structure(w, h, (m) => {
        const pitch = apart(w, h), d = dice(w, h, 2), W = w * 40, H = h * 40, look = TOWN[(w + h * 2) % TOWN.length], n = HEIGHTS[Math.min(8, w + h - 2)], levels = [16, ...Array(n - 1).fill(12)], frame = wood(look.trim), rect = [4, 4, W - 7, H - 7], shops = metal(look.trim === 'white:6' ? 'conifer:3.4' : look.trim);
        m.group('base'); m.box(0.6, 0.6, 0, W - 0.6, H - 0.6, 0.8, PAVE);
        m.group('house', 0.08);
        const len = (s) => { const [a, b] = spanOf(s, rect); return b - a; }, up = (s) => { const k = bays(len(s), pitch), l = Array(k).fill('w'); if (d.k() > 0.4 && k > 3) { l[1] = 'b'; l[k - 2] = 'b'; } return l.join(' '); };
        const ground = (s) => { const k = bays(len(s), 17), l = Array(k).fill('s'); l[Math.floor(d.k() * k)] = 'd'; return l.join(' '); }, plain = (s) => row('w', bays(len(s), pitch + 3));
        // Shops to the street in front, a back yard behind; houses with wings leave a corner free
        const rects = w > 2 && h > 2 ? [[4, 4, W - 7, 46], [4, 46, 48, H - 7]] : [rect], tops = [];
        rects.forEach((r, i) => {
            const size = (s) => { const [a, b] = spanOf(s, r); return b - a; }, up2 = (s) => row(size(s) > 60 && d.k() > 0.5 ? 'wwb' : 'w', bays(size(s), pitch)), g2 = (s) => { const k = bays(size(s), 17), l = Array(k).fill('s'); l[Math.floor(d.k() * k)] = 'd'; return l.join(' '); }, low = (s) => row('w', bays(size(s), pitch + 3));
            const plan = rects.length === 1 ? { '+y': [ground('+y'), ...levels.slice(1).map(() => up('+y'))], '+x': [ground('+x'), ...levels.slice(1).map(() => up('+x'))], '-y': [`${plain('-y')}`], '-x': [plain('-x')] } : i ? { '+y': [g2('+y'), up2('+y')], '+x': [low('+x'), low('+x')], '-x': [low('-x')] } : { '+y': [low('+y')], '+x': [g2('+x'), up2('+x')], '-y': [low('-y')], '-x': [low('-x')] };
            const list = i ? levels.slice(0, -1) : levels, z = storeys(m, r, 0.8, list, [M.bands(look.wall(), [[0, 3, S.concreteDark]]), look.wall()], plan, { frame, shop: goods, door: shops, lintel: look.cap, band: look.cap, box: 0.25, lit: 0.36, w: 5.8, h: 7.2, sill: 3, margin: 2, garage: S.steel });
            tops.push(z); if (look.wall() !== TOWN[1].wall()) quoins(m, r, 17, z, look.cap);
        });
        m.group('roof', 0.35);
        rects.forEach((r, i) => {
            const z = tops[i], small = Math.min(r[2] - r[0], r[3] - r[1]);
            if (look.mansard && small < 80) {
                mansard(m, r, z, 13, { roof: tiles(look.mansard), wall: look.cap, dormers: { '+y': bays(r[2] - r[0], 16), '+x': bays(r[3] - r[1], 16), '-y': bays(r[2] - r[0], 20), '-x': bays(r[3] - r[1], 20) } });
                stack(m, r[0] + 5, r[1] + 5, z + 4, z + 24, { pots: 3, w: 7 }); return;
            }
            flatRoof(m, r, z, { cap: look.cap, teeth: 5 });
            const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, wide = r[2] - r[0], deep = r[3] - r[1];
            if (Math.max(wide, deep) > 60) stairHead(m, r[0] + 8, r[1] + 7, z, 11, 13, 11, look.wall()); K.vent(m, r[2] - 7, r[1] + 7, z); stack(m, r[0] + 4, r[3] - 10, z - 2, z + 9, { pots: 2 });
            if (small > 40) {
                waterTank(m, cx + 4, cy - 3, z, Math.min(7, small * 0.14), 10, 6); K.aircon(m, r[2] - 16, r[3] - 14, z, 9, 7, 5, { turn: i ? undefined : 'fan' });
                if (!i) m.anim('fan', { kind: 'spin', part: 'fan', axis: [0, 0, 1], turnsPerSecond: 1 }); K.skylight(m, r[0] + 9, r[3] - 22, r[0] + 21, r[3] - 13, z, 2.6);
            }
            else if (small > 28) { K.aircon(m, cx, cy - 2, z, 8, 7, 4.6); if (i || rects.length === 1) laundry(m, [r[0] + 5, r[1] + 9], [r[0] + 22, r[1] + 9], z, 8); }
            television(m, r[2] - 9, cy + 2, z, 9); dish(m, r[0] + 9, r[1] + 4, z + 2, 0.8); if (d.k() > 0.5 && small > 30) tub(m, r[2] - 7, r[3] - 7, z, 2.6, { c: 'red:4.6' });
        });
        m.group('street', 0.6);
        for (const s of ['+y', '+x']) {
            const r = rects.length > 1 ? (s === '+y' ? rects[1] : rects[0]) : rect, [a, b] = spanOf(s, r);
            if (d.k() > 0.15) wall(m, s, r, (a + b) / 2, 0, () => awning(m, -(b - a) / 2 + 3, (b - a) / 2 - 3, 15.8, 5.4, stripes(...look.cloth, 3), 2.4));
            if (b - a > 50) wall(m, s, r, (a + b) / 2, 0, () => board(m, -13, 13, 16.2, 20, script(d.pick(['gold:5.6', 'white:6.2']), d.pick(['conifer:3', 'brick:2.6', 'cloth:3']), { size: 2 })));
        }
        const last = rects[rects.length - 1]; K.downpipe(m, '-x', 4, last[3] - 3, 1, tops[tops.length - 1] - 3); K.downpipe(m, '-y', W - 10, 4, 1, tops[0] - 3); if (n > 2 && len('-x') > 30) ladderDown(m, tops[0]);
        if (rects.length > 1) { // yard in the open corner
            const X = 48, Y = 46; bench(m, X + 20, Y + 14, 0.8, 0); smallTree(m, X + 14, H - 22, 25, 9, d.pick([undefined, 'blossom:5.6']));
            for (const [x, y] of [[W - 26, Y + 20], [W - 44, H - 22]].filter(([x]) => x > X + 12)) parasol(m, x, y, 0.8, look.cloth[0]); hedge(m, X + 6, H - 6, W - 4, H - 3);
            K.lamp(m, W - 8, H - 12, 0.8, 20, IRON, { side: '-x' }); if (w * h > 12) { fountain(m, X + (W - X) / 2, Y + (H - Y) / 2); smallTree(m, W - 16, Y + 34, 25, 9); } bicycle(m, X + 8, Y + 6, 0.8, 0);
            bin(m, X + 32, Y + 6, 0.8);
        }
        else { if (w > 1) { tub(m, W - 4.6, H - 4.6, 0.8, 2.4, { c: 'red:4.6' }); K.hydrant(m, 6, H - 3.6, 0.8); } bin(m, W - 14, H - 3.6, 0.8, 'conifer:4'); if (w > 1 && h < 3) K.lamp(m, W - 3.4, 8, 0.8, 19, IRON, { side: '-x', reach: 3 }); }
        m.hole(rects[0][2] - 8, rects[0][3], tops[0] - 12, 11).hole(8, 8, tops[0] - 6, 10).hole(W * 0.4, last[3], 20, 8);
    }, { men: Math.min(10, 3 + w * h), ruin: 'brick' });
}
// Fire escape at the back: landings, ladders, railings.
function ladderDown(m, top) {
    wall(m, '-x', [4, 4, 5, 60], 18, 0, () => { for (let z = 17; z < top - 8; z += 12) {
        m.box(-7, 0, z - 0.8, 7, 5, z, S.grille); K.rail(m, [[-7, 0.4], [-7, 4.8], [7, 4.8], [7, 0.4]], z, 4, IRON, { gap: 4.6 });
        if (z + 12 < top - 8) m.detail(() => { for (const x of [-1.4, 1.4]) m.beam([-4 + x, 1.6, z], [4 + x, 3, z + 11.6], 0.5, 0.5, IRON); });
    } });
}
export function fountain(m, x, y, z = 0.8, r = 9) {
    const water = M.paint('teal:4.4', { gloss: 0.8, kind: 'none' }); m.lathe(x, y, [[r, z], [r, z + 3.4], [r - 1.6, z + 3.4], [r - 1.6, z + 2]], S.concreteLight, { n: 12, top: water });
    m.lathe(x, y, [[1.6, z + 2], [1, z + 7], [3.6, z + 9], [3.4, z + 9.6]], S.concreteLight, { n: 10, top: water });
    m.lathe(x, y, [[0.6, z + 9.4], [0.3, z + 14], [0, z + 14.6]], M.light('white'), { n: 5, open: true });
    return m.detail(() => { for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU; m.pipe([[x, y, z + 14], [x + Math.cos(a) * 2, y + Math.sin(a) * 2, z + 13.4], [x + Math.cos(a) * 3.4, y + Math.sin(a) * 3.4, z + 9.8]], 0.22, M.paint('glass:6', { kind: 'none' }), { n: 3 });
    } });
}

// ---------------------------------------------------------------- modern
const MODERN = [{ c: 'white:5.4', band: 'cloth:3.6', glass: 'glass:3.4' }, { c: 'stone:5', band: 'red:3.8', glass: 'teal:3.4' }, { c: 'cream:5.2', band: 'gold:4.4', glass: 'glass:2.8' }, { c: 'steel:5', band: 'conifer:3.6', glass: 'glass:3.8' }];
function modern(w, h) {
    return structure(w, h, (m) => {
        const d = dice(w, h, 3), W = w * 40, H = h * 40, look = MODERN[(w * 3 + h) % MODERN.length], depot = w * h > 2 && (w + h) % 2 === 1, skin = depot ? M.ribbed(look.c, { pitch: 3, depth: 0.3, sheet: 30, kind: 'metal' }) : M.concrete(look.c, { px: 12, py: 12, ties: false, kind: 'masonry' }), band = metal(look.band);
        m.group('base'); m.box(0.6, 0.6, 0, W - 0.6, H - 0.6, 0.8, M.apron('asphalt:5', { slab: 20, density: 1, mark: (s, t, a, b) => (Math.min(a - s, b - t) < 1.6 ? 'gold:5' : null) }));
        if (depot) {
            const along = w >= h ? 'x' : 'y', rect = along === 'x' ? [5, 5, W - 6, H - (h > 1 ? 24 : 8)] : [5, 5, W - (w > 1 ? 24 : 8), H - 6], front = along === 'x' ? '+y' : '+x', [a0, a1] = spanOf(front, rect), n = bays(a1 - a0, 24), top = w * h > 7 ? 27 : 20, rise = Math.min(rect[2] - rect[0], rect[3] - rect[1]) * 0.2;
            m.group('hall', 0.08);
            storeys(m, rect, 0.8, [top], skin, { [front]: [Array.from({ length: n }, (_, i) => (i === n - 1 && n > 1 ? 'd' : 'g')).join(' ')], [along === 'x' ? '+x' : '+y']: [row('W', bays(rect[3] - rect[1], 22))], [along === 'x' ? '-y' : '-x']: [row('Ww', bays(a1 - a0, 20))], [along === 'x' ? '-x' : '-y']: [row('W', 2)] }, { foot: S.concreteDark, footHigh: 4, garage: metal(look.band), frame: S.steelDark, door: S.steelDark, sill: 10, h: 5.4, w: 7, margin: 3 });
            m.group('roof', 0.35);
            if (d.k() > 0.5) vault(m, along, ...(along === 'x' ? [rect[1] - 1.6, rect[3] + 1.6, rect[0] - 1.6, rect[2] + 1.6] : [rect[0] - 1.6, rect[2] + 1.6, rect[1] - 1.6, rect[3] + 1.6]), top + 0.8, rise * 1.2, tin('steel:4.8', 5), { n: 10, end: skin });
            else gabled(m, rect, top + 0.8, rise, along, { roof: tin('steel:4.6', 5), wall: skin, trim: band, over: 2, thick: 1.4, z0: 0.8 });
            const N = Math.max(2, bays(a1 - a0, 34));
            for (let i = 0; i < N; i++) {
                const q = a0 + ((a1 - a0) * (i + 0.5)) / N, mid = along === 'x' ? (rect[1] + rect[3]) / 2 : (rect[0] + rect[2]) / 2;
                K.ventilator(m, i ? undefined : 'fan', ...(along === 'x' ? [q, mid] : [mid, q]), top + rise * 1.12, 2.8);
            }
            m.anim('fan', { kind: 'spin', part: 'fan', axis: [0, 0, 1], turnsPerSecond: 0.8 });
            wall(m, front, rect, (a0 + a1) / 2, top - 5, () => { m.box(-Math.min(20, (a1 - a0) * 0.36), 0, 0, Math.min(20, (a1 - a0) * 0.36), 0.9, 5.4, band, { front: script('white:6.4', look.band, { size: 3 }) }); });
            m.group('yard', 0.6);
            if (Math.min(w, h) > 1) {
                const at = (u, v) => (along === 'x' ? [u, rect[3] + v] : [rect[2] + v, u]), L = along === 'x' ? W : H;
                for (const [u, k, c] of [[18, 'van', 'white:5.4'], [L * 0.5, 'pickup', look.band]]) car(m, ...at(u, 12), along === 'x' ? 0 : TAU / 4, c, k, 0.8); const [cx, cy] = at(L - 12, 6);
                K.crate(m, cx - 3, cy - 3, 0.8, 8, 8, 7); K.pallet(m, ...at(L - 24, 3), 0.8, 9, 9); K.drums(m, ...at(L - 6, 16), 0.8, [[0, 0, metal('red:3.8')], [0, -4.2, metal('cloth:4')]]);
                K.lamp(m, ...at(L * 0.72, 18), 0.8, 20, S.pipeDark, { side: along === 'x' ? '-y' : '-x' });
            }
            m.hole(rect[2] - 14, rect[3], top - 8, 11).hole(rect[0] + 16, (rect[1] + rect[3]) / 2, top + rise * 0.6, 11);
            return;
        }
        const n = [2, 3, 4, 5, 6, 5, 4, 5, 4][Math.min(8, w + h - 2)], rect = [6, 6, W - 8, H - 8], big = Math.min(w, h) > 2, glass = M.glass(look.glass, { px: 6, py: 9, frame: 'steel:5', lit: 0.34 });
        const ribbon = (r, floors, z0) => {
            let z = z0;
            for (let i = 0; i < floors; i++) {
                m.box(...r.slice(0, 2), z, ...r.slice(2), z + 3.6, skin); m.box(r[0] + 1.2, r[1] + 1.2, z + 3.6, r[2] - 1.2, r[3] - 1.2, z + 12, glass);
                if (i < 4) m.detail(() => { for (const s of ['+x', '-x', '+y', '-y']) {
                    const [a, b] = spanOf(s, r), k = Math.max(2, Math.round((b - a) / 13));
                    wall(m, s, r, 0, z, () => { for (let j = 0; j <= k; j++) { const x = a + ((b - a) * j) / k; m.box(Math.max(a, x - 0.7), -1.4, 3.6, Math.min(b, x + 0.7), 0, 12, skin); } });
                } });
                z += 12;
            }
            m.box(r[0], r[1], z, r[2], r[3], z + 4, skin, { top: FELT }); K.parapet(m, r[0], r[1], r[2], r[3], z + 4, 2.4, 1.4, S.concreteLight); return z + 4;
        };
        m.group('house', 0.08);
        storeys(m, rect, 0.8, [15], skin, { '+y': [row('s', bays(rect[2] - rect[0], 15)).replace('s', 'D')], '+x': [row('s', bays(rect[3] - rect[1], 15))], '-y': [row('Wg', bays(rect[2] - rect[0], 22))], '-x': [row('W', bays(rect[3] - rect[1], 18))] }, { shop: glass, door: S.glassDark, frame: S.steelLight, foot: S.concreteDark, w: 7, garage: S.steel, margin: 2 });
        m.group('tower', 0.3); ledge(m, ...rect, 14.6, 1.6, 1.4, band);
        const upper = big ? [rect[0], rect[1], rect[2] - 34, rect[3] - (h > 3 ? 40 : 26)] : rect, top = ribbon(upper, n - 1, 16); let deck = top;
        if (big) {
            K.parapet(m, ...rect, 16.2, 2.4, 1.4, S.concreteLight); K.skylight(m, upper[2] + 9, rect[1] + 12, rect[2] - 8, rect[1] + 40, 16, 4);
            for (let i = 0; i < 3; i++) tub(m, rect[0] + 16 + i * 24, rect[3] - 9, 16, 3, { tree: i === 1, c: 'red:4.6' }); parasol(m, rect[2] - 16, rect[3] - 14, 16, look.band); bench(m, upper[2] - 10, rect[3] - 12, 16, 0);
        }
        const cx = (upper[0] + upper[2]) / 2, cy = (upper[1] + upper[3]) / 2, wide = upper[2] - upper[0], deep = upper[3] - upper[1];
        if (wide > 40 && deep > 40) {
            m.box(cx - 9, cy - 9, deck, cx + 9, cy + 6, deck + 11, skin, { top: S.roofDark, front: S.louvre }); K.antenna(m, cx + 5, cy - 5, deck + 11, 20, { bars: 2 });
            K.aircon(m, upper[0] + 5, upper[1] + 5, deck, 12, 9, 6, { turn: 'fan' }); K.aircon(m, upper[0] + 5, upper[3] - 16, deck, 12, 9, 6);
            K.duct(m, [[cx + 12, upper[1] + 8, deck + 2.6], [cx + 12, upper[3] - 8, deck + 2.6]], 4, 4); m.anim('fan', { kind: 'spin', part: 'fan', axis: [0, 0, 1], turnsPerSecond: 1.1 });
        }
        else { K.aircon(m, cx - 6, cy - 5, deck, 9, 7, 5); K.vent(m, upper[2] - 6, upper[3] - 6, deck); K.antenna(m, upper[0] + 5, upper[1] + 5, deck, 13, { bars: 1 }); }
        wall(m, '+x', upper, cy, top - 1, () => m.box(-Math.min(13, deep * 0.36), 0, 0, Math.min(13, deep * 0.36), 1.2, 7, band, { front: script('white:6.4', look.band, { size: 3 }) }));
        m.group('street', 0.6); wall(m, '+y', rect, rect[0] + 9, 12.6, () => m.box(-6, 0, 0, 6, 6, 1.2, band));
        if (w > 1) { tub(m, W - 4.4, H - 4.4, 0.8, 2.6, { c: 'gold:5.4' }); K.lamp(m, W - 4, 12, 0.8, 20, S.pipeDark, { side: '-x', reach: 3 }); } bin(m, W - 15, H - 4, 0.8); K.fusebox(m, '-x', 6, rect[3] - 12, 5);
        m.hole(upper[2], upper[3] - 8, top - 14, 12).hole(upper[0] + 14, upper[3], 30, 9).hole(rect[2] - 6, rect[1] + 8, 14, 9);
    }, { men: Math.min(10, 3 + w * h), ruin: 'steel' });
}

const STYLES = [village, town, modern], SIZES = [1, 2, 3, 4, 5];
export const houses = Object.fromEntries(SIZES.flatMap((w) => SIZES.flatMap((h) => STYLES.map((draw, i) => [`HOUSE_${w}x${h}_${i + 1}`, draw(w, h)]))));
