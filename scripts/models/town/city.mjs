// American cities: high houses of New York, Chicago, San Antonio, St. Louis and Miami, their landmarks, warehouses and offices.
import {
    FELT, IRON, K, M, OAK, PAVE, S, TAU, TRIM, awning, bench, bin, board, boards, brick, car, flatRoof, gabled, goods, hash, hedge, ledge, lime, lit, metal, parasol, path, script, slopes, smallTree, spanOf,
    stack, stairHead, stone, storeys, stripes, structure, tiles, tin, tub, wall, waterTank, wood,
} from './kit.mjs';
import { crown, oct, pylon } from '../lib/parts.mjs';
import { fountain } from './houses.mjs';

const COPPER = M.steel('teal:4', { px: 8, py: 8, rivets: false, kind: 'none' }), LIME = stone('cream:5.2', 10, 6), PALE = S.concreteLight;
// One bay of a high house from bottom to top: a window and a spandrel per floor.
const strips = new Map();
export const strip = (spandrel = 'stone:3', { floor = 10, share = 0.62, glass = 'glass:2.8', lit: glow = 0.26, kind = 'masonry' } = {}) => {
    const key = [spandrel, floor, share, glass, glow].join();
    if (!strips.has(key)) strips.set(key, M.make((o, s, t, w, h, X, Y, Z, seed) => {
        const i = Math.floor(t / floor), v = t - i * floor, high = floor * share;
        if (v < high) { M.pane(o, glass, s, v, w, high, M.H(i, w * 7 + Math.round((X + Y) / 4), seed), glow); return; }
        M.set(o, spandrel, v < high + o.px ? 1.2 : v > floor - o.px ? 0.74 : 1); if (v < high + o.px) M.wear(o, 0.8);
    }, { edge: 0, kind }));
    return strips.get(key);
};
const grow = ([a, b, c, d], q) => [a - q, b - q, c + q, d + q], size = (r, s) => { const [a, b] = spanOf(s, r); return b - a; }, SIDES = ['+x', '-x', '+y', '-y'];
// Walls of piers with recessed strips of windows between them.
export function shaft(m, r, z0, z1, { mat, fill, bay = 9, open = 0.62, depth = 1.6, low = 2, high = 3 }) {
    return m.texels(1, () => {
        for (const s of SIDES) {
            const [a0, a1] = spanOf(s, r), n = Math.max(1, Math.round((a1 - a0 - 4) / bay)), p = (a1 - a0 - 4) / n;
            K.facade(m, s, { '+x': r[2], '-x': r[0], '+y': r[3], '-y': r[1] }[s], a0, a1, z0, z1, mat, Array.from({ length: n }, (_, i) => ({ a: a0 + 2 + (i + (1 - open) / 2) * p, z: z0 + low, w: p * open, h: z1 - z0 - low - high, depth, fill, frame: null, sill: false })));
        }
        m.poly([[r[0], r[1], z1], [r[2], r[1], z1], [r[2], r[3], z1], [r[0], r[3], z1]], [0, 0, 1], FELT);
    });
}
// Floors as bands of wall and glass in turn.
export function ribbons(m, r, z0, n, { mat, glass, floor = 11, solid = 4, back = 1 }) {
    const inner = grow(r, -back);
    m.texels(1, () => {
        for (let i = 0; i < n; i++) { const z = z0 + i * floor; m.box(r[0], r[1], z, r[2], r[3], z + solid, mat); m.box(inner[0], inner[1], z + solid, inner[2], inner[3], z + floor, glass); }
        m.box(r[0], r[1], z0 + n * floor, r[2], r[3], z0 + n * floor + 3, mat, { top: FELT });
    });
    return z0 + n * floor + 3;
}
// What stands on flat roofs: stairs, coolers, vents, a tank of water.
export function clutter(m, r, z, { mat = S.concreteLight, tank = true, seed = 1, mast = false, turn } = {}) {
    const W = r[2] - r[0], H = r[3] - r[1], k = (i) => hash(i, seed, 41), cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
    if (W > 26 && H > 26) stairHead(m, r[0] + 5, r[1] + 5, z, 10, 11, 10, mat, k(1) > 0.5 ? '+y' : '+x');
    if (tank && W > 30 && H > 30) waterTank(m, r[2] - 13, r[1] + 13, z, 6.4, 10, 7); else K.vent(m, r[2] - 6, r[1] + 6, z);
    K.aircon(m, r[2] - 15, r[3] - 13, z, 9, 7, 5, { turn }); if (turn) m.anim(turn, { kind: 'spin', part: turn, axis: [0, 0, 1], turnsPerSecond: 1.1 });
    if (W * H > 2400) { K.aircon(m, r[0] + 5, r[3] - 13, z, 10, 8, 5.4); K.duct(m, [[cx - 6, cy, z + 2.4], [cx + 10, cy, z + 2.4], [cx + 10, cy + 10, z + 2.4]], 3.6, 3.6); K.vent(m, cx - 12, cy + 4, z, 1.8, 5); }
    if (mast) K.antenna(m, cx, cy, z, mast, { bars: 3 });
}
const crowns = {
    flat(m, r, z, o) { flatRoof(m, r, z, { cap: o.cap, h: 3 }); clutter(m, r, z, o); },
    spire(m, r, z, { cap, tip = COPPER, mast = 26 }) { // stepped blocks and a needle
        flatRoof(m, r, z, { cap, h: 2.4 }); let q = r, y = z; const step = Math.min(r[2] - r[0], r[3] - r[1]) * 0.13;
        for (let i = 0; i < 2; i++) { q = grow(q, -step); m.box(...q.slice(0, 2), y, ...q.slice(2), y + 13, cap); wallSlits(m, q, y + 2, 9); y += 13; ledge(m, ...q, y - 1, 1.4, 1, cap); }
        const c = [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2], R = Math.min(q[2] - q[0], q[3] - q[1]) * 0.44; m.prism(oct(c[0], c[1], R), y, y + 9, cap);
        m.lathe(c[0], c[1], [[R * 0.96, y + 9], [R * 0.7, y + 18], [R * 0.26, y + 26], [1.2, y + 29], [0.7, y + 29 + mast]], tip, { n: 8 }); m.ball(c[0], c[1], y + 30 + mast, 1.4, S.red, { n: 6, rows: 4 });
    },
    pyramid(m, r, z, { cap, tip = COPPER }) {
        flatRoof(m, r, z, { cap, h: 2.4 }); const q = grow(r, -3.4), h = Math.min(q[2] - q[0], q[3] - q[1]) * 0.62; m.box(q[0], q[1], z, q[2], q[3], z + 6, cap); m.hip(q[0], q[1], q[2], q[3], z + 6, h, tip, 1.4);
        const c = [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]; m.rod([...c, z + 4 + h], [...c, z + 20 + h], 0.7, S.yellow, { n: 6, r1: 0.2 });
        for (const [x, y] of [[r[0] + 2, r[1] + 2], [r[2] - 2, r[1] + 2], [r[2] - 2, r[3] - 2], [r[0] + 2, r[3] - 2]]) m.prism([[x - 2, y - 2], [x + 2, y - 2], [x + 2, y + 2], [x - 2, y + 2]], z, z + 11, cap, { taper: 0.3 });
    },
    deco(m, r, z, { cap }) { // fins that run over the roof
        const q = grow(r, -5); m.box(...q.slice(0, 2), z, ...q.slice(2), z + 12, cap, { top: FELT }); wallSlits(m, q, z + 1.6, 8);
        for (const s of SIDES) {
            const [a, b] = spanOf(s, r), n = Math.round((b - a) / 12);
            wall(m, s, r, 0, z - 14, () => { for (let i = 0; i <= n; i++) m.box(a + ((b - a) * i) / n - 1, -1, 0, a + ((b - a) * i) / n + 1, 1.4, 19, cap, { bevel: 0.5 }); });
        }
        ledge(m, ...q, z + 11, 1.6, 1.2, cap); K.antenna(m, (q[0] + q[2]) / 2, (q[1] + q[3]) / 2, z + 12, 22); K.aircon(m, q[0] + 4, q[1] + 4, z + 12, 8, 7, 4);
    },
    mansard(m, r, z, { cap, roof = COPPER }) {
        m.box(r[0] - 1.6, r[1] - 1.6, z, r[2] + 1.6, r[3] + 1.6, z + 2, cap, { bevel: 0.5 }); slopes(m, grow(r, 1), z + 2, z + 19, 8, roof); const q = grow(r, -7);
        m.box(q[0] - 0.6, q[1] - 0.6, z + 18.4, q[2] + 0.6, q[3] + 0.6, z + 20, cap, { top: FELT });
        for (const s of SIDES) {
            const [a, b] = spanOf(s, r), n = Math.max(1, Math.round((b - a) / 17));
            for (let i = 0; i < n; i++) wall(m, s, r, a + ((i + 0.5) * (b - a)) / n, z + 3, () => {
                m.box(-3, -8, 0, 3, -0.6, 8, cap); m.extrude('y', [[-3.6, 8], [3.6, 8], [0, 11]], -7, 0, cap);
                m.poly([[-2.2, -0.5, 1], [2.2, -0.5, 1], [2.2, -0.5, 7], [-2.2, -0.5, 7]], [0, 1, 0], strip('stone:3', { floor: 6, share: 1, lit: 0.5 }));
            });
        }
        stack(m, q[0] + 2, q[1] + 2, z + 19, z + 31, { pots: 3, w: 7 }); K.aircon(m, q[2] - 13, q[3] - 11, z + 20, 9, 7, 5);
    },
};
const wallSlits = (m, r, z, h) => m.detail(() => { for (const s of SIDES) {
    const [a, b] = spanOf(s, r), n = Math.max(1, Math.round((b - a) / 8));
    wall(m, s, r, 0, z, () => { for (let i = 0; i < n; i++) { const x = a + ((i + 0.5) * (b - a)) / n; m.box(x - 1.4, -0.4, 0, x + 1.4, 0.15, h, hash(i, a, 9) > 0.6 ? lit('window') : S.glassDark); } });
} });

