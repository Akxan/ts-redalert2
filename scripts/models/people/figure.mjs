// The body all people share and its clothes, drawn part by part in the frames of lib/human.mjs. person({ … }) returns the build function
// of a model. All lengths in centimetres.
import { dome, into, pick, plainer, sleeve, tiers, wrap } from '../lib/bodies.mjs';
import { HUMAN, LENGTHS } from '../lib/human.mjs';
import { TAU, norm } from '../lib/math.mjs';
import { black, brass, fitted, leather, trousers } from './fabric.mjs';
import { fist, open } from './hands.mjs';
import { face, head, skin } from './heads.mjs';

const { UPPER, FORE, THIGH, SHIN, WAIST, HIP } = LENGTHS;
/** Texels per unit: one is 1.5 cm wide. */
const TEXELS = 8;
/** Half depth and half width of the body at the belt; the hips end in half a ball around the joint of the spine, so that no pose opens them. */
const GIRTH = [11.2, 15.2];
// A person that carries nothing special. Stations are [z, half depth, half width, x, y, square, nearness], see lib/bodies.mjs.
const PELVIS = [[-13.4, 0, 0, -1], [-10.6, 8.6, 11.8, -0.8, 0, 1, 1], [-4, 11.8, 16.6, -0.9], [4, 12.2, 17, -0.7, 0, 0.95, 2]];
const BREAST = [
    [21, 12, 16.2, 0.4, 0, 0.94, 2], [30, 12.4, 17.2, 0.9, 0, 0.9], [39, 12.7, 17.8, 0.9, 0, 0.88, 2], [45, 11.9, 17.8, 0.1, 0, 0.88],
    [49.6, 10.2, 17.4, -0.7, 0, 0.92, 1], [52.6, 8.8, 15.4, -1.2, 0, 0.97, 2], [55.4, 7.6, 10.4, -1.7],
];
const COLLAR = [[56, 7.9, 8.6, -1.8], [60.4, 6.7, 6.9, -2.2], [58.4, 4.8, 4.6, -1.9]];

// Broader, deeper, with a belly, a waist or a bust: a station of the trunk of this person.
const built = ({ wide = 1, deep = 1, belly = 0, slim = 0, bust = 0 }) => ([z, d, w, x = 0, y = 0, square = 1, near = 0]) => {
    const at = (middle, reach) => Math.exp(-(((z - middle) / reach) ** 2)), round = belly * at(17, 13), chest = z > 54 ? 0.3 : 1, in_ = slim * at(17, 11), out = bust * at(38, 6);
    return [z, d * (1 + (deep - 1) * chest) + round * 0.7 - in_ * 0.6 + out * 0.5, w * (1 + (wide - 1) * chest) + round * 0.45 - in_, x + round * 0.55 + out * 0.5, y, square, near];
};
// The surface of the trunk at a height and as far to the side as y, in front (way 1) or at the back (-1), and which way it looks.
export function onTrunk(L, z, y, way = 1, grow = 0) {
    const list = [[WAIST, ...GIRTH, 0, 0, 1], ...BREAST].map(L.built), i = Math.min(list.length - 2, Math.max(0, list.findIndex((s) => s[0] > z) - 1)), [a, b] = [list[i], list[i + 1]], t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0]))), [d, w, x, , square] = a.slice(1, 6).map((v, k) => v + (b[k + 1] - v) * t);
    const share = Math.min(0.96, Math.abs(y) / w), deep = Math.cos(Math.asin(share ** (1 / square))) ** square, out = norm([(way * deep) / d, (Math.sign(y) * share) / w, 0]);
    return [[x + way * deep * d + out[0] * grow, y + out[1] * grow, z], out];
}
/** Half depth, half width and middle of the trunk of this person at a height. */
export const girth = (L, z = WAIST, grow = 0) => { const [, d, w, x] = L.built([z, ...GIRTH, 0]); return [d + grow, w + grow, x]; };
const trunk = (q, near, stations, mat, opt) => sleeve(q, pick(near, 7, 9, 13), near, stations, mat, opt);

