// Builder for models. X = +rx (the front of units), Y = +ry (their right hand side), Z up. One map cell = 40 units.
//
//   m.box(4, 4, 0, 76, 76, 30, S.concrete)              primitives take a material (materials.mjs, S in kit.mjs)
//   m.group('tower', 0.4)                               structures: a part that rises from moment 0.4 of the construction
//   m.part('turret', { pivot: [0, 0, 14] })             a part that moves; without options an earlier part is continued
//   m.point('muzzle', 30, 0, 18)                        place that effects and shots start from, moves with the part; may be called on several
//   m.anim('GAPOWR_A', { kind: 'spin', part: 'fan', axis: [0, 1, 0], turnsPerSecond: 0.7 })
//   m.sway(0.5)                                         what follows moves in the wind; a function (x, y, z) => 0..1 works too
//   m.detail(() => { ... })                             small things that weak devices leave out
//   m.fine(() => { ... })                               tiny things that are only drawn from near
//   m.level(() => { ... }, () => { ... })               a plain version, and the one that takes its place from near
//   m.round(2.4, (n) => m.cyl(0, 0, 0, 9, 2.4, 2.4, S.steel, { n }))    round things: few facets from afar, many from near
//   m.surface('cast', () => { ... })                    fine structure the renderer lays over it, see SURFACES
//   m.kind('masonry', () => { ... })                    what the shapes are made of, where the colour does not tell it
//   m.texels(1, () => { ... })                          texels per unit, for large plain slabs
//   m.hole(40, 70, 20, 9)                               damaged state: torn open around this point
//
// Winding, hidden faces and the back of open sheets are put right by the exporter (sides.mjs).
import { IDENTITY, TAU, add, arc, axesMat, clamp, cross, det, dot, length, lerp, moveMat, mulMat, norm, normalBy, pointBy, rotX, rotY, rotZ, scale, scaleMat, seg, segCoarse, sub, turnBy } from './math.mjs';
import { seedOf } from './noise.mjs';

// copper = bronze and copper: the renderer browns it and lays verdigris over it. burnt = steel after a fire: the darker the paint, the more soot;
// scale, rust and the colours of the heat come from the renderer. Both need one calm colour with its light and shade, no patches.
export const KINDS = { ramp: 0, metal: 1, masonry: 2, wood: 3, none: 4, copper: 5, burnt: 6 };
export const kindOf = (name) => {
    if (!(name in KINDS)) throw new Error(`unknown kind of material "${name}": ${Object.keys(KINDS).join(', ')}`);
    return KINDS[name];
};
// Fine structure of a surface, laid over it by the renderer in the space of the model. The numbers are part of the format.
export const SURFACES = Object.fromEntries('none plate cast sheet tread concrete plaster brick stone felt tile planks canvas rubber glass cloth leather skin fur gravel'.split(' ').map((name, i) => [name, i]));
export const surfaceOf = (name) => {
    if (!(name in SURFACES)) throw new Error(`unknown surface "${name}": ${Object.keys(SURFACES).join(', ')}`);
    return SURFACES[name];
};
// How near one has to be: core = weak devices and shadows, detail = everybody, fine = only from near.
export const LEVELS = ['core', 'detail', 'fine'];
const FINE = 2;

const area2 = (P) => P.reduce((sum, p, i) => { const q = P[(i + 1) % P.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0);
// Ear clipping, for outlines with inner corners too.
export function triangulate(outline) {
    const left = area2(outline) > 0 ? 1 : -1, at = outline.map((_, i) => i), out = [];
    const turn = (a, b, c) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * left;
    while (at.length > 3) {
        const n = at.length;
        let ear = -1;
        for (let i = 0; i < n && ear < 0; i++) {
            const [a, b, c] = [at[(i + n - 1) % n], at[i], at[(i + 1) % n]].map((k) => outline[k]);
            if (turn(a, b, c) <= 1e-9) continue;
            const inside = at.some((k) => { const p = outline[k]; return p !== a && p !== b && p !== c && turn(a, b, p) > 1e-9 && turn(b, c, p) > 1e-9 && turn(c, a, p) > 1e-9; });
            if (!inside) ear = i;
        }
        if (ear < 0) ear = 0;
        out.push([at[(ear + n - 1) % n], at[ear], at[(ear + 1) % n]]);
        at.splice(ear, 1);
    }
    out.push(at);
    return out;
}
const isConvex = (P) => { let s = 0; return P.every((a, i) => { const b = P[(i + 1) % P.length], c = P[(i + 2) % P.length], t = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(t) < 1e-9) return true; if (!s) s = Math.sign(t); return Math.sign(t) === s; }); };
const fan = (n) => Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]);
// Corners of a rectangle cut off by c, or rounded with n steps per corner.
export const cutRect = (x0, y0, x1, y1, c) => [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
export const roundRect = (x0, y0, x1, y1, r, n = 3) => [[x1 - r, y1 - r, 0], [x0 + r, y1 - r, 1], [x0 + r, y0 + r, 2], [x1 - r, y0 + r, 3]].flatMap(([x, y, q]) => Array.from({ length: n + 1 }, (_, i) => { const a = (q + i / n) * (TAU / 4); return [x + r * Math.cos(a), y + r * Math.sin(a)]; }));
export const circle = (x, y, r, n = 12, turn = 0.5) => Array.from({ length: n }, (_, i) => { const a = (TAU * (i + turn)) / n; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });

// How long one step of s and of t is in space, on average over the triangles. Frames that scale stretch patterns otherwise.
function stretch(P, uv, tris) {
    let area = 0, ks = 0, kt = 0;
    for (const [a, b, c] of tris) {
        const e = sub(P[b], P[a]), f = sub(P[c], P[a]), s1 = uv[b][0] - uv[a][0], t1 = uv[b][1] - uv[a][1], s2 = uv[c][0] - uv[a][0], t2 = uv[c][1] - uv[a][1], D = s1 * t2 - s2 * t1;
        if (Math.abs(D) < 1e-9) continue;
        area += Math.abs(D);
        ks += length(sub(scale(e, t2), scale(f, t1)));
        kt += length(sub(scale(f, s1), scale(e, s2)));
    }
    return area ? [ks / area, kt / area] : [1, 1];
}
// Folder, file and line that called the tools; what they draw by themselves are torn walls.
function sourceLine() {
    const call = new Error().stack.split('\n').slice(1).find((l) => /\.\w+:\d+/.test(l) && !/models\/(lib\/|build)|node:/.test(l));
    return call?.match(/([\w.-]+\/[\w.-]+:\d+)(:\d+)?\)?$/)?.[1] ?? 'm.hole';
}
const isRigid = (m) => [0, 1, 2].every((c) => Math.abs(m[c] ** 2 + m[c + 4] ** 2 + m[c + 8] ** 2 - 1) < 1e-6);