// High house with shops at the foot. o.tiers = [[inset, top], ...] in units above the ground.
export const tower = (w, h, o) => structure(w, h, (m) => {
    const W = w * 40, H = h * 40, r = [4, 4, W - 6, H - 6], mat = o.wall, cap = o.cap ?? PALE, st = { frame: o.frame ?? metal('cream:5.6'), lintel: o.modern ? undefined : cap, band: cap, foot: S.concreteDark, footHigh: 2.4, door: o.door ?? metal('conifer:3.2'), margin: 3, w: 6.4, h: 7.4, sill: 3.4, lit: 0.36, shop: o.shop ?? goods, garage: S.steel };
    const line = (s, letters, pitch) => { const n = Math.max(1, Math.floor((size(r, s) - 6) / pitch)); return Array.from({ length: n }, (_, i) => letters[i % letters.length]).join(' '); };
    m.group('base'); m.box(0.5, 0.5, 0, W - 0.5, H - 0.5, 0.8, PAVE);
    m.group('foot', 0.06);
    const arcade = (s) => { const n = Math.max(1, Math.floor((size(r, s) - 6) / 18)), l = Array(n).fill('s'); l[n >> 1] = n > 2 ? 'D' : 'd'; return l.join(' '); };
    storeys(m, r, 0.8, [17, 13], mat, { '+y': [arcade('+y'), line('+y', 'w', 13)], '+x': [arcade('+x'), line('+x', 'w', 13)], '-y': [line('-y', 'wg', 20), line('-y', 'w', 13)], '-x': [line('-x', 'wwd', 16), line('-x', 'w', 13)] }, st);
    m.group('tower', 0.2);
    let z = 30.8, q = r;
    o.tiers.forEach(([inset, top], i) => {
        const next = Array.isArray(inset) ? [r[0] + inset[0], r[1] + inset[1], r[2] - inset[2], r[3] - inset[3]] : grow(r, -inset);
        if (i || (Array.isArray(inset) ? inset.some(Boolean) : inset)) {
            flatRoof(m, q, z, { cap, h: 2.6, cornice: true }); if (o.terrace && i === 1) { tub(m, q[2] - 5, q[3] - 5, z, 2.6, { tree: true }); tub(m, q[0] + 6, q[3] - 5, z, 2.6, { c: 'red:4.6' }); }
        }
        else ledge(m, ...q, z - 1, 2, 1.6, cap);
        q = next;
        if (o.style === 'ribbon') z = ribbons(m, q, z, Math.round((top - z - 3) / 11), { mat, glass: o.glass });
        else if (o.style === 'glass') {
            m.texels(1, () => m.box(q[0], q[1], z, q[2], q[3], top, o.glass, { top: FELT }));
            for (const s of SIDES) {
                const [a, b] = spanOf(s, q), n = Math.max(2, Math.round((b - a) / 13));
                wall(m, s, q, 0, z, () => { for (let j = 0; j <= n; j++) m.box(Math.max(a, a + ((b - a) * j) / n - 0.7), 0, 0, Math.min(b, a + ((b - a) * j) / n + 0.7), 1.1, top - z, mat); });
            }
            for (let y = z + 34; y < top - 10; y += 34) ledge(m, ...q, y, 1.6, 1.3, mat); z = top;
        }
        else { shaft(m, q, z, top, { mat, fill: o.fill ?? strip('stone:3'), bay: o.bay ?? 9, open: o.open }); for (let y = z + 40; y < top - 16; y += 44) ledge(m, ...q, y, 1.5, 1.1, cap); z = top; }
    });
    m.group('roof', 0.7);
    crowns[o.crown ?? 'flat'](m, q, z, { cap, mat, seed: w * 7 + z, turn: 'fan', ...o });
    if (o.sign) {
        const [s, ink, ground] = o.sign, [a, b] = spanOf(s, q), l = Math.min(22, (b - a) * 0.4); wall(m, s, q, (a + b) / 2, z - 13, () => m.box(-l, 0, 0, l, 1.8, 10, metal(ground), { front: script(ink, ground, { size: 4 }) }));
    }
    m.group('street', 0.5);
    if (o.awnings) for (const s of ['+y', '+x']) { const [a, b] = spanOf(s, r); wall(m, s, r, (a + b) / 2, 0, () => awning(m, -(b - a) / 2 + 4, (b - a) / 2 - 4, 16.6, 5, stripes(...o.awnings, 3), 2.4)); }
    else wall(m, '+y', r, r[0] + size(r, '+y') / 2, 0, () => {
        m.box(-10, 0, 14, 10, 5.4, 15.6, cap, { bevel: 0.4 });
        m.detail(() => { for (const x of [-9, 9]) m.beam([x, 0.4, 19], [x, 4.8, 15.4], 0.5, 0.5, IRON); m.box(-7, 5.4, 14.2, 7, 5.8, 15.4, script('gold:5.6', 'ink:4', { size: 1.4 })); });
    });
    K.downpipe(m, '-y', W - 10, 4, 1, 28); K.fusebox(m, '-x', 4, H - 20, 5); K.hydrant(m, W - 3.4, H - 3.4, 0.8); bin(m, 8, H - 3.6, 0.8, 'conifer:4');
    if (w > 2) { K.lamp(m, W - 3.4, 14, 0.8, 21, IRON, { side: '-x', reach: 3 }); tub(m, W * 0.5 + 16, H - 3.8, 0.8, 2.2, { c: 'red:4.6' }); tub(m, W * 0.5 - 16, H - 3.8, 0.8, 2.2, { c: 'red:4.6' }); }
    const top = o.tiers[o.tiers.length - 1][1]; m.hole(q[2], q[3] - 10, top - 22, 15).hole(q[0] + 10, q[3], top * 0.55, 13).hole(r[2] - 8, r[1] + 6, 26, 10).hole(q[0], q[1] + 8, top * 0.7, 12);
}, { men: 10, ruin: o.ruin ?? 'steel' });

// Low blocks of offices and flats: shops below, real windows above.
const block = (w, h, o) => structure(w, h, (m) => {
    const W = w * 40, H = h * 40, r = o.rect?.(W, H) ?? [6, 6, W - 10, H - 12], cap = o.cap ?? PALE, n = o.floors ?? 2, row = (s, l, p) => {
        const k = Math.max(1, Math.floor((size(r, s) - 5) / p)); return Array.from({ length: k }, (_, i) => l[i % l.length]).join(' ');
    }, front = (s) => { const k = Math.max(3, Math.floor((size(r, s) - 5) / 18)), l = Array(k).fill(o.ground ?? 's'); l[k >> 1] = 'D'; return l.join(' '); };
    m.group('base'); m.box(0.6, 0.6, 0, W - 0.6, H - 0.6, 0.8, o.paving ?? PAVE);
    m.group('house', 0.08);
    const z = storeys(m, r, 0.8, [17, ...Array(n - 1).fill(13)], o.wall, { '+y': [front('+y'), row('+y', o.up ?? 'w', o.pitch ?? 13)], '+x': [front('+x').replace('D', 's'), row('+x', o.up ?? 'w', o.pitch ?? 13)], '-y': [row('-y', 'wwg', 20), row('-y', 'w', 15)], '-x': [row('-x', 'w', 15)] }, { frame: metal('cream:5.8'), lintel: cap, band: cap, foot: S.concreteDark, door: metal('conifer:3.2'), margin: 2.5, w: 6.6, h: 7.6, sill: 3.2, lit: 0.36, garage: S.steel, box: o.box ?? 0, ...o.style });
    m.group('roof', 0.4); if (o.roof) o.roof(m, r, z); else { flatRoof(m, r, z, { cap, teeth: 5 }); clutter(m, r, z, { mat: o.wall, turn: 'fan', seed: w + h * 3, tank: o.tank }); }
    if (o.awnings) for (const s of ['+y', '+x']) { const [a, b] = spanOf(s, r); wall(m, s, r, (a + b) / 2, 0, () => awning(m, -(b - a) / 2 + 3, (b - a) / 2 - 3, 16.4, 6, stripes(...o.awnings, 3), 2.6)); }
    m.group('street', 0.6); o.more?.(m, r, z, W, H);
    K.lamp(m, W - 4, H - 4, 0.8, 21, IRON, { side: '-x', reach: 3 }); bin(m, 9, H - 4, 0.8, 'conifer:4'); K.hydrant(m, W - 4, 12, 0.8);
    for (const x of [0.34, 0.66]) tub(m, W * x, H - 5, 0.8, 2.6, { c: x < 0.5 ? 'red:4.6' : 'gold:5.4' }); K.downpipe(m, '-y', r[2] - 5, r[1], 1, z - 3);
    m.hole(r[2] - 10, r[3], z - 8, 12).hole(r[0] + 8, r[1] + 8, z - 4, 11).hole(r[2], r[1] + 14, 18, 9);
}, { men: o.men ?? 8, ruin: o.ruin ?? 'brick' });
// Row of columns with a pediment in front of a wall, in its frame: middle x = 0
export function portico(m, half, z0, high, { out = 12, n = 6, mat = LIME, pediment = 9, steps = 3 } = {}) {
    for (let i = 0; i < steps; i++) m.box(-half - 4 + i, 0, 0, half + 4 - i, out + 7 - i * 2, (z0 * (i + 1)) / steps, mat);
    for (let i = 0; i < n; i++) {
        const x = -half + 2.4 + ((half * 2 - 4.8) * i) / (n - 1); m.lathe(x, out - 2, [[2.3, z0], [2.3, z0 + 1], [1.7, z0 + 1.6], [1.45, z0 + high - 2], [2.2, z0 + high - 1], [2.2, z0 + high]], mat, { n: 9, smooth: true });
    }
    m.box(-half - 1, -2, z0 + high, half + 1, out + 1, z0 + high + 4, mat, { bevel: 0.4 });
    if (pediment) {
        m.extrude('y', [[-half - 2, z0 + high + 4], [half + 2, z0 + high + 4], [0, z0 + high + 4 + pediment]], -4, out + 2, mat, { sides: [mat, FELT, FELT] });
        m.detail(() => m.extrude('y', [[-half + 3, z0 + high + 5.2], [half - 3, z0 + high + 5.2], [0, z0 + high + 2.4 + pediment]], out + 2, out + 2.4, metal('stone:3.6')));
    }
}
const brickRed = brick('brick:4'), brickBrown = brick('wood:4.2'), brickPale = brick('sand:4.4'), DARKGLASS = M.glass('glass:2.4', { px: 6.5, py: 11, frame: 'steel:2.6', lit: 0.3 }), BLUEGLASS = M.glass('glass:3.8', { px: 6.5, py: 11, frame: 'steel:5', lit: 0.26 }), GREENGLASS = M.glass('teal:3.2', { px: 6.5, py: 11, frame: 'steel:4.6', lit: 0.26 }), GOLDGLASS = M.glass('gold:3', { px: 6.5, py: 11, frame: 'wood:2.6', lit: 0.3 });
const warehouse = (w, h, c) => structure(w, h, (m) => {
    const W = w * 40, H = h * 40, wide = w > h, r = wide ? [6, 6, W - 6, H - 26] : [6, 6, W - 26, H - 6], s = wide ? '+y' : '+x', along = wide ? 'x' : 'y', [a0, a1] = spanOf(s, r), wallOf = brick(c);
    m.group('base'); m.box(1, 1, 0, W - 1, H - 1, 1, M.apron('asphalt:4.8', { slab: 20, density: 1, mark: (u, v, x, y) => ((wide ? y - v : x - u) > 16 && (wide ? y - v : x - u) < 17.4 ? 'gold:5' : null) }));
    m.group('hall', 0.08);
    storeys(m, r, 1, [25], wallOf, { [s]: ['g w g g w g d'], [wide ? '-y' : '-x']: ['w w w w w w w w'], [wide ? '+x' : '+y']: ['w w w w'], [wide ? '-x' : '-y']: ['w g w'] }, { frame: metal('gun:3.4'), w: 8, h: 9, sill: 9, bars: [3, 3], lintel: PALE, foot: S.concreteDark, footHigh: 4, garage: metal('conifer:3.6'), door: S.steelDark, margin: 3 });
    m.group('roof', 0.35); const mid = wide ? (r[1] + r[3]) / 2 : (r[0] + r[2]) / 2; gabled(m, r, 26, 13, along, { roof: tin('steel:4.4', 5), wall: wallOf, trim: S.steelDark, over: 2, thick: 1.4, z0: 1 });
    const L = wide ? [r[0] + 16, mid - 7, r[2] - 16, mid + 7] : [mid - 7, r[1] + 16, mid + 7, r[3] - 16]; m.box(L[0], L[1], 36, L[2], L[3], 44, M.glass('glass:3', { px: 8, py: 8, frame: 'steel:3', lit: 0.4 }));
    m.gable(L[0], L[1], L[2], L[3], 44, 4, along, tin('steel:4.4', 5), S.steelDark, 1.4, 1);
    wall(m, s, r, (a0 + a1) / 2, 18, () => m.box(-26, 0, 0, 26, 1, 7, metal('conifer:3'), { front: script('gold:5.4', 'conifer:3', { size: 3.4 }) }));
    m.group('yard', 0.6); const at = (u, v) => (wide ? [u, r[3] + v] : [r[2] + v, u]); car(m, ...at(a0 + 20, 12), wide ? 0 : TAU / 4, 'red:3.6', 'van', 1); car(m, ...at(a1 - 30, 13), wide ? 0 : TAU / 4, 'teal:4', 'pickup', 1);
    for (const [u, v] of [[a0 + 52, 4], [a0 + 62, 5], [a0 + 56, 14]]) K.crate(m, ...at(u, v), 1, 8, 8, 7); K.pallet(m, ...at(a0 + 74, 5), 1, 9, 9);
    K.drums(m, ...at(a1 - 8, 14), 1, [[0, 0, metal('red:3.8')], [0, -4.2, metal('cloth:4')], [-4, 0]]); for (const u of [a0 + 40, a1 - 48]) K.lamp(m, ...at(u, 22), 1, 21, S.pipeDark, { side: wide ? '-y' : '-x' });
    m.hole(...at(a0 + (a1 - a0) * 0.3, 0), 18, 13).hole(...(wide ? [r[2] - 20, mid + 14] : [mid + 14, r[3] - 20]), 32, 12);
}, { men: 8, ruin: 'brick' });