const chest = (q, L) => {
    const [d, w, x] = girth(L);
    tiers(q, (near) => trunk(q, near, [[WAIST - 2, d * 0.9, w * 0.9, x, 0, 1, 2], [WAIST, d, w, x], ...BREAST.map(L.built), L.collar && near ? [56.8, 7, 7.2, -1.9] : [57, 4.8, 4.6, -1.9]], L.shirt));
    if (L.collar) q.detail(() => tiers(q, (near) => trunk(q, near, COLLAR, L.collar)));
};
const pelvis = (q, L) => {
    const [d, w, x] = girth(L);
    tiers(q, (near) => {
        trunk(q, near, [...PELVIS.map(L.built), [WAIST, d, w, x]], L.pants);
        // What shows between belt and chest when somebody bends belongs to the shirt.
        trunk(q, near, [[WAIST, d, w, x], ...dome(WAIST, d, 1, { w, high: 8, x })], L.shirt);
        girdle(q, L, near);
    });
    if (L.buckle && L.belt) q.fine(() => q.box(x + d - 0.4, -3.2, WAIST - 2.3, x + d + 2.1, 3.2, WAIST + 2.3, L.buckle));
};
// Belt and lower part of the jacket, which hangs over the hips.
const girdle = (q, L, near) => {
    const [d, w, x] = girth(L), { high = 5, grow = 1.6 } = L.belted ?? {}, hi = WAIST + high / 2, lo = WAIST - high / 2, belly = L.belly * 0.4, rows = [];
    if (L.belt) rows.push([hi - 0.3, d - 1.5, w - 1.5, x, 0, 1, 2, L.belt], [hi, d + grow, w + grow, x, 0, 1, 0, L.belt], [lo, d + grow, w + grow, x, 0, 1, L.tails ? 1 : 0, L.belt]);
    if (L.tails) {
        const { long = 9, flare = 1, mat = L.shirt } = L.tails;
        rows.push([lo - 0.4, d + 1.2, w + 1.3, x, 0, 1, 2, mat], [3, d + 1.7 * flare, w + 2.4 * flare, x + belly * 0.4 - 0.3, 0, 0.95, 2, mat], [-long, d + 2.2 * flare, w + 3.4 * flare, x - 0.5, 0, 0.95, 0, mat], [0.6 - long, d - 2.5, w - 1.5, x - 0.5, 0, 0.95, 2, mat]);
    } else if (L.belt) rows.push([lo - 0.2, d - 1.5, w - 1.5, x, 0, 1, 2, L.belt]);
    if (rows.length) trunk(q, near, rows, L.shirt);
};
// A long coat or a skirt: every leg carries its half, open towards the other one. The halves lap over each other in front and behind and
// slide past each other on the way, like the tails of a coat. Frame of a leg, but x = towards the other leg.
const HALF = [[4, 17.4, 12.2, 2], [-13, 20.4, 14, 0], [-THIGH, 23.6, 17, 0], [-THIGH - SHIN, 26, 19.4, 0]];
const halfCoat = (q, L, s, on) => tiers(q, (near) => {
    const { long, wide = 1, lap = 0.24, mat } = L.coat, k = s > 0 ? wide : wide * 0.96, thigh = on === 'thigh', drop = thigh ? 0 : THIGH;
    const at = (z, from = 0, more = 0) => { const i = Math.max(1, HALF.findIndex((r) => r[0] <= z)), [a, b] = [HALF[i - 1], HALF[i]], t = (a[0] - z) / (a[0] - b[0]), [w, d] = [1, 2].map((c) => (a[c] + (b[c] - a[c]) * t) * k + more); return [z + drop, w, d, HIP, 0, 1, from, TAU / 4 - lap]; };
    // Below the knee the upper edge reaches up behind the upper half, higher in front, so that a bent knee stays covered.
    const low = Math.max(-long, thigh ? -THIGH : -THIGH - SHIN), rows = thigh ? [at(low), at((low - 13) / 2, 2), at(-13), at(4, 2)] : [at(low), at(-THIGH + 4, 0, -1)];
    q.push().rotZ((-s * TAU) / 4);
    wrap(q, pick(near, 4, 6, 9), near, rows, mat, { lined: true, bend: ([x, y, z]) => [x, y, !thigh && z > 0 ? z + Math.max(0, y * s) * 0.9 : z] });
    q.pop();
});

