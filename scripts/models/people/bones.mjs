// The bones of a body of lib/human.mjs, part by part in the frames of its joints, in centimetres. bones(mat, { teeth, thick }) returns
// a drawing per part; thick makes them stouter than in life, so that they can be made out from afar.
import { orb, pick, sleeve, tiers } from '../lib/bodies.mjs';
import { LENGTHS } from '../lib/human.mjs';
import { TAU, add, norm, sub } from '../lib/math.mjs';
import { mod } from '../lib/materials.mjs';
import { AT, painted, set } from './fabric.mjs';

const { UPPER, FORE, THIGH, SHIN, WAIST, HIP, NECK, SHOULDER } = LENGTHS, { abs, cos, sin, max } = Math;

// ---- paints. `shade` colours the bone, hollows are dark.
export const boneOf = (shade, props) => painted(shade, { edge: 0.5, ...props });
const HOLLOW = 'ink:1';
const skullOf = (shade, props) => painted((o, p) => {
    const h = p.z - AT.neck, y = abs(p.y);
    shade(o, p);
    if (p.x > 4.2) {
        const jaws = h > 7.2 && h < 10.9 && y < 4.4;
        if (((y - 3.3) / 2.35) ** 2 + ((h - 16.9) / 2.05) ** 2 < 1 || (h > 12.2 && h < 15.2 && y < 0.4 + (15.2 - h) * 0.45)) set(o, HOLLOW);
        else if (jaws && (abs(h - 9.1) < 0.5 || mod(p.y + 0.5, 2.1) < 0.9)) set(o, HOLLOW);
        else if (y > 4 && h > 9.6 && h < 13) o.tone -= 1.4;
    }
    else if (h > 15 && h < 21 && p.x > 0.5) o.tone -= 0.7;
}, { edge: 0.4, ...props });
const raysOf = (shade, isGap, props) => painted((o, p) => { shade(o, p); if (isGap(p)) set(o, HOLLOW); }, { edge: 0.4, ...props });

// ---- long bones. Stations [z, half depth, half width, x, y, nearness]; y grows outwards, away from the middle of the body.
const long = (q, s, k, mat, stations) => tiers(q, (near) => sleeve(q, pick(near, 3, 4, 5), near, stations.map(([z, d, w, x = 0, y = 0, from = 0]) => [z, d * k, w * k, x, y * s, 1, from]), mat));
const HUMERUS = [[2.3, 0, 0, 0, -0.8], [1, 2.1, 2.1, 0, -0.8, 1], [-1.4, 2.2, 2.3, 0, 0], [-6, 1.4, 1.4, 0, 0.4, 1], [-18, 1.1, 1.15, 0, 0.2, 2], [-27, 1.2, 1.6], [2 - UPPER, 1.5, 3, 0, 0, 1], [-UPPER - 1, 0, 0]];
const ULNA = [[2, 0, 0, -1.2, -1], [0.6, 1.5, 1.4, -1.2, -1], [-4, 1.2, 1.1, -0.4, -1.2, 1], [-14, 0.8, 0.8, 0, -1.6, 2], [-24, 0.7, 0.8, 0.3, -1.4], [-26.4, 0, 0, 0.3, -1.4]];
const RADIUS = [[0.4, 0, 0, 0.6, 1.4], [-0.8, 1.1, 1.1, 0.6, 1.4], [-4, 0.8, 0.8, 0.6, 1.5, 1], [-14, 0.9, 0.9, 0.4, 2, 2], [-23, 1.3, 1.5, 0.3, 1.2], [-26.6, 0, 0, 0.3, 1]];
const FEMUR = [[2.2, 0, 0], [0.6, 2.2, 2.2, 0, 0, 1], [-1.6, 1.9, 1.9, 0, 1.4], [-4.6, 2.3, 2.2, 0, 4.4], [-9, 1.7, 1.7, 0.4, 3.6, 1], [-22, 1.5, 1.5, 1, 2.2, 2], [-36, 1.7, 1.9, 0.4, 0.8, 1], [2 - THIGH, 2.9, 3.9, -0.4], [-THIGH - 1.4, 2.4, 3.4, -0.6, 0, 1], [-THIGH - 2.4, 0, 0, -0.6]];
const TIBIA = [[0.6, 0, 0, 0, 0], [-0.6, 2.8, 3.8], [-5, 2.2, 2.4, 0.5], [-18, 1.5, 1.5, 0.7, 0, 2], [-34, 1.4, 1.3, 0.4, 0, 1], [-41, 1.9, 2.1, 0, -0.3], [-SHIN - 0.6, 0, 0, 0, -0.3]];
const FIBULA = [[-2.4, 0, 0, -1.2, 3.2], [-3.4, 1.1, 1.1, -1.2, 3.2], [-20, 0.75, 0.75, -1, 2.9, 2], [-38, 0.8, 0.8, -0.6, 2.7], [-SHIN, 1.2, 1.1, 0, 3], [-SHIN - 2, 0, 0, 0, 3]];

