// Ready made parts for structures. All sizes in model units (one cell = 40, one storey about 14).
import * as M from './materials.mjs';

// Shared materials, so faces of one kind look alike and shading stays cheap.
export const S = {
    concrete: M.concrete('#a8a294'),
    concreteDark: M.concrete('#77726a', { px: 16, py: 10 }),
    concreteLight: M.concrete('#c4beb0', { px: 18, py: 14 }),
    slab: M.concrete('#8a867c', { px: 20, py: 20, stain: 0.5 }),
    soviet: M.concrete('#847c70', { px: 16, py: 12, stain: 0.55 }),
    sovietDark: M.concrete('#5c564e', { px: 14, py: 10, stain: 0.5 }),
    steel: M.steel('#8b969f'),
    steelDark: M.steel('#545d66'),
    steelLight: M.steel('#b9c2c9', { px: 14 }),
    gun: M.steel('#3c434b', { px: 9, py: 7, gloss: 0.3 }),
    rust: M.steel('#6e5442', { gloss: 0.08 }),
    chrome: M.paint('#c3ccd3', { gloss: 0.6 }),
    pipe: M.paint('#a7afb5', { gloss: 0.35 }),
    pipeDark: M.paint('#5a6168', { gloss: 0.25 }),
    copper: M.paint('#b06a34', { gloss: 0.45 }),
    ribbed: M.ribbed('#949b9d'),
    ribbedDark: M.ribbed('#5b6266'),
    ribbedRed: M.ribbed('#7c3a2a'),
    roof: M.roof('#5d5b57'),
    roofDark: M.roof('#403f3e'),
    brick: M.brick('#84402e'),
    glass: M.glass('#3d5d7c'),
    glassDark: M.glass('#26343f'),
    dark: M.dark(),
    hazard: M.hazard(),
    louvre: M.louvre(),
    louvreDark: M.louvre('#3f464c'),
    grille: M.grille(),
    house: M.house(),
    houseDark: M.house({ shade: 150 }),
    houseLight: M.house({ shade: 238 }),
    amber: M.light('#ffc850'),
    red: M.light('#ff4630'),
    green: M.light('#58f078'),
    blue: M.light('#7cc8ff'),
    white: M.light('#fff6dc'),
    yellow: M.paint('#d6a51e', { gloss: 0.15 }),
    black: M.paint('#24221f'),
    wood: M.planks('#7a5a3a'),
    apron: M.apron(),
    apronDark: M.apron('#5d5b56'),
};
export { M };