export class Model {
    // real: built to the scale of life (REAL.md): one metre is 8 units.
    constructor(name = 'model', state = 'normal', { real = false } = {}) {
        this.name = name;
        this.state = state;
        this.real = real;
        this.seed = seedOf(name);
        this.faces = [];
        this.parts = [{ name: 'body', parent: null, pivot: [0, 0, 0], implied: true }];
        this.now = 0;
        this.home = 0;
        this.points = {};
        this.anims = [];
        this.holes = [];
        this.materials = [];
        this.frame = IDENTITY;
        this.stack = [];
        this.wind = 0;
        this.rank = 0;
        this.until = FINE;
        this.bare = false;
        this.inward = false;
        this.thin = false;
        this.made = null;
        this.laid = null;
        this.density = null;
        this.trace = false;
    }
    // A wreck is torn open like a damaged model; what is burnt out besides is up to its source.
    get damaged() { return this.state === 'damaged' || this.state === 'wreck'; }
    get small() { return this.rank > 0; }
    set small(yes) { this.rank = yes ? Math.max(1, this.rank) : 0; }

    // ---- parts, places and movements
    group(name, rise = 0) {
        if (this.faces.length === 0 && this.parts.length === 1 && this.parts[0].implied) this.parts.length = 0;
        this.parts.push({ name, parent: null, pivot: [0, 0, 0], rise });
        this.now = this.home = this.parts.length - 1;
        return this;
    }
    // parent: default is the last group, or the first part. casts: false = throws no baked shade on other parts.
    // kind: what the whole part is made of, see KINDS.
    // open: how the game opens a door, hatch, gate or ramp whose pivot is its hinge: { axis: [0, 0, 1], angle: 1.7 } (radians) or, for
    // what slides, { way: [0, 12, 0] }.
    part(name, { parent, pivot, rise, casts, kind, open } = {}) {
        const known = this.parts.findIndex((p) => p.name === name);
        if (known >= 0) {
            if (pivot) throw new Error(`${this.name}: part "${name}" exists already`);
            this.parts[known].implied = false;
            this.now = known;
            return this;
        }
        if (this.faces.length === 0 && this.parts.length === 1 && this.parts[0].implied && !parent) this.parts.length = 0;
        const on = parent === undefined ? this.parts[this.home]?.name ?? null : parent;
        if (on !== null && !this.parts.some((p) => p.name === on)) throw new Error(`${this.name}: part "${name}" hangs on "${on}", which does not exist`);
        this.parts.push({ name, parent: on, pivot: this.at3(pivot ?? [0, 0, 0]).map((v) => Math.round(v * 16) / 16), moves: Boolean(pivot), rise, casts, kind, open: open && this.opening(name, open) });
        this.now = this.parts.length - 1;
        return this;
    }
    // The hinge in the space of the model. A mirrored frame turns the other way round.
    opening(name, { axis, angle, way }) {
        if (way) return { way: turnBy(this.frame, way) };
        if (!axis || !Number.isFinite(angle)) throw new Error(`${this.name}: part "${name}" opens around an axis by an angle, or along a way`);
        return { axis: norm(scale(turnBy(this.frame, axis), det(this.frame) < 0 ? -1 : 1)), angle };
    }
    // Runs fn with one setting changed.
    with(key, value, fn) { const before = this[key]; this[key] = value; fn(this); this[key] = before; return this; }
    // ---- levels. What stands outside of all of them is drawn always and has to look right on its own.
    detail(fn) { return this.with('rank', Math.max(1, this.rank), fn); }
    fine(fn) { return this.with('rank', FINE, fn); }
    // Below the fine level the first, from near only the second.
    level(coarse, fine) { return this.with('until', Math.min(this.until, FINE - 1), coarse).fine(fine); }
    // Only for weak devices and shadows, where `detail` draws something better.
    core(fn) { return this.with('until', 0, fn); }
    // Something round of radius r: fn(number of facets).
    round(r, fn) { return this.level(() => fn(segCoarse(r)), () => fn(seg(r))); }
    surface(name, fn) { return this.with('laid', surfaceOf(name), fn); }
    // Shapes whose back is never drawn, not even where one could look at it: wheels without an inner side.
    oneSided(fn) { return this.with('bare', true, fn); }
    // Only the inner side of a hull: a lining, or with a material that has holes (`cut`) the far wall behind what stands in it.
    hollow(fn) { return this.with('inward', true, fn); }
    // Leaves, blades of grass, cloth: light falls through them, their back is lit like their front.
    sheer(fn) { return this.with('thin', true, fn); }
    kind(name, fn) { return this.with('made', kindOf(name), fn); }
    // Texels per unit in the state `normal`, the others get fewer in the same proportion.
    texels(density, fn) { return this.with('density', density, fn); }
    // One more place of this name, on the part that is drawn now. The places of a list may lie on different parts.
    point(name, x, y, z) {
        const p = (this.points[name] ??= { at: [], parts: [] });
        p.at.push(this.at3([x, y, z]));
        p.parts.push(this.now);
        return this;
    }
    anim(name, def) { this.anims.push([name, def]); return this; }
    sway(amount) { this.wind = amount; return this; }
    // room: false = no burnt hollow behind it, because the source draws what one sees there.
    hole(x, y, z, r, { room = true } = {}) { this.holes.push([...this.at3([x, y, z]), r, room]); return this; }