// ---- hands and feet: from afar one plate with dark gaps, from near every ray by itself
const FINGERS = [[3.2, 7.8], [1.1, 8.6], [-1.1, 8.1], [-3.2, 6.6]];
const ray = (x, long, curl) => { const out = [[x * 0.45 + 0.2, 0.6, 7], [x, 1.7, -0.3]]; let a = 0.3 * curl; for (const l of [0.5, 0.5]) { a += 0.9 * curl; out.push(add(out.at(-1), [0, -sin(a) * l * long, -cos(a) * l * long])); } return out; };
const hand = (q, s, k, { bone, rays }) => {
    const curl = 0.75, wide = [2.2, 4.1, 3.8, 3];
    q.push().scale(1, s, 1).move(0, 0, -FORE);
    q.detail(() => q.level(() => q.loft(ray(0, 8, curl).map((p, i) => [[-wide[i], 0.8], [wide[i], 0.8], [wide[i], -0.8], [-wide[i], -0.8]].map(([x, y]) => add(p, [x, y, 0]))), rays, { crease: 20 }), () => q.oneSided(() => {
        for (const [x, l] of FINGERS) q.pipe(ray(x, l, curl), 0.85 * k, bone, { n: 3, r1: 0.6 * k, open: true });
        q.pipe([[1.6, 0.4, 6.6], [4.4, -0.8, 2.8], [4.2, -2.6, -0.6]], 0.9 * k, bone, { n: 3, r1: 0.65 * k, open: true });
        q.box(-2.1, -0.6, 6.4, 2.3, 1.4, 9, bone);
    })));
    q.pop();
};
// x, half width, lower and upper edge, nearness
const SOLE = [[-7, 1.8, -9.4, -5, 0], [-4, 2.5, -9.9, -3.6, 1], [0.4, 2.7, -8.6, 0.8, 0], [5, 3, -7.8, -3.4, 1], [11.5, 4, -9.6, -6.6, 0], [16.6, 3.4, -9.8, -8.2, 0]];
const foot = (q, mat) => {
    const draw = (rows, section) => q.oneSided(() => q.loft(rows.map(([x, w, lo, hi]) => section.map(([y, z]) => [x, y * w, lo + (hi - lo) * z])), mat, { crease: 50 }));
    q.level(() => draw(SOLE.filter((r) => !r[4]), [[1, 0], [0.6, 1], [-0.6, 1], [-1, 0]]), () => draw(SOLE, [[0.8, 0], [1, 0.5], [0.45, 1], [-0.45, 1], [-1, 0.5], [-0.8, 0]]));
};

