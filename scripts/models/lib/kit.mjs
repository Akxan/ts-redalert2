// Ready made parts, sizes in units (one cell = 40, one storey about 14, a door 5 x 10).
// The number behind a part tells roughly how many triangles it costs; small things are marked as detail by themselves.
import * as M from './materials.mjs';
import { circle } from './Model.mjs';
import { TAU, add, axesMat, clamp, cross, length, norm, scale, sub } from './math.mjs';
import { hash } from './noise.mjs';

const SURFACES = {
    concrete: M.concrete('stone:4.6'),
    concreteDark: M.concrete('stone:2.9', { px: 16, py: 10 }),
    concreteLight: M.concrete('cream:4.9', { px: 18, py: 14, kind: 'masonry' }),
    slab: M.concrete('stone:3.9', { px: 20, py: 20, ties: false, density: 1 }),
    plaster: M.plaster('cream:5'),
    soviet: M.concrete('stone:3.7', { px: 16, py: 12 }),
    sovietDark: M.concrete('stone:2.4', { px: 14, py: 10 }),
    steel: M.steel('steel:4.4'),
    steelDark: M.steel('steel:2.7'),
    steelLight: M.steel('steel:5.6', { px: 14 }),
    white: M.steel('white:5', { px: 18, py: 14, seam: 0.7 }),
    cream: M.steel('cream:5', { px: 18, py: 14, seam: 0.62 }),
    olive: M.steel('olive:4', { px: 14 }),
    gun: M.steel('gun:3.2', { px: 9, py: 7, rivets: false }),
    primer: M.steel('brick:2.8', { kind: 'metal' }),
    rust: M.steel('wood:2.6', { kind: 'metal', px: 14 }),
    chrome: M.paint('steel:6.2'),
    pipe: M.paint('steel:5'),
    pipeDark: M.paint('steel:2.8'),
    copper: M.paint('copper:4'),
    ribbed: M.ribbed('steel:4.6'),
    ribbedDark: M.ribbed('steel:2.8'),
    ribbedRed: M.ribbed('brick:3.2', { kind: 'metal' }),
    roof: M.roof('asphalt:4.2'),
    roofDark: M.roof('asphalt:2.8'),
    brick: M.brick('brick:3.6'),
    glass: M.glass('glass:3.4'),
    glassDark: M.glass('glass:1.8'),
    pane: M.make((o, s, t, w, h, X, Y, Z, seed) => M.pane(o, 'glass:3.2', s, t, w, h, M.H(w * 3, h * 5, seed)), { edge: 0 }),
    dark: M.dark('ink:3'),
    hazard: M.hazard(),
    louvre: M.louvre('steel:4.4'),
    louvreDark: M.louvre('steel:2.7'),
    grille: M.grille(),
    mesh: M.mesh(),
    house: M.house(),
    houseDark: M.house({ shade: 160 }),
    houseLight: M.house({ shade: 236 }),
    amber: M.light('amber'),
    red: M.light('red'),
    green: M.light('green'),
    blue: M.light('blue'),
    lamp: M.light('white'),
    warm: M.light('warm'),
    head: M.light('head'),
    tail: M.light('tail'),
    yellow: M.paint('gold:4'),
    black: M.paint('ink:5', { kind: 'metal' }),
    rubber: M.paint('ink:4', { edge: 0.6 }),
    wood: M.planks('wood:4.4'),
    timber: M.planks('timber:4.4'),
    apron: M.apron('stone:4', { density: 1 }),
    apronDark: M.apron('stone:2.8', { density: 1 }),
    sack: M.paint('sand:4', { grain: 0.24 }),
};
// Shared surfaces, so that equal things look alike everywhere. A wrong name is reported where it is written.
export const S = new Proxy(SURFACES, {
    get(all, name) {
        if (name in all || typeof name === 'symbol') return all[name];
        throw new Error(`there is no surface S.${name}: ${Object.keys(all).join(' ')}`);
    },
});

const RIGHT = Math.PI / 2;
// Frame of a wall: x runs along the wall towards larger coordinates, y points out of it, z up. What is drawn for a wall
// that faces +Y fits every other side as well.
const FACING = { '+y': [[1, 0, 0], [0, 1, 0]], '-y': [[1, 0, 0], [0, -1, 0]], '+x': [[0, 1, 0], [1, 0, 0]], '-x': [[0, 1, 0], [-1, 0, 0]] };
export const facing = (m, side, x, y, z, fn) => {
    if (!FACING[side]) throw new Error(`a wall faces +x, -x, +y or -y, not "${side}"`);
    m.push().mul(axesMat(...FACING[side], [0, 0, 1], [x, y, z]));
    fn(m);
    return m.pop();
};
// Where something w wide begins that leans on the given side of a round body.
const onRound = (side, x, y, r, w) => { const out = side[0] === '+' ? r : -r; return side[1] === 'x' ? [x + out, y - w / 2] : [x - w / 2, y + out]; };
const walk = (a, b) => { const d = sub(b, a), l = length(d); return [d, l, scale(d, 1 / (l || 1))]; };

