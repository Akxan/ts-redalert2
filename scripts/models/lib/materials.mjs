// Surfaces. A material paints one texel: shade(o, s, t, w, h, X, Y, Z, seed)
//   s, t = place on the face in units (t runs up on walls), w, h = size of the face, X, Y, Z = place in the model
//   o.px = size of a texel in units, o.broken = damaged state, o.real = the model has the scale of life
// and writes o.ramp and o.tone (0..7), or o.index for a fixed colour: 0 = hole, lamps, glow.
// o.wear (0..1) says how early weather gets at the texel: seams, rivets, sills. Lines are one texel wide: `line(s, pitch, o)`.
//
// Corners, worn edges and the order of wear are added by bake.mjs. Rust, dirt, snow and water are the business of the
// renderer: a material shows the thing clean.
//
// Colours: 'ramp:tone', '#rrggbb' or [r, g, b] (the nearest there is). Factors such as seam: 0.62 darken or lighten what is there.
//
// Properties of a material: kind = what it is made of, where the colour does not tell it (see KINDS in Model.mjs);
// surface = the fine structure the renderer lays over it (SURFACES in Model.mjs), every maker has a sensible one;
// edge = how much its edges shine (0..1); density = texels per unit; cut = has holes to look through;
// casts: false = throws no baked shade.
//
// Real models leave bricks, roof tiles and planks to the renderer, which draws them in their true size: there these makers
// only paint the colour. In older models they paint the courses themselves.
import { GLOW, LAMP, color, indexOf } from './palette.mjs';
import { clamp } from './math.mjs';
import { KINDS, SURFACES, kindOf, surfaceOf } from './Model.mjs';
import { hash, noise3 } from './noise.mjs';

export const mod = (a, b) => ((a % b) + b) % b;
// Factor of brightness -> steps of a ramp.
const gains = new Map();
export const gain = (k) => { let v = gains.get(k); if (v === undefined) gains.set(k, (v = Math.log(k) * 6)); return v; };
export const set = (o, c, k = 1) => { const q = color(c); o.ramp = q.ramp; o.tone = q.tone + (k === 1 ? 0 : gain(k)); o.index = -1; };
export const mul = (o, k) => { o.tone += gain(k); };
export const wear = (o, v) => { if (v > o.wear) o.wear = v; };
export const line = (v, pitch, o, at = 0) => mod(v - at, pitch) < o.px;
export const H = (a, b, s) => hash(Math.floor(a), Math.floor(b), s | 0);
export const make = (shade, props = {}) => ({ ...props, shade, kind: props.kind === undefined ? undefined : typeof props.kind === 'string' ? kindOf(props.kind) : props.kind, surface: props.surface === undefined ? undefined : typeof props.surface === 'string' ? surfaceOf(props.surface) : props.surface });
// The same surface with other properties: of('masonry', white) is plaster instead of painted metal.
export const of = (kind, material, props = {}) => ({ ...material, ...props, kind: kindOf(kind), surface: props.surface === undefined ? fitting(kindOf(kind), material.surface) : surfaceOf(props.surface) });
// What a surface becomes when something turns out to be made of another kind of material.
const METALLIC = ['plate', 'cast', 'sheet', 'tread'].map(surfaceOf), MINERAL = ['concrete', 'plaster', 'brick', 'stone', 'felt', 'tile', 'gravel'].map(surfaceOf);
export function fitting(kind, surface = 0) {
    if (METALLIC.includes(surface)) return kind === KINDS.masonry ? SURFACES.plaster : kind === KINDS.wood || kind === KINDS.none ? SURFACES.none : surface;
    return MINERAL.includes(surface) && kind === KINDS.metal ? SURFACES.plate : surface;
}
// What a plain colour is most likely painted on.
const UNDER = Object.fromEntries([...'steel gun cream white olive red orange gold copper team'.split(' ').map((r) => [r, 'plate']), ['stone', 'concrete'], ['brick', 'plaster'], ['terracotta', 'plaster'], ['skin', 'skin'], ['cloth', 'cloth'], ['glass', 'glass']]);
const under = (c, { kind, surface }) => surface ?? { masonry: 'plaster', metal: 'plate', wood: 'none' }[kind] ?? (kind === 'none' && !['skin', 'cloth'].includes(color(c).ramp.name) ? 'none' : UNDER[color(c).ramp.name] ?? 'none');