export const newYork = {
    CITY01: block(3, 3, { floors: 4, wall: brickRed, up: 'wwb', box: 0.5, ground: 'w', more: (m, r) => { wall(m, '+x', r, 40, 0, () => { for (let z = 18; z < 50; z += 13) {
        m.box(-9, 0, z - 0.8, 9, 5.4, z, S.grille); K.rail(m, [[-9, 0.4], [-9, 5], [9, 5], [9, 0.4]], z, 4, IRON, { gap: 4.6 });
        if (z < 40) m.detail(() => { for (const x of [-1.4, 1.4]) m.beam([-5 + x, 2, z], [5 + x, 3.4, z + 12.6], 0.5, 0.5, IRON); });
    } }); } }),
    CITY02: block(4, 3, { floors: 4, wall: lime('cream:5.4'), up: 'b', pitch: 17, awnings: ['violet:4', 'white:6'], roof: (m, r, z) => { crowns.mansard(m, r, z, { cap: PALE, roof: tiles('violet:2.6') }); }, more: (m, r) => wall(m, '+y', r, (r[0] + r[2]) / 2, 18, () => board(m, -22, 22, 0, 7, script('gold:5.6', 'violet:2.4', { size: 3 }))) }),
    CITY03: block(3, 3, { floors: 3, wall: LIME, ground: 'W', style: { frame: metal('steel:3') } }),
    CITY04: block(4, 4, { floors: 3, wall: LIME, ground: 'w', rect: (W, H) => [8, 8, W - 12, H - 40], more: (m, r) => { wall(m, '+y', r, (r[0] + r[2]) / 2, 0, () => {
        portico(m, 48, 5, 32, { n: 8, out: 14, pediment: 12 }); m.detail(() => m.box(-40, 15, 37.4, 40, 15.6, 40.6, script('gold:5.6', 'cream:4', { size: 3.4, kind: 'masonry' })));
    }); } }),
    CITY05: block(4, 4, { floors: 4, wall: brickBrown, awnings: ['conifer:4', 'white:6'], roof: (m, r, z) => {
        flatRoof(m, r, z, { cap: PALE, teeth: 5 }); clutter(m, r, z, { turn: 'fan', seed: 5 }); m.part('globe', { pivot: [70, 70, z + 24] });
        m.ball(70, 70, z + 24, 13, M.make((o, s, t, w, h) => {
            const u = s / w, v = t / h, land = Math.sin(u * 13) + Math.sin(u * 7 + v * 9) + Math.cos(v * 11) > 0.6; M.set(o, land ? 'leaf:4.4' : 'cloth:4.6');
        }, { kind: 'none', edge: 0 }), { n: 20, rows: 12 });
        m.lathe(70, 70, [[14.4, z + 22], [15.4, z + 23], [15.4, z + 25], [14.4, z + 26]], metal('gold:4.8'), { n: 20, open: true, bottom: null }); m.part('roof');
        m.anim('globe', { kind: 'spin', part: 'globe', axis: [0, 0, 1], turnsPerSecond: 0.05 }); m.cyl(70, 70, z, z + 11, 9, 6, S.steelDark, { n: 12 });
    }, more: (m, r, z) => wall(m, '+y', r, (r[0] + r[2]) / 2, z - 10, () => board(m, -44, 44, 0, 9, script('ink:4', 'white:5.6', { size: 4 }))) }),
    CITY06: block(4, 4, { floors: 3, wall: brickRed, ground: 'g', tank: false, more: (m, r, z) => {
        const c = metal('red:3.8'), drink = M.paint('wood:1.6', { gloss: 0.8, kind: 'none' }); m.cyl(84, 80, z, z + 5, 13, 12, S.steelDark, { n: 16 });
        m.lathe(84, 80, [[10, z + 5], [11, z + 7], [11, z + 20], [9.4, z + 26], [10.6, z + 32], [10, z + 38], [5, z + 47], [3.4, z + 52], [3.4, z + 58]], M.bands(drink, [[18, 27, script('white:6.4', 'red:3.8', { size: 4 })]]), { n: 16, smooth: true });
        m.lathe(84, 80, [[4.4, z + 57], [4.4, z + 60], [3.6, z + 61.4]], c, { n: 12 }); wall(m, '+y', r, 60, z - 11, () => board(m, -34, 34, 0, 9, script('white:6.4', 'red:3.6', { size: 4 })));
        car(m, 126, 151, Math.PI, 'red:3.8', 'van', 0.8); for (const [x, y] of [[20, 151], [29, 151], [24, 143]]) K.crate(m, x, y - 4, 0.8, 7, 7, 5, wood('red:3.6'), OAK);
    } }),
    CACITY01: tower(4, 4, { wall: brickRed, tiers: [[0, 84], [[0, 0, 34, 34], 128]], fill: strip('brick:2.8'), awnings: ['red:4', 'white:6'], terrace: true, ruin: 'brick' }),
    CACITY02: tower(5, 4, { wall: LIME, tiers: [[0, 76], [[30, 0, 30, 30], 150]], crown: 'pyramid', awnings: ['conifer:4', 'white:6'] }),
    CACITY03: tower(3, 3, { wall: brickPale, tiers: [[0, 108]], fill: strip('sand:3'), awnings: ['cloth:4', 'white:6'], ruin: 'brick' }),
    CACITY04: tower(4, 4, { wall: S.steelLight, modern: true, style: 'glass', glass: BLUEGLASS, tiers: [[0, 64], [[0, 24, 40, 24], 146]], mast: 24, sign: ['+x', 'white:6.4', 'cloth:3.4'] }),
    CANEWY01: tower(4, 4, { wall: brickRed, tiers: [[0, 110], [14, 142], [26, 164]], fill: strip('brick:2.6'), awnings: ['conifer:4', 'white:6'], terrace: true, ruin: 'brick' }),
    CANEWY05: tower(2, 2, { wall: S.steelLight, modern: true, tiers: [[3, 330]], bay: 5, open: 0.5, fill: strip('steel:3.4', { floor: 9, share: 0.7, kind: 'metal' }), mast: 44, tank: false }),
    CANEWY06: tower(3, 3, { wall: LIME, tiers: [[0, 120], [10, 178], [20, 214]], crown: 'pyramid', fill: strip('stone:3.4') }),
    CANEWY07: tower(3, 3, { wall: LIME, tiers: [[0, 118], [[0, 0, 24, 24], 176]], crown: 'mansard' }),
    CANEWY08: tower(3, 3, { wall: stone('sand:4.6', 10, 6), tiers: [[0, 90], [12, 150], [24, 178]], crown: 'deco', fill: strip('sand:3') }),
    CANEWY10: tower(3, 2, { wall: brickBrown, tiers: [[0, 150], [9, 196]], fill: strip('wood:2.8'), awnings: ['gold:4.8', 'white:6'], ruin: 'brick' }),
    CANEWY11: tower(3, 2, { wall: brickRed, tiers: [[0, 144]], fill: strip('brick:2.8'), awnings: ['red:4', 'white:6'], ruin: 'brick' }),
    CANEWY12: tower(2, 3, { wall: brickPale, tiers: [[0, 118], [[0, 0, 0, 40], 150]], fill: strip('sand:3'), awnings: ['teal:4', 'white:6'], terrace: true, ruin: 'brick' }),
    CANEWY13: tower(3, 3, { wall: PALE, modern: true, style: 'ribbon', glass: DARKGLASS, tiers: [[0, 200]], mast: 20, sign: ['+y', 'white:6.4', 'red:3.6'] }),
    CANEWY14: tower(3, 3, { wall: S.steelDark, modern: true, style: 'glass', glass: GREENGLASS, tiers: [[0, 74], [12, 206]], sign: ['+x', 'gold:5.6', 'conifer:2.6'] }),
    CANEWY15: tower(3, 3, { wall: brickRed, tiers: [[0, 90], [[0, 34, 0, 0], 156]], fill: strip('brick:2.6'), crown: 'deco', cap: LIME, ruin: 'brick' }),
    CANEWY16: tower(2, 2, { wall: LIME, tiers: [[0, 150], [6, 196]], crown: 'spire', mast: 14 }),
    CANEWY17: tower(2, 2, { wall: brickBrown, tiers: [[0, 108]], fill: strip('wood:2.8'), awnings: ['conifer:4', 'white:6'], ruin: 'brick' }),
    CANEWY18: tower(2, 2, { wall: lime('blossom:3.8'), tiers: [[0, 112]], crown: 'mansard', fill: strip('cream:4.4'), awnings: ['violet:4', 'white:6'], ruin: 'brick' }),
    CANEWY20: warehouse(3, 5, 'brick:4'), CANEWY21: warehouse(5, 3, 'wood:4.4'),
    CANWY05: tower(4, 4, { wall: LIME, tiers: [[0, 74], [16, 150], [26, 232], [36, 262]], crown: 'spire', tip: S.steelLight, mast: 44, fill: strip('stone:3.6') }),
    CANWY09: tower(2, 3, { wall: S.steelLight, modern: true, style: 'glass', glass: DARKGLASS, tiers: [[0, 236]], mast: 22, tank: false }),
    CANWY22: tower(3, 3, { wall: brickRed, tiers: [[0, 108]], crown: 'mansard', roof: tiles('asphalt:3.2'), fill: strip('brick:2.8'), awnings: ['red:4', 'white:6'], ruin: 'brick' }),
    CANWY23: tower(3, 2, { wall: LIME, tiers: [[0, 124], [10, 206]], crown: 'deco', fill: strip('teal:2.8') }),
    CANWY24: tower(3, 3, { wall: PALE, modern: true, style: 'ribbon', glass: BLUEGLASS, tiers: [[0, 60], [[0, 0, 30, 0], 176]], sign: ['+x', 'white:6.4', 'cloth:3.2'] }),
    CANWY25: tower(3, 3, { wall: brickPale, tiers: [[0, 84], [16, 112]], fill: strip('sand:3'), awnings: ['gold:4.8', 'white:6'], terrace: true, ruin: 'brick' }),
    CANWY26: tower(5, 3, { wall: LIME, tiers: [[0, 96], [[22, 10, 22, 10], 172]], crown: 'mansard', fill: strip('stone:3.4') }),
    CASWST01: tower(2, 3, { wall: stone('sand:4.8', 9, 6), tiers: [[0, 140], [8, 206]], crown: 'pyramid', tip: tiles('terracotta:4'), fill: strip('terracotta:3.6') }),
};
newYork.CANEWY04 = liberty();
function liberty() {
    return structure(3, 3, (m) => {
        const c = COPPER, robe = M.cloth('teal:4', { fold: 0.42, pitch: 4.4, kind: 'none' }), cx = 60, cy = 60, granite = stone('sand:4.6', 11, 7);
        m.group('base');
        m.prism(Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU, q = i & 1 ? 48 : 59; return [cx + Math.cos(a) * q, cy + Math.sin(a) * q]; }), 0, 14, stone('stone:4', 12, 7), { taper: 0.96, top: S.slab });
        m.lathe(cx, cy, [[41, 14], [40, 15]], M.grass('field:4'), { n: 22 });
        m.group('plinth', 0.15); m.box(28, 28, 14, 92, 92, 22, granite, { bevel: 1 }); m.box(36, 36, 22, 84, 84, 64, granite, { bevel: 0.8 });
        for (const s of SIDES) wall(m, s, [36, 36, 84, 84], 60, 28, () => {
            for (const x of [-12, -4, 4, 12]) m.box(x - 1.8, -3, 0, x + 1.8, 0.2, 24, S.dark); for (const x of [-16, -8, 0, 8, 16]) m.lathe(x, 1.4, [[1.5, 0], [1.3, 22], [1.8, 24]], granite, { n: 7 });
            m.box(-7, 0, -6, 7, 1, -1, script('gold:5', 'sand:3.6', { size: 1.6, kind: 'masonry' }));
        });
        ledge(m, 36, 36, 84, 84, 54, 3, 2.4, granite); ledge(m, 36, 36, 84, 84, 61, 3, 3, granite); K.rail(m, [[34, 34], [86, 34], [86, 86], [34, 86], [34, 34]], 64, 4, S.steelDark, { gap: 9 });
        m.group('statue', 0.4); m.push().move(cx, cy, 64).rotZ(TAU / 8);
        m.loft([[15, 13, 0], [14, 12, 10], [12, 10.4, 30], [10.4, 9, 48], [10, 8, 58], [12, 8.4, 70], [11, 7, 76], [5, 4.6, 80]].map(([a, b, z], j) => Array.from({ length: 16 }, (_, i) => {
            const t = (i / 16) * TAU, f = 1 + (i & 1 ? 0.07 : -0.05) * (1 - j / 9); return [Math.cos(t) * b * f + (j > 4 ? 0.6 : 0), Math.sin(t) * a * f, z];
        })), robe, { crease: 26 });
        m.loft([[[3, -11, 66], [8, -9, 62], [9.4, 8, 24], [4, 10, 24]], [[1, -11.4, 72], [6, -10, 69], [12, 6, 28], [6, 12, 30]]].map((q) => q), robe, { crease: 1 });
        m.lathe(0.6, 0, [[3, 78], [2.6, 82], [4.4, 85], [5, 90], [4.4, 95], [2.4, 97.4], [0, 98]], c, { n: 12, smooth: true }); m.ball(-1.6, 0, 91, 5, c, { n: 10, rows: 7 }); m.box(4.6, -0.7, 88, 6.2, 0.7, 91, c);
        m.detail(() => { for (const s of [-1, 1]) m.box(4.6, s * 1.9 - 0.8, 91.4, 5.4, s * 1.9 + 0.8, 92.2, M.paint('teal:2', { kind: 'none' })); });
        m.lathe(0.4, 0, [[5.6, 94], [6, 97]], c, { n: 12, open: true, bottom: null });
        for (let i = 0; i < 7; i++) { const a = -TAU / 4 + (i / 6) * (TAU / 2); m.rod([0.4 + Math.cos(a) * 5.4, Math.sin(a) * 5.4, 96], [0.4 + Math.cos(a) * 12, Math.sin(a) * 12, 101.4], 1, c, { n: 5, r1: 0.1 }); }
        // Arm with the torch, arm with the tablet
        m.pipe([[0, 11, 73], [1.4, 15, 80], [2.4, 14.6, 92], [2.6, 14.4, 108]], 3, robe, { n: 8 }); m.rod([2.6, 14.4, 104], [2.6, 14.4, 114], 2.2, c, { n: 8 });
        m.lathe(2.6, 14.4, [[1.4, 112], [1.8, 118], [4.6, 121], [4.6, 122.6]], c, { n: 10 });
        m.lathe(2.6, 14.4, [[2.4, 122.6], [3.4, 126], [2, 130], [0, 135]], M.paint('gold:5.6', { gloss: 0.7, kind: 'none' }), { n: 8, smooth: true }); m.pipe([[0, -11, 73], [4, -15, 62], [9, -13, 57]], 3, robe, { n: 8 });
        m.push().move(8.4, -12.6, 58).rotY(-0.24).rotZ(-0.3); m.box(-1.2, -5.4, -7, 1.2, 5.4, 11, c, { bevel: 0.5 }); m.pop();
        for (const s of [-1, 1]) m.box(8, s * 4 - 2, 0, 14.6, s * 4 + 2, 2, c, { bevel: 0.6 }); m.pop(); m.point('lamp', cx - 8.4, cy + 12, 190);
        m.group('park', 0.7); for (const [x, y] of [[14, 60], [60, 108], [108, 58], [60, 12]]) smallTree(m, x, y, 26, 6);
        for (const a of [0.4, 1.96, 3.5, 5.1]) K.spotlight(m, cx + 37 * Math.cos(a), cy + 37 * Math.sin(a), 15, [-Math.cos(a), -Math.sin(a), 1.4], 1.6); K.stairs(m, 53, 92, 14, 22, 14, '+y', granite);
        m.hole(84, 76, 46, 10).hole(66, 70, 108, 6);
    });
}

