// A vehicle whole, shot up (state `damaged`) and burnt out (state `wreck`).
import { M, S, scale } from './common.mjs';
import { IDENTITY, moveMat, mulMat, normalBy, pointBy, rotX, rotY, rotZ } from '../lib/math.mjs';
import { noise3 } from '../lib/noise.mjs';

const patches = (X, Y, Z) => noise3(X * 0.32, Y * 0.32, Z * 0.32) * 0.72 + noise3(X * 1.2, Y * 1.2, Z * 1.2) * 0.28;
// What the fire has left of a coat of paint: flakes of it, a rusty edge around them, bare steel, soot. Returns true on the flakes.
export function scorch(o, share, X, Y, Z) {
    const n = patches(X, Y, Z);
    if (n < share) return true;
    M.set(o, n < share + 0.05 ? 'copper:3.4' : n < share + 0.13 ? 'brick:2' : n < share + 0.24 ? 'gun:3.6' : 'soot:3');
    return false;
}
// One changed surface for each one that is changed, so that faces of the same surface go on sharing it.
const once = (change) => { const known = new Map(); return (mat) => known.get(mat) ?? known.set(mat, change(mat)).get(mat); };
// The same surface in a fight that goes badly: black marks of fire with bare steel around them.
const battered = once((mat) => ({ ...mat, shade(o, s, t, w, h, X, Y, Z, seed) {
    mat.shade(o, s, t, w, h, X, Y, Z, seed);
    const n = patches(X * 0.8, Y * 0.8, Z * 0.8);
    if (o.index < 0 && n > 0.62) { const { tone } = o; M.set(o, n > 0.67 ? 'soot:2.8' : 'gun:4'); o.tone += (tone - 4) * 0.4; }
} }));
// The same surface after a fire: lamps are out, glass is black, seams and rivets still show through the soot.
const charred = once((mat) => M.make((o, s, t, w, h, X, Y, Z, seed) => {
    mat.shade(o, s, t, w, h, X, Y, Z, seed);
    if (o.index === 0) return;
    const relief = o.index > 0 ? -0.8 : (o.tone - 4) * 0.4;
    if (o.index > 0) M.set(o, 'soot:2');
    if (scorch(o, 0.32, X * 0.62, Y * 0.62, Z * 0.62)) o.tone = o.tone * 0.5 + 0.9;
    else o.tone += relief;
}, { kind: 'metal', edge: 0.7, cut: mat.cut, casts: mat.casts }));

// Small things that burn up or vanish under the scale: cables, straps, cloth, wood, bolts.
const LOST = [S.hose, S.black, S.strap, S.canvas, S.handle, S.rolled, S.pipe];
// How the parts of a wreck lie: a shift, then turns around the X, Y and Z axis through the pivot; for a part that does not point
// forward yaw = its direction. null = the part is gone.
const THROWN = { body: { at: [0, 0, -0.6], turn: [0.045, -0.03, 0] }, turret: { at: [-2, 1.6, 0.4], turn: [0.17, 0.1, 0.5] }, barrel: { turn: [0, 0.12, 0] } };
function burnOut(m, lies) {
    const sparks = m.anims.flatMap(([, a]) => (a.kind === 'frames' ? a.parts : [])), ways = new Map([[null, IDENTITY]]);
    for (const { name, parent, pivot } of m.parts) {
        const { at = [0, 0, 0], turn = [0, 0, 0], yaw = 0 } = lies[name] ?? {};
        ways.set(name, [ways.get(parent), moveMat(...pivot), moveMat(...at), rotZ(turn[2] + yaw), rotX(turn[0]), rotY(turn[1]), rotZ(-yaw), moveMat(...scale(pivot, -1))].reduce(mulMat));
    }
    const partOf = (f) => m.parts[f.part].name;
    m.faces = m.faces.filter((f) => lies[partOf(f)] !== null && !sparks.includes(partOf(f)) && !(f.small && LOST.includes(m.materials[f.mats[0]])));
    for (const f of m.faces) { const way = ways.get(partOf(f)); f.pts = f.pts.map((p) => pointBy(way, p)); f.nrm = f.nrm.map((n) => normalBy(way, n)); }
    m.holes = m.holes.map(([x, y, z, r, on = 'body']) => [...pointBy(ways.get(on), [x, y, z]), r]);
    m.materials = m.materials.map(charred);
}

// holes = where shells went in: x, y, z, radius and the part, if it is not the body. A wreck has burnt through at its points `fire`
// too, as wide as the first of the holes.
export const vehicle = (build, holes, { lies, ...more } = {}) => ({
    kind: 'vehicle', states: ['damaged', 'wreck'], ...more,
    build(m) {
        build(m);
        m.holes.push(...holes);
        if (m.state === 'damaged') m.materials = m.materials.map(battered);
        if (m.state !== 'wreck') return;
        m.holes.push(...m.points.fire.at.map((p) => [...p, holes[0][3]]));
        burnOut(m, { ...THROWN, ...lies });
    },
});
