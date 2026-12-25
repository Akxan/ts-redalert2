// What belongs to homes on wheels and what people put around them: wheels, drawbar, props, canvas roofs, grills, folding chairs, coloured lamps, flamingos.
import { H, M, MAT, TAU } from '../../lib/house.mjs';

export const ALU = H.plate('steel:6', { gloss: 0.5 });
// Canvas in stripes that run up the cloth.
export const stripes = (a, b, pitch = 4.8) => H.once(`stripes ${a} ${b} ${pitch}`, () => M.make((o, s) => M.set(o, M.mod(s, pitch) < pitch / 2 ? a : b), { kind: 'none', surface: 'canvas', edge: 0.3 }));
// Paint that changes its colour at the height z of the model.
export const twoTone = (z, low, high) => ({ ...low, place: true, shade: (o, ...at) => (o.z < z ? low : high).shade(o, ...at) });

// ---------------------------------------------------------------- running gear, in the frame of a wall whose y = 0 is the skin
// Dark arch over the wheels at x0 and x1, from the lower edge of the skin upwards, with a bright rim.
export function wheelArch(m, x0, x1, low, { r = 3.5, z = 2.6, rim = ALU } = {}) {
    const from = Math.asin((low - z) / r), bend = (x, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const q = a + ((b - a) * i) / n; return [x + r * Math.cos(q), z + r * Math.sin(q)]; });
    const line = (n) => [...bend(x1, from, TAU / 4, n), ...bend(x0, TAU / 4, TAU / 2 - from, n)];
    m.level(() => m.poly(line(3).map(([x, h]) => [x, 0.1, h]), [0, 1, 0], MAT.void), () => { m.poly(line(6).map(([x, h]) => [x, 0.1, h]), [0, 1, 0], MAT.void); m.pipe(line(6).map(([x, h]) => [x, 0.2, h]), 0.22, rim, { n: 4 }); });
}
// Wheel with a white side wall and a bright cap.
export function roadWheel(m, x, { r = 2.6, out = 0.5, white = H.rubber('white:5.8') } = {}) {
    m.push().move(x, out - 1.6, r).rotX(-TAU / 4);
    m.core(() => m.cyl(0, 0, 0, 1.6, r, r, MAT.rubber, { n: 7 }));
    m.detail(() => m.level(
        () => { m.lathe(0, 0, [[r, 0], [r, 1.4], [r * 0.6, 1.6]], MAT.rubber, { n: 9 }); m.lathe(0, 0, [[r * 0.6, 1.5], [0.4, 1.85]], ALU, { n: 6 }); },
        () => { m.lathe(0, 0, [[r - 0.3, 0], [r, 0.25], [r, 1.3], [r - 0.25, 1.6], [r * 0.8, 1.65]], MAT.rubber, { n: 18 }); m.lathe(0, 0, [[r * 0.8, 1.6], [r * 0.58, 1.62]], white, { n: 18 }); m.lathe(0, 0, [[r * 0.58, 1.6], [r * 0.5, 1.4], [r * 0.3, 1.6], [0.3, 1.9]], ALU, { n: 14, smooth: true }); },
    ));
    m.pop();
}
// Drawbar before the front wall: two beams, coupling, jack with a small wheel, two gas bottles with their strap. z = lower edge of the skin.
export function drawbar(m, x, z, { wide = 13, out = 7.6, gas = 'white:5.8', high = 6 } = {}) {
    for (const s of [-1, 1]) m.beam([x + (s * wide) / 2, -1, z - 0.4], [x + s * 0.4, out - 1.6, z - 0.4], 0.7, 1, MAT.steelDark);
    m.detail(() => {
        m.box(x - 0.7, out - 2.4, z - 0.8, x + 0.7, out, z + 0.4, MAT.steelDark, { bevel: 0.2 }); m.box(x - 3, 0.3, z + 0.1, x + 3, 2.9, z + 0.4, MAT.steelDark);
        m.rod([x + 1.4, out - 3, 0.9], [x + 1.4, out - 3, z + 5], 0.28, MAT.galvanised, { n: 6 }); m.rod([x + 1.4, out - 3, z + 4.9], [x + 2.8, out - 3, z + 4.9], 0.12, MAT.galvanised, { n: 4 });
        m.push().move(x + 1.1, out - 3, 0.95).rotY(TAU / 4); m.cyl(0, 0, 0, 0.6, 0.95, 0.95, MAT.rubber, { n: 9 }); m.pop();
        m.box(x - 2.5, 0.6, z + high * 0.55, x + 2.5, 2.7, z + high * 0.55 + 0.4, ALU);
    });
    for (const s of [-1, 1]) H.gasBottle(m, x + s * 1.25, 1.6, z + 0.3, { c: gas, h: high });
}
// Jack on a slab under the corner of a caravan, up to the height z.
export const prop = (m, x, y, z) => m.detail(() => { m.box(x - 1.7, y - 1.1, -0.3, x + 1.7, y + 1.1, 0.7, MAT.foot); m.prism([[x - 1.1, y - 0.9], [x + 1.1, y - 0.9], [x + 1.1, y + 0.9], [x - 1.1, y + 0.9]], 0.6, z + 0.1, MAT.steelDark, { taper: 0.4 }); });

