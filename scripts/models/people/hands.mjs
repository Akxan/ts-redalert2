// Hands, in the frame of a forearm that hangs down: the wrist at z = -25, the middle of what the fist holds at the end of the forearm.
// The palm looks inwards, the thumb is in front. side = 1 for the right hand.
import { pick, sleeve, tiers } from '../lib/bodies.mjs';
import { LENGTHS } from '../lib/human.mjs';
import { add, cross, norm, scale, sub } from '../lib/math.mjs';

// Bent finger through its joints, r thick.
const finger = (q, way, r, mat) => q.oneSided(() => q.pipe(way, r, mat, { n: 4, r1: r * 0.85 }));
const WRIST = [[9.4, 2.9, 2.4, 0.4, 0.4], [6, 3.7, 2.3, 0.4, 1, 0.9, 2]];
const hand = (fn) => (q, side, mat) => { q.push().scale(1, side, 1).move(0, 0, -LENGTHS.FORE); fn(q, mat); q.pop(); };
// Seen from afar all four fingers are one: a flat bar through the places of its joints.
const mitten = (q, way, mat) => {
    const rows = way.map((p, i) => { const out = norm(cross(norm(sub(way[Math.min(way.length - 1, i + 1)], way[Math.max(0, i - 1)])), [1, 0, 0])), wide = 4.4 - i * 0.4; return [[-wide, 1], [wide, 1], [wide, -1], [-wide, -1]].map(([x, s]) => add(add(p, scale(out, s * 1.05)), [x, 0, 0])); });
    q.loft(rows, mat, { crease: 20 });
};

// Closed around a bar along x: grip of a rifle, handle of a case.
export const fist = hand((q, mat) => {
    tiers(q, (near) => {
        sleeve(q, pick(near, 4, 5, 6), near, [...WRIST, [2.6, 4.5, 2.1, 0.2, 2, 0.8, 1], [-1, 4.7, 2, 0, 2.2, 0.8], [-2.6, 4.2, 1.2, 0, 1.8, 0.8, 1]], mat);
        if (near < 2) mitten(q, [[0, 2.4, -1.6], [0, 0, -3.4], [0, -3, -1.4], [0, -2.6, 0.8]].slice(0, 3 + near), mat);
        else for (let i = 0; i < 4; i++) { const x = 3.5 - i * 2.25, d = i === 1 ? 0.35 : 0; finger(q, [[x, 2.4, -1.2], [x, 0.4, -3.5 - d], [x, -2.6, -2.2 - d], [x, -2.7, 0.8]], i === 3 ? 1.05 : 1.2, mat); }
    });
    q.fine(() => finger(q, [[2.6, 1.2, 6.4], [4.6, -1, 3.4], [2.8, -3.8, 0]], 1.35, mat));
});
// Half open: lies under the fore-end of a rifle or hangs relaxed. curl 0 = flat hand, 1 = closed.
export const open = (curl = 0.5) => hand((q, mat) => {
    const way = (x, long) => { const out = [[x, 1.9, -0.4]]; let a = 0.25 * curl; for (const l of [0.42, 0.32, 0.26]) { a += (0.55 * curl + 0.12) * 1.1; out.push(add(out.at(-1), [0, -Math.sin(a) * l * long, -Math.cos(a) * l * long])); } return out; };
    tiers(q, (near) => {
        sleeve(q, pick(near, 4, 5, 6), near, [...WRIST, [2.6, 4.5, 1.9, 0.2, 1.4, 0.8, 1], [-0.8, 4.6, 1.5, 0, 1.8, 0.8], [-1.8, 4.2, 0.8, 0, 1.8, 0.8, 1]], mat);
        if (near < 2) { const joints = way(0, 8.4); mitten(q, [joints[0], ...(near ? [joints[1]] : []), joints[3]], mat); }
        else for (let i = 0; i < 4; i++) finger(q, way(3.4 - i * 2.2, [8, 8.8, 8.3, 6.8][i]), i === 3 ? 1 : 1.15, mat);
    });
    q.fine(() => finger(q, [[2.8, 0.9, 6.2], [5, -1.2, 2.6], [4.4, -2.8 - curl * 1.6, -1.2]], 1.3, mat));
});