export const K = {
    // ---------------------------------------------------------------- ground and walls
    // Square base plate, a little wider than the walls standing on it. 20
    plinth(m, x0, y0, x1, y1, z = 3, mat = S.slab) { return m.box(x0, y0, 0, x1, y1, z, mat, { bevel: 0.8 }); },
    // Low wall around a flat roof with a coping that overhangs it. 80
    parapet(m, x0, y0, x1, y1, z, h = 2.6, t = 1.6, mat = S.concreteLight, cap = mat) {
        const side = (a, b, c, d) => { m.box(a, b, z, c, d, z + h - 0.7, mat); m.box(a - 0.3, b - 0.3, z + h - 0.7, c + 0.3, d + 0.3, z + h, cap); };
        side(x0, y0, x1, y0 + t); side(x0, y1 - t, x1, y1); side(x0, y0 + t, x0 + t, y1 - t); side(x1 - t, y0 + t, x1, y1 - t);
        return m;
    },
    // Wall with real openings: windows and doors lie back in it. Replaces a wall of a box (skip: '+y').
    // side = where it looks; at = its place across that axis, a0..a1 along the wall (x or y), z0..z1 up.
    // openings: [{ a, z, w, h, depth = 1.6, fill = S.pane, frame = S.white, sill = true, bars = [columns, rows] }]. 12 + about 40 each
    facade(m, side, at, a0, a1, z0, z1, mat, openings) {
        const along = side[1] === 'y', out = side[0] === '+' ? 1 : -1, W = a1 - a0, H = z1 - z0, flip = along ? out > 0 : out < 0;
        const P = (a, z, q = 0) => (along ? [a, at + out * q, z] : [at + out * q, a, z]), N = along ? [0, out, 0] : [out, 0, 0], across = along ? [1, 0, 0] : [0, 1, 0];
        // Pattern coordinates of the whole wall, so that it runs through behind the pieces.
        const S0 = (a) => (flip ? a1 - a : a - a0);
        const piece = (a, b, c, d) => { if (b - a > 1e-3 && d - c > 1e-3) m.poly([P(a, c), P(b, c), P(b, d), P(a, d)], N, mat, [[S0(a), c - z0], [S0(b), c - z0], [S0(b), d - z0], [S0(a), d - z0]], [W, H]); };
        const list = [...openings].sort((p, q) => p.z - q.z || p.a - q.a), rows = [];
        for (const o of list) { const row = rows.find((r) => Math.abs(r[0].z - o.z) < 1e-6 && Math.abs(r[0].h - o.h) < 1e-6); if (row) row.push(o); else rows.push([o]); }
        let z = z0;
        for (const row of rows) {
            if (row[0].z < z - 1e-6) throw new Error('facade: rows of openings overlap in height');
            piece(a0, a1, z, row[0].z);
            z = row[0].z + row[0].h;
            let a = a0;
            for (const o of row) { piece(a, o.a, o.z, z); a = o.a + o.w; }
            piece(a, a1, row[0].z, z);
        }
        piece(a0, a1, z, z1);
        for (const { a, z: c, w, h, depth = 1.6, fill = S.pane, frame = S.white, sill = true, bars = [w > 7 ? 2 : 1, h > 8 ? 2 : 1] } of list) {
            const b = a + w, d = c + h, quad = (p, n, mt, size) => m.poly(p, n, mt, undefined, size);
            quad([P(a, c, -depth), P(b, c, -depth), P(b, d, -depth), P(a, d, -depth)], N, fill);
            for (const [p, q, n] of [[[a, c], [a, d], across], [[b, c], [b, d], scale(across, -1)], [[a, d], [b, d], [0, 0, -1]], [[a, c], [b, c], [0, 0, 1]]]) quad([P(...p), P(...q), P(...q, -depth), P(...p, -depth)], n, frame ?? mat);
            m.detail(() => {
                const bar = (p, q, r, s) => { const [A, B] = [P(p, r, -depth), P(q, s, -depth + 0.5)]; m.box(...A, ...B, frame); };
                if (frame) {
                    for (let i = 1; i < bars[0]; i++) bar(a + (w * i) / bars[0] - 0.25, a + (w * i) / bars[0] + 0.25, c, d);
                    for (let i = 1; i < bars[1]; i++) bar(a, b, c + (h * i) / bars[1] - 0.25, c + (h * i) / bars[1] + 0.25);
                }
                if (sill) { const [A, B] = [P(a - 0.6, c - 0.8, -0.2), P(b + 0.6, c, 0.7)]; m.box(...A, ...B, frame ?? mat, { bevel: 0.25 }); }
            });
        }
        return m;
    },
    // Window built onto a wall: frame, sill and a pane that lies deeper than the frame. For round or slanted walls. 40
    window(m, side, x, y, z, w, h, { pane = S.pane, frame = S.white, sill = true, bars = [w > 7 ? 2 : 1, 1] } = {}) {
        return facing(m, side, x, y, z, () => {
            m.poly([[0, 0.12, 0], [w, 0.12, 0], [w, 0.12, h], [0, 0.12, h]], [0, 1, 0], pane);
            m.detail(() => {
                m.box(-0.5, 0, 0, 0.2, 0.6, h, frame); m.box(w - 0.2, 0, 0, w + 0.5, 0.6, h, frame); m.box(-0.5, 0, h - 0.2, w + 0.5, 0.75, h + 0.5, frame);
                for (let i = 1; i < bars[0]; i++) m.box((w * i) / bars[0] - 0.2, 0.1, 0, (w * i) / bars[0] + 0.2, 0.45, h, frame);
                for (let i = 1; i < bars[1]; i++) m.box(0, 0.1, (h * i) / bars[1] - 0.2, w, 0.45, (h * i) / bars[1] + 0.2, frame);
                if (sill) m.box(-0.9, 0, -0.7, w + 0.9, 1.2, 0, frame, { bevel: 0.25 });
            });
        });
    },
    // Door in a wall facing `side` ('+x' or '+y' also as 'x' and 'y'): frame, leaf with panels, hinges, handle, lamp, step. 90
    door(m, side, x, y, z, w, h, mat = S.steelDark, { frame = S.concreteDark, lamp = S.warm, step = true } = {}) {
        return facing(m, side.length === 1 ? `+${side}` : side, x, y, z, () => {
            m.box(-0.9, 0, 0, 0, 0.9, h + 0.9, frame); m.box(w, 0, 0, w + 0.9, 0.9, h + 0.9, frame); m.box(0, 0, h, w, 0.9, h + 0.9, frame);
            m.box(0, 0, 0, w, 0.35, h, mat);
            m.detail(() => {
                m.box(0.7, 0.35, h * 0.56, w - 0.7, 0.6, h - 0.8, mat); m.box(0.7, 0.35, 0.8, w - 0.7, 0.6, h * 0.46, mat);
                for (const q of [0.2, 0.75]) m.box(-0.1, 0.35, h * q, 0.4, 0.8, h * q + 1, S.pipe);
                m.box(w - 0.9, 0.35, h * 0.47, w - 0.5, 1, h * 0.52, S.chrome);
                m.box(w / 2 - 0.9, 0, h + 1.8, w / 2 + 0.9, 1.5, h + 2.5, S.steelDark); if (lamp) m.box(w / 2 - 0.6, 0.3, h + 1.4, w / 2 + 0.6, 1.2, h + 1.8, lamp);
            });
            if (step) m.box(-1.2, 0, -0.1, w + 1.2, 2.2, 0.5, frame, { bevel: 0.2 });
        });
    },
    // Roller door with slats, side rails and a drum housing. 30 + 6 per slat
    shutter(m, side, x, y, z, w, h, mat = S.steel, { slat = 2, frame = S.steelDark } = {}) {
        return facing(m, side, x, y, z, () => {
            const n = Math.max(2, Math.round(h / slat)), k = h / n, outline = [[-0.2, 0]];
            for (let i = 0; i < n; i++) outline.push([0.2, i * k + 0.1], [0.55, i * k + k * 0.4], [0.2, i * k + k * 0.85]);
            outline.push([-0.2, h]);
            m.extrude('x', outline, 0, w, mat);
            m.box(-1, -0.2, 0, 0, 1, h, frame); m.box(w, -0.2, 0, w + 1, 1, h, frame); m.box(-1, -0.2, h, w + 1, 1.8, h + 2.4, frame, { bevel: 0.6 });
            m.detail(() => m.box(0, 0, 0, w, 0.9, 0.7, S.hazard));
        });
    },
    // Sheet with real ribs in front of a wall. 6 per rib
    ribs(m, side, x, y, z, w, h, mat = S.steel, { pitch = 4, depth = 0.8, wide = 1.8 } = {}) {
        return facing(m, side, x, y, z, () => { const n = Math.max(1, Math.round(w / pitch)), p = w / n; for (let i = 0; i < n; i++) { const a = (i + 0.5) * p; m.extrude('z', [[a - wide / 2, 0], [a - wide / 2 + 0.5, depth], [a + wide / 2 - 0.5, depth], [a + wide / 2, 0]], 0, h, mat); } });
    },
    // Strip that sticks out of a wall: ledge, cornice, protective edge. 12
    ledge(m, x0, y0, x1, y1, z, h, out, mat = S.concreteLight) { return m.box(x0 - out, y0 - out, z, x1 + out, y1 + out, z + h, mat, { bevel: Math.min(h, out) * 0.5 }); },
    stairs(m, x, y, z0, z1, w, dir, mat = S.concreteDark, { rail } = {}) {
        const n = Math.max(2, Math.round((z1 - z0) / 1.6)), st = 1.9;
        for (let i = 0; i < n; i++) {
            const h = z1 - ((z1 - z0) * i) / n, a = i * st, b = a + st;
            if (dir === '+x') m.box(x + a, y, z0, x + b, y + w, h, mat);
            else if (dir === '-x') m.box(x - b, y, z0, x - a, y + w, h, mat);
            else if (dir === '-y') m.box(x, y - b, z0, x + w, y - a, h, mat);
            else m.box(x, y + a, z0, x + w, y + b, h, mat);
        }
        if (rail) m.detail(() => {
            const l = n * st, sign = dir[0] === '-' ? -1 : 1, P = (q, side, up) => { const u = q * l * sign, z = z1 + (z0 - z1) * q + up; return dir[1] === 'x' ? [x + u, y + side * w, z] : [x + side * w, y + u, z]; };
            for (const side of [0, 1]) { m.beam(P(0, side, 4), P(1, side, 4), 0.4, 0.4, rail); for (const q of [0.04, 0.5, 0.96]) m.beam(P(q, side, 0), P(q, side, 4), 0.4, 0.4, rail); }
        });
        return m;
    },
    // Ladder on a wall that faces `side`, from (x, y) along the wall. 12 per rung, with cage more
    ladder(m, side, x, y, z0, z1, { w = 3, off = 1, mat = S.pipe, cage = z1 - z0 > 24 } = {}) {
        return m.detail(() => facing(m, side, x, y, 0, () => {
            for (const s of [0, w]) m.box(s - 0.45, off - 0.35, z0, s + 0.45, off + 0.35, z1 + 2.6, mat);
            for (let z = z0 + 2; z < z1 + 1; z += 3) m.box(0, off - 0.3, z, w, off + 0.2, z + 0.7, mat);
            for (let z = z0 + 3; z < z1; z += 12) for (const s of [0, w]) m.box(s - 0.2, 0, z, s + 0.2, off, z + 0.4, mat);
            if (!cage) return;
            const bow = [[-0.6, 0], [-1, 2], [0.4, 3.4], [w - 0.4, 3.4], [w + 1, 2], [w + 0.6, 0]];
            for (let z = z0 + 10; z <= z1 + 2.4; z += 6) for (let i = 1; i < bow.length; i++) m.beam([bow[i - 1][0], off + bow[i - 1][1], z], [bow[i][0], off + bow[i][1], z], 0.4, 0.9, mat);
            for (const [a, b] of bow.slice(1, 5)) m.box(a - 0.25, off + b - 0.25, z0 + 10, a + 0.25, off + b + 0.25, z1 + 2.4, mat);
        }));
    },
    // Railing along points: posts, hand rail, knee rail and toe board. 24 per 6 units
    rail(m, pts, z, h = 4, mat = S.yellow, { toe = false, gap = 6 } = {}) {
        return m.detail(() => {
            for (let i = 1; i < pts.length; i++) {
                const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / gap));
                for (const q of [h, h * 0.55]) m.beam([a[0], a[1], z + q], [b[0], b[1], z + q], 0.4, 0.4, mat);
                if (toe) m.beam([a[0], a[1], z + 0.5], [b[0], b[1], z + 0.5], 0.3, 1, mat);
                for (let k = i > 1 ? 1 : 0; k <= n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n; m.beam([x, y, z], [x, y, z + h], 0.45, 0.45, mat); }
            }
        });
    },
    // Rain gutter along an eave from a to b. 12
    gutter(m, a, b, mat = S.pipe, r = 0.9) { const [, , d] = walk(a, b), n = norm(cross(d, [0, 0, 1])); return m.detail(() => { m.beam([a[0], a[1], a[2] - r], [b[0], b[1], b[2] - r], 0.3 + r, 0.4, mat); for (const s of [1, -1]) m.beam([a[0] + n[0] * r * s, a[1] + n[1] * r * s, a[2] - r * 0.4], [b[0] + n[0] * r * s, b[1] + n[1] * r * s, b[2] - r * 0.4], r * 1.4, 0.35, mat); }); },
    // Rain pipe down a wall with clips and a shoe that turns away from it. 60
    downpipe(m, side, x, y, z0, z1, mat = S.pipe, r = 0.65) {
        return m.detail(() => facing(m, side, x, y, 0, () => {
            m.pipe([[0, 0, z1 + 0.8], [0, r + 0.5, z1 - 0.8], [0, r + 0.5, z0 + 1.4], [0, r + 2.2, z0 + 0.4]], r, mat, { n: 6 });
            for (let z = z0 + 4; z < z1 - 2; z += 9) m.box(-r - 0.4, 0, z, r + 0.4, r * 2 + 0.8, z + 0.6, mat);
        }));
    },
    // ---------------------------------------------------------------- roofs
    // Air conditioner on feet with a fan below a grille; `turn` = name of a part that turns. 110
    aircon(m, x, y, z, w = 9, d = 7, h = 5, { turn } = {}) {
        const r = Math.min(w, d) * 0.38, cx = x + w / 2, cy = y + d / 2;
        for (const [a, b] of [[0.6, 0.6], [w - 1.6, 0.6], [0.6, d - 1.6], [w - 1.6, d - 1.6]]) m.box(x + a, y + b, z, x + a + 1, y + b + 1, z + 0.8, S.pipeDark);
        m.box(x, y, z + 0.8, x + w, y + d, z + h, S.steelLight, { front: S.louvre, side: S.louvre, bevel: 0.5 });
        m.lathe(cx, cy, [[r + 0.5, z + h], [r + 0.5, z + h + 0.9], [r, z + h + 0.9], [r, z + h + 0.1]], S.steelDark, { n: 12, open: true, bottom: null });
        m.poly(circle(cx, cy, r, 12).map(([a, b]) => [a, b, z + h + 0.1]), [0, 0, 1], S.dark);
        return this.fan(m, turn, cx, cy, z + h + 0.5, r * 0.94, { blades: 4 });
    },
    // Fan lying flat (axis up). With a name it becomes a part of its own that anim() can spin. 6 per blade
    fan(m, name, x, y, z, r, { blades = 5, mat = S.pipe, hub = S.steelDark, pitch = 0.5 } = {}) {
        const now = m.now;
        if (name) m.part(name, { parent: m.parts[now].name, pivot: [x, y, z] });
        m.detail(() => {
            for (let i = 0; i < blades; i++) m.push().move(x, y, z).rotZ((i * TAU) / blades).poly([[r * 0.16, -r * 0.1, pitch * 0.3], [r, -r * 0.26, pitch], [r, r * 0.2, -pitch], [r * 0.16, r * 0.1, -pitch * 0.3]], [0, pitch / r, 1], mat).pop();
            m.cyl(x, y, z - 0.4, z + 0.6, r * 0.22, r * 0.18, hub, { n: 6 });
        });
        m.now = now;
        return m;
    },
    // Mushroom vent. 60
    vent(m, x, y, z, r = 2.2, h = 5, mat = S.pipe) {
        m.cyl(x, y, z, z + 0.7, r * 1.35, r * 1.35, S.steelDark, { n: 10 });
        m.lathe(x, y, [[r, z + 0.7], [r, z + h - 0.6]], mat, { n: 10, open: true });
        return m.lathe(x, y, [[r * 1.1, z + h - 0.6], [r * 1.7, z + h - 0.2], [r * 1.7, z + h + 0.6], [0, z + h + 1.8]], mat, { n: 10, open: true });
    },
    // Round roof ventilator with slits that turns in the wind; spins with anim() when named. 70
    ventilator(m, name, x, y, z, r = 2.6, mat = S.pipe) {
        m.cyl(x, y, z, z + r * 0.8, r * 0.8, r * 0.7, S.steelDark, { n: 10 });
        const now = m.now;
        if (name) m.part(name, { parent: m.parts[now].name, pivot: [x, y, z + r * 0.8] });
        m.lathe(x, y, [[r * 0.6, z + r * 0.8], [r, z + r * 1.4], [r * 0.86, z + r * 2], [r * 0.2, z + r * 2.3]], M.ribbed('steel:5', { pitch: r * 0.8, depth: 0.5 }), { n: 10 });
        m.now = now;
        return m;
    },
    // Skylight: low curb with a slanted pane. 40
    skylight(m, x0, y0, x1, y1, z, h = 2.4, glass = S.glass) { m.box(x0, y0, z, x1, y1, z + 1, S.steelDark); return m.gable(x0 + 0.4, y0 + 0.4, x1 - 0.4, y1 - 0.4, z + 1, h, x1 - x0 >= y1 - y0 ? 'x' : 'y', glass, S.steelDark, 0.3, 0.3); },
    hatch(m, x, y, z, w = 6, d = 5, mat = S.steel) { m.box(x, y, z, x + w, y + d, z + 1.2, S.steelDark); m.box(x - 0.3, y - 0.3, z + 1.2, x + w + 0.3, y + d + 0.3, z + 1.8, mat, { bevel: 0.3 }); return m.detail(() => { m.box(x + w / 2 - 1, y + d - 0.6, z + 1.8, x + w / 2 + 1, y + d - 0.2, z + 2.3, S.pipe); for (const a of [0.2, 0.7]) m.box(x + w * a, y - 0.7, z + 0.9, x + w * a + 0.8, y, z + 1.7, S.pipe); }); },
    // Air duct of square section along points, with collars and feet. 16 per piece
    duct(m, points, w = 4, h = 4, mat = S.steelLight) {
        for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]], [, l, d] = walk(a, b); m.beam(sub(a, scale(d, w / 2)), add(b, scale(d, w / 2)), w, h, mat); m.detail(() => { for (let q = w; q < l; q += 9) m.beam(add(a, scale(d, q)), add(a, scale(d, q + 0.7)), w + 0.7, h + 0.7, S.steelDark); }); }
        return m;
    },
    // ---------------------------------------------------------------- stacks, tanks, pipes
    // rings = bands in the colour of the player; hoops = steel bands; lamps = warning lamps. 22 x 12 and more
    chimney(m, x, y, z0, z1, r, { mat = S.concrete, band = S.house, rings = 1, rim = S.steelDark, taper = 0.8, hoops = 2, n = 18, ladder, lamps = false } = {}) {
        const h = z1 - z0, R = (z) => r * (1 - (1 - taper) * ((z - z0) / h)), b = Math.min(7, h * 0.12), p = [[r, z0]], materials = [];
        for (let i = rings - 1; i >= 0; i--) { const c = z1 - b * (0.9 + i * 2.1); p.push([R(c - b), c - b], [R(c), c]); }
        p.push([R(z1), z1]);
        for (let i = 1; i < p.length; i++) materials.push(i % 2 === 0 ? band : mat);
        m.lathe(x, y, p, mat, { n, open: true, bands: materials });
        m.lathe(x, y, [[R(z1), z1 - 2.4], [R(z1) + 1, z1 - 1.6], [R(z1) + 1, z1 + 0.8], [R(z1) - 1.4, z1 + 0.8], [R(z1) - 1.7, z1 - 6]], rim, { n, open: true, bottom: null });
        m.poly(circle(x, y, R(z1), n).map(([a, c]) => [a, c, z1 - 5.6]), [0, 0, 1], S.dark);
        m.detail(() => { for (let i = 0; i < hoops; i++) { const z = z0 + h * (0.16 + (0.5 * i) / hoops); m.lathe(x, y, [[R(z), z - 0.2], [R(z) + 0.4, z], [R(z) + 0.4, z + 0.8], [R(z), z + 1]], rim, { n, open: true, bottom: null }); } });
        if (ladder) this.ladder(m, ladder, ...onRound(ladder, x, y, r, 3), z0, z1 - 3);
        if (lamps) for (const a of [0.4, 2.5, 4.6]) m.box(x + Math.cos(a) * (R(z1) + 1) - 0.5, y + Math.sin(a) * (R(z1) + 1) - 0.5, z1 - 0.8, x + Math.cos(a) * (R(z1) + 1) + 0.5, y + Math.sin(a) * (R(z1) + 1) + 0.5, z1 + 0.6, S.red);
        return m;
    },
    // Upright tank with foot ring, weld rings, man hole, ladder and a pipe at the foot. 260
    tank(m, x, y, z, r, h, mat = S.steelLight, band = S.house, { n = 16, ladder = '+x' } = {}) {
        m.cyl(x, y, z, z + 1.4, r + 0.8, r + 0.8, S.concreteDark, { n });
        m.lathe(x, y, [[r, z + 1.4], [r, z + h * 0.62], [r, z + h * 0.8], [r, z + h], [r * 0.6, z + h + r * 0.16], [0, z + h + r * 0.24]], mat, { n, bands: [mat, band, mat, mat, mat], open: true });
        m.detail(() => {
            for (const q of [0.3, 0.62, 0.8, 1]) m.lathe(x, y, [[r, z + h * q - 0.35], [r + 0.3, z + h * q], [r, z + h * q + 0.35]], mat, { n, open: true, bottom: null });
            m.cyl(x, y, z + h + r * 0.1, z + h + r * 0.2 + 1, r * 0.2, r * 0.2, S.steelDark, { n: 8 });
        });
        const w = Math.min(2.4, r * 0.8);
        if (ladder) this.ladder(m, ladder, ...onRound(ladder, x, y, r, w), z + 1.4, z + h, { w, cage: false });
        return m;
    },
    // Pipe with flanges at both ends, at every bend and every `gap` units, on brackets if it lies high. n x 2 per piece
    run(m, points, r, mat = S.pipe, { gap = 16, n = 8, flange = S.steelDark } = {}) {
        m.pipe(points, r, mat, { n });
        return m.detail(() => {
            for (let i = 1; i < points.length; i++) {
                const [a, b] = [points[i - 1], points[i]], [, l, d] = walk(a, b), k = Math.max(1, Math.round(l / gap)), first = i === 1 ? 0 : 1, last = i === points.length - 1 ? k : k - 1;
                for (let j = first; j <= last; j++) { const q = clamp((l * j) / k, r * 0.4, l - r * 0.4), p = add(a, scale(d, q)); m.rod(sub(p, scale(d, r * 0.35)), add(p, scale(d, r * 0.35)), r * 1.4, flange, { n }); }
            }
        });
    },
    // Valve with a hand wheel on a pipe; axis = direction of the spindle. 90
    valve(m, x, y, z, r = 1.6, axis = [0, 0, 1], wheel = M.paint('red:4')) {
        const d = norm(axis), p = [x, y, z];
        m.ball(x, y, z, r * 1.25, S.steelDark, { n: 8, rows: 4 });
        return m.detail(() => { m.rod(p, add(p, scale(d, r * 2.4)), r * 0.3, S.pipe, { n: 5 }); m.along(add(p, scale(d, r * 2.4)), add(p, scale(d, r * 3)), () => { m.torus(0, 0, 0, r * 1.1, r * 0.2, wheel, { n: 8, k: 4 }); for (const a of [0, RIGHT]) m.push().rotZ(a).box(-r * 1.1, -0.15, -0.15, r * 1.1, 0.15, 0.15, wheel).pop(); }); });
    },
    // Bundle of cables on a tray along points at the height of the tray. 24 per piece
    tray(m, points, w = 3, cables = [S.black, S.copper, S.black]) {
        return m.detail(() => { for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]]; m.beam(a, b, w, 0.4, S.steelDark); const [, , d] = walk(a, b), n = norm(cross(d, [0, 0, 1])); cables.forEach((c, k) => { const o = scale(n, ((k + 0.5) / cables.length - 0.5) * w * 0.9), up = [0, 0, 0.55]; m.beam(add(add(a, o), up), add(add(b, o), up), 0.6, 0.6, c); }); } });
    },
    // Row of bolt heads from a to b on a surface with normal n. 8 each
    bolts(m, a, b, count, n = [0, 0, 1], r = 0.45, mat = S.steelDark) {
        return m.detail(() => { for (let i = 0; i < count; i++) { const p = [0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * (count > 1 ? i / (count - 1) : 0.5))); m.rod(p, add(p, scale(norm(n), r)), r, mat, { n: 4, r1: r * 0.8 }); } });
    },
    // ---------------------------------------------------------------- masts, lamps, signs
    // Mast with cross bars and a lamp; guys = length of guy wires on the ground. 60, with wires 40 more
    antenna(m, x, y, z, h, { bars = 2, mat = S.pipeDark, light = S.red, guys = 0 } = {}) {
        m.rod([x, y, z], [x, y, z + h], 0.7, mat, { r1: 0.58, n: 6 });
        m.detail(() => {
            m.cyl(x, y, z, z + 0.8, 1.5, 1.2, S.steelDark, { n: 6 });
            for (let i = 0; i < bars; i++) { const q = z + h * (0.62 + i * 0.16), l = 3.4 - i; m.beam([x - l, y, q], [x + l, y, q], 0.4, 0.4, mat); for (const s of [-1, 1]) m.beam([x + s * l, y, q - 0.8], [x + s * l, y, q + 0.8], 0.3, 0.3, mat); }
            if (guys) for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3 + 0.5; m.rod([x, y, z + h * 0.72], [x + Math.cos(a) * guys, y + Math.sin(a) * guys, z], 0.16, S.pipe, { n: 3 }); }
        });
        if (light) m.ball(x, y, z + h + 0.5, 0.9, light, { n: 6, rows: 4 });
        return m;
    },
    // Dish antenna: hollow bowl on a yoke. yaw = direction, pitch = up. 200
    dish(m, x, y, z, r, yaw, pitch, mat = S.steelLight, face = S.white) {
        m.push().move(x, y, z).rotZ(yaw).rotY(RIGHT - pitch);
        m.lathe(0, 0, [[0, 0], [r * 0.45, r * 0.08], [r * 0.8, r * 0.26], [r, r * 0.44]], mat, { smooth: true, open: true, n: 16 });
        m.lathe(0, 0, [[r, r * 0.44], [r * 0.95, r * 0.46], [r * 0.76, r * 0.3], [r * 0.43, r * 0.13], [0, r * 0.06]], face, { smooth: true, open: true, bottom: null, n: 16 });
        m.detail(() => { for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3; m.rod([Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, r * 0.34], [0, 0, r * 0.8], 0.25, S.pipeDark, { n: 4 }); } m.cyl(0, 0, r * 0.74, r * 0.92, r * 0.1, r * 0.07, S.steelDark, { n: 8 }); });
        m.ball(0, 0, r * 0.98, 0.8, S.red, { n: 6, rows: 4 });
        return m.pop();
    },
    // Lamp post with an arm; at = side the lamp looks to. Gives the point `lamp`. 70
    lamp(m, x, y, z, h, mat = S.pipeDark, { side = '+y', reach = 4 } = {}) {
        m.cyl(x, y, z, z + 1.6, 1.1, 0.8, mat, { n: 6 });
        m.rod([x, y, z + 1.6], [x, y, z + h], 0.6, mat, { n: 6 });
        facing(m, side, x, y, z + h, () => { m.beam([0, -0.3, -0.2], [0, reach, 0.6], 0.5, 0.5, mat); m.box(-1.1, reach - 1.4, 0.4, 1.1, reach + 1.6, 1.3, mat, { bevel: 0.4 }); m.box(-0.8, reach - 1.1, 0, 0.8, reach + 1.3, 0.4, S.lamp); m.point('lamp', 0, reach, 0); });
        return m;
    },
    // Spotlight on a bracket, looking along `to`. 60
    spotlight(m, x, y, z, to = [0, 1, -0.6], r = 1.5) {
        const d = norm(to), p = [x, y, z + r + 0.8];
        m.box(x - 0.3, y - 0.3, z, x + 0.3, y + 0.3, z + r + 0.8, S.pipeDark);
        m.rod(sub(p, scale(d, r)), add(p, scale(d, r * 0.8)), r * 0.7, S.steelDark, { n: 8, r1: r });
        m.along(add(p, scale(d, r * 0.82)), add(p, scale(d, r)), () => m.poly(circle(0, 0, r * 0.84, 8).map(([a, b]) => [a, b, 0]), [0, 0, 1], S.lamp));
        return m.point('lamp', ...add(p, scale(d, r)));
    },
    // Board on two posts, seen from `side`. 50
    sign(m, side, x, y, z, w, h, mat = S.house, { post = 6 } = {}) { return facing(m, side, x, y, z, () => { for (const s of [w * 0.18, w * 0.82]) m.box(s - 0.35, -0.7, 0, s + 0.35, 0, post + h * 0.6, S.pipeDark); m.box(0, 0, post, w, 0.5, post + h, S.steelDark, { front: mat, back: S.steelDark }); }); },
    // Five-pointed star as a flat sign on a roof, slightly raised. 40
    emblem(m, x, y, z, r, mat = S.houseLight, h = 0.4) { return m.prism(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI * 0.75 + (i * Math.PI) / 5, q = i & 1 ? r * 0.42 : r; return [x + q * Math.cos(a), y + q * Math.sin(a)]; }), z, z + h, mat); },
    // ---------------------------------------------------------------- things standing around
    // Crate with a frame of battens. 70
    crate(m, x, y, z, w, d, h, mat = S.wood, trim = S.timber) {
        m.box(x + 0.2, y + 0.2, z, x + w - 0.2, y + d - 0.2, z + h - 0.2, mat);
        return m.detail(() => {
            for (const [a, b] of [[0, 0], [w - 1, 0], [0, d - 1], [w - 1, d - 1]]) m.box(x + a, y + b, z, x + a + 1, y + b + 1, z + h, trim);
            for (const q of [0, h - 0.9]) { m.box(x + 1, y + d - 0.3, z + q, x + w - 1, y + d, z + q + 0.9, trim); m.box(x + w - 0.3, y + 1, z + q, x + w, y + d - 1, z + q + 0.9, trim); m.box(x + 1, y, z + q, x + w - 1, y + 0.3, z + q + 0.9, trim); m.box(x, y + 1, z + q, x + 0.3, y + d - 1, z + q + 0.9, trim); }
        });
    },
    // Steel drums with rolled hoops and a bung: [[dx, dy, material], ...]. 80 each
    drums(m, x, y, z, list) {
        for (const [a, b, c = S.steelDark] of list) {
            const X = x + a, Y = y + b;
            m.lathe(X, Y, [[1.7, z], [1.7, z + 1.7], [1.86, z + 1.9], [1.7, z + 2.1], [1.7, z + 3.4], [1.86, z + 3.6], [1.7, z + 3.8], [1.7, z + 5.3], [1.5, z + 5.3], [1.5, z + 5.05]], c, { n: 10 });
            m.detail(() => m.cyl(X + 0.8, Y + 0.3, z + 5, z + 5.4, 0.35, 0.3, S.pipe, { n: 5 }));
        }
        return m;
    },
    jerrycan(m, x, y, z, yaw = 0, mat = S.olive) { return m.push().move(x, y, z).rotZ(yaw).box(-1.4, -0.6, 0, 1.4, 0.6, 3.4, mat, { bevel: 0.3 }).detail(() => { m.box(-0.8, -0.2, 3.4, 0.6, 0.2, 3.9, mat); m.box(0.7, -0.3, 3.2, 1.2, 0.3, 3.9, S.steelDark); }).pop(); },
    pallet(m, x, y, z, w = 9, d = 8) { for (let i = 0; i < 3; i++) m.box(x, y + (i * (d - 1.2)) / 2, z, x + w, y + (i * (d - 1.2)) / 2 + 1.2, z + 0.8, S.wood); return m.box(x, y, z + 0.8, x + w, y + d, z + 1.3, M.planks('timber:4', { pw: 2 })); },
    sandbags(m, pts, z = 0, rows = 2, mat = S.sack) {
        for (let i = 1; i < pts.length; i++) {
            const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 4.4)), yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
            for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) {
                const f = (k + (r & 1 ? 0.95 : 0.5)) / n;
                if (f <= 1) m.push().move(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, z + 1.1 + r * 1.8).rotZ(yaw + (hash(k, r, 4) - 0.5) * 0.3).scale(2.45, 1.5, 1.15).lathe(0, 0, [[0.55, -0.9], [0.95, -0.35], [0.95, 0.35], [0.5, 0.95]], mat, { smooth: true, n: 6 }).pop();
            }
        }
        return m;
    },
    hydrant(m, x, y, z, mat = M.paint('red:4')) { m.cyl(x, y, z, z + 0.6, 1.3, 1.3, S.steelDark, { n: 8 }); m.lathe(x, y, [[0.8, z + 0.6], [0.8, z + 3], [1.1, z + 3.2], [1, z + 3.8], [0.3, z + 4.5]], mat, { n: 8 }); return m.detail(() => { m.rod([x - 1.5, y, z + 2.4], [x + 1.5, y, z + 2.4], 0.45, S.steelDark, { n: 6 }); }); },
    bollard(m, x, y, z, h = 4) { return m.cyl(x, y, z, z + h, 0.9, 0.9, M.bands(S.yellow, [[h * 0.4, h * 0.7, S.black]]), { n: 8 }); },
    // Fuse box on a wall with door, handle and a cable leading down. 50
    fusebox(m, side, x, y, z, w = 4, h = 5, mat = S.steel) { return facing(m, side, x, y, z, () => { m.box(0, 0, 0, w, 1.4, h, mat, { bevel: 0.2 }); m.detail(() => { m.box(0.4, 1.4, 0.5, w - 0.4, 1.7, h - 0.5, S.steelLight); m.box(w - 1.2, 1.7, h * 0.45, w - 0.8, 2, h * 0.6, S.pipeDark); m.box(w * 0.4, 0.2, -z, w * 0.6, 0.8, 0, S.black); m.box(0.8, 1.7, h * 0.6, 1.7, 1.8, h * 0.8, S.yellow); }); }); },
    // Rack with spades, a pick and a bucket on a wall. 60
    tools(m, side, x, y, z) { return m.detail(() => facing(m, side, x, y, z, () => { m.box(0, 0, 4, 8, 0.5, 4.8, S.wood); for (const a of [1, 3, 5]) { m.box(a, 0.5, 0.4, a + 0.4, 0.9, 6, S.timber); m.box(a - 0.6, 0.5, -0.6, a + 1, 0.8, 1.2, S.steelDark); } m.lathe(7, 1.4, [[0.7, -0.6], [1, 1.2]], S.steelLight, { n: 6 }); })); },
    // ---------------------------------------------------------------- vehicles (front = +X)
    // Running gear with tracks: one part per picture of the moving track and one per axle.
    // x0..x1 = length, y = middle of a track, w = its width, h = its height, wheels = road wheels per side.
    // 280 and 40 per axle. Adds the animations `track` and `wheels`.
    tracks(m, { x0, x1, y, w, h, wheels = 6, r = h * 0.3, pitch = 3, frames = 3, belt = {}, thick = 0.8, disc = S.wheel }) {
        const home = m.now, X = (q) => (q < 0 ? x1 + q * h : x0 + q * h), loop = [[X(0.5), 0], [X(-0.62), 0], [X(-0.1), h * 0.36], [X(-1e-9), h * 0.66], [X(-0.24), h], [X(0.24), h], [X(0), h * 0.64], [X(0.12), h * 0.32]];
        const middle = [(x0 + x1) / 2, h / 2], inner = loop.map((p, i) => { const a = loop[(i + loop.length - 1) % loop.length], b = loop[(i + 1) % loop.length], t = norm([b[0] - a[0], b[1] - a[1], 0]), n = [t[1], -t[0]], s = (p[0] - middle[0]) * n[0] + (p[1] - middle[1]) * n[1] > 0 ? 1 : -1; return [p[0] - n[0] * thick * s, p[1] - n[1] * thick * s]; });
        const names = [], ring = (list, at) => list.map(([p, q]) => [p, at, q]), a = y - w / 2, b = y + w / 2;
        for (let k = 0; k < frames; k++) {
            const skin = M.links({ pitch, shift: k / frames, ...belt }), name = `track${k}`;
            m.now = home;
            m.part(name);
            names.push(name);
            m.oneSided(() => m.both(() => { m.skin([ring(loop, b), ring(loop, a)], skin, { crease: 60 }); m.skin([ring(inner, b), ring(loop, b)], S.trackRim, { crease: 60 }); }));
        }
        m.now = home;
        m.oneSided(() => m.both(() => {
            m.skin([ring(inner, a), ring(inner, b)], S.dark, { crease: 60 });
            m.detail(() => m.skin([ring(loop, a), ring(inner, a)], S.dark, { crease: 60 }));
        }));
        m.anim('track', { kind: 'tread', parts: names, way: pitch / frames });
        const axles = [], put = (name, x, z, R) => {
            m.now = home;
            m.part(name, { parent: m.parts[home].name, pivot: [x, 0, z] });
            axles.push(name);
            m.oneSided(() => m.both(() => {
                m.push().move(x, y - w * 0.2, z).rotX(-RIGHT);
                m.poly(circle(0, 0, R, 8).map(([p, q]) => [p, q, w * 0.6]), [0, 0, 1], disc);
                m.detail(() => {
                    m.lathe(0, 0, [[R, 0], [R, w * 0.6]], S.rubber, { n: 8, open: true, bottom: null, from: TAU / 16, to: TAU * 17 / 16 });
                    m.lathe(0, 0, [[R * 0.32, w * 0.6], [R * 0.2, w * 0.6 + 0.5]], S.steel, { n: 6, bottom: null });
                });
                m.pop();
            }));
        };
        const from = x0 + h * 0.62, to = x1 - h * 0.86;
        for (let i = 0; i < wheels; i++) put(`wheel${i}`, from + ((to - from) * i) / Math.max(1, wheels - 1), r + thick, r);
        m.anim('wheels', { kind: 'wheel', parts: axles, radius: r + thick });
        m.now = home;
        return m;
    },
    // Axles with tyres on both sides at the given x. 2 x 50 per axle
    wheels(m, list, y, r, w = 3, { disc = S.hub, twin = false } = {}) {
        const home = m.now, names = [];
        list.forEach((x, i) => {
            m.now = home;
            const name = `wheel${i}`;
            m.part(name, { parent: m.parts[home].name, pivot: [x, 0, r] });
            names.push(name);
            m.oneSided(() => m.both(() => {
                m.push().move(x, y, r).rotX(-RIGHT);
                m.lathe(0, 0, [[r * 0.8, -w / 2], [r, -w / 2 + 0.5], [r, w / 2 - 0.5], [r * 0.8, w / 2], [r * 0.6, w / 2], [r * 0.52, w / 2 - 0.5]], S.tyre, { n: 12, top: disc, bottom: S.rubber });
                if (twin) m.lathe(0, 0, [[r * 0.8, -w * 1.6], [r, -w * 1.6 + 0.5], [r, -w * 0.6 - 0.5], [r * 0.8, -w * 0.6]], S.tyre, { n: 12, bottom: S.rubber });
                m.pop();
            }));
        });
        m.anim('wheels', { kind: 'wheel', parts: names, radius: r });
        m.now = home;
        return m;
    },
    // Head lamp in a housing with a guard, looking to +X. 40
    headlamp(m, x, y, z, r = 1, mat = S.steelDark) { m.rod([x - r * 1.4, y, z], [x, y, z], r * 0.8, mat, { n: 8, r1: r * 1.15 }); m.along([x + 0.05, y, z], [x + 1, y, z], () => m.poly(circle(0, 0, r * 0.95, 8).map(([a, b]) => [a, b, 0]), [0, 0, 1], S.head)); return m.detail(() => { m.beam([x + 0.5, y, z - r * 1.3], [x + 0.5, y, z + r * 1.3], 0.25, 0.25, mat); }); },
    // Round hatch with a raised rim, a hinge and a handle. 60
    lid(m, x, y, z, r = 2.4, mat = S.steelDark) { m.lathe(x, y, [[r, z], [r, z + 0.7], [r * 0.86, z + 1], [r * 0.6, z + 1.25]], mat, { n: 10 }); return m.detail(() => { m.box(x - r - 0.5, y - 0.8, z, x - r + 0.4, y + 0.8, z + 1, S.pipeDark); m.box(x + r * 0.2, y - 0.6, z + 1.25, x + r * 0.45, y + 0.6, z + 1.65, S.pipe); }); },
    // Whip aerial that sways in the wind. 24
    aerial(m, x, y, z, h, mat = S.black) { const before = m.wind, foot = m.at3([x, y, z])[2]; m.cyl(x, y, z, z + 1, 0.7, 0.5, S.steelDark, { n: 5 }); m.sway((a, b, c) => clamp((c - foot) / h) ** 2 * 0.5); for (let i = 0; i < 3; i++) m.rod([x, y, z + (h * i) / 3], [x, y, z + (h * (i + 1)) / 3], 0.55, mat, { n: 4 }); return m.sway(before); },
    // Tow hook with a shackle on a plate facing +X. 40
    hook(m, x, y, z, mat = S.steelDark) { return m.detail(() => { m.box(x - 0.6, y - 0.9, z - 0.9, x, y + 0.9, z + 0.9, mat); m.pipe([[x - 0.3, y - 0.55, z], [x + 1.4, y - 0.55, z - 0.2], [x + 1.4, y + 0.55, z - 0.2], [x - 0.3, y + 0.55, z]], 0.28, S.pipe, { n: 4 }); }); },
    // Spare track links on a plate, lying flat. 14 each
    links(m, x, y, z, n = 3, w = 3, mat = S.gun) { for (let i = 0; i < n; i++) m.box(x + i * 2.1, y - w / 2, z, x + i * 2.1 + 1.8, y + w / 2, z + 0.8, mat, { bevel: 0.25 }); return m; },
    exhaust(m, points, r = 0.9, mat = S.gun) { m.pipe(points, r, mat, { n: 7, open: true }); const [a, b] = points.slice(-2), [, , d] = walk(a, b); m.along(sub(b, scale(d, 0.2)), b, () => m.poly(circle(0, 0, r * 0.98, 7).map(([p, q]) => [p, q, 0]), [0, 0, 1], S.dark)); return m.point('exhaust', ...b); },
    // Gun barrel along +X with sleeve and muzzle brake; gives the point `muzzle`. 90
    barrel(m, x0, x1, y, z, r, { mat = S.gun, brake = true, sleeve = 0.3 } = {}) {
        const l = x1 - x0;
        m.push().move(x0, y, z).rotY(RIGHT);
        m.lathe(0, 0, [[r + 0.7, 0], [r + 0.7, l * sleeve], [r, l * sleeve + 0.8], [r * 0.92, l - 1.4]], mat, { n: 8, top: S.dark });
        m.detail(() => m.lathe(0, 0, [...(brake ? [[r * 0.92, l - 4], [r + 0.7, l - 3.6], [r + 0.7, l]] : [[r * 0.92, l - 1.4], [r * 0.92, l]]), [r * 0.55, l], [r * 0.55, l - 1.4]], mat, { n: 8, open: true, bottom: null }));
        m.pop();
        return m.point('muzzle', x1, y, z);
    },
};
// Discs of wheels, painted around their middle: [[share of the radius, colour], ...] from the hub outwards.
export const disc = (rings, { bolts = 0, at = 0.5, bolt = 'steel:6', ...props } = {}) => M.make((o, s, t, w, h) => {
    const x = s - w / 2, y = t - h / 2, r = Math.hypot(x, y) / (Math.min(w, h) / 2);
    M.set(o, (rings.find(([to]) => r <= to) ?? rings[rings.length - 1])[1]);
    if (!bolts) return;
    const a = Math.round((Math.atan2(y, x) / TAU) * bolts) * (TAU / bolts), k = (at * Math.min(w, h)) / 2;
    if (Math.abs(x - Math.cos(a) * k) < o.px * 0.5 && Math.abs(y - Math.sin(a) * k) < o.px * 0.5) { M.set(o, bolt); M.wear(o, 1); }
}, { edge: 0, ...props });
S.wheel = disc([[0.3, 'steel:3.6'], [0.42, 'ink:4'], [0.66, 'steel:4.4'], [0.76, 'steel:2.4'], [1, 'ink:5']], { bolts: 6 });
S.hub = disc([[0.36, 'steel:5.4'], [0.5, 'steel:3'], [0.86, 'steel:4.6'], [1, 'steel:2.2']], { bolts: 5, at: 0.68 });
S.tyre = M.make((o, s, t, w, h) => { const tread = t > h * 0.22 && t < h * 0.52; M.set(o, tread && M.mod(s + (t % 2 < 1 ? 1 : 0), 2) < o.px ? 'ink:3' : tread ? 'ink:6' : 'ink:5'); }, { edge: 0 });
S.trackRim = M.make((o, s) => { const v = M.mod(s, 3); M.set(o, v < o.px ? 'ink:3' : v < 2 * o.px ? 'gun:5' : 'gun:3.4'); if (v < o.px) M.wear(o, 0.7); }, { edge: 0.5 });
export { M };