// ---------------------------------------------------------------- on walls and roofs, in the frame of the wall
// Canvas roof on a wall from x0 to x1: `out` deep, its upper edge at z, its front lower by `fall`, with a valance, on two poles that stand at `ground`.
// torn = one pole has gone, the cloth hangs down in rags.
export function canvasRoof(m, x0, x1, z, { out = 12, fall = 4.4, mat = stripes('teal:4.4', 'white:6'), ground = 0, torn = false } = {}) {
    const cloth = torn ? H.tattered(mat) : mat, at = (u, q) => [x0 + (x1 - x0) * u, out * q - 0.1, z - fall * q - Math.sin(Math.PI * q) * (0.4 + 0.5 * Math.sin(Math.PI * u)) - (torn ? 9 * q * u * u : 0)];
    const row = (q, k, down = 0) => Array.from({ length: k + 1 }, (_, i) => { const [x, y, h] = at(i / k, q); return [x, y + (down ? 0.1 : 0), h - down]; }), roof = (k, n) => m.skin(Array.from({ length: n + 1 }, (_, j) => row(j / n, k)), cloth, { closed: false, crease: 60 });
    m.sway(0.05).sheer(() => { m.core(() => roof(1, 1)); m.detail(() => { m.level(() => roof(3, 2), () => roof(6, 4)); m.skin([row(1, 3), row(1, 3, 1.7)], cloth, { closed: false }); }); });
    m.sway(0).detail(() => {
        m.box(x0 - 0.2, -0.1, z - 0.3, x1 + 0.2, 0.5, z + 0.3, ALU);
        for (const [x, u] of torn ? [[x0 + 0.5, 0.02]] : [[x0 + 0.5, 0.02], [x1 - 0.5, 0.98]]) m.rod([x, out - 0.5, ground - 0.2], [x, out - 0.5, at(u, 1)[2]], 0.2, ALU, { n: 5 });
        if (!torn) m.rod([x0, out - 0.4, z - fall - 0.1], [x1, out - 0.4, z - fall - 0.1], 0.16, ALU, { n: 4 });
    });
}
// Small roof of sheet metal over a window from x0 to x1.
export const visor = (m, x0, x1, z, mat, out = 2.8) => m.detail(() => m.extrude('x', [[-0.1, z + 1.7], [out, z + 0.3], [out, z - 0.5], [out - 0.2, z - 0.5], [out - 0.2, z + 0.1], [-0.1, z + 1.4]], x0 - 0.8, x1 + 0.8, mat));
// Hood of the machine that cools a caravan, on its roof; the slits look to -y.
export const roofCooler = (m, x, y, z, turn = 0, mat = H.plate('white:5.4')) => H.stand(m, x, y, z, turn, () => {
    m.extrude('x', [[-4.4, -0.1], [4.2, -0.1], [4.2, 0.9], [2.4, 2.5], [-3.6, 2.7], [-4.4, 2.2]], -3, 3, mat);
    m.detail(() => { m.box(-2.6, -4.6, 0.4, 2.6, -4.3, 2, MAT.black, { back: H.louvre('steel:5', 0.5) }); m.box(-3.3, -4.6, -0.05, 3.3, 4.4, 0.25, MAT.zinc); });
});

