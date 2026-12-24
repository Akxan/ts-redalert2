// Cabs one can look into, in the scale of life: thin walls with real openings, clear panes from near, doors that open.
//
//   C.room(m, [[3.4, 11.5], [14.6, 11.5], [14.6, 15.2], [13, 22.4], [3.4, 22.4]], -14.5, -4.4, S.armour);      side view [[x, z], ...] and both sides
//   C.pane(m, '+y', 8.8, -4.4, 18.6, 7.6, 4.4);                                                                  window in a wall
//   C.door(m, '-y', 5, 11, 12, 21.6, -14.5, { name: 'doorL', window: [16.6, 20.8] });                            door with a window
//   m.fine(() => G.seat(m, 8, -9.5, 11.9));                                                                      what stands inside
//
// Below the fine level the panes are painted and nothing is drawn behind them.
import { roundRect } from './Model.mjs';
import { G, M, S, bore, onto, shell, small } from './gear.mjs';
import { clear } from './house/base.mjs';

const area = (P) => P.reduce((sum, p, i) => { const q = P[(i + 1) % P.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0);
// Edges of an outline with their normals to the outside.
const edgesOf = (P) => { const turn = area(P) > 0 ? 1 : -1; return P.map((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return { p, q, d: [(q[0] - p[0]) / l, (q[1] - p[1]) / l], n: [((q[1] - p[1]) / l) * turn, (-(q[0] - p[0]) / l) * turn] }; }); };
// The same outline with all edges moved inwards by t.
const inset = (P, t) => {
    const edges = edgesOf(P);
    return edges.map((b, i) => { const a = edges.at(i - 1), [px, pz, qx, qz] = [a.p[0] - a.n[0] * t, a.p[1] - a.n[1] * t, b.p[0] - b.n[0] * t, b.p[1] - b.n[1] * t], D = a.d[0] * b.d[1] - a.d[1] * b.d[0], k = Math.abs(D) < 1e-9 ? 0 : ((qx - px) * b.d[1] - (qz - pz) * b.d[0]) / D; return [px + a.d[0] * k, pz + a.d[1] * k]; });
};
// What lies below (side 1) or above (-1) the height z.
const cutAt = (P, z, side) => P.flatMap((p, i) => { const q = P[(i + 1) % P.length], a = (z - p[1]) * side, b = (z - q[1]) * side, on = a * b < 0 ? [[p[0] + ((q[0] - p[0]) * a) / (a - b), z]] : []; return a >= 0 ? [p, ...on] : on; });

// The sky in a pane as one sees it from afar, and what is left of it after a blow.
S.cabGlass = M.make((o, s, t, w, h, X, Y, Z, seed) => M.pane(o, 'glass:2.8', s, t, w, h, M.H(seed, 3, 1)), { edge: 0, surface: 'glass' });
S.shards = M.make((o, s, t, w, h, X, Y, Z, seed) => { const a = Math.min(s, w - s, t, h - t), jag = 0.25 + M.H(Math.floor((s + t * 0.6) / 0.7), Math.floor((t - s * 0.6) / 0.9), seed) * 1.1; M.set(o, a < jag ? 'glass:4.6' : 'ink:1.4', a < jag ? 0.8 + M.H(s * 2, t * 2, seed) * 0.4 : 1); }, { edge: 0, surface: 'none' });

// Tinted glass: from afar the sky in it, from near a veil of single dots through which one looks.
const tints = new Map();
const tinted = (ramp) => tints.get(ramp) ?? tints.set(ramp, {
    far: M.make((o, s, t, w, h, X, Y, Z, seed) => M.pane(o, `${ramp}:2.8`, s, t, w, h, M.H(seed, 3, 1)), { edge: 0, surface: 'glass' }),
    near: M.make((o, s, t, w, h) => { const glint = 1 - Math.abs(t - h * 0.62 - (s - w / 2) * 0.9) / 0.9, i = Math.floor(s / o.px), j = Math.floor(t / o.px); if (glint > 0.35) M.set(o, `${ramp}:6`); else if ((i + j) & 1) M.set(o, `${ramp}:${t > h * 0.6 ? 4 : 2.6}`); else o.index = 0; }, { cut: true, edge: 0, surface: 'glass' }),
}).get(ramp);

const plan = (w, h, r, n) => (d) => roundRect(-w / 2 - d, -h / 2 - d, w / 2 + d, h / 2 + d, Math.max(0.1, r + d), n);
const sheet = (m, outline, z, mat, up = 1) => m.poly(outline.map(([x, y]) => [x, y, z]), [0, 0, up], mat);

export const C = {
    /**
     * Walls, floor and roof over the convex side view `outline` = [[x, z], ...] between y0 and y1, t thick, from near with an inside. `low` = another colour below the height
     * `split`. 2 per wall and level
     */
    room(m, outline, y0, y1, mat, { t = 0.4, split, low = mat, inside = S.inside } = {}) {
        const bands = split === undefined ? [[outline, mat]] : [[cutAt(outline, split, 1), low], [cutAt(outline, split, -1), mat]];
        const walls = (P, a, b, colour, way) => {
            for (const { p, q, n } of edgesOf(P)) if (split === undefined || way < 0 || Math.abs(p[1] - split) + Math.abs(q[1] - split) > 1e-6) m.poly([[p[0], a, p[1]], [q[0], a, q[1]], [q[0], b, q[1]], [p[0], b, p[1]]], [n[0] * way, 0, n[1] * way], colour);
            for (const [y, s] of [[a, -1], [b, 1]]) m.poly(P.map(([x, z]) => [x, y, z]), [0, s * way, 0], colour);
        };
        for (const [P, colour] of bands) walls(P, y0, y1, colour, 1);
        return m.fine(() => m.oneSided(() => walls(inset(outline, t), y0 + t, y1 - t, inside, -1)));
    },
    /**
     * Window w x h around a place in a wall that looks to `side` ('here' = in the present frame, for slanted walls): opening with rubber seal, painted pane from afar, clear one from near.
     * mirror = piece of the sky in it, 0-3; tint = ramp of coloured glass; broken = only shards are left. 2 / 50 / 110
     */
    pane(m, side, x, y, z, w, h, { r = 0.5, t = 0.4, mirror = 1, tint, broken = false, seal = S.hose } = {}) {
        const glass = tint ? tinted(tint) : { far: S.cabGlass, near: clear(mirror) };
        return onto(m, side, x, y, z, () => {
            const near = plan(w, h, r, 2), far = plan(w, h, r, 1);
            m.core(() => sheet(m, far(0), 0.04, glass.far));
            m.detail(() => bore(m, near(0), -t - 0.2, 0.2));
            small(m, () => {
                m.level(() => shell(m, far, [[0.26, 0], [0.2, 0.1], [0, 0.08]], seal), () => shell(m, near, [[0.3, -0.02], [0.26, 0.1], [0.06, 0.12], [0, 0.04], [0, -t]], seal, { mats: (row) => (row === 3 ? S.fitting : seal) }));
                m.level(() => sheet(m, far(0.02), broken ? -0.1 : 0.06, broken ? S.shards : glass.far), () => { if (!broken) sheet(m, near(0.02), -0.16, glass.near); });
            });
        });
    },
    /**
     * Door x0..x1, z0..z1 in the wall at y that looks to `side` ('+y', '-y'): its opening, and the leaf as the part `name`, hinged in front, with handle, hinges, seam and a window from the
     * height window[0] to window[1]. ajar = angle at which it stands open already. 12 / 110 / 260
     */
    door(m, side, x0, x1, z0, z1, y, { name = 'doorL', t = 0.36, mat = S.armour, low = mat, split, window, angle = 1.3, ajar = 0, mirror = 2, broken = false } = {}) {
        const s = side === '+y' ? 1 : -1, w = x1 - x0, h = z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2, home = m.now, own = m.parts[home].name;
        onto(m, side, x, y, z, () => {
            const rim = plan(w, h, 0.4, 1);
            m.detail(() => bore(m, rim(0), -0.7, 0.2));
            m.fine(() => m.oneSided(() => shell(m, rim, [[0.02, 0.02], [0, 0], [0, -0.4]], S.fitting)));
        });
        m.part(name, { parent: own, pivot: [x1, y, z], open: { axis: [0, 0, 1], angle: -Math.max(0.05, angle - ajar) * s } });
        m.push();
        if (ajar) m.move(x1, y, 0).rotZ(-ajar * s).move(-x1, -y, 0);
        onto(m, side, x, y, z, () => {
            // The front lies on the left for who looks at the left side of a vehicle
            const leaf = plan(w - 0.16, h - 0.16, 0.36, 1), front = s, belt = split === undefined ? -h / 2 : split - z;
            const skin = (from, to, colour) => m.box(-w / 2 + 0.08, from, -t, w / 2 - 0.08, to, 0.06, colour);
            m.core(() => skin(-h / 2 + 0.08, h / 2 - 0.08, mat));
            m.detail(() => { if (split !== undefined) skin(-h / 2 + 0.08, belt, low); skin(split === undefined ? -h / 2 + 0.08 : belt, h / 2 - 0.08, mat); });
            small(m, () => {
                m.fine(() => shell(m, leaf, [[-0.02, 0.05], [-0.14, 0.13], [-0.34, 0.13], [-0.42, 0.05]], S.fitting));
                m.box(-front * (w / 2 - 0.5), belt + 0.55, 0.04, -front * (w / 2 - 1.8), belt + 1.05, 0.12, S.gloom);
                G.handle(m, [-front * (w / 2 - 0.6), belt + 0.8, 0.08], [-front * (w / 2 - 1.7), belt + 0.8, 0.08], [0, 0, 0.22], S.bright, 0.08);
                m.fine(() => { for (const q of [0.16, 0.84]) m.rod([front * (w / 2), -h / 2 + h * q - 0.42, 0.1], [front * (w / 2), -h / 2 + h * q + 0.42, 0.1], 0.16, S.fitting, { n: 6 }); });
            });
        });
        if (window) C.pane(m, side, x, y + 0.06 * s, (window[0] + window[1]) / 2, w - 1.7, window[1] - window[0], { t: t + 0.1, mirror, broken });
        m.pop();
        m.now = home;
        return m;
    },
};