// ---- arms
const mirrored = (list, s) => list.map(([z, d, w, x = 0, y = 0, square = 1, near = 0]) => [z, d, w, x, y * s, square, near]);
const ARM_FACETS = [5, 6, 8];
const upperArm = (q, L, s) => {
    const k = L.thick * (s > 0 ? L.huge : 1), top = [[3.6, 0, 0, -0.4, -1], [2.4, 4.7 * k, 4.5 * k, -0.4, -0.7, 1, 1], [-1, 6.7 * k, 6.3 * k, -0.2, 0.1], [-7, 6.6 * k, 6.2 * k, 0, 0.4, 1, 2]], arm = (stations, mat) => tiers(q, (near) => sleeve(q, pick(near, ...ARM_FACETS), near, mirrored(stations, s), mat));
    if (!L.short) { arm([...top, [-16, 5.9 * k, 5.6 * k, 0.2, 0.1, 1, 1], [-UPPER, 5.6 * k, 5.3 * k], ...dome(-UPPER, 5.6 * k, -1, { w: 5.3 * k, high: 5.4, near: 2 })], L.sleeve); return; }
    const hem = -L.short;
    arm([...top, [hem, 6.6 * k, 6.3 * k], [hem + 1, 4.4 * k, 4.2 * k]], L.sleeve);
    arm([[hem + 3, 5 * k, 4.8 * k], [-UPPER, 4.5 * k, 4.3 * k], ...dome(-UPPER, 4.5 * k, -1, { w: 4.3 * k, high: 4.5, near: 2 })], L.skin);
};
const foreArm = (q, L, s) => {
    const k = L.thick * (s > 0 ? L.huge : 1), arm = (stations, mat) => tiers(q, (near) => sleeve(q, pick(near, ...ARM_FACETS), near, stations, mat));
    if (L.short) arm([into(0, 4.5 * k, 1), [0, 4.5 * k, 4.3 * k], [-6, 4.9 * k, 4.6 * k, 0.3, 0, 1, 1], [-14, 4 * k, 3.7 * k, 0.3, 0, 1, 2], [-22, 2.9 * k, 2.5 * k, 0.3], [-27, 2.8 * k, 2.2 * k, 0.4, 0, 1, 1]], L.skin);
    else arm([into(0, 5.6 * k, 1), [0, 5.6 * k, 5.3 * k], [-7, 5.8 * k, 5.4 * k, 0.3, 0, 1, 2], [-20, 4.7 * k, 4.4 * k, 0.3, 0, 1, 1], [-25.4, 4.8 * k, 4.4 * k, 0.3], [-24.6, 3.2, 2.8, 0.3]], L.sleeve);
    if (s < 0 || L.huge === 1) { (s > 0 ? L.rightHand : L.leftHand)(q, s, L.glove ?? L.skin); return; }
    q.push().move(0, 0, 9 - FORE).scale(L.huge * 1.2).move(0, 0, FORE - 9);
    L.rightHand(q, s, L.glove ?? L.skin);
    q.pop();
};