// Roof of a mobile home: sheets bent over bows, `h` high in the middle, a board along its edge, ribs where the sheets meet. A breach tears them open.
// Returns at(y) = [height, slope] of its surface.
export function bowRoof(m, [x0, y0, x1, y1], z, { h = 3.8, over = 1.3, mat, wall, trim, ribs = 8.2 } = {}) {
    const mid = (y0 + y1) / 2, half = (y1 - y0) / 2 + over, L = x0 - over, R = x1 + over, up = (y) => z + h * (1 - ((y - mid) / half) ** 2), rows = [-1, -0.5, 0, 0.5, 1].map((u) => mid + u * half);
    rows.slice(1).forEach((b, i) => { const [low, high] = i < 2 ? [rows[i], b] : [b, rows[i]]; H.slope(m, [[L, low, up(low)], [R, low, up(low)], [R, high, up(high)], [L, high, up(high)]], { mat, flat: true, thick: 0.5 }); });
    const whole = (x, y, q) => !m.damaged || !H.isTorn(m, x, y, q, 0.5), n = m.damaged ? Math.round((R - L) / 4) : 1, p = (R - L) / n;
    for (const y of [y0 - over, y1 + over]) for (let i = 0; i < n; i++) if (whole(L + (i + 0.5) * p, y, z)) m.box(L + i * p, y - 0.25, z - 1.5, L + (i + 1) * p, y + 0.25, z + 0.25, trim);
    for (const [x, s, w] of [[L, -1, x0], [R, 1, x1]]) for (let i = 0; i < 4; i++) {
        const [a, b] = [rows[i], rows[i + 1]], c = (a + b) / 2;
        if (whole(x, c, up(c) - 1)) m.extrude('x', [[a, z - 1.5], [b, z - 1.5], [b, up(b) + 0.15], [a, up(a) + 0.15]], x - 0.25, x + 0.25, trim);
        const [p0, p1] = [Math.max(a, y0), Math.min(b, y1)]; if (whole(w, c, z + 1)) m.poly([[w, p0, z], [w, p1, z], [w, p1, up(p1) - 0.1], [w, p0, up(p0) - 0.1]], [s, 0, 0], wall);
    }
    m.poly([[L, y0 - over, z - 0.6], [R, y0 - over, z - 0.6], [R, y0, z - 0.6], [L, y0, z - 0.6]], [0, 0, -1], trim); m.poly([[L, y1, z - 0.6], [R, y1, z - 0.6], [R, y1 + over, z - 0.6], [L, y1 + over, z - 0.6]], [0, 0, -1], trim);
    // Lower chords of the bows, on which the ceiling hangs.
    H.inner(m, () => { for (let x = x0 + 5; x < x1; x += 8.2) if (whole(x, mid, z)) m.box(x - 0.4, y0 + 0.6, z - 0.2, x + 0.4, y1 - 0.6, z + 0.8, MAT.pine); });
    m.fine(() => { for (let x = x0 + ribs / 2; x < x1; x += ribs) rows.slice(1).forEach((b, i) => { const a = rows[i]; if (whole(x, (a + b) / 2, up((a + b) / 2))) m.beam([x, a, up(a) + 0.05], [x, b, up(b) + 0.05], 0.4, 0.3, mat); }); });
    return { at: (y) => [up(y), Math.atan((-2 * h * (y - mid)) / half ** 2)] };
}
// Roof of bent sheets before a wall, in the frame of the wall from x0 to x1: `out` deep, its upper edge at z, its front lower by `fall`, posts = places of
// its posts, which stand at `ground`.
export function panRoof(m, x0, x1, z, { out = 10, fall = 2.6, mat, post = H.plate('white:5.8'), posts = [x0 + 0.8, x1 - 0.8], ground = 0 } = {}) {
    const low = z - fall, n = Math.round((x1 - x0) / 2.6), p = (x1 - x0) / n;
    m.poly([[x0, out, low], [x1, out, low], [x1, -0.1, z], [x0, -0.1, z]], [0, 1, 1], mat); m.poly([[x0, out, low - 0.3], [x1, out, low - 0.3], [x1, -0.1, z - 0.3], [x0, -0.1, z - 0.3]], [0, 0, -1], post);
    // Scalloped edge.
    m.detail(() => { m.box(x0, out - 0.1, low - 0.7, x1, out + 0.2, low + 0.1, mat); m.level(() => {}, () => { for (let i = 0; i < n; i++) { const a = x0 + i * p; m.poly([[a, out + 0.1, low - 0.6], [a + p, out + 0.1, low - 0.6], [a + p * 0.8, out + 0.1, low - 1.5], [a + p * 0.2, out + 0.1, low - 1.5]], [0, 1, 0], mat); } }); });
    m.fine(() => { for (let i = 0; i <= n; i++) m.beam([x0 + i * p, -0.1, z + 0.12], [x0 + i * p, out, low + 0.12], 0.3, 0.3, post); });
    for (const x of posts) { m.core(() => m.box(x - 0.45, out - 1.4, ground, x + 0.45, out - 0.5, low, post)); m.detail(() => { m.box(x - 0.4, out - 1.4, ground - 0.1, x + 0.4, out - 0.6, low + 0.1, post); for (const s of [-1, 1]) if (x + s * 3 > x0 - 0.5 && x + s * 3 < x1 + 0.5) m.pipe([[x, out - 1, low - 4], [x + s * 1.1, out - 1, low - 2.4], [x + s * 2.8, out - 1, low - 0.3]], 0.2, post, { n: 4 }); }); }
    m.detail(() => m.box(x0, out - 1.3, low - 0.5, x1, out - 0.7, low + 0.1, post));
}
// Machine that cools one room, in the lower part of its window: middle x, sill z, two brackets under it.
export const windowCooler = (m, x, z, { w = 5.8, h = 4, out = 3.4, mat = H.plate('stone:5.4') } = {}) => m.detail(() => {
    m.box(x - w / 2, -1.1, z, x + w / 2, out, z + h, mat, { front: H.louvre('steel:4.4', 0.55), bevel: 0.15 }); m.fine(() => { H.frame(m, x - w / 2, z, x + w / 2, z + h, 0.4, out - 0.1, out + 0.15, mat); for (const s of [-1, 1]) m.box(x + (s * w) / 2 - 0.12, 0.6, z + 1, x + (s * w) / 2 + 0.12, out - 0.6, z + h - 0.8, H.louvre('steel:4.4', 0.55)); });
    for (const s of [-1, 1]) m.beam([x + s * w * 0.32, -0.1, z - 2.4], [x + s * w * 0.32, out - 0.6, z - 0.1], 0.3, 0.3, MAT.steelDark);
});