// ---- trunk, measured from the hips
/** x of the spine at a height: it bends forwards above the hips and backwards behind the ribs. */
const spine = (z) => -5.2 - 2.6 * Math.exp(-(((z - 33) / 13) ** 2)) + 2.4 * Math.exp(-(((z - 57) / 9) ** 2));
const column = (q, from, to, k, mat) => {
    const steps = Math.round((to - from) / 3.4), z = (i) => from + ((to - from) * i) / steps;
    q.level(() => tiers(q, (near) => sleeve(q, pick(near, 3, 4, 5), 0, Array.from({ length: 4 }, (_, i) => { const at = from + ((to - from) * i) / 3; return [at, 1.8 * k, 1.9 * k, spine(at)]; }), mat)), () => {
        sleeve(q, 5, 2, Array.from({ length: 2 * steps + 1 }, (_, i) => { const r = (i % 2 ? 2.2 : 1.35) * k, at = z(i / 2); return [at, r, r, spine(at)]; }), mat);
        q.oneSided(() => { for (let i = 0; i < steps; i++) { const at = z(i + 0.45), x = spine(at); q.rod([x - 1.4 * k, 0, at], [x - 4.2 * k, 0, at - 1.8], 0.7 * k, mat, { n: 3, r1: 0.35 * k, bottom: null }); } });
    });
};
/** Half depth and half width of the cage of ribs at a height. */
const CAGE = [[22, 8.6, 12.6], [28, 9.6, 14], [36, 9.4, 13.6], [43, 8.2, 12], [48, 6.2, 9.6], [52, 4.4, 6.8]];
const cage = (z) => { const i = Math.min(CAGE.length - 2, max(0, CAGE.findIndex((r) => r[0] > z) - 1)), [a, b] = [CAGE[i], CAGE[i + 1]], t = Math.min(1, max(0, (z - a[0]) / (b[0] - a[0]))); return [1, 2].map((c) => a[c] + (b[c] - a[c]) * t); };
// A rib leaves the spine, falls towards the side and rises again to the breastbone; the lowest ones end before it.
const RIBS = [52, 48.8, 45.4, 42, 38.6, 35.2, 31.8, 28.4, 25];
const rib = (top, i, steps) => Array.from({ length: steps + 1 }, (_, n) => {
    const t = n / steps, a = Math.PI - t * (i > 6 ? 1.9 : 2.86), drop = (i > 6 ? 6 : 8.5) * Math.min(1, t / 0.7) ** 1.3, rise = max(0, t - 0.7) * (i > 6 ? 0 : 14 + i * 3), z = top - drop + rise, [d, w] = cage(z);
    return [[cos(a) * d + 0.4, sin(a) * w, z], [cos(a) / d, sin(a) / w, 0]];
});
const band = (q, way, wide, mat) => q.skin(way.map(([p], i) => { const along = norm(sub(way[Math.min(way.length - 1, i + 1)][0], way[max(0, i - 1)][0])), up = max(0.35, Math.hypot(along[0], along[1])); return [[...p.slice(0, 2), p[2] + wide / 2 / up], [...p.slice(0, 2), p[2] - wide / 2 / up]]; }), mat, { closed: false, crease: 80, flip: true });
const ribs = (q, k, mat) => q.both((s) => {
    for (const [i, top] of RIBS.entries()) {
        const draw = (steps) => band(q, rib(top, i, steps), 1.6, mat);
        if (i % 4 === 1) q.core(() => draw(2));
        q.detail(() => (i % 2 === 0 ? draw(5) : q.fine(() => draw(5))));
    }
    // Collar bone and shoulder blade
    q.level(() => q.pipe([[5.4, 1.4, 49.4], [4.2, 8, 51], [-0.6, SHOULDER[1] - 1.6, 51.4]], 0.95 * k, mat, { n: 3 }), () => q.pipe([[5.4, 1.4, 49.2], [5.6, 5, 50.2], [2.6, 10.6, 51.2], [-0.6, SHOULDER[1] - 1.6, 51.6]], 0.95 * k, mat, { n: 4, r1: 1.1 * k }));
    q.poly([[-7.4, 6.2, 50], [-3.2, SHOULDER[1] - 2.2, 50.6], [-7, 13.2, 41], [-9.6, 8.4, 33]], [-1, 0.35, 0.1], mat);
    q.fine(() => { q.pipe([[-8.6, 7.4, 46.4], [-7.4, 13, 49.4], [-1.8, SHOULDER[1] - 0.6, 53]], 0.8 * k, mat, { n: 4 }); q.pipe([[-7.4, 6.2, 50], [-9.6, 8.4, 33], [-6.6, 14.4, 43.4]], 0.45 * k, mat, { n: 3, open: true }); });
});
const breastbone = (q, mat) => q.detail(() => q.loft([[29.6, 0.6, 9], [33, 1.3, 10.1], [44, 1.6, 8.9], [46, 2.6, 8.2], [49, 2.9, 6.6]].map(([z, w, x]) => [[x, -w, z], [x, w, z], [x - 0.9, w, z], [x - 0.9, -w, z]]), mat, { crease: 30 }));
const pelvis = (q, k, mat) => {
    // Wing: rows from the socket up to the crest, from the front to the back.
    q.both(() => {
        const wing = [[[3.6, 7.4, 0], [-0.6, 8.6, 0.6], [-4.4, 7, 1.4]], [[6, 10.6, 5.4], [0, 11.8, 6], [-6.4, 7.6, 5.6]], [[5.6, 12.4, 8.4], [0.4, 13.4, 11.6], [-7.6, 7, 11]]];
        q.core(() => q.skin([wing[0], wing[2]].map((r) => [r[0], r[2]]), mat, { closed: false, crease: 60 })).detail(() => q.skin(wing, mat, { closed: false, crease: 60 }));
        q.fine(() => q.pipe([[6.2, 11.6, 5.8], [5.4, 12.6, 8.8], [0.4, 13.4, 11.8], [-4, 10.8, 12.4], [-7.6, 7, 11.2]], 0.85 * k, mat, { n: 4 }));
        // Ring of the seat: from the socket over the front to the bone one sits on and back
        const ring = [[1.6, 8.2, 0.2], [5.6, 1.4, -2.2], [5, 1.4, -5], [-0.6, 5.8, -9.4], [-3, 7.4, -3.6]];
        q.level(() => q.detail(() => q.pipe(ring, 1.3 * k, mat, { n: 3 })), () => q.pipe([...ring, [0.4, 8.4, 0.2]], 1.3 * k, mat, { n: 4 }));
        q.detail(() => orb(q, [0, HIP - 0.4, 0], 2.9, mat));
    });
    tiers(q, (near) => sleeve(q, pick(near, 3, 4, 7), near, [[-5.4, 0, 0, -6], [-3, 1, 1.2, -7.6, 0, 1, 1], [2.4, 1.3, 3, -8, 0, 1, 1], [9.4, 1.9, 5.2, -6.6], [12.4, 1.8, 2.6, -5.4]], mat));
};