// ---- legs
const LEG_FACETS = [5, 6, 9];
const fuller = (k) => ([z, d, w, ...rest]) => [z, d * k, w * k, ...rest];
const leg = (q, near, stations, mat) => sleeve(q, pick(near, ...LEG_FACETS), near, stations, mat);
// The jacket lies on the thighs too and goes along with them.
const upperThigh = (L) => {
    if (!L.tails) return [[0, 9.6, 8.9, -0.4], [-10, 9.4, 8.9, 0.2, 0, 1, 2], [-22, 8.6, 8.2, 0.5]];
    const { long = 9, mat = L.shirt } = L.tails;
    return [[0, 10, 9.2, 0, 0, 1, 0, mat], [-long, 11, 10, 0.6, 0, 1, 0, mat], [0.4 - long, 9.2, 8.6, 0.3, 0, 1, 1, mat], [-24, 8.5, 8.1, 0.5, 0, 1, 1]];
};
const upperLeg = (q, L, s) => {
    const k = fuller(L.loose), bare = L.trunks !== undefined;
    tiers(q, (near) => {
        if (!bare) { leg(q, near, [...dome(0, 9.4, 1, { w: 8.8, high: 8, x: -0.4, near: 2 }).reverse(), ...upperThigh(L), [-34, 7.6, 7.3, 0.4, 0, 1, 2], [-THIGH, 7.2, 6.9, 0.4], ...dome(-THIGH, 7.2, -1, { w: 6.9, high: 7, x: 0.4, near: 2 })].map(k), L.pants); return; }
        const hem = -L.trunks;
        leg(q, near, [...dome(0, 9.4, 1, { w: 8.8, high: 8, x: -0.4, near: 2 }).reverse(), [0, 9.6, 8.9, -0.4], [hem, 9.8, 9.4, 0.2], [hem + 1, 7, 6.8, 0.2]].map(k), L.pants);
        leg(q, near, [[hem + 4, 8, 7.8, 0.3], [-22, 7.7, 7.4, 0.5, 0, 1, 2], [-34, 6.5, 6.3, 0.4, 0, 1, 1], [-THIGH, 6, 5.8, 0.4], ...dome(-THIGH, 6, -1, { w: 5.8, high: 6, x: 0.4, near: 2 })], L.skin);
    });
    if (L.coat) halfCoat(q, L, s, 'thigh');
};
const knee = (d, w) => [into(0, d, 1, { w, x: 0.4 }), [0, d, w, 0.4]];
const lowerLeg = (q, L, s) => {
    const top = L.shaft - SHIN, k = fuller(L.loose), end = dome(-SHIN, 5.4, -1, { w: 4.7, high: 5, x: 0.3, near: 2 });
    tiers(q, (near) => {
        if (L.trunks !== undefined) leg(q, near, [...knee(6, 5.8), [-6, 5.7, 5.5, 0.1, 0, 1, 2], [-14, 6.1, 5.9, -1.2, 0, 1, 1], [-24, 4.9, 4.7, -0.8, 0, 1, 1], [-36, 3.6, 3.3, 0, 0, 1, 0], [-SHIN, 3.9, 3.4, 0.2], ...dome(-SHIN, 3.9, -1, { w: 3.4, high: 4, near: 2 })], L.skin);
        else if (!L.shaft) leg(q, near, [...knee(7.2, 6.9), [-14, 7.3, 6.9, -0.7, 0, 1, 1], [-30, 6.7, 6.3, -0.2, 0, 1, 2], [0.8 - SHIN, 7.3, 6.5, 1.2], [2 - SHIN, 4.4, 4, 0.4]].map(k), L.pants);
        else leg(q, near, [...knee(7.2, 6.9), [(top - 7) / 2 - 1, 7.2, 6.8, -0.7, 0, 1, 2], [top + 4.5, 7.9, 7.4, -0.5, 0, 1, 1], [top + 0.6, 7.2, 6.8, -0.3], [top, 4.6, 4.4, -0.2, 0, 1, 1]].map(k), L.pants);
        if (L.shaft) leg(q, near, [[top + 1, 6, 5.6, -0.2], [5 - SHIN, 5.1, 4.6, 0.2, 0, 1, 2], [-SHIN, 5.4, 4.7, 0.3], ...end], L.boot);
    });
    if (L.coat?.long > THIGH) halfCoat(q, L, s, 'shin');
};
// Cross-sections of a boot from the heel to the tip: x, half width, lower and upper edge, nearness.
const SHOE = [[-8.6, 2.6, -9.2, -2, 0], [-6.9, 3.8, -10.1, 2, 2], [-1.2, 4.3, -10.1, 3.4, 1], [4.8, 4.6, -10.1, 1.2, 0], [10.5, 5.1, -10.1, -3.4, 2], [16.4, 4.6, -10, -5, 2], [20.4, 2.2, -8.6, -6.3, 0]];
const SECTIONS = [[[0.9, 0], [1, 0.4], [0, 1], [-1, 0.4], [-0.9, 0]], [[0.92, 0], [1, 0.36], [0.46, 1], [-0.46, 1], [-1, 0.36], [-0.92, 0]], [[0.88, 0], [1, 0.24], [0.84, 0.68], [0.34, 1], [-0.34, 1], [-0.84, 0.68], [-1, 0.24], [-0.88, 0]]];
const foot = (q, L) => tiers(q, (near) => q.oneSided(() => q.loft(SHOE.filter((r) => r[4] <= near).map(([x, w, lo, hi]) => SECTIONS[near].map(([y, z]) => [x, y * w, lo + (hi - lo) * z])), L.boot, { crease: 58, mats: near === 2 ? (r, c) => (c === 0 || c > 5 ? L.sole : null) : undefined })));