// ---------------------------------------------------------------- around the house
// Old tyre that lies at (x, y, z), leaning by `slope` around the axis x; fill = what lies in it.
export const tyre = (m, x, y, z = 0, { r = 2.5, h = 1.6, slope = 0, mat = MAT.rubber, fill = MAT.void } = {}) => m.detail(() => {
    m.push().move(x, y, z).rotX(slope);
    m.level(() => m.lathe(0, 0, [[r * 0.94, 0], [r, h * 0.5], [r * 0.9, h], [r * 0.56, h * 0.9]], mat, { n: 9, top: fill }), () => m.lathe(0, 0, [[r * 0.88, 0], [r, h * 0.16], [r, h * 0.84], [r * 0.88, h], [r * 0.6, h * 0.94], [r * 0.56, h * 0.5]], mat, { n: 18, top: fill }));
    m.pop();
});
// Hubcap on a wall.
export const hubcap = (m, x, z, r = 1.2) => m.detail(() => { m.push().move(x, -0.1, z).rotX(-TAU / 4); m.round(r, (n) => m.lathe(0, 0, [[r, 0], [r * 0.9, 0.3], [r * 0.5, 0.2], [r * 0.3, 0.5], [0, 0.55]], MAT.chrome, { n: Math.min(n, 12) })); m.pop(); });
// Railing of planks along points [x, y] at height z.
export function plankRail(m, points, z, { h = 7.6, mat = MAT.board, every = 9 } = {}) {
    points.slice(1).forEach((b, k) => {
        const a = points[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / every)), last = k === points.length - 2;
        m.detail(() => H.stand(m, a[0], a[1], z, Math.atan2(b[1] - a[1], b[0] - a[0]) / (TAU / 4), () => {
            for (let i = 0; i <= (last ? n : n - 1); i++) { const x = (l * i) / n; m.box(x - 0.35, -0.35, -0.1, x + 0.35, 0.35, h - 0.4, mat); }
            m.box(k ? 0.7 : -0.5, -0.65, h - 0.5, l + 0.6, 0.65, h - 0.1, mat); m.box(k ? 0.4 : -0.3, 0.25, h * 0.46, l + 0.2, 0.55, h * 0.46 + 1, mat);
        }));
    });
    return m;
}
// Folding chair of tubes with webbing; one sits on it looking to +y.
export const foldingChair = (m, x, y, z = 0, turn = 0, c = 'red:4.4') => H.stand(m, x, y, z, turn, () => { const web = stripes(c, 'white:6', 1.36); m.core(() => { m.box(-2, -1.8, 0, 2, 1.8, 3.4, web); m.box(-2, -2.6, 3, 2, -2, 8, web); }); m.detail(() => {
    m.box(-1.7, -1.6, 3.2, 1.7, 1.6, 3.5, web); m.push().move(0, -1.4, 3.6).rotX(0.24); m.box(-1.7, -0.2, 0, 1.7, 0.1, 4.4, web); m.pop();
    for (const s of [-1.85, 1.85]) { m.rod([s, -2, 0], [s, 1.6, 5.2], 0.17, ALU, { n: 4 }); m.rod([s, 1.9, 0], [s, -2.5, 8.2], 0.17, ALU, { n: 4 }); m.rod([s, -1.6, 5.2], [s, 1.8, 5.2], 0.24, MAT.pine, { n: 4 }); }
}); });
// Round grill on three legs with sausages on it, the lid leans on a leg.
export const kettleGrill = (m, x, y, z = 0, { c = 'red:3.8', r = 2.3 } = {}) => m.core(() => m.lathe(x, y, [[r, z], [0.6, z + 3.4], [r, z + 5.6]], H.plate(c), { n: 5 })).detail(() => {
    const pan = H.plate(c, { gloss: 0.6 }), up = z + 5.4;
    for (let i = 0; i < 3; i++) { const a = 0.5 + (TAU * i) / 3; m.rod([x + r * 0.5 * Math.cos(a), y + r * 0.5 * Math.sin(a), up - 1.2], [x + r * Math.cos(a), y + r * Math.sin(a), z - 0.1], 0.16, MAT.zinc, { n: 4 }); }
    m.round(r, (n) => m.lathe(x, y, [[0.5, up - 1.9], [r * 0.82, up - 1.1], [r, up + 0.2], [r * 0.9, up]], pan, { n: Math.min(n, 14), smooth: true, top: MAT.grating }));
    m.fine(() => { for (const [a, b] of [[-0.7, 0.6], [0.2, 0.8], [0.5, -0.5]]) m.rod([x + a - 0.6, y + b, up + 0.2], [x + a + 0.6, y + b + 0.3, up + 0.2], 0.2, H.cloth('brick:3.6'), { n: 5 }); });
    m.push().move(x + r + 0.5, y + 0.4, z + 2.1).rotY(1.2); m.round(r, (n) => m.lathe(0, 0, [[r, 0], [r * 0.8, 0.9], [0.4, 1.6]], pan, { n: Math.min(n, 14), smooth: true, bottom: MAT.void })); m.pop();
});
// Flamingo of plastic on two wires, looking to +x; low = it bends down to the grass.
export const flamingo = (m, x, y, { turn = 0, c = 'blossom:5.4', low = false } = {}) => H.stand(m, x, y, 0, turn, () => m.detail(() => {
    const pink = H.plate(c, { gloss: 0.4 }), neck = low ? [[1.2, 0, 4.7], [2.2, 0, 5.4], [2.9, 0, 4.4], [3, 0, 2.9]] : [[1.2, 0, 4.7], [2.1, 0, 5.6], [1.7, 0, 6.8], [2.1, 0, 7.8], [2.7, 0, 7.6]], [hx, , hz] = neck.at(-1);
    for (const s of [-0.3, 0.3]) m.rod([s, s, -0.4], [0.1, s, 4], 0.09, MAT.steelDark, { n: 3 });
    m.push().move(0, 0, 4.4).rotY(-0.2).scale(1.75, 0.9, 0.95); m.level(() => m.ball(0, 0, 0, 1, pink, { n: 7, rows: 4 }), () => m.ball(0, 0, 0, 1, pink, { n: 12, rows: 7 })); m.pop();
    m.rod([-1.2, 0, 4.6], [-2.6, 0, 4.1], 0.6, pink, { n: 5, r1: 0.1 }); m.pipe(neck, 0.32, pink, { n: 5 }); m.ball(hx, 0, hz, 0.5, pink, { n: 6, rows: 4 });
    m.rod([hx + (low ? 0 : 0.3), 0, hz - 0.1], [hx + (low ? 0.2 : 0.9), 0, hz - 0.9], 0.2, MAT.black, { n: 4, r1: 0.06 });
}));
// Wire with coloured lamps between two points, `sag` lower in its middle.
export function lampString(m, a, b, { sag = 1.6, every = 3 } = {}) {
    const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / every)), at = (t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t - (i === 2 ? sag * 4 * t * (1 - t) : 0)), colours = ['warm', 'red', 'amber', 'green'].map(H.lamp);
    return m.detail(() => { m.cable(a, b, sag, 0.08, MAT.black, { n: 3, steps: 5 }); for (let i = 1; i < n; i++) { const [x, y, z] = at(i / n); m.ball(x, y, z - 0.35, 0.42, colours[i % 4], { n: 5, rows: 3 }); } });
}
// Agave: stiff leaves out of one heart.
export const agave = (m, x, y, { z = 0, r = 3, h = 4.4, c = 'conifer:6.4' } = {}) => m.detail(() => {
    const d = H.dice(m, `agave ${x} ${y}`), leaf = M.paint(c, { kind: 'none', surface: 'none', edge: 0.3 });
    for (let i = 0; i < 11; i++) { const inner = i > 6, a = d(0, 0.4) + (TAU * i) / (inner ? 4 : 7), q = r * (inner ? 0.45 : 1), up = h * (inner ? 1 : 0.62); m.rod([x, y, z - 0.1], [x + q * Math.cos(a), y + q * Math.sin(a), z + up * d(0.85, 1.1)], 0.55, leaf, { n: 4, r1: 0.05 }); }
});
// Board for the waves, standing in the plane x z of its frame, its deck to +y: l long, w wide.
export function surfboard(m, { l = 21, w = 4.4, c = 'cream:5.8', stripe = 'orange:4.6' } = {}) {
    const skin = M.make((o, s, t, W) => M.set(o, Math.abs(s - W / 2) < 0.5 || (t > l * 0.72 && t < l * 0.76) ? stripe : c), { kind: 'none', surface: 'plate', edge: 0.4, gloss: 0.5 });
    const outline = (n) => { const half = Array.from({ length: n + 1 }, (_, i) => [(w / 2) * Math.sin(Math.PI * Math.min(1, 0.12 + (0.88 * i) / n)) ** 0.62 * (i === n ? 0 : 1), (l * i) / n]); return [...half, ...half.slice(0, -1).reverse().map(([a, b]) => [-a, b])]; };
    m.core(() => m.extrude('y', outline(3), -0.3, 0.3, skin)); return m.detail(() => { m.extrude('y', outline(7), -0.3, 0.3, skin, { bevel: 0.15 }); m.extrude('x', [[-0.2, 1.2], [-1.8, 1], [-0.2, 3.2]], -0.12, 0.12, MAT.black); });
}
// Suit for cold water on its hanger, in the frame of the wall it hangs on; z = its shoulders.
export const wetsuit = (m, x, z, { c = 'ink:5', trim = 'teal:5' } = {}) => m.detail(() => {
    const suit = H.rubber(c), stripe = H.rubber(trim);
    m.box(x - 0.1, -0.1, z + 0.8, x + 0.1, 0.8, z + 1.2, MAT.iron); m.rod([x - 1.8, 0.7, z], [x + 1.8, 0.7, z], 0.14, MAT.oak, { n: 4 }); m.rod([x, 0.7, z], [x, 0.7, z + 1], 0.08, MAT.iron, { n: 3 });
    m.prism([[x - 1.7, 0.3], [x + 1.7, 0.3], [x + 1.7, 1.2], [x - 1.7, 1.2]], z - 5.4, z - 0.1, suit, { taper: 1.12 });
    m.prism([[x - 1.2, 1.1], [x + 1.2, 1.1], [x + 1.2, 1.32], [x - 1.2, 1.32]], z - 3.6, z - 0.5, stripe, { taper: 1.2 });
    for (const s of [-1, 1]) { m.beam([x + s * 1.9, 0.75, z - 0.4], [x + s * 2.5, 0.75, z - 4.6], 0.8, 0.8, suit); m.beam([x + s * 0.8, 0.75, z - 5.2], [x + s * 0.9, 0.75, z - 10.4], 0.8, 1.1, suit); m.beam([x + s * 1.35, 0.75, z - 5.6], [x + s * 1.45, 0.75, z - 10], 0.98, 0.3, stripe); }
});

// ---------------------------------------------------------------- what a fire leaves
// Sheet of a side wall with a ragged edge, in the frame of the wall from x0 to x1: highest at its ends.
export function raggedSheet(m, x0, x1, z, high, mat, { t = 0.5, seed = 1 } = {}) {
    const n = Math.max(3, Math.round((x1 - x0) / 3.4)), p = (x1 - x0) / n, edge = Array.from({ length: n + 1 }, (_, i) => { const u = Math.abs(i / n - 0.5) * 2; return [x0 + i * p, z + Math.max(0.6, high * (0.2 + 0.8 * u ** 1.8) * (0.5 + 0.7 * H.hash(i, seed, 4)))]; });
    m.extrude('y', [[x0, z], [x1, z], ...edge.reverse()], -t, 0, mat, { end: mat });
}