    // ---- frame of reference
    push() { this.stack.push(this.frame); return this; }
    pop() { this.frame = this.stack.pop(); return this; }
    mul(m) { this.frame = mulMat(this.frame, m); return this; }
    move(x, y, z = 0) { return this.mul(moveMat(x, y, z)); }
    rotX(a) { return this.mul(rotX(a)); }
    rotY(a) { return this.mul(rotY(a)); }
    rotZ(a) { return this.mul(rotZ(a)); }
    scale(x, y = x, z = x) { return this.mul(scaleMat(x, y, z)); }
    at(x, y, z, fn) { this.push().move(x, y, z); fn(this); return this.pop(); }
    // Draws once as given and once with the other sign of Y: fn(side), side = 1 (right), then -1 (left).
    both(fn) { fn(1); this.push().scale(1, -1, 1); fn(-1); return this.pop(); }
    at3(p) { return pointBy(this.frame, p); }

    // ---- faces: points, normals and uv (units, t runs up) per corner; triangles; one material or one per triangle
    face({ pts, nrm, uv, tris, mat, mats, size, steps }) {
        if (this.rank > this.until) return this;
        const P = pts.map((p) => this.at3(p));
        const idOf = (m) => { if (!m?.shade) throw new Error(`${this.name}, part "${this.parts[this.now].name}": face without a material`); let i = this.materials.indexOf(m); if (i < 0) i = this.materials.push(m) - 1; return i; };
        if (P.some((p) => p.some((v) => !Number.isFinite(v)))) throw new Error(`${this.name}, part "${this.parts[this.now].name}": a corner is not a number`);
        const one = mats ? null : idOf(mat);
        if (!isRigid(this.frame)) {
            const [ks, kt] = stretch(P, uv, tris);
            uv = uv.map(([s, t]) => [s * ks, t * kt]);
            size = [size[0] * ks, size[1] * kt];
            steps &&= { s: steps.s.map((v) => v * ks), t: steps.t.map((v) => v * kt) };
        }
        const wind = this.wind, own = this.parts[this.now].kind;
        this.faces.push({
            line: this.trace && sourceLine(),
            part: this.now, level: this.rank, until: this.until, small: this.small, single: this.bare || this.inward, thin: this.thin, kind: this.made ?? (own ? kindOf(own) : null), surface: this.laid, density: this.density, pts: P, nrm: nrm.map((n) => (this.inward ? scale(normalBy(this.frame, n), -1) : normalBy(this.frame, n))), uv, tris, size, steps,
            mats: tris.map((_, i) => (mats ? idOf(mats[i]) : one)),
            sway: P.map((p) => clamp(typeof wind === 'function' ? wind(...p) : wind)),
        });
        return this;
    }
    // Flat polygon. n may be left out, uv = [[s, t], ...] and size = [w, h] of the whole face too.
    poly(pts, n, mat, uv, size) {
        const N = norm(n ?? cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))), flat = Math.abs(N[2]) > 0.999;
        const a = flat ? [1, 0, 0] : norm([N[1], -N[0], 0]), b = flat ? [0, 1, 0] : norm(sub([0, 0, 1], scale(N, N[2])));
        const plane = pts.map((p) => [dot(p, a), dot(p, b)]);
        let UV = uv, wh = size;
        if (!UV) {
            const s0 = Math.min(...plane.map((p) => p[0])), t0 = Math.min(...plane.map((p) => p[1]));
            UV = plane.map(([s, t]) => [s - s0, t - t0]);
        }
        wh ??= [0, 1].map((k) => Math.max(...UV.map((p) => p[k])) - Math.min(0, ...UV.map((p) => p[k])));
        return this.face({ pts, nrm: pts.map(() => N), uv: UV, tris: isConvex(plane) ? fan(pts.length) : triangulate(plane), mat, size: wh });
    }
    // Skin over rows of points, rows[r][c], outside on the left of the walk along a row seen from the side the rows go to.
    // crease: neighbouring facets that meet flatter than this many degrees are shaded as one round surface.
    // mats(r, c) may choose a material per facet. closed: the last point of a row joins the first.
    skin(rows, mat, { closed = true, crease = 32, mats, flip = false, size } = {}) {
        const R = rows.length - 1, C = closed ? rows[0].length : rows[0].length - 1, at = (r, c) => rows[r][c % rows[0].length];
        const normals = [], limit = Math.cos((crease * Math.PI) / 180);
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
            const n = cross(sub(at(r, c + 1), at(r + 1, c)), sub(at(r + 1, c + 1), at(r, c)));
            normals.push(scale(length(n) < 1e-9 ? [0, 0, 0] : norm(n), flip ? -1 : 1));
        }
        const facet = (r, c) => { const k = closed ? (c + C) % C : c; return r < 0 || r >= R || k < 0 || k >= C ? null : normals[r * C + k]; };
        const s = [0], t = [0], mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
        for (let c = 1; c <= C; c++) s.push(s[c - 1] + Math.max(...rows.map((_, r) => length(sub(at(r, c), at(r, c - 1))))));
        for (let r = 1; r <= R; r++) t.push(t[r - 1] + mean(rows[0].map((_, c) => length(sub(rows[r][c], rows[r - 1][c])))));
        const pts = [], nrm = [], uv = [], tris = [], list = [];
        const corner = (r, c, own, dr, dc) => {
            let n = own;
            for (const q of [facet(r + dr, c), facet(r, c + dc), facet(r + dr, c + dc)]) if (q && dot(q, own) > limit) n = add(n, q);
            return norm(n);
        };
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
            const own = facet(r, c);
            if (length(own) === 0) continue;
            const k = pts.length;
            pts.push(at(r, c), at(r, c + 1), at(r + 1, c + 1), at(r + 1, c));
            nrm.push(corner(r, c, own, -1, -1), corner(r, c, own, -1, 1), corner(r, c, own, 1, 1), corner(r, c, own, 1, -1));
            uv.push([s[c], t[r]], [s[c + 1], t[r]], [s[c + 1], t[r + 1]], [s[c], t[r + 1]]);
            for (const tri of [[k, k + 1, k + 2], [k, k + 2, k + 3]]) {
                if (length(cross(sub(pts[tri[1]], pts[tri[0]]), sub(pts[tri[2]], pts[tri[0]]))) < 1e-9) continue;
                tris.push(tri);
                list.push(mats?.(r, c) ?? mat);
            }
        }
        if (!tris.length) return this;
        return this.face({ pts, nrm, uv, tris, mats: list, size: size ?? [s[C], t[R]], steps: { s, t } });
    }

    // ---- primitives
    // Axis aligned box. opt: top, bottom, front (+Y), side (+X), back (-Y and -X), edge = materials; bevel = slanted upper edges;
    // open = no lid; skip = walls to leave out, such as '+y -x', for walls with real openings (K.facade)
    box(x0, y0, z0, x1, y1, z1, mat, opt = {}) {
        if (x1 < x0) [x0, x1] = [x1, x0];
        if (y1 < y0) [y0, y1] = [y1, y0];
        if (z1 < z0) [z0, z1] = [z1, z0];
        const b = Math.min(opt.bevel ?? 0, (x1 - x0) / 2.1, (y1 - y0) / 2.1, z1 - z0), zt = z1 - b, w = x1 - x0, d = y1 - y0, h = z1 - z0;
        const wall = (p, q, n, m, len) => { if (zt > z0 && !opt.skip?.includes(n[0] ? (n[0] > 0 ? '+x' : '-x') : n[1] > 0 ? '+y' : '-y')) this.poly([[...p, z0], [...q, z0], [...q, zt], [...p, zt]], n, m, [[0, 0], [len, 0], [len, zt - z0], [0, zt - z0]], [len, h]); };
        const top = opt.top ?? mat;
        wall([x0, y1], [x1, y1], [0, 1, 0], opt.front ?? mat, w);
        wall([x1, y1], [x1, y0], [1, 0, 0], opt.side ?? opt.front ?? mat, d);
        wall([x1, y0], [x0, y0], [0, -1, 0], opt.back ?? mat, w);
        wall([x0, y0], [x0, y1], [-1, 0, 0], opt.back ?? mat, d);
        if (!opt.open) this.poly([[x0 + b, y0 + b, z1], [x1 - b, y0 + b, z1], [x1 - b, y1 - b, z1], [x0 + b, y1 - b, z1]], [0, 0, 1], top, [[b, b], [w - b, b], [w - b, d - b], [b, d - b]], [w, d]);
        this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], opt.bottom ?? mat, [[0, 0], [w, 0], [w, d], [0, d]], [w, d]);
        if (b > 0) {
            const rim = (p, q, P, Q, n, len) => this.poly([[...p, zt], [...q, zt], [...Q, z1], [...P, z1]], n, opt.edge ?? top, [[0, 0], [len, 0], [len - b, b], [b, b]], [len, b]);
            rim([x0, y1], [x1, y1], [x0 + b, y1 - b], [x1 - b, y1 - b], [0, 1, 1], w);
            rim([x1, y1], [x1, y0], [x1 - b, y1 - b], [x1 - b, y0 + b], [1, 0, 1], d);
            rim([x1, y0], [x0, y0], [x1 - b, y0 + b], [x0 + b, y0 + b], [0, -1, 1], w);
            rim([x0, y0], [x0, y1], [x0 + b, y0 + b], [x0 + b, y1 - b], [-1, 0, 1], d);
        }
        return this;
    }
    // Upright solid over an outline [[x, y], ...]. opt: top, sides[] = materials; taper, ox, oy = size and shift of the top;
    // bevel = slanted upper edge; crease as in skin(), for round outlines
    prism(outline, z0, z1, mat, opt = {}) {
        const pts = area2(outline) > 0 ? outline : [...outline].reverse(), n = pts.length, sides = area2(outline) > 0 ? opt.sides : opt.sides && Array.from({ length: n }, (_, i) => opt.sides[(2 * n - 2 - i) % n % opt.sides.length]);
        const cx = pts.reduce((a, p) => a + p[0], 0) / n, cy = pts.reduce((a, p) => a + p[1], 0) / n;
        const ring = (z, k, dx, dy) => pts.map(([x, y]) => [cx + (x - cx) * k + dx, cy + (y - cy) * k + dy, z]);
        const k = opt.taper ?? 1, ox = opt.ox ?? 0, oy = opt.oy ?? 0, rows = [ring(z0, 1, 0, 0)];
        const b = opt.bevel ?? 0, reach = Math.min(...pts.map(([x, y]) => Math.hypot(x - cx, y - cy))) * k;
        if (b > 0) { const f = (z1 - b - z0) / (z1 - z0); rows.push(ring(z1 - b, 1 + (k - 1) * f, ox * f, oy * f), ring(z1, k * Math.max(0.1, 1 - b / reach), ox, oy)); }
        else rows.push(ring(z1, k, ox, oy));
        const top = opt.top ?? mat;
        // Every wall is a face of its own, so that patterns start at its corner.
        if (opt.crease) this.skin(rows, mat, { crease: opt.crease, mats: (r) => (r ? top : mat) });
        else for (let i = 0; i < n; i++) for (let r = 0; r + 1 < rows.length; r++) {
            const j = (i + 1) % n, [p, q, Q, P] = [rows[r][i], rows[r][j], rows[r + 1][j], rows[r + 1][i]];
            const len = length(sub(q, p)), up = length(sub(Q, P)), h = length(sub(lerp(P, Q, 0.5), lerp(p, q, 0.5))), N = cross(sub(q, P), sub(Q, p));
            const s = [0, len, (len + up) / 2, (len - up) / 2];
            this.poly([p, q, Q, P], N, r ? top : sides?.[i % sides.length] ?? mat, s.map((v, c) => [len - v, c < 2 ? 0 : h]), [len, h]);
        }
        if (!opt.open) this.poly(rows[rows.length - 1], [0, 0, 1], top);
        return this.poly(rows[0], [0, 0, -1], opt.bottom ?? mat);
    }
    // Box with all edges slanted by c. opt: top, low = false keeps the lower edge sharp
    chamfer(x0, y0, z0, x1, y1, z1, c, mat, opt = {}) {
        const inner = cutRect(x0 + c, y0 + c, x1 - c, y1 - c, c * 0.42), outer = cutRect(x0, y0, x1, y1, c), ring = (list, z) => list.map(([x, y]) => [x, y, z]);
        const rows = [...(opt.low === false ? [] : [ring(inner, z0)]), ring(outer, opt.low === false ? z0 : z0 + c), ring(outer, z1 - c), ring(inner, z1)];
        this.skin(rows, mat, { crease: 1, mats: (r) => (r === rows.length - 2 ? opt.top ?? mat : mat) });
        return this.poly(rows[rows.length - 1], [0, 0, 1], opt.top ?? mat).poly(rows[0], [0, 0, -1], mat);
    }
    // Box with round corners of radius r; the upper edge is round too (opt.edge = its radius, 0 = sharp).
    rounded(x0, y0, z0, x1, y1, z1, r, mat, opt = {}) {
        const e = Math.min(opt.edge ?? r * 0.6, r * 0.95, z1 - z0), n = opt.n ?? 3, k = e > 0 ? opt.steps ?? 2 : 0;
        const ring = (d, z) => roundRect(x0 + d, y0 + d, x1 - d, y1 - d, r - d, n).map(([x, y]) => [x, y, z]);
        const rows = [ring(0, z0), ...Array.from({ length: k + 1 }, (_, i) => { const a = (i / Math.max(1, k)) * (TAU / 4); return ring(e * (1 - Math.cos(a)), z1 - e + e * Math.sin(a)); })];
        this.skin(rows, mat, { crease: 50, mats: (q) => (q ? opt.top ?? mat : mat) });
        return this.poly(rows[rows.length - 1], [0, 0, 1], opt.top ?? mat).poly(rows[0], [0, 0, -1], mat);
    }
    // Skin over closed rings of points with lids at both ends. opt: caps = false, crease, mats(r, c)
    loft(rings, mat, opt = {}) {
        const middles = rings.map((ring) => scale(ring.reduce(add), 1 / ring.length));
        const normals = rings.map((ring) => ring.reduce((sum, p, i) => add(sum, cross(p, ring[(i + 1) % ring.length])), [0, 0, 0]));
        // Rings may be given in either direction of turn, and the way from ring to ring may bend back.
        const flip = rings.slice(1).reduce((sum, _, i) => sum + dot(add(normals[i], normals[i + 1]), sub(middles[i + 1], middles[i])), 0) < 0;
        this.skin(rings, mat, { crease: 40, ...opt, flip });
        if (opt.caps !== false) for (const [i, out, lid] of [[0, flip ? 1 : -1, opt.start], [rings.length - 1, flip ? -1 : 1, opt.end]]) if (length(normals[i]) > 0.01) this.poly(rings[i], scale(normals[i], out), lid ?? mat);
        return this;
    }
    // Round solid from a profile [[r, z], ...] bottom to top, smooth sideways; opt.smooth also blends along the profile.
    // opt: n = facets, bands[] = material per step of the profile, from, to = angles, top, bottom = materials of the lids,
    // open = no lid on top, bottom: null = none below (rings, rims and bowls need both)
    lathe(x, y, profile, mat, opt = {}) {
        const n = opt.n ?? 16, a0 = opt.from ?? 0, a1 = opt.to ?? TAU, closed = a1 - a0 > TAU - 1e-6, wide = Math.max(...profile.map((p) => p[0]));
        const angle = (k) => a0 + ((a1 - a0) * k) / n, ring = (r, z) => Array.from({ length: closed ? n : n + 1 }, (_, k) => [x + r * Math.cos(angle(k)), y + r * Math.sin(angle(k)), z]);
        const slope = profile.slice(1).map(([r, z], i) => { const dr = r - profile[i][0], dz = z - profile[i][1], l = Math.hypot(dr, dz) || 1; return [dz / l, -dr / l]; });
        const s = Array.from({ length: n + 1 }, (_, k) => (wide * (a1 - a0) * k) / n), t = [0];
        for (let i = 1; i < profile.length; i++) t.push(t[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
        const pts = [], nrm = [], uv = [], tris = [], mats = [];
        for (let i = 1; i < profile.length; i++) {
            const [r0, z0] = profile[i - 1], [r1, z1] = profile[i], own = slope[i - 1];
            const blend = (q) => { if (!opt.smooth || !q) return own; const v = [own[0] + q[0], own[1] + q[1]], l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l]; };
            const low = blend(slope[i - 2]), high = blend(slope[i]);
            for (let k = 0; k < n; k++) {
                const at = pts.length;
                for (const [r, z, c, q] of [[r0, z0, k, low], [r0, z0, k + 1, low], [r1, z1, k + 1, high], [r1, z1, k, high]]) {
                    const a = angle(c);
                    pts.push([x + r * Math.cos(a), y + r * Math.sin(a), z]);
                    nrm.push([q[0] * Math.cos(a), q[0] * Math.sin(a), q[1]]);
                }
                uv.push([s[k], t[i - 1]], [s[k + 1], t[i - 1]], [s[k + 1], t[i]], [s[k], t[i]]);
                if (r0 > 0.001) { tris.push([at, at + 1, at + 2]); mats.push(opt.bands?.[i - 1] ?? mat); }
                if (r1 > 0.001) { tris.push([at, at + 2, at + 3]); mats.push(opt.bands?.[i - 1] ?? mat); }
            }
        }
        if (tris.length) this.face({ pts, nrm, uv, tris, mats, size: [s[n], t[t.length - 1]], steps: { s, t } });
        const lid = ([r, z], up, m) => { if (m && r > 0.01) this.poly(ring(r, z), [0, 0, up], m); };
        lid(profile[profile.length - 1], 1, opt.open ? null : opt.top ?? mat);
        lid(profile[0], -1, opt.bottom === undefined ? mat : opt.bottom);
        return this;
    }
    cyl(x, y, z0, z1, r0, r1, mat, opt) { return this.lathe(x, y, [[r0, z0], [r1, z1]], mat, opt); }
    dome(x, y, z, r, h, mat, opt = {}) {
        const k = opt.rows ?? 4;
        return this.lathe(x, y, Array.from({ length: k + 1 }, (_, i) => { const a = (TAU / 4) * (i / k); return [i === k ? 0 : r * Math.cos(a), z + h * Math.sin(a)]; }), mat, { smooth: true, open: true, ...opt });
    }
    ball(x, y, z, r, mat, opt = {}) {
        const k = opt.rows ?? 5, n = opt.n ?? 8;
        return this.lathe(x, y, Array.from({ length: k + 1 }, (_, i) => { const a = TAU * (i / k / 2 - 0.25); return [i === 0 || i === k ? 0 : r * Math.cos(a), z + r * (opt.flat ?? 1) * Math.sin(a)]; }), mat, { smooth: true, open: true, ...opt, n });
    }
    // Ring lying flat around (x, y, z): R = radius of the ring, r = thickness. opt: n, k = facets, from, to = angles
    torus(x, y, z, R, r, mat, opt = {}) {
        const n = opt.n ?? 16, k = opt.k ?? 6, a0 = opt.from ?? 0, a1 = opt.to ?? TAU, closed = a1 - a0 > TAU - 1e-6;
        const rings = Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return Array.from({ length: k }, (_, j) => { const b = (TAU * j) / k, q = R + r * Math.cos(b); return [x + q * Math.cos(a), y + q * Math.sin(a), z + r * Math.sin(b)]; }); });
        return closed ? this.skin(rings, mat, { crease: 80, flip: true }) : this.loft(rings, mat, { crease: 80 });
    }
    // Crowns of trees and the like: everything drawn by fn is lit as one round body around c with the radii R.
    lump(c, R, fn, share = 0.68) {
        const first = this.faces.length, C = this.at3(c);
        fn(this);
        for (const f of this.faces.slice(first)) f.nrm = f.nrm.map((n, i) => norm(add(scale(n, 1 - share), scale(norm(f.pts[i].map((v, k) => (v - C[k]) / (R[k] * R[k]))), share))));
        return this;
    }
    // Frame at a with Z towards b.
    along(a, b, fn) {
        const d = sub(b, a), l = length(d);
        if (l < 1e-6) return this;
        const z = scale(d, 1 / l), x = norm(Math.abs(z[2]) < 0.95 ? cross([0, 0, 1], z) : cross([0, 1, 0], z));
        this.push().mul(axesMat(x, cross(z, x), z, a));
        fn(l);
        return this.pop();
    }
    // Round bar between two points, r1 = radius at the end.
    rod(a, b, r, mat, opt = {}) { return this.along(a, b, (l) => this.lathe(0, 0, [[r, 0], [opt.r1 ?? r, l]], mat, { n: 8, ...opt })); }
    // Square bar, w wide and h high.
    beam(a, b, w, h, mat) { return this.along(a, b, (l) => this.box(-w / 2, -h / 2, 0, w / 2, h / 2, l, mat)); }
    // Bent tube through points, with mitred corners. opt: n = facets, r1 = radius at the end, open = no lids
    pipe(points, r, mat, opt = {}) {
        const n = opt.n ?? 8, last = points.length - 1, way = points.slice(1).map((p, i) => norm(sub(p, points[i])));
        let side = norm(Math.abs(way[0][2]) < 0.9 ? cross([0, 0, 1], way[0]) : cross([1, 0, 0], way[0]));
        const rings = points.map((p, i) => {
            const a = way[Math.max(0, i - 1)], b = way[Math.min(last - 1, i)], mid = norm(add(a, b)), up = cross(a, side), R = r + ((opt.r1 ?? r) - r) * (i / last), k = 1 / Math.max(0.4, dot(a, mid));
            const ring = Array.from({ length: n }, (_, c) => {
                const q = (TAU * c) / n, v = add(scale(side, Math.cos(q) * R), scale(up, Math.sin(q) * R));
                // Slid along the pipe until it lies in the plane that halves the bend.
                return add(p, sub(v, scale(a, dot(v, mid) * k)));
            });
            side = turnBy(arc(a, b), side);
            return ring;
        });
        return this.loft(rings, mat, { crease: 80, caps: !opt.open });
    }
    // Hanging rope between two points; the middle moves in the wind.
    cable(a, b, sag, r, mat, opt = {}) {
        const n = opt.steps ?? 6, before = this.wind, z = (t) => a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t);
        const P = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z(t)]; });
        const A = this.at3(a), way = sub(this.at3(b), A), l2 = dot(way, way) || 1;
        if (opt.sway) this.wind = (...p) => { const t = clamp(dot(sub(p, A), way) / l2); return opt.sway * 4 * t * (1 - t); };
        this.pipe(P, r, mat, { n: opt.n ?? 4 });
        this.wind = before;
        return this;
    }
    // Solid made by sliding an outline along an axis. axis 'x': outline = [[y, z], ...], 'y': [[x, z], ...], 'z': [[x, y], ...]
    // opt: sides[] = material per edge of the outline, end; bevel = slanted ends; crease = round outlines (degrees)
    extrude(axis, outline, from, to, mat, opt = {}) {
        if (to < from) [from, to] = [to, from];
        const place = axis === 'x' ? (p, v) => [v, p[0], p[1]] : axis === 'y' ? (p, v) => [p[0], v, p[1]] : (p, v) => [p[0], p[1], v];
        const n = outline.length, turn = area2(outline) > 0 ? 1 : -1, b = opt.bevel ?? 0;
        const out = outline.map((p, i) => { const q = outline[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [((q[1] - p[1]) / l) * turn, (-(q[0] - p[0]) / l) * turn]; });
        const inner = outline.map((p, i) => { const u = out[(i + n - 1) % n], v = out[i], k = b / Math.max(0.35, 1 + u[0] * v[0] + u[1] * v[1]); return [p[0] - (u[0] + v[0]) * k, p[1] - (u[1] + v[1]) * k]; });
        const lay = b > 0 ? [[inner, from], [outline, from + b], [outline, to - b], [inner, to]] : [[outline, from], [outline, to]];
        const rows = lay.map(([list, v]) => list.map((p) => place(p, v)));
        const N = (q) => place(q, 0);
        if (opt.crease) this.skin(rows, mat, { crease: opt.crease, mats: (r, c) => opt.sides?.[c], flip: dot(cross(sub(rows[0][1], rows[0][0]), sub(rows[1][0], rows[0][0])), N(out[0])) < 0 });
        else for (let i = 0; i < n; i++) {
            const j = (i + 1) % n, l = Math.hypot(outline[j][0] - outline[i][0], outline[j][1] - outline[i][1]);
            if (l < 1e-6) continue;
            const [lo, hi] = outline[j][1] >= outline[i][1] ? [i, j] : [j, i], m = opt.sides?.[i] ?? mat, len = to - from;
            for (let r = 0; r + 1 < rows.length; r++) {
                const v0 = lay[r][1] - from, v1 = lay[r + 1][1] - from;
                const q = [rows[r][lo], rows[r + 1][lo], rows[r + 1][hi], rows[r][hi]], slant = rows.length > 2 && r !== 1;
                this.poly(q, slant ? add(N(out[i]), place([0, 0], r ? 1 : -1)) : N(out[i]), m, slant ? undefined : [[v0, 0], [v1, 0], [v1, l], [v0, l]], slant ? undefined : [len, l]);
            }
        }
        const end = opt.end ?? mat, list = lay[0][0], a0 = Math.min(...outline.map((p) => p[0])), z0 = Math.min(...outline.map((p) => p[1]));
        const wide = Math.max(...outline.map((p) => p[0])) - a0, high = Math.max(...outline.map((p) => p[1])) - z0;
        for (const [row, s] of [[rows[0], -1], [rows[rows.length - 1], 1]]) {
            const mirror = (axis === 'x' ? 1 : -1) * s > 0;
            this.poly(row, place([0, 0], s), end, list.map((p) => [mirror ? wide - (p[0] - a0) : p[0] - a0, p[1] - z0]), [wide, high]);
        }
        return this;
    }
    // Gable roof over a rectangle. axis = direction of the ridge.
    gable(x0, y0, x1, y1, z, h, axis, roof, wall, over = 1.5, thick = 1.4) {
        const [a0, a1, b0, b1] = axis === 'x' ? [y0, y1, x0, x1] : [x0, x1, y0, y1], mid = (a0 + a1) / 2, k = h / ((a1 - a0) / 2), lo = z - over * k;
        this.extrude(axis, [[a0, z], [a1, z], [mid, z + h]], b0, b1, wall);
        return this.extrude(axis, [[a0 - over, lo], [mid, z + h], [a1 + over, lo], [a1 + over, lo + thick], [mid, z + h + thick], [a0 - over, lo + thick]], b0 - over, b1 + over, roof);
    }
    // Hipped roof.
    hip(x0, y0, x1, y1, z, h, roof, over = 1.5) {
        x0 -= over; y0 -= over; x1 += over; y1 += over;
        const w = x1 - x0, d = y1 - y0, r = Math.min(w, d) / 2, A = [x0 + r, y0 + r, z + h], B = w >= d ? [x1 - r, y0 + r, z + h] : [x0 + r, y1 - r, z + h];
        const p = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
        const slope = (...pts) => { const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])); this.poly(pts, n[2] < 0 ? scale(n, -1) : n, roof); };
        if (w >= d) { slope(p[3], p[2], B, A); slope(p[0], p[1], B, A); slope(p[1], p[2], B); slope(p[3], p[0], A); }
        else { slope(p[1], p[2], B, A); slope(p[0], p[3], B, A); slope(p[2], p[3], B); slope(p[0], p[1], A); }
        return this.poly(p, [0, 0, -1], roof);
    }
    // Lattice mast from (x, y, z0) to z1, legs s0 apart at the foot and s1 at the top.
    mast(x, y, z0, z1, s0, s1, mat, { r = 0.7, bays = 5 } = {}) {
        const c = (i, t) => { const s = (s0 + (s1 - s0) * t) / 2; return [x + (i === 0 || i === 3 ? -s : s), y + (i < 2 ? -s : s), z0 + (z1 - z0) * t]; };
        for (let i = 0; i < 4; i++) {
            this.beam(c(i, 0), c(i, 1), r * 2, r * 2, mat);
            for (let b = 0; b < bays; b++) {
                const j = (i + 1) % 4, up = b & 1;
                this.beam(c(up ? j : i, b / bays), c(up ? i : j, (b + 1) / bays), r, r, mat);
                this.beam(c(i, (b + 1) / bays), c(j, (b + 1) / bays), r, r, mat);
            }
        }
        return this;
    }
    // Cloth on a pole at (x, y), w long and h high, hanging along +X of the frame; moves in the wind.
    flag(x, y, z, w, h, mat, { waves = 1.2, depth = 1.4, steps = 6 } = {}) {
        const before = this.wind, A = this.at3([x, y, z]), far = this.at3([x + w, y, z]), way = sub(far, A), l2 = dot(way, way);
        const col = (k, dy) => { const f = k / steps; return [x + w * f, y + dy + Math.sin(f * waves * TAU) * depth * f, z + Math.sin(f * 2.2) * h * 0.06]; };
        this.wind = (...p) => clamp(dot(sub(p, A), way) / l2) ** 0.8;
        for (const s of [1, -1]) {
            const top = Array.from({ length: steps + 1 }, (_, k) => col(k, s * 0.1));
            this.skin([top.map(([a, b, c]) => [a, b, c - h]), top], mat, { closed: false, crease: 60, flip: s > 0 });
        }
        this.wind = before;
        return this;
    }
}