const plain = trousers('cloth:2.6');
// look: surfaces shirt sleeve pants boot sole glove (none = bare hands) collar belt buckle (null = none), from fabric.mjs
//   size, broad                    height, width of shoulders and hips        wide, deep, belly, slim, bust, thick, loose   shape of trunk, arms, trousers
//   tone, face                     colour of the skin, see face()             tails { long, flare, mat }        the jacket below the belt
//   coat { long, wide, lap, mat }  from the hips down the legs, long = centimetres below the hips, lap = how far its halves go over each other
//   short, trunks                  where short sleeves and short trousers end, below shoulder and hip           shaft   height of the boots, 0 = trousers over shoes
//   leftHand, rightHand            fist, open(curl)                     huge    how many times thicker the right arm is than the left one
//   states { name: look }          what he looks like in another state of the model
//   veiled = only the far side of the body is drawn, so that one sees what is in it
//   hat, hair (frame of the head), back, torso (frame of the body, origin in the hips), weapon; per part `add` = drawn on top, `only` = instead
export function person({ states = {}, ...look }) {
    const others = Object.fromEntries(Object.entries(states).map(([name, other]) => [name, person({ size: look.size, broad: look.broad, ...other })]));
    const L = { size: 1, broad: 1, belly: 0, thick: 1, huge: 1, loose: 1, short: 0, shaft: 23, tone: 5.4, pants: plain, boot: black, sole: leather('ink:2.6'), belt: leather('wood:2.2'), buckle: brass, rightHand: fist, leftHand: open(0.7), ...look };
    L.sleeve ??= L.shirt;
    if (L.collar === undefined) L.collar = L.shirt;
    L.skin ??= skin(L.tone);
    if (!L.face?.shade) L.face = face({ tone: L.tone + 0.3, ...L.face });
    L.built = built(L);
    const body = (fn) => fn && ((q) => { q.push().move(0, 0, -WAIST); fn(q, L); q.pop(); });
    const draw = {
        hips: (q) => pelvis(q, L), chest: body((q) => { chest(q, L); L.torso?.(q, L); }), head(q) { head(q, { ...L.head, skin: L.skin, face: L.face }); L.hair?.(q, L); L.hat?.(q, L); },
        gear: L.back && ((q) => { const [x, , z] = LENGTHS.GEAR; q.push().move(-x, 0, -z); L.back(q, L); q.pop(); }),
        armL: (q) => upperArm(q, L, -1), armR: (q) => upperArm(q, L, 1), foreL: (q) => foreArm(q, L, -1), foreR: (q) => foreArm(q, L, 1),
        thighL: (q) => upperLeg(q, L, -1), thighR: (q) => upperLeg(q, L, 1), shinL: (q) => lowerLeg(q, L, -1), shinR: (q) => lowerLeg(q, L, 1), footL: (q) => foot(q, L), footR: (q) => foot(q, L), weapon: L.weapon && ((q) => L.weapon(q, L)),
    };
    const place = { head: [0, 0, 30], chest: [10, 0, 26 - WAIST], foreR: [0, 0, -FORE] }, points = { head: 'head', chest: 'wound', foreR: 'hand' };
    const whole = Object.fromEntries(HUMAN.parts.map((name) => [name, (q) => {
        if (!L.only?.[name]) { if (L.veiled) q.hollow(() => plainer(q, () => draw[name]?.(q))); else draw[name]?.(q); }
        (L.only?.[name] ?? L.add?.[name])?.(q, L);
        if (points[name]) q.point(points[name], ...place[name]);
    }]));
    return (m) => { if (others[m.state]) { others[m.state](m); return; } m.texels(TEXELS, () => HUMAN.dress(m, whole, L)); fitted(m, L.size); };
}