// ---- skull: height, reach to the front and the back, half its width, nearness
const VAULT = [[9.4, 7.8, 2.4, 3.3, 0], [12.4, 8.9, -1, 4.3, 2], [14.6, 9, -4.5, 6.3, 0], [16.8, 8.6, -8.4, 6.5, 1], [19.4, 9.4, -9.6, 6.8, 0], [22.6, 9.2, -9.9, 7.4, 1], [25.4, 7.2, -8.6, 6.2, 0], [27.3, 4.6, -6.2, 4.1, 1], [28.3, 1.6, -3, 1.6, 2], [28.6, -0.7, -0.7, 0, 0]];
const COLUMNS = [[0, 75, 180], [0, 36, 72, 118, 180], [0, 13, 27, 45, 84, 126, 180]].map((list) => [...list, ...list.slice(1, -1).reverse().map((v) => -v)].map((v) => (v / 360) * TAU));
const bump = (v, at, wide) => max(0, 1 - ((v - at) / wide) ** 2);
const skull = (q, { head: mat, bone }, k) => {
    // Round for the vault, sunk where eyes and nose were
    const row = ([h, front, back, half], near) => COLUMNS[near].map((a) => { const x = (front + back) / 2, d = (front - back) / 2, c = cos(a), s = sin(a), sunk = near < 2 ? 0 : 2.6 * bump(h, 16.8, 2.4) * bump(abs(a), 0.45, 0.24) + 1.6 * bump(h, 13.6, 2) * bump(a, 0, 0.16) + 1 * bump(h, 12.4, 2) * bump(abs(a), 0.9, 0.35); return [x + Math.sign(c) * abs(c) ** 0.8 * d - c * sunk, Math.sign(s) * abs(s) ** 0.94 * half - s * sunk, h]; });
    const jaw = (h, front, wide, n) => Array.from({ length: n + 1 }, (_, i) => { const a = -1.75 + (3.5 * i) / n; return [-0.6 + cos(a) * front, sin(a) * wide, h]; });
    q.texels(12, () => {
        tiers(q, (near) => q.oneSided(() => q.loft(VAULT.filter((r) => r[4] <= near).map((r) => row(r, near)), mat, { crease: 80, start: bone })));
        const plain = (n) => q.skin([jaw(4.7, 8.8, 4.2, n), jaw(8.7, 8.6, 5, n)], mat, { closed: false, crease: 80 });
        q.core(() => plain(2)).detail(() => q.level(() => plain(4), () => {
            q.skin([jaw(4.7, 8.6, 4, 8), jaw(6, 9.4, 4.6, 8), jaw(8.7, 8.7, 5, 8)], mat, { closed: false, crease: 80 });
            q.both(() => q.pipe([[-1.6, 4.9, 6.2], [-2.4, 5.7, 9.6], [-0.6, 6, 14.2]], k, bone, { n: 4 }));
        }));
        // Cheekbones
        q.fine(() => q.both(() => q.pipe([[5.6, 5.4, 13.8], [2.6, 6.9, 14.6], [-1.4, 6.9, 15.2]], 0.75 * k, bone, { n: 3, open: true })));
    });
    q.detail(() => tiers(q, (near) => sleeve(q, pick(near, 3, 4, 5), 0, near < 2 ? [[-2.6, 1.8 * k, 1.8 * k, -3], [11, 1.8 * k, 1.8 * k, -1.8]] : Array.from({ length: 9 }, (_, i) => { const r = (i % 2 ? 2.2 : 1.35) * k; return [-2.6 + i * 1.6, r, r, -3 + i * 0.15]; }), bone)));
};