const palm = (m, x, y, h = 32) => {
    const trunk = M.planks('wood:4.4', { pw: 2, dir: 1, nails: false }); m.pipe([[x, y, 0], [x + 1, y, h * 0.5], [x + 3, y + 1, h]], 1.2, trunk, { n: 6 }); const before = m.wind; m.sway(0.5);
    for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + x, c = Math.cos(a), s = Math.sin(a), P = (r, z, w) => [[x + 3 + c * r - s * w, y + 1 + s * r + c * w, h + z], [x + 3 + c * r + s * w, y + 1 + s * r - c * w, h + z]];
        const rows = [P(0.4, 0.4, 0.6), P(5, 3, 2.2), P(10, 1, 2), P(13.4, -4.6, 0.3)];
        for (let k = 0; k < 3; k++) m.poly([rows[k][0], rows[k][1], rows[k + 1][1], rows[k + 1][0]], [c * 0.2, s * 0.2, 1], M.leaves('leaf:4.4', { size: 1.1 }));
    }
    m.sway(before);
};
export { palm };
const pool = (m, x0, y0, x1, y1, z) => {
    m.box(x0 - 2, y0 - 2, z, x1 + 2, y1 + 2, z + 1, S.concreteLight);
    m.poly([[x0, y0, z + 1.05], [x1, y0, z + 1.05], [x1, y1, z + 1.05], [x0, y1, z + 1.05]], [0, 0, 1], M.make((o, s, t, w, h, X, Y, Z) => M.set(o, 'teal:4.8', 0.9 + M.H(X / 3 + Y / 9, Y / 2, 3) * 0.24), { gloss: 0.8, kind: 'none', edge: 0 }));
};
// Hotel by the beach: rounded corners, eyebrows over the windows, a fin with the name in light.
const beachHotel = (w, h, { floors, c, trim, neon, wing }) => structure(w, h, (m) => {
    const W = w * 40, H = h * 40, deep = h > 2 ? H - 62 : H - 14, r = [5, 5, W - 12, 5 + deep], mat = lime(c), t = metal(trim), n = Math.floor((r[2] - r[0]) / 15), k = Math.max(2, Math.floor(deep / 15));
    m.group('base'); m.box(0.6, 0.6, 0, W - 0.6, H - 0.6, 0.8, M.apron('sand:5', { slab: 14, density: 1, kind: 'masonry' }));
    m.group('house', 0.08);
    const front = Array(n).fill('s'); front[n >> 1] = 'D';
    const z = storeys(m, r, 0.8, [17, ...Array(Math.min(floors, 3) - 1).fill(13)], mat, { '+y': [front.join(' '), Array(n).fill('W').join(' ')], '+x': [Array(k).fill('s').join(' '), Array(k).fill('b').join(' ')], '-y': [Array(n).fill('w').join(' ')], '-x': [Array(k).fill('w').join(' ')] }, { frame: metal('white:6'), door: S.glassDark, band: t, foot: S.concreteDark, margin: 3, w: 6.4, h: 7, sill: 3.6, lit: 0.36, slab: t, rail: metal('white:5.6'), bars: [2, 1] });
    let top = z;
    if (floors > 3) top = ribbonsWithBalconies(m, r, z, floors - 3, mat, t);
    m.group('roof', 0.5); flatRoof(m, r, top, { cap: t, h: 3 }); clutter(m, r, top, { mat, tank: false, turn: 'fan', seed: w * floors });
    const x = r[2] - 24, high = top + 26; m.box(x - 5, r[3] - 3, 17, x + 5, r[3] + 3, high, mat, { bevel: 1 }); for (const q of [-3, 0, 3]) m.box(x + q - 0.7, r[3] + 3, 17, x + q + 0.7, r[3] + 4, high + (q ? 3 : 8), t);
    m.push().move(x, r[3], high - 7); for (let i = 0; i < 5; i++) m.box(5, -1.4, -i * 7.4, 11, 1.4, 6 - i * 7.4, S.steelDark, { front: script(neon, 'ink:4', { size: 2.4 }), back: script(neon, 'ink:4', { size: 2.4 }) }); m.pop();
    m.detail(() => { for (const y of [0.32, 0.68]) m.box(r[0] + 2, r[3] - 0.2, top * y, x - 6, r[3] + 0.6, top * y + 1.2, lit(neon.startsWith('red') ? 'red' : 'tesla')); });
    wall(m, '+y', r, r[0] + (r[2] - r[0]) / 2, 0, () => { m.box(-13, 0, 15, 13, 9, 17, t, { bevel: 0.5 }); for (const q of [-11, 11]) m.rod([q, 8, 0.8], [q, 8, 15], 0.7, metal('white:6'), { n: 6 }); });
    m.group('garden', 0.6);
    if (h > 2) {
        pool(m, 20, r[3] + 18, W * 0.56, H - 14, 0.8); for (const q of [0.66, 0.84]) parasol(m, W * q, r[3] + 26, 0.8, trim);
        for (const q of [0.62, 0.72, 0.82]) { m.box(W * q, H - 18, 0.8, W * q + 4, H - 7, 2.4, stripes(trim, 'white:6', 1.6)); m.box(W * q, H - 20, 2, W * q + 4, H - 17, 5, stripes(trim, 'white:6', 1.6)); }
        palm(m, 10, r[3] + 14, 34); palm(m, W - 14, r[3] + 12, 30); palm(m, W - 12, H - 14, 36);
    }
    else { palm(m, 14, H - 6, 32); palm(m, W - 7, H - 9, 36); palm(m, W * 0.5 + 24, H - 5, 28); } if (wing) car(m, W - 34, H - 8, 0, 'red:4', 'sedan', 0.8);
    hedge(m, 4, H - 3, W * 0.36, H - 0.8, 4); m.hole(r[2] - 12, r[3], top - 16, 13).hole(r[0] + 10, r[3], top * 0.5, 11).hole(r[0] + 6, r[1] + 6, top - 6, 11);
}, { men: 10, ruin: 'stone' });
function ribbonsWithBalconies(m, r, z, n, mat, trim) {
    const front = strip('white:5', { floor: 9.4, share: 1, glass: 'glass:3', lit: 0.36 });
    m.texels(1, () => {
        for (let i = 0; i < n; i++) {
            const y = z + i * 12; m.box(r[0], r[1], y, r[2], r[3], y + 3, mat); m.box(r[0], r[1], y + 3, r[2] - 3, r[3] - 3, y + 12, mat, { front, side: front });
            m.box(r[0] - 0.3, r[1] - 0.3, y - 0.6, r[2] + 1.6, r[3] + 1.6, y + 0.8, trim);
        }
        m.box(r[0], r[1], z + n * 12, r[2], r[3], z + n * 12 + 3, mat, { top: FELT });
    });
    m.detail(() => { for (let i = 0; i < n; i++) {
        const y = z + i * 12 + 0.8; K.rail(m, [[r[0] + 1, r[3] + 1.2], [r[2] + 1.2, r[3] + 1.2], [r[2] + 1.2, r[1] + 1]], y, 5, metal('white:5.8'), { gap: 9 }); const k = Math.round((r[2] - r[0]) / 24);
        for (let j = 1; j < k; j++) m.box(r[0] + ((r[2] - r[0]) * j) / k - 0.6, r[3] - 3, y + 2, r[0] + ((r[2] - r[0]) * j) / k + 0.6, r[3], y + 11, mat);
    } });
    return z + n * 12 + 3;
}
// Quarter of the ring of the stadium; k = which of the eight places around the field
const STANDS = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]];
const stadium = (k) => structure(4, 4, (m) => {
    // The field lies in the middle of 3 x 3 pieces of 160 units; this piece is cut out of the round ring.
    const [i, j] = STANDS[k], ox = 240 - i * 160, oy = 240 - j * 160, corner = !(k & 1), a0 = Math.atan2(80 - oy, 80 - ox), half = corner ? 0.4636 : 0.3217 * 1.02 + 0.142, n = corner ? 10 : 8, P = (r, t) => [ox + Math.cos(a0 + t) * r, oy + Math.sin(a0 + t) * r], clampTo = ([x, y]) => [Math.max(0, Math.min(160, x)), Math.max(0, Math.min(160, y))];
    const arc = (r) => Array.from({ length: n + 1 }, (_, q) => clampTo(P(r, -half + (2 * half * q) / n))), conc = M.concrete('cream:5', { px: 18, py: 12, kind: 'masonry' }), seats = (c) => M.make((o, s, t) => {
        const v = M.mod(t, 4); M.set(o, v < 2 ? c : 'stone:4', v < 2 && M.mod(s, 2.4) < 0.5 ? 0.76 : 1);
        if (v > 2 && M.H(s / 2.4, t / 4, 3) > 0.4) M.set(o, ['red:4', 'white:5', 'cloth:4', 'gold:4.6', 'skin:4'][Math.floor(M.H(s / 2.4, t / 4, 8) * 5)]);
    }, { kind: 'none', edge: 0 });
    const band = (r0, z0, r1, z1, mat, up) => {
        const A = arc(r0), B = arc(r1);
        for (let q = 0; q < n; q++) {
            const mid = P(1, -half + (2 * half * (q + 0.5)) / n), d = [ox - mid[0], oy - mid[1]];
            m.poly([[...A[q], z0], [...A[q + 1], z0], [...B[q + 1], z1], [...B[q], z1]], up ? [d[0] * (z1 - z0), d[1] * (z1 - z0), Math.abs(r1 - r0) + 0.01] : [-d[0], -d[1], 0], mat, [[(q * r0 * 2 * half) / n, 0], [((q + 1) * r0 * 2 * half) / n, 0], [((q + 1) * r0 * 2 * half) / n, Math.hypot(r1 - r0, z1 - z0)], [(q * r0 * 2 * half) / n, Math.hypot(r1 - r0, z1 - z0)]], [r0 * 2 * half, Math.hypot(r1 - r0, z1 - z0)]);
        }
    };
    m.group('base'); m.box(0, 0, 0, 160, 160, 0.8, PAVE); m.group('stands', 0.1);
    m.texels(1, () => {
        band(112, 5, 152, 28, seats('red:3.8'), true); band(112, 0.8, 112, 5, metal('conifer:3.6'), false); const inner = arc(112);
        for (let q = 0; q < n; q++) m.poly([[...inner[q + 1], 0.8], [...inner[q], 0.8], [...inner[q], 5], [...inner[q + 1], 5]], [ox - inner[q][0], oy - inner[q][1], 0], M.bands(metal('conifer:3.6'), [[1, 3.4, script('white:6', 'cloth:3', { size: 3 })]]));
        const back = arc(152), front = arc(150);
        for (let q = 0; q < n; q++) m.poly([[...front[q + 1], 28], [...front[q], 28], [...front[q], 46], [...front[q + 1], 46]], [ox - back[q][0], oy - back[q][1], 0], strip('cream:4.6', { floor: 18, share: 0.7, lit: 0.6 }));
        band(148, 46, 196, 80, seats('cloth:4'), true); band(148, 44, 148, 46, conc, false); band(200, 0.8, 200, 84, strip('cream:4', { floor: 17, share: 0.6 }), false);
        const top = arc(196), out = arc(200);
        for (let q = 0; q < n; q++) {
            m.poly([[...top[q + 1], 80], [...top[q], 80], [...top[q], 84], [...top[q + 1], 84]], [ox - top[q][0], oy - top[q][1], 0], conc);
            m.poly([[...top[q], 84], [...top[q + 1], 84], [...out[q + 1], 84], [...out[q], 84]], [0, 0, 1], conc);
        }
    });
    // Arches of the crown and piers outside
    for (let q = 0; q <= n; q++) {
        const t = -half + (2 * half * q) / n, [x, y] = P(202, t); if (x < 1 || y < 1 || x > 159 || y > 159) continue; const c = Math.cos(a0 + t), s = Math.sin(a0 + t); m.beam([x, y, 0.8], [x, y, 86], 3.4, 3.4, conc);
        if (q < n) {
            const [x1, y1] = clampTo(P(202, t + (2 * half) / n));
            m.pipe([[x, y, 86], [x * 0.75 + x1 * 0.25, y * 0.75 + y1 * 0.25, 93], [(x + x1) / 2, (y + y1) / 2, 95.4], [x * 0.25 + x1 * 0.75, y * 0.25 + y1 * 0.75, 93], [x1, y1, 86]], 1.4, conc, { n: 5 });
        }
        m.detail(() => m.box(x + c * 2 - 1, y + s * 2 - 1, 14, x + c * 2 + 1, y + s * 2 + 1, 18, S.lamp));
    }
    if (corner) {
        const [x, y] = P(180, 0); pylon(m, x, y, 66, 128, 9, 5, S.steelLight, { frames: 3 }); const d = [ox - x, oy - y], l = Math.hypot(...d); m.push().move(x, y, 134).rotZ(Math.atan2(d[1], d[0])).rotY(0.3);
        m.box(-1, -14, -7, 1, 14, 7, S.steelDark); m.detail(() => { for (let u = -11; u <= 11; u += 5.5) for (const v of [-4, 0.4, 4.6]) m.box(1, u - 1.8, v - 1.6, 1.8, u + 1.8, v + 1.6, S.lamp); }); m.pop();
        m.point('lamp', x + (d[0] / l) * 4, y + (d[1] / l) * 4, 134);
    }
    // The grass comes in at the inner corner or side
    const lawn = M.make((o, s, t, w, h, X, Y) => {
        const r = Math.hypot(X - ox, Y - oy); M.set(o, r > 104 ? 'terracotta:4.4' : Math.floor((X + i * 160 + Y + j * 160) / 13) & 1 ? 'field:4.4' : 'field:5'); if (Math.abs(r - 104) < 0.8) M.set(o, 'white:6');
    }, { kind: 'none', edge: 0 }), inner = arc(112), far = corner ? [i ? 0 : 160, j ? 0 : 160] : null;
    m.texels(1, () => m.poly([...inner, ...(corner ? [far] : [[i === 1 ? (inner[n][0] > 80 ? 160 : 0) : i ? 0 : 160, j === 1 ? (inner[n][1] > 80 ? 160 : 0) : j ? 0 : 160], [i === 1 ? (inner[0][0] > 80 ? 160 : 0) : i ? 0 : 160, j === 1 ? (inner[0][1] > 80 ? 160 : 0) : j ? 0 : 160]])].map(([x, y]) => [x, y, 0.9]), [0, 0, 1], lawn));
});

