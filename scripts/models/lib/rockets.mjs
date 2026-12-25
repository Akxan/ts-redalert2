// Rockets, bombs and torpedoes, drawn along x around the origin with the nose at +X: as shots and in the launchers of those
// who fire them. rocket() puts them together from a profile, bands and rings of fins.
import { A, H, M, RING, S, TAU, circle, small } from './plane.mjs';

const RIGHT = Math.PI / 2, WHITE = M.steel('white:5', { px: 6, py: 6, seam: 0.78, rivets: false }), OLIVE = M.steel('olive:4', { px: 5, py: 5, seam: 0.76, rivets: false }), GREY = M.steel('steel:4.4', { px: 6, py: 5, seam: 0.74, rivets: false });
export const NOSE = S.tubeRed, BODY = { white: WHITE, olive: OLIVE, grey: GREY };

// Ring of fins: each is a plate with a sharp front and rear edge between the body (r) and its tip.
//   [x behind, x in front, r, x behind at the tip, x in front at the tip, r of the tip, paint, { n, turn, t }]
function fins(m, [a, b, r, ta, tb, tr, mat = S.steelDark, { n = 4, turn = TAU / 8, t = 0.22 } = {}]) {
    for (let i = 0; i < n; i++) {
        m.push().rotX(turn + (i * TAU) / n);
        const ring = (x0, x1, z, k) => [[x0, 0, z], [x0 + (x1 - x0) * 0.25, k, z], [x0 + (x1 - x0) * 0.7, k, z], [x1, 0, z], [x0 + (x1 - x0) * 0.7, -k, z], [x0 + (x1 - x0) * 0.25, -k, z]];
        m.loft([ring(a, b, r, t), ring(ta, tb, tr, t * 0.6)], mat, { crease: 40 });
        m.pop();
    }
}
//   profile [[x, r], …] from the tail to the nose, bands = paint of every piece, fins = rings of fins (above)
//   straps [[x, r, paint], …] rings around the body, duct = [x0, x1, r] cable channel, jet = radius of the nozzle
export function rocket(m, profile, bands, { n = 10, rings = [], straps = [], duct, jet, hatch, glow = 'fire' } = {}) {
    A.turned(m, profile, bands[1] ?? bands[0], { n, open: true, bottom: S.dark, bands, smooth: false });
    rings.forEach((f) => fins(m, f));
    const tail = profile[0][0];
    small(m, () => {
        for (const [x, r, mat = S.steelDark, w = 0.7] of straps) A.turned(m, [[x - w / 2, r - 0.05], [x - w / 2, r + 0.16], [x + w / 2, r + 0.16], [x + w / 2, r - 0.05]], mat, { n, ...RING });
        if (duct) for (const s of [1, -1]) m.push().rotX(s * RIGHT * 0.5).box(duct[0], -0.35, duct[2] - 0.15, duct[1], 0.35, duct[2] + 0.35, S.steelDark, { bevel: 0.15 }).pop();
        if (hatch) for (const [x, r, a] of hatch) m.push().rotX(a).box(x - 1, -0.7, r - 0.2, x + 1, 0.7, r + 0.14, S.steelLight, { bevel: 0.1 }).box(x + 0.4, -0.12, r + 0.1, x + 0.7, 0.12, r + 0.26, S.black).pop();
        if (jet) {
            A.turned(m, [[tail - jet * 0.2, jet * 0.58], [tail - jet * 0.9, jet * 0.9], [tail - jet * 0.9, jet], [tail - jet * 0.3, jet * 0.66], [tail + 0.1, jet * 0.6]], S.burnt, { n: 8, ...RING });
            m.push().move(tail - jet * 0.2, 0, 0).rotY(-RIGHT).poly(circle(0, 0, jet * 0.62, 8).map(([a, b]) => [a, b, 0]), [0, 0, 1], M.light(glow)).pop();
        }
    });
    return m;
}

export const R = {
    // Rocket of the dreadnought: thick, red nose, band of the player, two rings of fins
    dread: (m) => rocket(m, [[-15.6, 2], [-14.4, 2.75], [-5, 2.75], [-1.4, 2.75], [6, 2.75], [10.6, 2.35], [14.4, 1.2], [17, 0]], [S.gun, WHITE, H, WHITE, WHITE, NOSE, NOSE], {
        n: 12, jet: 1.9, duct: [-12, 5, 2.75], hatch: [[3.4, 2.75, 0.2], [3.4, 2.75, Math.PI]], straps: [[-13.6, 2.75, S.gun, 1], [6.2, 2.75, S.gun], [10.4, 2.4, S.yellow, 0.5]],
        rings: [[-15.4, -8.6, 2.4, -16.4, -12, 6.6, H], [1.4, 5, 2.5, 0.6, 2.4, 4.8, S.steelDark]],
    }),
};
export { A, H, M, RING, S, TAU, circle, small };