export function bones(shade, { thick = 1, props } = {}) {
    const k = thick, bone = boneOf(shade, props), mats = {
        bone, head: skullOf(shade, props), rays: raysOf(shade, (p) => p.z < AT.grip + 4 && mod(p.x + 0.2, 2.15) < 0.75, props), foot: raysOf(shade, (p) => p.x > 4 && mod(abs(p.y) - HIP + 0.4, 1.9) < 0.75, props),
    };
    const body = (fn) => (q) => { q.push().move(0, 0, -WAIST); fn(q); q.pop(); }, arm = (s) => (q) => long(q, s, k, bone, HUMERUS), fore = (s) => (q) => { q.detail(() => long(q, s, k, bone, ULNA)); long(q, s, k, bone, RADIUS); hand(q, s, k, mats); };
    const thigh = (s) => (q) => long(q, s, k, bone, FEMUR), shin = (s) => (q) => { long(q, s, k, bone, TIBIA); q.detail(() => { long(q, s, k, bone, FIBULA); orb(q, [3.4, 0, 1], 1.9 * k, bone); }); }, sole = (q) => q.detail(() => foot(q, mats.foot));
    return {
        hips: (q) => { pelvis(q, k, bone); column(q, 10, WAIST + 4, k, bone); }, chest: body((q) => { column(q, WAIST + 3, NECK - 1, k, bone); ribs(q, k, bone); breastbone(q, bone); }), head: (q) => skull(q, mats, k),
        armL: arm(-1), armR: arm(1), foreL: fore(-1), foreR: fore(1), thighL: thigh(-1), thighR: thigh(1), shinL: shin(-1), shinR: shin(1), footL: sole, footR: sole,
    };
}
