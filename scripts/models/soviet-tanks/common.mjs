// What the vehicles of this pack share: two families of surfaces and a few shapes that lib/gear.mjs does not have.
// Red side: warm plates, castings, rivets, drums, canvas. Violet side: cold smooth shells, dark machinery, violet light.
import { K } from '../lib/kit.mjs';
import { G, M, S, slope } from '../lib/gear.mjs';
import { circle, cutRect } from '../lib/Model.mjs';
import { TAU, add, lerp, norm, scale, sub } from '../lib/math.mjs';
import { hash } from '../lib/noise.mjs';

export const RIGHT = Math.PI / 2;
export const RING = { open: true, bottom: null };
export const ARMOUR = M.steel('cream:4.6', { px: 13, py: 9, seam: 0.58 }), CAST = M.paint('cream:4.8', { grain: 0.16, spread: 1.6 }), LOWER = M.steel('steel:2.8', { px: 11, py: 9 }), DECK = M.steel('steel:3.8', { px: 10, py: 8 });
export const TEAM = M.house({ px: 99, py: 99 });
export const SHELL = M.steel('white:4.4', { px: 16, py: 99, rivets: false, seam: 0.7 }), NIGHT = M.steel('gun:3.4', { px: 12, py: 9 }), VIOLET = M.paint('violet:3.2', { kind: 'metal' }), PLASMA = M.light('plasma');
const LOG = M.make((o, s, t, w, h, X, Y, Z) => M.set(o, 'wood:4', 0.86 + (M.mod(s * 0.7 + Math.sin(t * 0.8), 1) < 0.3 ? 0 : 0.2)), { edge: 0.3 });
const LOG_END = M.make((o, s, t, w, h) => M.set(o, M.mod(Math.hypot(s - w / 2, t - h / 2), 0.8) < 0.35 ? 'timber:3' : 'timber:5'), { edge: 0.4 });
export const WINDING = M.make((o, s, t) => { const v = M.mod(t, 0.9); M.set(o, v < o.px ? 'copper:1.6' : v < o.px * 2 ? 'copper:5.6' : 'copper:4'); }, { edge: 0.2, kind: 'none', gloss: 1 });
export const WARHEAD = M.paint('orange:3.6', { kind: 'metal' });
// Cooling fins of radiators and transformers
export const FINS = M.make((o, s) => { const v = M.mod(s, 1.4); M.set(o, v < 0.45 ? 'gun:2' : v < 0.8 ? 'steel:5' : 'steel:3.6'); }, { edge: 0.4 });
export const GLAZE = M.paint('brick:2.6', { kind: 'none', gloss: 1, edge: 0.9 });

export const small = (m, fn) => m.detail(() => m.oneSided(fn));
// Effects start at these places: { smoke: [[x, y, z], ...], fire, tow }. The part `body` must be the current one.
export const places = (m, list) => { for (const [name, at] of Object.entries(list)) for (const p of at) m.point(name, ...p); };
// Hatch that stands open: rim, dark hole, lid upright on its hinge
export function gaping(m, x, y, z, r, rim = S.steelDark, lid = TEAM) {
    m.lathe(x, y, [[r, z - 0.2], [r + 0.4, z + 0.5], [r - 0.3, z + 0.5], [r - 0.4, z - 0.1]], rim, { n: 8, ...RING });
    m.oneSided(() => m.poly(circle(x, y, r - 0.3, 8).map(([a, b]) => [a, b, z + 0.12]), [0, 0, 1], S.dark));
    return m.push().move(x - r - 0.3, y, z + 0.5).rotY(-1.9).cyl(r, 0, 0, 0.6, r, r * 0.9, lid, { n: 8 }).pop();
}
// Hatch through which the crew gets out when the vehicle is hit. In a wreck it stands open.
export const crewHatch = (m, x, y, z, r, opt) => { if (m.state === 'wreck') gaping(m, x, y, z, r); else G.hatch(m, x, y, z, r, opt); m.point('hatch', x, y, z + 1.4); };
// Is the plate number i on the side s shot away? One in four of a damaged vehicle, every second one of a wreck.
export const lost = (m, s, i) => m.damaged && hash(i, s, m.seed) < (m.state === 'wreck' ? 0.5 : 0.25);
// What lies loose on the decks is gone as soon as a vehicle is badly hit, its aerial when it has burnt out.
export const loose = (m, fn) => { if (!m.damaged) fn(); return m; };
export const tools = (m, ...at) => loose(m, () => G.tools(m, ...at)), towCable = (m, ...at) => loose(m, () => G.towCable(m, ...at)), aerial = (m, ...at) => (m.state === 'wreck' ? m : G.aerial(m, ...at));
// Round body along +X from its profile [[x, r], ...].
export const barrelled = (m, x, y, z, profile, mat, opt = {}) => m.push().move(x, y, z).rotY(RIGHT).lathe(0, 0, profile.map(([u, r]) => [r, u]), mat, { n: 10, ...opt }).pop();
// Box that lies against a plate leaning or turned away: hinge = its lower inner corner, turn around Z, lean around X.
export const leaning = (m, x, y, z, turn, lean, fn) => { m.push().move(x, y, z).rotZ(turn).rotX(lean); fn(); return m.pop(); };
// Search light with a drum, a yoke and shutters, without the point `lamp` (that one belongs to the hull).
export function searchlight(m, x, y, z, r = 1.7, mat = S.steelDark) {
    barrelled(m, x, y, z, [[-r * 1.1, r * 0.55], [-r * 0.5, r], [r * 0.5, r * 1.06]], mat, { n: 10, top: S.head });
    return small(m, () => {
        barrelled(m, x, y, z, [[r * 0.3, r * 1.06], [r * 0.3, r * 1.24], [r * 0.72, r * 1.24], [r * 0.72, r * 0.9], [r * 0.5, r * 0.9]], S.steelLight, { n: 10, ...RING });
        for (const u of [-0.5, 0, 0.5]) m.box(x + r * 0.52, y + r * u - 0.12, z - r * 0.85, x + r * 0.62, y + r * u + 0.12, z + r * 0.85, mat);
        for (const s of [-1, 1]) m.box(x - 0.4, y + s * r * 1.15 - 0.2, z - r * 1.7, x + 0.4, y + s * r * 1.15 + 0.2, z + 0.4, mat);
    });
}
// Timber beam that helps out of the mud, from a to b, with straps and end grain.
export function log(m, a, b, r = 1.2) {
    m.rod(a, b, r, LOG, { n: 7, top: LOG_END, bottom: LOG_END });
    return small(m, () => { for (const t of [0.16, 0.5, 0.84]) { const p = lerp(a, b, t), d = scale(norm(sub(b, a)), 0.35); m.rod(sub(p, d), add(p, d), r + 0.16, S.strap, { n: 7, ...RING }); } });
}
// Insulator of glazed discs from a to b with a cap of metal. 70, 14 in the core
export function insulator(m, a, b, r = 1.2, discs = 4) {
    m.rod(a, b, r * 0.55, GLAZE, { n: 6 });
    return m.along(a, b, (l) => { small(m, () => { for (let i = 0; i < discs; i++) { const z = (l * (i + 0.5)) / (discs + 0.4); m.lathe(0, 0, [[r * 0.5, z - 0.3], [r, z - 0.05], [r * 0.5, z + 0.35]], GLAZE, { n: 7, ...RING }); } }); m.lathe(0, 0, [[r * 0.7, l - 0.5], [r * 0.7, l + 0.3], [0, l + 0.6]], S.brass, { n: 6, ...RING }); });
}
export { G, K, M, S, TAU, add, circle, cutRect, norm, scale, slope, sub };