// Even panels over a face: column, row, distance to their lower left corner, size.
const panel = { i: 0, j: 0, u: 0, v: 0, w: 0, h: 0, nx: 0, ny: 0 };
const panels = (s, t, w, h, px, py) => {
    const nx = Math.max(1, Math.round(w / px)), ny = Math.max(1, Math.round(h / py)), a = (s / Math.max(1e-6, w)) * nx, b = (t / Math.max(1e-6, h)) * ny;
    panel.nx = nx; panel.ny = ny; panel.w = w / nx; panel.h = h / ny;
    panel.i = Math.floor(a); panel.j = Math.floor(b);
    panel.u = (a - panel.i) * panel.w; panel.v = (b - panel.j) * panel.h;
    return panel;
};
// Dark line between panels with a light line beside it, as if the plates were slightly rounded.
const groove = (o, p, seam, shine) => {
    if ((p.i > 0 && p.u < o.px) || (p.j > 0 && p.v < o.px)) { mul(o, seam); wear(o, 0.92); return true; }
    if ((p.i > 0 && p.u < o.px * 2) || (p.j < p.ny - 1 && p.h - p.v < o.px)) { mul(o, shine); wear(o, 0.6); }
    return false;
};
// Rows of rivets beside the seams: a light head with its shade below.
const rivet = (o, p, pitch = 4) => {
    if (p.w < 9 || p.h < 7) return;
    const du = Math.min(p.u, p.w - p.u), dv = Math.min(p.v, p.h - p.v), along = du < dv ? p.v : p.u, off = Math.min(du, dv);
    if (off < 1.5 || off >= 1.5 + o.px || along < 2) return;
    const q = mod(along - 2, pitch);
    if (q >= o.px && q < o.px * 2) { mul(o, 1.34); wear(o, 1); }
    else if (q < o.px) { mul(o, 0.76); wear(o, 0.95); }
};