export const states = {
    CATEXS01: tower(2, 2, { wall: stone('sand:4.8', 9, 6), tiers: [[0, 124], [8, 146]], crown: 'pyramid', tip: tiles('terracotta:4'), fill: strip('terracotta:3.4') }),
    CATEXS03: tower(3, 3, { wall: S.steelLight, modern: true, style: 'glass', glass: GOLDGLASS, tiers: [[0, 58], [10, 164]], sign: ['+y', 'white:6.4', 'red:3.6'] }), CATEXS04: tower(3, 3, { wall: stone('sand:5', 9, 6), tiers: [[0, 108], [14, 180]], crown: 'deco', fill: strip('sand:3.2') }), CATEXS05: tower(3, 3, { wall: PALE, modern: true, style: 'ribbon', glass: GREENGLASS, tiers: [[0, 160]], mast: 18 }),
    CATEXS06: block(3, 3, { floors: 4, wall: lime('sand:5'), awnings: ['terracotta:4', 'cream:6'], roof: (m, r, z) => { flatRoof(m, r, z, { cap: tiles('terracotta:4'), h: 4 }); clutter(m, r, z, { turn: 'fan', seed: 3, tank: false }); } }), CATEXS07: tower(3, 3, { wall: brickPale, tiers: [[0, 98]], crown: 'mansard', roof: tiles('terracotta:4'), fill: strip('sand:3'), awnings: ['teal:4', 'white:6'], ruin: 'brick' }), CATEXS08: block(2, 3, { floors: 4, wall: lime('orange:5'), up: 'wwb', awnings: ['conifer:4', 'white:6'] }),
    CATEXS02: alamo(),
    CACHIG01: tower(3, 2, { wall: brickRed, tiers: [[0, 146]], fill: strip('brick:2.6'), awnings: ['conifer:4', 'white:6'], ruin: 'brick' }), CACHIG02: tower(2, 3, { wall: brickBrown, tiers: [[0, 146]], fill: strip('wood:2.6'), awnings: ['red:4', 'white:6'], ruin: 'brick' }),
    CACHIG03: tower(3, 2, { wall: S.steelDark, modern: true, style: 'ribbon', glass: DARKGLASS, tiers: [[0, 196]], mast: 24, sign: ['+y', 'white:6.4', 'ink:4'] }), CACHIG04: diamond(), CACHIG05: bundled(), CACHIG06: waterTower(),
    CASTL01: tower(4, 4, { wall: brickRed, tiers: [[0, 84], [20, 112]], fill: strip('brick:2.8'), awnings: ['gold:4.8', 'white:6'], terrace: true, ruin: 'brick' }), CASTL02: tower(4, 4, { wall: LIME, tiers: [[0, 70], [[0, 0, 60, 0], 114]], crown: 'mansard', awnings: ['cloth:4', 'white:6'], terrace: true }), CASTL03: tower(4, 4, { wall: PALE, modern: true, style: 'ribbon', glass: BLUEGLASS, tiers: [[0, 48], [[0, 30, 30, 0], 96]], sign: ['+x', 'white:6.4', 'red:3.6'] }), CASTL04: arch(),
    ...Object.fromEntries([...'ABCDEFGH'].map((c, k) => [`CASTL05${c}`, stadium(k)])),
    CAMIAM01: beachHotel(4, 2, { floors: 13, c: 'white:5.8', trim: 'teal:4.4', neon: 'teal:6' }), CAMIAM02: beachHotel(4, 2, { floors: 13, c: 'blossom:4.4', trim: 'white:6', neon: 'red:5' }), CAMIAM03: beachHotel(2, 3, { floors: 9, c: 'gold:5.8', trim: 'orange:4.4', neon: 'gold:6' }), CAMIAM05: beachHotel(3, 4, { floors: 5, c: 'teal:5', trim: 'white:6', neon: 'blossom:6', wing: true }), CAMIAM06: beachHotel(4, 4, { floors: 5, c: 'blossom:4.6', trim: 'teal:4.4', neon: 'teal:6', wing: true }), CAMIAM07: beachHotel(4, 4, { floors: 6, c: 'white:5.8', trim: 'red:4.2', neon: 'red:5', wing: true }),
    // Hut of the life guards on stilts
    CAMIAM04: structure(1, 1, (m) => {
        const c = clapOf('gold:5'), r = [8, 8, 28, 28]; m.group('hut'); for (const x of [9, 27]) for (const y of [9, 27]) m.box(x - 1, y - 1, 0, x + 1, y + 1, 10, TRIM); m.box(5, 5, 9, 34, 34, 10.6, boards('white:5.6', 2.5));
        storeys(m, r, 10.6, [12], c, { '+y': ['W'], '+x': ['d'], '-x': ['W'], '-y': ['w'] }, { w: 5.6, h: 5.6, sill: 4, corner: TRIM, door: wood('red:3.8') }); m.hip(8, 8, 28, 28, 22.6, 8, wood('red:3.8'), 3.4);
        K.rail(m, [[33.4, 16], [33.4, 33.4], [5.6, 33.4], [5.6, 6]], 10.6, 4.6, TRIM, { gap: 5 }); for (let i = 0; i < 6; i++) m.box(33 + i * 1.2 - 1, 7, 9 - i * 1.7, 35 + i * 1.2 - 0.6, 14, 10 - i * 1.7, TRIM);
        m.rod([7, 7, 10], [7, 7, 40], 0.5, S.pipe, { n: 5 }); m.part('flag', { pivot: [7, 7, 36] }); m.push().move(7, 7, 0).rotZ(-TAU / 8).flag(0, 0, 40, 11, 7, metal('red:4.2'), { depth: 1.4 }).pop(); m.part('hut');
        m.detail(() => {
            m.lathe(31.6, 24, [[2.4, 13], [3.2, 13.6], [2.4, 14.2]], stripes('red:4', 'white:6', 2), { n: 10, open: true, bottom: null }); m.box(14, 33.6, 11, 22, 34.4, 14, script('red:4', 'white:6', { size: 1.4 }));
        });
        m.hole(26, 26, 18, 6);
    }, { men: 3, ruin: 'wood' }),
    // White memorial over the water: a bridge that sags in the middle
    CAMIAM08: structure(3, 1, (m) => {
        const w = lime('white:6'), P = (x) => 21 - Math.sin((x - 6) / 108 * Math.PI) * 6.4; m.group('hall'); m.box(4, 8, 0, 116, 32, 5, S.concreteLight, { bevel: 0.6 });
        const xs = Array.from({ length: 13 }, (_, i) => 6 + i * 9), low = xs.map((x) => [x, 9 + (21 - P(x)) * 0.2]), up = xs.map((x) => [x, P(x) + 6]).reverse(); m.extrude('y', [...low, ...up], 9, 31, w);
        for (const y of [9, 31]) for (let i = 1; i < 12; i++) if (i > 3 && i < 9) { const x = 6 + i * 9; m.box(x - 6, y - (y < 20 ? 0.4 : -0.1), 11, x - 1, y + (y < 20 ? -0.1 : 0.4), P(x) + 1, S.glassDark); }
        for (const x of [10, 60, 110]) m.box(x - 3, 11, 5, x + 3, 29, 10, w); m.rod([60, 20, 18], [60, 20, 62], 0.8, S.pipe, { n: 6 }); m.part('flag', { pivot: [60, 20, 56] });
        m.push().move(60, 20, 0).rotZ(-TAU / 8).flag(0.6, 0, 61.6, 20, 12, M.make((o, s, t, a, b) => M.set(o, s < a * 0.42 && t > b * 0.46 ? 'cloth:3' : Math.floor((t / b) * 7) & 1 ? 'white:6.2' : 'red:4'), { kind: 'none', edge: 0 }), { depth: 2 }).pop();
        m.part('hall'); K.rail(m, [[5, 31.4], [115, 31.4]], 5, 4, S.steelLight, { gap: 11 }); m.hole(74, 31, 14, 7);
    }, { ruin: 'stone' }),
};
function clapOf(c) { return M.planks(c, { pw: 2.4, dir: 1, nails: false, gap: 0.72, kind: 'wood' }); }
// Old mission: church with the curved gable, long barracks and a walled yard
function alamo() {
    return structure(4, 4, (m) => {
        const s = stone('sand:4.8', 7, 4), d = stone('sand:4', 7, 4), church = [14, 14, 74, 70];
        m.group('base'); m.box(2, 2, 0, 158, 158, 0.8, M.apron('sand:4.8', { slab: 16, density: 1 }));
        m.group('church', 0.1); storeys(m, [church[0], church[1], church[2], church[3] - 2], 0.8, [30], s, { '+x': ['w w w'], '-x': ['w w w'], '-y': ['w w'] }, { w: 5, h: 8, sill: 12, frame: d, lit: 0.5, foot: d });
        m.extrude('x', [[14, 30.8], [68, 30.8], [68, 32], [55, 37.6], [41, 39.4], [27, 37.6], [14, 32]], 16, 72, tin('stone:4', 5), { end: s });
        // Front with the famous outline, door between columns, niches
        m.extrude('y', [[12, 0.8], [76, 0.8], [76, 33], [68, 33], [66, 36], [60, 36.4], [57, 41], [52, 45], [44, 46.6], [36, 45], [31, 41], [28, 36.4], [22, 36], [20, 33], [12, 33]], 66, 72, s, { bevel: 0.6 });
        m.box(10.6, 65, 31.4, 77.4, 73, 33.4, d, { bevel: 0.4 });
        wall(m, '+y', [12, 14, 76, 72], 44, 0.8, () => {
            m.box(-6, -0.6, 0, 6, 0.3, 13, wood('wood:3')); m.box(-7.6, 0, 13, 7.6, 1.6, 16, d, { bevel: 0.4 });
            for (const x of [-11, 11]) {
                m.lathe(x, 1.4, [[2, 0], [2, 1.4], [1.4, 2], [1.3, 16], [2, 17], [2, 18.4]], s, { n: 8 }); m.lathe(x + Math.sign(x) * 7, 1.4, [[2, 0], [2, 1.4], [1.4, 2], [1.3, 16], [2, 17], [2, 18.4]], s, { n: 8 });
                m.box(x + Math.sign(x) * 3.5 - 1.7, -0.3, 4, x + Math.sign(x) * 3.5 + 1.7, 0.3, 12, S.dark);
            }
            m.box(-20.6, 0, 18.4, 20.6, 3.4, 20.4, d, { bevel: 0.4 }); for (const x of [-14, 0, 14]) m.box(x - 2.4, -0.3, 23, x + 2.4, 0.4, 30, x ? S.dark : lit('window'));
        });
        m.group('barracks', 0.3); const b = [92, 20, 140, 112];
        storeys(m, b, 0.8, [16], s, { '-x': ['w d w w d w'], '+x': ['w w w w w'], '+y': ['w w'], '-y': ['w w'] }, { w: 5, h: 6.4, sill: 5, frame: OAK, door: wood('wood:3'), foot: d });
        flatRoof(m, b, 16.8, { cap: d, h: 3, cornice: false }); m.extrude('y', [[78, 11], [92, 15], [92, 16.4], [78, 12.4]], 20, 112, tiles('terracotta:4'));
        for (let y = 24; y <= 108; y += 14) m.box(79, y - 1, 0.8, 81, y + 1, 11.6, OAK); m.detail(() => { for (let y = 26; y < 110; y += 10) m.rod([138, y, 14], [143, y, 14], 0.8, OAK, { n: 5 }); });
        m.group('yard', 0.5); for (const [x0, y0, x1, y1] of [[8, 146, 58, 151], [80, 146, 152, 151], [147, 112, 152, 146], [8, 74, 13, 146]]) m.box(x0, y0, 0, x1, y1, 12, s, { top: d });
        for (const x of [58, 80]) { m.box(x - 4, 145, 0, x + 4, 152, 19, s, { top: d }); m.prism([[x - 5, 144], [x + 5, 144], [x + 5, 153], [x - 5, 153]], 19, 23, d, { taper: 0.2 }); } m.box(62, 147, 15, 76, 150, 18, OAK);
        for (const [x, y] of [[30, 100], [70, 118], [120, 130]]) crownTree(m, x, y); K.barrel(m, 42, 60, 134, 7, 1.6, { brake: false });
        for (const y of [129, 139]) m.push().move(46, y, 4.4).rotX(TAU / 4).lathe(0, 0, [[4.4, -0.7], [4.4, 0.7]], OAK, { n: 12, top: OAK }).pop(); m.beam([32, 134, 1.6], [46, 134, 5.4], 2, 2, OAK); bench(m, 100, 132, 0.8, 0);
        m.rod([112, 126, 0.8], [112, 126, 54], 0.8, TRIM, { n: 6 }); m.part('flag', { pivot: [112, 126, 48] });
        m.push().move(112, 126, 0).rotZ(-TAU / 8).flag(0.6, 0, 53.6, 22, 14, M.make((o, u, v, a, h) => M.set(o, u < a * 0.33 ? (Math.hypot(u - a * 0.165, v - h / 2) < h * 0.17 ? 'white:6.4' : 'cloth:3') : v > h / 2 ? 'white:6.4' : 'red:4'), { kind: 'none', edge: 0 }), { depth: 2 }).pop();
        m.part('yard');
        m.hole(62, 72, 28, 10).hole(120, 112, 10, 9).hole(74, 30, 26, 9);
    }, { men: 10, ruin: 'stone' });
}
const crownTree = (m, x, y, h = 24) => smallTree(m, x, y, h, 8);
// Tower whose top is cut off at a slant, two halves with a slot between them
function diamond() {
    return structure(2, 2, (m) => {
        const w = lime('white:6'), g = strip('white:5.4', { floor: 9, share: 0.5, glass: 'glass:2.6' }), top = 176; m.group('base'); m.box(0.6, 0.6, 0, 79.4, 79.4, 0.8, PAVE);
        m.group('foot', 0.06);
        storeys(m, [8, 8, 72, 72], 0.8, [17, 12], w, { '+y': ['s D s', 'w w w w'], '+x': ['s s s', 'w w w w'], '-y': ['w w w'], '-x': ['w w w'] }, { frame: S.steelLight, door: S.glassDark, foot: S.concreteDark, margin: 3 });
        m.group('tower', 0.2);
        m.texels(1, () => {
            const half = (s) => {
                const q = [[40 + s * 32, 40 - s * 32], [40 + s * 32, 40 + s * 32], [40 - s * 32, 40 + s * 32]].map(([x, y]) => [x + s * 0.8, y + s * 0.8]), hi = (x, y) => top + (80 - x - y) * 0.86; const [a, b, c] = q;
                for (const [p, r, n] of [[a, b, [s, 0, 0]], [b, c, [0, s, 0]], [c, a, [-s, -s, 0]]]) {
                    const l = Math.hypot(r[0] - p[0], r[1] - p[1]);
                    m.poly([[...p, 29], [...r, 29], [...r, hi(...r)], [...p, hi(...p)]], n, n[2] === 0 && n[0] && n[1] ? S.glassDark : g, [[0, 0], [l, 0], [l, hi(...r) - 29], [0, hi(...p) - 29]], [l, Math.max(hi(...r), hi(...p)) - 29]);
                }
                m.poly([[...a, hi(...a)], [...b, hi(...b)], [...c, hi(...c)]], [0.65, 0.65, 0.75], M.glass('glass:3.4', { px: 12, py: 12, frame: 'steel:2.6', lit: 0.08 }));
            };
            half(1); half(-1);
        });
        for (const [x, y] of [[72, 72], [8, 8]]) m.box(x - (x > 40 ? 1.6 : -0.4), y - (y > 40 ? 1.6 : -0.4), 29, x + (x > 40 ? 0.4 : 1.6), y + (y > 40 ? 0.4 : 1.6), top + (80 - x - y) * 0.86, w);
        m.beam([72, 9, top + 1], [9, 72, top + 1], 1.4, 2, S.lamp);
        m.group('roof', 0.7); K.antenna(m, 14, 14, top + 44, 18); m.group('street', 0.5); ledge(m, 8, 8, 72, 72, 28, 2.4, 2.4, w); tub(m, 75, 75, 0.8, 2.8, { tree: true }); tub(m, 10, 76, 0.8, 2.4, { c: 'red:4.6' });
        K.lamp(m, 76, 12, 0.8, 20, S.pipeDark, { side: '-x', reach: 3 }); m.hole(72, 60, 120, 13).hole(20, 72, 70, 11);
    }, { men: 10, ruin: 'steel' });
}
// Nine square tubes that end at different heights
function bundled() {
    return structure(4, 4, (m) => {
        const W = 160, black = S.steelDark, g = strip('ink:4', { floor: 9, share: 0.62, glass: 'glass:2', lit: 0.3, kind: 'metal' }), H = [[190, 290, 190], [290, 356, 290], [240, 356, 160]], a = 20, step = 40; m.group('base');
        m.box(1, 1, 0, W - 1, W - 1, 0.8, PAVE);
        m.group('foot', 0.06);
        storeys(m, [14, 14, 146, 146], 0.8, [18, 12], metal('ink:5'), { '+y': ['s s s D s s s', 'w w w w w w w w'], '+x': ['s s s D s s s', 'w w w w w w w w'], '-y': ['w g w w g w'], '-x': ['w w w w w w'] }, { frame: S.steelLight, door: S.glassDark, shop: M.glass('glass:3', { px: 7, py: 12, frame: 'steel:3', lit: 0.6 }), foot: S.concreteDark, margin: 3 });
        flatRoof(m, [14, 14, 146, 146], 30.8, { cap: black, h: 2.4 });
        m.group('tower', 0.2);
        m.texels(1, () => H.forEach((row, j) => row.forEach((top, i) => {
            const r = [a + i * step, a + j * step, a + (i + 1) * step, a + (j + 1) * step], low = (di, dj) => H[j + dj]?.[i + di] ?? 30;
            for (const [s, di, dj] of [['+x', 1, 0], ['-x', -1, 0], ['+y', 0, 1], ['-y', 0, -1]]) {
                const z0 = Math.max(30, low(di, dj)); if (z0 >= top) continue; const [p, q] = spanOf(s, r);
                K.facade(m, s, { '+x': r[2], '-x': r[0], '+y': r[3], '-y': r[1] }[s], p, q, z0, top, black, Array.from({ length: 4 }, (_, k) => ({ a: p + 2 + k * 9.2, z: z0 + 2, w: 7, h: top - z0 - 8, depth: 0.8, fill: g, frame: null, sill: false })));
            }
            m.poly([[r[0], r[1], top], [r[2], r[1], top], [r[2], r[3], top], [r[0], r[3], top]], [0, 0, 1], S.roofDark);
        })));
        for (const z of [108, 186]) for (const s of SIDES) wall(m, s, [20, 20, 140, 140], 80, z, () => m.box(-59, 0, 0, 59, 0.7, 7, M.louvre('ink:5', { pitch: 1.6 })));
        m.group('roof', 0.7);
        for (const y of [74, 104]) {
            m.lathe(80, y, [[4, 356], [3.4, 362], [2.4, 364], [2.2, 384], [1.2, 386], [1, 410], [0.4, 428]], M.bands(metal('white:5.6'), [[30, 36, metal('red:4')], [52, 58, metal('red:4')]]), { n: 8 });
            m.ball(80, y, 429, 1.4, S.red, { n: 6, rows: 4 });
        }
        K.aircon(m, 66, 84, 356, 9, 8, 5); for (const [x, y, z] of [[30, 30, 190], [110, 30, 190], [30, 110, 240], [108, 108, 160], [68, 30, 290], [30, 68, 290]]) { K.aircon(m, x, y, z, 11, 9, 5); K.vent(m, x + 20, y + 16, z); }
        m.group('street', 0.5); for (const x of [30, 60, 100, 130]) tub(m, x, 152, 0.8, 2.8, { tree: true }); for (const y of [40, 110]) K.lamp(m, 154, y, 0.8, 22, S.pipeDark, { side: '-x' }); fountain(m, 152, 152, 0.8, 6);
        wall(m, '+y', [14, 14, 146, 146], 80, 0, () => { m.box(-15, 0, 16, 15, 7, 18, black, { bevel: 0.5 }); m.box(-13, 7, 16.2, 13, 7.5, 17.8, script('white:6.4', 'ink:4', { size: 1.7 })); });
        m.hole(140, 120, 130, 16).hole(60, 140, 200, 15).hole(100, 100, 340, 13).hole(20, 40, 160, 14);
    }, { men: 10, ruin: 'steel' });
}
// Old water tower like a little castle of yellow stone
function waterTower() {
    return structure(2, 2, (m) => {
        const s = stone('sand:4.8', 7, 5), d = stone('sand:3.8', 7, 5); m.group('base'); m.box(2, 2, 0, 78, 78, 0.8, PAVE);
        m.group('foot', 0.08); let z = 0.8;
        for (const [r, h] of [[27, 26], [22, 20], [17, 20]]) {
            const q = [40 - r, 40 - r, 40 + r, 40 + r]; m.box(q[0], q[1], z, q[2], q[3], z + h, s);
            for (const sd of SIDES) wall(m, sd, q, 40, z + 4, () => {
                m.box(-3, -1, 0, 3, 0.4, h - 9, r === 27 ? wood('wood:3') : S.dark); m.extrude('y', [[-4, h - 9], [4, h - 9], [0, h - 5]], 0, 0.8, d);
                for (const x of [-r * 0.6, r * 0.6]) m.box(x - 1.3, -0.6, 2, x + 1.3, 0.3, h - 10, S.dark);
            });
            ledge(m, ...q, z + h - 3, 2, 1.4, d); K.parapet(m, q[0] - 1, q[1] - 1, q[2] + 1, q[3] + 1, z + h, 3.4, 1.8, d);
            for (const [x, y] of [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]]) {
                m.prism(oct(x, y, 3.4), z, z + h + 5, s); m.prism(oct(x, y, 4), z + h + 5, z + h + 7, d); m.prism(oct(x, y, 3.2), z + h + 7, z + h + 14, d, { taper: 0.08 });
            }
            z += h;
        }
        m.group('tower', 0.4); m.prism(oct(40, 40, 11.4), z, 196, s, { taper: 0.84 });
        for (const y of [100, 136, 168]) {
            m.prism(oct(40, 40, 12.4 - (y - 90) * 0.012), y, y + 2, d); m.detail(() => { for (let i = 0; i < 4; i++) m.push().move(40, 40, y + 8).rotZ((i * TAU) / 4).box(9, -1.3, 0, 10.6, 1.3, 9, S.dark).pop(); });
        }
        m.prism(oct(40, 40, 12.4), 196, 199, d); m.prism(oct(40, 40, 11.4), 199, 202, d); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; m.push().move(40, 40, 202).rotZ(a).box(8.4, -1.8, 0, 11, 1.8, 3.4, d).pop(); }
        m.prism(oct(40, 40, 7), 202, 218, s); m.detail(() => { for (let i = 0; i < 4; i++) m.push().move(40, 40, 206).rotZ((i * TAU) / 4).box(5.6, -1.4, 0, 7, 1.4, 8, lit('window')).pop(); });
        m.lathe(40, 40, [[8, 218], [7, 224], [3.4, 230], [1, 232], [0.5, 243]], COPPER, { n: 8 });
        m.group('garden', 0.6); for (const [x, y] of [[8, 8], [72, 72], [72, 8], [8, 72]]) smallTree(m, x, y, 19, 5.6, x === y ? undefined : 'blossom:5.6'); hedge(m, 16, 74, 34, 77, 4); hedge(m, 46, 74, 64, 77, 4);
        K.lamp(m, 76, 40, 0.8, 19, IRON, { side: '-x', reach: 3 }); m.hole(60, 62, 20, 9).hole(46, 48, 150, 7);
    });
}
// Great arch of steel over two cells of width, six of length
function arch() {
    return structure(2, 6, (m) => {
        const top = 250, n = 26, P = (i) => {
            const t = (i / n) * 2 - 1; return [40, 120 + t * 106, 4 + (top - 4) * (1 - (Math.cosh(t * 2.4) - 1) / (Math.cosh(2.4) - 1))];
        }, skin = M.steel('steel:5.6', { px: 12, py: 14, rivets: false, seam: 0.74 });
        m.group('base'); m.box(8, 3, 0, 72, 40, 3, S.slab, { bevel: 0.8 }); m.box(8, 200, 0, 72, 237, 3, S.slab, { bevel: 0.8 }); m.group('arch', 0.1);
        const rows = Array.from({ length: n + 1 }, (_, i) => {
            const [x, y, z] = P(i), a = P(Math.max(0, i - 1)), b = P(Math.min(n, i + 1)), l = Math.hypot(b[1] - a[1], b[2] - a[2]), d = [(b[1] - a[1]) / l, (b[2] - a[2]) / l], k = 13.4 - 8 * Math.sin((i / n) * Math.PI), out = [-d[1], d[0]];
            return [[x - k * 0.86, y + out[0] * k * 0.5, z + out[1] * k * 0.5], [x + k * 0.86, y + out[0] * k * 0.5, z + out[1] * k * 0.5], [x, y - out[0] * k, z - out[1] * k]];
        });
        m.skin(rows, skin, { crease: 20 }); const [lo, hi] = [rows[0], rows[n]]; m.poly(lo, [0, 0, -1], skin); m.poly(hi, [0, 0, -1], skin);
        m.detail(() => { for (let i = 0; i < 9; i++) m.box(31 + i * 2, 119.4, top + 1.6, 32 + i * 2, 120.6, top + 3, S.glassDark); });
        m.group('park', 0.5); path(m, 34, 40, 46, 200, PAVE, 0.8); for (const y of [56, 90, 150, 184]) { smallTree(m, 16, y, 25, 8); smallTree(m, 64, y + 6, 23, 7); }
        for (const y of [72, 168]) { bench(m, 26, y, 0.8, TAU / 4); K.lamp(m, 52, y, 0, 19, IRON, { side: '-x', reach: 3 }); }
        for (const [x, y] of [[14, 22], [66, 22], [14, 218], [66, 218]]) K.spotlight(m, x, y, 3, [40 - x, 0, 70], 1.6); fountain(m, 40, 120, 0.8, 11); m.hole(48, 40, 90, 8).hole(40, 190, 140, 7);
    });
}