export const K = {
    // Square base plate, a little wider than the walls standing on it.
    plinth(m, x0, y0, x1, y1, z = 3, mat = S.slab) { return m.box(x0, y0, 0, x1, y1, z, mat, { bevel: 0.8 }); },
    // Flat roof with a parapet around it.
    parapet(m, x0, y0, x1, y1, z, h = 2.6, t = 1.6, mat = S.concreteLight) {
        m.box(x0, y0, z, x1, y0 + t, z + h, mat); m.box(x0, y1 - t, z, x1, y1, z + h, mat);
        m.box(x0, y0 + t, z, x0 + t, y1 - t, z + h, mat); m.box(x1 - t, y0 + t, z, x1, y1 - t, z + h, mat);
        return m;
    },
    aircon(m, x, y, z, w = 9, d = 7, h = 5) {
        m.box(x, y, z, x + w, y + d, z + h, S.steelLight, { front: S.louvre, side: S.louvre, bevel: 0.5 });
        m.cyl(x + w / 2, y + d / 2, z + h, z + h + 0.8, Math.min(w, d) * 0.36, Math.min(w, d) * 0.36, S.steelDark, { n: 12, top: S.grille });
        return m;
    },
    vent(m, x, y, z, r = 2.2, h = 5, mat = S.pipe) {
        m.cyl(x, y, z, z + h, r, r, mat, { n: 12 });
        m.lathe(x, y, [[r * 1.7, z + h], [r * 1.7, z + h + 1], [0.4, z + h + 2.4]], mat, { n: 12 });
        return m;
    },
    chimney(m, x, y, z0, z1, r, { mat = S.concrete, band = S.house, rings = 1, rim = S.steelDark, taper = 0.8 } = {}) {
        const R = (z) => r * (1 - (1 - taper) * ((z - z0) / (z1 - z0)));
        const h = z1 - z0, b = Math.min(7, h * 0.12);
        const p = [[r, z0]], bandsOf = [];
        for (let i = 0; i < rings; i++) {
            const c = z1 - b * (0.9 + i * 2.1);
            p.push([R(c - b), c - b], [R(c), c]);
        }
        p.push([R(z1), z1]);
        p.sort((a, q) => a[1] - q[1]);
        for (let i = 1; i < p.length; i++) bandsOf.push(i % 2 === 0 ? band : mat);
        m.lathe(x, y, p, mat, { n: 22, open: true, bands: bandsOf });
        m.lathe(x, y, [[R(z1) + 1, z1 - 1.6], [R(z1) + 1, z1 + 0.8], [R(z1) - 1.6, z1 + 0.8], [R(z1) - 1.8, z1 - 5]], rim, { n: 22, open: true });
        m.cyl(x, y, z1 - 5.2, z1 - 5, R(z1), R(z1), S.dark, { n: 18 });
        return m;
    },
    tank(m, x, y, z, r, h, mat = S.steelLight, band = S.house) {
        m.cyl(x, y, z, z + 1.4, r + 0.8, r + 0.8, S.concreteDark, { n: 20 });
        m.lathe(x, y, [[r, z + 1.4], [r, z + h * 0.62], [r, z + h * 0.8], [r, z + h], [r * 0.6, z + h + r * 0.16], [0.2, z + h + r * 0.24]], mat, { n: 24, bands: [mat, band, mat, mat, mat], open: true });
        for (let a = 0.6; a < 1.4; a += 0.16) m.beam([x + (r + 0.7) * Math.cos(a), y + (r + 0.7) * Math.sin(a), z + 1.4], [x + (r + 0.7) * Math.cos(a), y + (r + 0.7) * Math.sin(a), z + h], 0.35, 0.35, S.pipeDark);
        return m;
    },
    antenna(m, x, y, z, h, { bars = 2, mat = S.pipeDark, light = S.red } = {}) {
        m.rod([x, y, z], [x, y, z + h], 0.55, mat, { r1: 0.3, n: 6 });
        for (let i = 0; i < bars; i++) { const q = z + h * (0.62 + i * 0.16), l = 3.4 - i; m.beam([x - l, y, q], [x + l, y, q], 0.4, 0.4, mat); }
        if (light) m.ball(x, y, z + h + 0.5, 0.9, light, { n: 8, rows: 5 });
        return m;
    },
    dish(m, x, y, z, r, yaw, pitch, mat = S.steelLight) {
        m.push().move(x, y, z).rotZ(yaw).rotY(Math.PI / 2 - pitch);
        m.lathe(0, 0, [[0.4, 0], [r * 0.45, r * 0.08], [r * 0.8, r * 0.26], [r, r * 0.44]], mat, { smooth: true, open: true, n: 20 });
        m.lathe(0, 0, [[r, r * 0.44], [r * 0.8, r * 0.3], [r * 0.45, r * 0.12], [0.2, r * 0.05]], M.paint('#d9dee2'), { smooth: true, open: true, n: 20 });
        m.rod([0, 0, r * 0.05], [0, 0, r * 0.75], 0.45, S.pipeDark, { n: 6 });
        m.ball(0, 0, r * 0.78, 1, S.red, { n: 8, rows: 5 });
        return m.pop();
    },
    rail(m, pts, z, h = 4, mat = S.yellow) {
        for (let i = 1; i < pts.length; i++) {
            const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 6));
            for (const q of [h, h * 0.55]) m.beam([a[0], a[1], z + q], [b[0], b[1], z + q], 0.4, 0.4, mat);
            for (let k = 0; k <= n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n; m.beam([x, y, z], [x, y, z + h], 0.4, 0.4, mat); }
        }
        return m;
    },
    stairs(m, x, y, z0, z1, w, dir, mat = S.concreteDark) {
        const n = Math.max(2, Math.round((z1 - z0) / 1.6)), st = 1.9;
        for (let i = 0; i < n; i++) {
            const h = z1 - ((z1 - z0) * i) / n, a = i * st, b = a + st;
            if (dir === '+x') m.box(x + a, y, 0, x + b, y + w, h, mat);
            else m.box(x, y + a, 0, x + w, y + b, h, mat);
        }
        return m;
    },
    // Door set into a wall facing +y (side 'y') or +x.
    door(m, side, x, y, z, w, h, mat = S.steelDark) {
        if (side === 'y') { m.box(x - 0.8, y, z, x + w + 0.8, y + 0.7, z + h + 0.8, S.concreteDark); m.box(x, y + 0.2, z, x + w, y + 0.95, z + h, mat); }
        else { m.box(x, y - 0.8, z, x + 0.7, y + w + 0.8, z + h + 0.8, S.concreteDark); m.box(x + 0.2, y, z, x + 0.95, y + w, z + h, mat); }
        return m;
    },
    crate(m, x, y, z, w, d, h, mat = S.wood) {
        m.box(x, y, z, x + w, y + d, z + h, mat);
        for (const [a, b] of [[x, y + d], [x + w, y + d], [x + w, y]]) m.box(a - 0.6, b - 0.6, z, a + 0.4, b + 0.4, z + h + 0.3, S.black);
        return m;
    },
    drums(m, x, y, z, list) { for (const [a, b, c] of list) m.lathe(x + a, y + b, [[1.7, z], [1.7, z + 2], [1.8, z + 2.1], [1.8, z + 2.5], [1.7, z + 2.6], [1.7, z + 5]], c ?? S.steelDark, { n: 12 }); return m; },
    sandbags(m, pts, z = 0, rows = 2) {
        const bag = M.paint('#9c8a62', { grain: 0.3 });
        for (let i = 1; i < pts.length; i++) {
            const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 4.4)), yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
            for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) {
                const f = (k + (r & 1 ? 0.95 : 0.5)) / n;
                if (f > 1) continue;
                m.push().move(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, z + 1.1 + r * 1.9).rotZ(yaw).scale(2.4, 1.5, 1.15);
                m.ball(0, 0, 0, 1, bag, { n: 9, rows: 6 });
                m.pop();
            }
        }
        return m;
    },
    lamp(m, x, y, z, h, mat = S.pipeDark) { m.rod([x, y, z], [x, y, z + h], 0.5, mat, { n: 6 }); m.box(x - 1.4, y - 1.4, z + h, x + 1.4, y + 1.4, z + h + 1.4, S.white); return m; },
    // Star or ring as house coloured sign lying on a roof.
    emblem(m, x, y, z, r, mat = S.houseLight) {
        const p = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI * 0.75 + (i * Math.PI) / 5, q = i & 1 ? r * 0.42 : r; return [x + q * Math.cos(a), y + q * Math.sin(a), z]; });
        for (let i = 0; i < 10; i++) m.poly([[x, y, z], p[i], p[(i + 1) % 10]], [0, 0, 1], mat);
        return m;
    },
};