// ---- plain surfaces
export const paint = (c, { grain = 0.1, gloss, spread = 0.9, ...props } = {}) => make((o, s, t, w, h, X, Y, Z) => set(o, c, 1 + (noise3(X * 0.3 * spread, Y * 0.3 * spread, Z * 0.3 * spread) - 0.5) * grain), { gloss, ...props, surface: under(c, props) });
export const flat = (c, props = {}) => make((o) => set(o, c), { ...props, surface: under(c, props) });
// Cast concrete with joints; px, py = size of a panel. ties = holes of the formwork.
export const concrete = (c = 'stone:4.6', { px = 20, py = 14, joint = 0.66, ties = true, ...props } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => {
    const p = panels(s, t, w, h, px, py);
    set(o, c, 1 + (H(p.i, p.j, seed) - 0.5) * 0.13 + (noise3(X * 0.11, Y * 0.11, Z * 0.11) - 0.5) * 0.14);
    if (groove(o, p, joint, 1.06) || !ties || p.w < 12 || p.h < 9) return;
    const u = Math.min(p.u, p.w - p.u), v = Math.min(p.v, p.h - p.v);
    if (u >= 3 && u < 3 + o.px && v >= 3 && v < 3 + o.px) { mul(o, 0.66); wear(o, 0.8); }
}, { edge: 0.8, surface: 'concrete', ...props });
// Smooth plaster or paint on a wall.
export const plaster = (c = 'cream:5', props) => paint(c, { grain: 0.14, spread: 0.5, edge: 0.7, kind: 'masonry', ...props });
// Riveted plates.
export const steel = (c = 'steel:4.6', { px = 16, py = 12, rivets = true, seam = 0.6, ...props } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => {
    const p = panels(s, t, w, h, px, py);
    set(o, c, 1 + (H(p.i, p.j, seed) - 0.5) * 0.16);
    if (!groove(o, p, seam, 1.1) && rivets) rivet(o, p);
}, { surface: 'plate', ...props });
// Ribbed sheet; ribs run up on walls (dir 0) or along s (dir 1), every 20 cm on real models.
export const ribbed = (c = 'steel:4.4', { pitch: P, depth = 0.34, dir = 0, sheet = 26, ...props } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => {
    const pitch = P ?? (o.real ? 1.6 : 4), q = dir ? t : s, p = dir ? s : t, f = mod(q, pitch);
    set(o, c, 1 + (H(q / sheet, p / sheet, seed) - 0.5) * 0.14);
    if (f < o.px) { mul(o, 1 - depth); wear(o, 0.35); }
    else if (f < o.px * 2) mul(o, 1 + depth * 0.4);
    if (p > o.px && line(p, sheet, o)) { mul(o, 0.72); wear(o, 0.95); }
    else if (f >= pitch / 2 && f < pitch / 2 + o.px && mod(p, sheet) >= 1.5 && mod(p, sheet) < 1.5 + o.px) { mul(o, 0.7); wear(o, 1); }
}, { surface: 'sheet', ...props });
// Colour of a surface whose courses the renderer draws.
const plain = (o, c, X, Y, Z) => set(o, c, 1 + (noise3(X * 0.12, Y * 0.12, Z * 0.12) - 0.5) * 0.16);
// mortar = how much darker the joints are, or their colour.
export const brick = (c = 'brick:4', { bw = 5, bh = 2.5, mortar = 0.72, ...props } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => {
    if (o.real) { plain(o, c, X, Y, Z); return; }
    const j = Math.floor(t / bh), a = s + (j & 1) * bw * 0.5, lying = mod(t, bh) < o.px;
    set(o, c, 0.9 + H(a / bw, j, seed) * 0.26);
    if (!lying && mod(a, bw) >= o.px) return;
    if (typeof mortar === 'number') mul(o, lying ? mortar : mortar + 0.12);
    else set(o, mortar);
    wear(o, 0.42);
}, { edge: 0.6, surface: 'brick', ...props });
export const planks = (c = 'wood:4.4', { pw = 4, dir = 0, gap = 0.62, nails = true, ...props } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => {
    if (o.real) { plain(o, c, X, Y, Z); return; }
    const q = dir ? t : s, p = dir ? s : t, i = Math.floor(q / pw), u = mod(q, pw), len = dir ? w : h;
    set(o, c, 0.88 + H(i, 0, seed) * 0.26);
    if (u < o.px) { mul(o, gap); wear(o, 0.7); }
    else if (nails && len > 6 && u >= pw / 2 && u < pw / 2 + o.px && (Math.abs(p - 1.25) < o.px / 2 || Math.abs(len - p - 1.25) < o.px / 2)) { mul(o, 0.6); wear(o, 0.95); }
    else if (H(i * 3 + Math.floor(u / o.px), p / 7 + H(i, 5, seed) * 7, seed + 2) < 0.16) { mul(o, 0.86); wear(o, 0.3); }
}, { edge: 0.8, surface: 'planks', ...props });
// Flat roofs: felt in strips, one metre wide on real models.
export const roof = (c = 'asphalt:5', { patch: P, ...props } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => {
    const patch = P ?? (o.real ? 8 : 22);
    set(o, c, 1 + (H(s / patch, t / patch, seed) - 0.5) * 0.2 + (noise3(X * 0.13, Y * 0.13, 2) - 0.5) * 0.12);
    if (line(s, patch, o) || line(t, patch, o)) { mul(o, 0.76); wear(o, 0.8); }
}, { edge: 0.6, surface: 'felt', ...props });
// Pitched roof tiles; courses run along s.
export const tiles = (c = 'terracotta:4', { pitch = 4, tw = 4, ...props } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => {
    if (o.real) { plain(o, c, X, Y, Z); return; }
    const j = Math.floor(t / pitch), a = s + (j & 1) * tw * 0.5, v = mod(t, pitch);
    set(o, c, 0.9 + H(a / tw, j, seed) * 0.24);
    if (v < o.px) { mul(o, 0.6); wear(o, 0.6); }
    else if (v < o.px * 2) { mul(o, 1.14); wear(o, 0.4); }
    if (mod(a, tw) < o.px && v >= o.px) { mul(o, 0.84); wear(o, 0.45); }
}, { edge: 0.7, surface: 'tile', ...props });
export const grass = (c = 'field:3.6') => make((o, s, t, w, h, X, Y, Z) => set(o, c, 0.76 + noise3(X * 0.5, Y * 0.5, Z * 0.2) * 0.5), { edge: 0 });
// Cloth with soft folds along t.
export const cloth = (c = 'cloth:4', { fold = 0.2, pitch = 5, ...props } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => set(o, c, 1 + Math.sin((s / pitch) * 6.28 + noise3(t * 0.15, s * 0.05, seed) * 5) * fold), { edge: 0.3, kind: 'none', surface: 'cloth', ...props });
// ---- colour of the player
export const house = ({ shade = 205, px = 16, py = 14, seam = 0.6, rivets = false, ...props } = {}) => {
    const c = `team:${(4.4 + gain(shade / 205)).toFixed(2)}`;
    return make((o, s, t, w, h, X, Y, Z, seed) => {
        const p = panels(s, t, w, h, px, py);
        set(o, c, 1 + (H(p.i, p.j, seed) - 0.5) * 0.12);
        if (!groove(o, p, seam, 1.12) && rivets) rivet(o, p);
    }, { surface: 'plate', ...props });
};
// ---- glass and light
export const glass = (c = 'glass:3.6', { px = 9, py = 8, frame = 'steel:2.6', lit = 0, ...props } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => {
    const p = panels(s, t, w, h, px, py);
    if (frame && (p.u < o.px || p.v < o.px || (p.i === p.nx - 1 && p.w - p.u < o.px) || (p.j === p.ny - 1 && p.h - p.v < o.px))) { set(o, frame); wear(o, 0.7); return; }
    pane(o, c, p.u, p.v, p.w, p.h, H(p.i, p.j, seed), lit);
}, { edge: 0, surface: 'glass', ...props });
// One pane: the sky mirrored, lighter towards the top, with a slanted streak; broken ones are dark with rests of glass.
export function pane(o, c, u, v, w, h, q, lit = 0) {
    if (o.broken && q > 0.35) { if (mod(u * 1.3 + v + q * 9, 7) < 1.6 || v < 1.4) set(o, c, 1.2); else set(o, 'soot:1'); return; }
    if (q < lit && !(o.broken && q > lit * 0.4)) { o.index = v > h * 0.55 ? LAMP.warm : LAMP.window; return; }
    const streak = mod(u + v + q * 11, Math.max(6, w + h * 0.6));
    set(o, c, 0.82 + (v / h) * 0.42 + (q - 0.5) * 0.2);
    if (streak < o.px * 1.5) mul(o, 1.5);
}
const lampOf = { '#ffc850': LAMP.amber, '#ffd24a': LAMP.amber, '#f4c030': LAMP.amber, '#ff4630': LAMP.red, '#58f078': LAMP.green, '#7cc8ff': LAMP.blue, '#fff6dc': LAMP.white };
// A lamp by name (LAMP: goes dark without power, GLOW: always on).
export const light = (name = 'warm') => {
    const index = LAMP[name] ?? GLOW[name] ?? lampOf[name];
    if (index === undefined) throw new Error(`unknown lamp "${name}": ${Object.keys({ ...LAMP, ...GLOW }).join(', ')}`);
    return make((o) => { if (o.broken && index < 248) set(o, 'ink:5'); else o.index = index; }, { edge: 0, casts: false });
};
export const dark = (c = 'ink:3') => make((o) => set(o, c), { edge: 0, kind: 'none' });
// ---- details
export const hazard = ({ pitch: P, a = 'gold:4.6', b = 'ink:5', ...props } = {}) => make((o, s, t) => { const pitch = P ?? (o.real ? 3.2 : 8); set(o, mod(s + t, pitch) < pitch / 2 ? a : b); }, { kind: 'metal', surface: 'plate', ...props });
export const louvre = (c = 'steel:4', { pitch: P, frame: F, ...props } = {}) => make((o, s, t, w, h) => {
    const pitch = P ?? (o.real ? 0.8 : 3), frame = F ?? (o.real ? 0.4 : 1);
    if (s < frame || t < frame || s > w - frame || t > h - frame) { set(o, c, 1.14); wear(o, t < frame ? 1 : 0.6); return; }
    const v = mod(t - frame, pitch);
    set(o, c, v < o.px ? 0.4 : v > pitch - o.px ? 1.1 : 0.84);
    if (v > pitch - o.px) wear(o, 0.75);
}, props);
// Bars, on older models one unit wide, so that they stay bars in the half-size pictures instead of falling apart into dots.
export const grille = (c = 'gun:4.6', { pitch: P, bar: B, ...props } = {}) => make((o, s, t) => { const pitch = P ?? (o.real ? 1 : 4), wide = B ?? (o.real ? 0.3 : 1), bar = mod(s, pitch) < wide || mod(t, pitch) < wide; set(o, c, bar ? 1.06 : 0.46); if (bar) wear(o, 0.6); }, props);
// See-through: bars or meshes with real holes between them. Both sides are drawn.
export const mesh = (c = 'steel:4.6', { pitch: P, py: Q, frame = true, ...props } = {}) => make((o, s, t, w, h) => {
    const pitch = P ?? (o.real ? 1 : 4), py = Q ?? pitch;
    if (line(s, pitch, o) || line(t, py, o) || (frame && (s > w - o.px || t > h - o.px))) { set(o, c); if (line(s, pitch, o) && line(t, py, o)) wear(o, 0.8); }
    else o.index = 0;
}, { cut: true, edge: 0, ...props });
// Truss as a flat card: chords along the borders, diagonals between them.
export const truss = (c = 'steel:4.4', { pitch, ...props } = {}) => make((o, s, t, w, h) => {
    const p = pitch ?? h, q = mod(s, p * 2), z = q < p ? (q / p) * h : (2 - q / p) * h;
    if (t < o.px || t > h - o.px || s < o.px || s > w - o.px || Math.abs(t - z) < o.px * 0.8) set(o, c, t > h - o.px ? 1.14 : 1);
    else o.index = 0;
}, { cut: true, edge: 0, ...props });
// Leaves in small clusters with dark gaps. gaps (0..1) = share of real holes, for the outer shells of crowns;
// fringe = height in units over which the holes grow towards the lower border, for the tiers of conifers.
export const leaves = (c = 'leaf:4', { size = 1.5, gaps = 0, fringe = 0, blossom, share = 0.3, ...props } = {}) => make((o, s, t, w, h, X, Y, Z) => {
    const n = noise3(X / size, Y / size, Z / size), m = noise3(X / size / 3.2 + 9, Y / size / 3.2, Z / size / 3.2), hole = gaps + (fringe ? clamp(1 - t / fringe) * 0.62 : 0);
    if (hole && 0.5 + (n - 0.5) * 1.5 + (m - 0.5) * 0.5 < hole) { o.index = 0; return; }
    set(o, blossom && m > 1 - share ? blossom : c);
    o.tone += (m - 0.5) * 3 + (n > 0.62 ? 1.2 : n < 0.4 ? -1.5 : 0);
}, { cut: gaps + fringe > 0, edge: 0, kind: 'none', ...props });
// Walls with painted rows of windows, for walls far from the eye; real ones: K.facade.
// cols, rows count windows; ww, wh = share of the bay the window takes; door = column of a door.
export const windows = (wall, { cols, rows, bw: BW, bh: BH, ww = 0.6, wh = 0.56, glass: g = 'glass:2.8', frame = 'cream:5.4', sill = true, lit = 0.12, base = 0, door = -1 } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => {
    wall.shade(o, s, t, w, h, X, Y, Z, seed);
    if (t < base) return;
    const bw = BW ?? (o.real ? 20 : 11), bh = BH ?? (o.real ? 24 : 12);
    const nx = cols ?? Math.max(1, Math.round(w / bw)), ny = rows ?? Math.max(1, Math.round((h - base) / bh)), pw = w / nx, ph = (h - base) / ny;
    const i = Math.floor(s / pw), j = Math.floor((t - base) / ph), u = s - (i + 0.5) * pw, v = t - base - (j + 0.5) * ph, hw = Math.max(1.5, Math.round((pw * ww) / 2)), hh = Math.max(1.5, Math.round((ph * wh) / 2));
    if (j === 0 && i === door) {
        if (Math.abs(u) < hw && v < hh) set(o, hw - Math.abs(u) < o.px || hh - v < o.px ? frame : 'wood:3', Math.abs(u) < o.px ? 0.8 : 1);
        return;
    }
    const a = hw - Math.abs(u), b = hh - Math.abs(v);
    if (a < 0 || b < 0) {
        if (sill && a > -o.px && v < -hh && v > -hh - o.px) { mul(o, 1.3); wear(o, 1); }
        else if (a > -o.px && v > hh && v < hh + o.px) mul(o, 0.72);
        return;
    }
    o.wear = 0;
    if (a < o.px || b < o.px || (hw > 3 && Math.abs(u) < o.px * 0.5)) { set(o, frame, v > 0 ? 0.9 : 1.05); wear(o, 0.5); return; }
    pane(o, g, u + hw, v + hh, hw * 2, hh * 2, H(i, j, seed + 11), lit);
}, like(wall));
// Rubber or steel links of a track; `shift` = 0..1 of a link, for the pictures of a moving track.
export const links = ({ pitch = 4, shift = 0, c = 'gun:3', shine = 'gun:5' } = {}) => make((o, s, t, w, h) => {
    const v = mod(s + shift * pitch, pitch);
    set(o, v < o.px ? 'ink:2' : v < o.px * 2 ? shine : c);
    if (v < o.px) wear(o, 0.7);
    if (v >= o.px * 2 && (t < o.px || t > h - o.px)) { mul(o, 0.8); wear(o, 0.9); }
}, { edge: 0, surface: 'cast' });
// ---- combinations
const PASSED = ['kind', 'surface', 'edge', 'density', 'cut', 'casts'];
const like = (base) => Object.fromEntries(PASSED.filter((k) => base[k] !== undefined).map((k) => [k, base[k]]));
// Horizontal bands on a wall: [[t0, t1, material], ...]; negative values count from the top.
export const bands = (base, list) => make((o, s, t, w, h, X, Y, Z, seed) => {
    for (const [a, b, m] of list) {
        const p = a < 0 ? h + a : a, q = b <= 0 ? h + b : b;
        if (t >= p && t < q) { m.shade(o, s, t - p, w, q - p, X, Y, Z, seed + 3); return; }
        if ((t >= p - o.px && t < p) || (t >= q && t < q + o.px)) { base.shade(o, s, t, w, h, X, Y, Z, seed); mul(o, t < p ? 0.66 : 1.1); wear(o, t < p ? 0.9 : 0.7); return; }
    }
    base.shade(o, s, t, w, h, X, Y, Z, seed);
}, like(base));
// Rectangular fields on a face: [[s0, t0, s1, t1, material], ...]; values in 0..1 are shares, negative ones count from the far end.
export const fields = (base, list, { rim = true } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => {
    const U = (v, d) => (v >= 0 && v <= 1 ? v * d : v < 0 ? d + v : v);
    for (const [a, b, c, d, m] of list) {
        const s0 = U(a, w), t0 = U(b, h), s1 = U(c, w), t1 = U(d, h);
        if (s < s0 || s >= s1 || t < t0 || t >= t1) continue;
        m.shade(o, s - s0, t - t0, s1 - s0, t1 - t0, X, Y, Z, seed + 7);
        if (rim && o.index < 0) { if (t1 - t < o.px || s - s0 < o.px) mul(o, 0.62); else if (t - t0 < o.px) { mul(o, 1.16); wear(o, 0.9); } }
        return;
    }
    base.shade(o, s, t, w, h, X, Y, Z, seed);
}, like(base));
// Ground slab with a kerb; mark(s, t, w, h) may return a colour for painted lines.
export const apron = (c = 'stone:4', { slab = 20, kerb = 2, mark, ...props } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => {
    const e = Math.min(s, w - s, t, h - t);
    if (e < kerb) { set(o, c, 1.2); if (e > kerb - o.px) { mul(o, 0.6); wear(o, 0.9); } return; }
    set(o, c, 1 + (H(X / slab, Y / slab, seed) - 0.5) * 0.16 + (noise3(X * 0.09, Y * 0.09, 5) - 0.5) * 0.14);
    if (line(X, slab, o) || line(Y, slab, o)) { mul(o, 0.72); wear(o, 0.85); }
    const m = mark?.(s, t, w, h);
    if (m && noise3(X * 0.3, Y * 0.3, 8) > 0.2) set(o, m);
}, { surface: 'concrete', ...props });
// Two materials wound around a round body.
export const swirl = (a, b, n = 8, twist = 0.05) => make((o, s, t, w, h, X, Y, Z, seed) => { const f = (s / w) * n + t * twist; (f - Math.floor(f) < 0.5 ? a : b).shade(o, s, t, w, h, X, Y, Z, seed); }, like(a));
// Camouflage from two or three colours.
export const camo = (list, { size = 9, ...props } = {}) => make((o, s, t, w, h, X, Y, Z, seed) => {
    const a = noise3(X / size + (seed & 31), Y / size, Z / size), b = noise3(X / size, Y / size + 40, Z / size);
    set(o, a > 0.58 ? list[1] : b > 0.62 ? list[2] ?? list[1] : list[0]);
}, { surface: 'plate', ...props });
export { GLOW, LAMP, clamp, color, indexOf };
