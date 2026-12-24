// People from close by: head, body, arms and hands for a `Sculpt`.
// +x front, +y left hand side, z up; origin = base of the neck, the head is 10 units high, shoulders at z = -3.4.
import { hex } from './colors.mjs';
import { clamp, noise3 } from './Model.mjs';

const TAU = Math.PI * 2;
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const length = (a) => Math.hypot(...a);
const unit = (a) => {
    const l = length(a) || 1;
    return a.map((v) => v / l);
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const paint = (o, c, k = 1) => {
    o.r = c[0] * k;
    o.g = c[1] * k;
    o.b = c[2] * k;
};
const tint = (o, c, a) => {
    o.r += (c[0] - o.r) * a;
    o.g += (c[1] - o.g) * a;
    o.b += (c[2] - o.b) * a;
};

/** Woven cloth with worn folds. `house` = colour of the player. */
export const cloth = (color, { gloss = 0.04, house = false, depth = 0.16, camo } = {}) => {
    const c = house ? [205, 205, 205] : hex(color), spots = camo?.map(hex);
    return { shade(o, s, t, w, h, x, y, z) {
        const f = noise3(x * 0.5, y * 0.5, z * 0.5), weave = noise3(x * 3.2, y * 3.2, z * 3.2) - 0.5;
        const spot = spots?.[Math.floor(noise3(x * 0.42 + 9, y * 0.42, z * 0.42) * (spots.length + 1.99)) - 1];
        paint(o, spot ?? c, 1 + (f - 0.5) * depth + weave * 0.07);
        o.house = house;
        o.gloss = gloss;
    } };
};
/** Hard and shiny: helmets, plates, visors. */
export const shell = (color, { gloss = 0.35, house = false, mirror = 0, emit = 0 } = {}) => {
    const c = house ? [205, 205, 205] : hex(color);
    return { shade(o, s, t, w, h, x, y, z) {
        paint(o, c, 0.97 + (noise3(x * 0.7, y * 0.7, z * 0.7) - 0.5) * 0.1);
        o.house = house;
        o.gloss = gloss;
        o.mirror = mirror;
        o.emit = emit;
    } };
};
const SKINS = { light: ['#dca27c', '#bc6448'], tan: ['#c48c62', '#9c5438'], pale: ['#d6ae94', '#ac7464'], grey: ['#bcaca0', '#8c7068'] };
/** Skin in the frame of the head: warm cheeks and nose, stubble, painted lips. */
const skin = ({ tone = 'light', stubble = 0, lips = '#b45a4c', beard = '#5a4030', laughing = false } = {}) => {
    const [base, warm] = SKINS[tone].map(hex), lip = hex(lips), hair = hex(beard);
    return { shade(o, s, t, w, h, x, y, z) {
        paint(o, base, 0.98 + (noise3(x * 1.3, y * 1.3, z * 1.3) - 0.5) * 0.06);
        const cheek = Math.exp(-((Math.abs(y) - 2.3) ** 2) * 0.9 - (z + 0.9) ** 2 * 0.7) * clamp(x - 1), tip = Math.exp(-(y * y) * 2 - (z + 1) ** 2 * 1.4) * clamp(x - 3.4);
        tint(o, warm, 0.34 * cheek + 0.4 * tip);
        if (stubble && x > -0.6) {
            const lower = clamp((-1.35 - z + Math.abs(y) * 0.12) * 1.4) * (Math.hypot(y * 0.55, (z + 2.55) * 1.4) < 0.62 && x > 3 ? 0 : 1);
            tint(o, hair, stubble * lower * (0.75 + noise3(x * 5, y * 5, z * 5) * 0.4));
        }
        if (x > 3 && Math.abs(y) < 1.25 && z < -2 && z > -3.2 && Math.hypot(y / 1.25, (z + 2.6) / 0.56) < 1) {
            tint(o, lip, 0.75);
            if (laughing) {
                paint(o, x < 4 ? [70, 16, 18] : lip);
            }
            else if (Math.abs(z + 2.58 - Math.abs(y) * 0.06) < 0.1) {
                paint(o, lip, 0.35);
            }
        }
        o.gloss = 0.16;
    } };
};
/** Eye in the frame of the head: `y` = middle of this eye, `look` = turn of the gaze. */
const eye = (side, { iris = '#3a6a8c', look = [0, 0], glow } = {}) => {
    const color = hex(iris), shine = glow && hex(glow);
    return { shade(o, s, t, w, h, x, y, z) {
        const u = y - side * 1.5 - look[0], v = z - 0.5 - look[1], d = Math.hypot(u, v);
        if (shine) {
            paint(o, d < 0.3 ? [255, 255, 255] : shine);
            o.emit = 0.9;
            return;
        }
        paint(o, d < 0.26 ? [18, 14, 18] : d < 0.64 ? color : [236, 230, 222], d >= 0.64 ? 0.94 : 1);
        if (Math.hypot(u + 0.2, v - 0.22) < 0.15) {
            paint(o, [255, 255, 255]);
        }
        o.gloss = 0.6;
    } };
};

/** Face and skull. The frame is that of the head: chin at z = -4.6, eyes at 0.5, crown at 5.7. */
export function face(s, { tone, stubble, lips, beard, laughing, iris, look, glow, brows = '#4a3020', brow = 0, female = false, wide = 1, open = 0.52, ears = true } = {}) {
    const flesh = skin({ tone, stubble, lips, beard, laughing }), hair = cloth(brows, { depth: 0.3 }), soft = { k: 1.3 };
    const w = wide * (female ? 0.92 : 1);
    s.ball([-0.7, 0, 1.6], [4.6, 3.75 * w, 4.1], flesh);
    s.ball([0.7, 0, -0.8], [3.3, (female ? 2.9 : 3.1) * w, female ? 3.35 : 3.5], flesh, soft);
    for (const q of [1, -1]) {
        s.limb([-0.4, q * (female ? 2.35 : 2.55) * w, female ? -1.4 : -2], [2.7, q * (female ? 0.45 : 0.95) * w, female ? -3.45 : -4], female ? 0.9 : 1.15, female ? 0.75 : 0.9, flesh, soft);
        s.ball([2.25, q * 2.05 * w, female ? -0.75 : -0.45], female ? 1.35 : 1.2, flesh, soft);
    }
    s.ball([female ? 3.15 : 3.05, 0, female ? -3.4 : -3.75], female ? 0.75 : 1.12, flesh, soft);
    s.ball([3.05, 0, -2.4], 1.25, flesh, soft);
    if (!female) {
        s.limb([3.15, -1.9, 1.62], [3.15, 1.9, 1.62], 0.78, 0.78, flesh, { k: 0.9 });
    }
    for (const q of [1, -1]) {
        s.ball([4.45, q * 1.55, 0.5], [0.8, 1.05, 0.66], flesh, { cut: true, k: 0.5 });
    }
    // nose and lips
    s.limb([female ? 3.55 : 3.75, 0, 1], [female ? 4.55 : 4.9, 0, female ? -0.95 : -1.05], female ? 0.36 : 0.42, female ? 0.4 : 0.6, flesh, { k: 0.8 });
    for (const q of [1, -1]) {
        s.ball([female ? 4.2 : 4.3, q * (female ? 0.4 : 0.52), female ? -1.1 : -1.22], female ? 0.32 : 0.42, flesh, { k: 0.35 });
        s.limb([4.22, 0, -2.36], [3.9, q * 0.92, -2.48], 0.33, 0.2, flesh, { k: 0.3 });
        s.limb([4.18, 0, -2.86], [3.85, q * 0.8, -2.72], 0.38, 0.24, flesh, { k: 0.3 });
        // eyes under their lids
        s.ball([2.95, q * 1.5, 0.45], 1.02, eye(q, { iris, look, glow }), { k: 0 });
        const cut = 0.45 + open;
        s.add((x, y, z) => Math.max(Math.hypot(x - 2.95, y - q * 1.5, z - 0.45) - 1.13, -(z - cut + (x - 3.9) * 0.1 - (y - q * 1.5) * q * 0.1)), [2.95, q * 1.5, 0.45], 1.2, female ? cloth('#5a3a38') : flesh, { k: 0.06 });
        s.add((x, y, z) => Math.max(Math.hypot(x - 2.95, y - q * 1.5, z - 0.45) - 1.11, z - 0.45 + 0.42), [2.95, q * 1.5, 0.45], 1.2, flesh, { k: 0.06 });
        s.limb([3.98, q * 0.62, 1.52 - brow * 0.35], [3.3, q * 2.45, 1.75 + brow * 0.2], female ? 0.15 : 0.36, female ? 0.09 : 0.24, hair, { k: 0.05 });
        if (ears) {
            s.push().move(-0.6, q * 3.6 * w, 0).rotZ(q * 0.35);
            s.ball([0, 0, 0], [0.95, 0.42, 1.5], flesh, { k: 0.4 });
            s.ball([0.15, q * 0.45, 0.1], [0.5, 0.36, 0.9], flesh, { cut: true, k: 0.2 });
            s.pop();
        }
    }
    return flesh;
}

/** Half an egg over the head: helmets, caps and hair. `rim` = height of its lower edge, falling by `drop` per unit to the front. */
export const bowl = (s, center, radius, rim, material, { drop = 0, back = 0, thick = 0, k = 0, wrinkle } = {}) => {
    const [cx, cy, cz] = center, [a, b, c] = radius;
    const egg = (x, y, z, d) => {
        const X = x - cx, Y = y - cy, Z = z - cz, q = Math.hypot(X / (a - d), Y / (b - d), Z / (c - d)), g = Math.hypot(X / (a - d) ** 2, Y / (b - d) ** 2, Z / (c - d) ** 2);
        return g < 1e-6 ? -1 : (q * (q - 1)) / g;
    };
    return s.add((x, y, z) => {
        const edge = rim - z + (x > 0 ? x * drop : x * back);
        const d = Math.max(egg(x, y, z, 0), edge);
        return thick ? Math.max(d, -egg(x, y, z, thick)) : d;
    }, center, Math.max(a, b, c), material, { k, wrinkle });
};

/** Chest, belly and shoulders in a shirt. */
export function trunk(s, shirt, { bulk = 1, female = false, belly = 0, neck, wrinkle = [0.55, 0.36], collar } = {}) {
    const b = bulk, soft = { k: 2.2, wrinkle };
    s.limb([-0.9, 0, -1.6], [-0.2, 0, 3.4], 2.25 * (female ? 0.76 : 1) * Math.sqrt(b), 1.95 * (female ? 0.8 : 1) * Math.sqrt(b), neck, { k: 0.8 });
    s.ball([-0.6, 0, -8], [4.3 * b, (female ? 5.4 : 6.8) * b, 7.2], shirt, soft);
    s.ball([-0.4, 0, -15], [(3.7 + belly) * b, (female ? 4.4 : 5.5 + belly * 0.5) * b, 6.4], shirt, soft);
    for (const q of [1, -1]) {
        s.limb([-1.2, q * 1.6, -0.2], [-1, q * 6.2 * b * (female ? 0.86 : 1), -2.7], 1.5 * b, 1.8 * b, shirt, soft);
        s.ball(female ? [2.9, q * 2.7, -7.6] : [1.9, q * 3.1 * b, -6.4], female ? 2.6 : 3 * b, shirt, soft);
    }
    if (collar) {
        s.push().move(-0.4, 0, -0.6).rotY(0.22);
        s.ring([0, 0, 0.6], 2.5 * Math.sqrt(b), 0.75, collar, { k: 0.2, squash: 1.08 });
        s.pop();
    }
}
export const shoulder = (side, bulk = 1) => [-0.9, side * 7.5 * bulk, -3.5];

/** Arm from the shoulder to `hand`; the elbow points along `pole`. Returns the elbow. */
export function arm(s, side, hand, pole, sleeve, { bulk = 1, upper = 8.8, lower = 8.4, fore = sleeve, wrinkle = [0.5, 0.5], from = shoulder(side, bulk) } = {}) {
    const d = sub(hand, from), far = Math.min(length(d), upper + lower - 0.1), u = unit(d);
    const along = (upper * upper - lower * lower + far * far) / (2 * far), high = Math.sqrt(Math.max(0, upper * upper - along * along));
    const out = unit(add(pole, u, -dot(pole, u)));
    const elbow = add(add(from, u, along), out, high), end = add(from, u, far);
    s.limb(from, elbow, 2.55 * bulk, 1.95 * bulk, sleeve, { k: 1.6, wrinkle });
    s.limb(elbow, end, 1.95 * bulk, 1.4 * bulk, fore, { k: fore === sleeve ? 1 : 0.3, wrinkle });
    return elbow;
}

/** Fist round a bar: `along` = direction of the bar, `back` = where the back of the hand points. */
export function fist(s, at, along, back, glove, { side = 1, k = 1, wrist, radius = 0.95 } = {}) {
    s.push().aim(at, along, back);
    const o = { k: 0.25 }, r = radius + 0.42;
    s.box([0, side * -0.2, r + 0.3], [1.75 * k, 1.35 * k, 0.72 * k], 0.62, glove, { k: 0.5 });
    for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.86 * k, turn = (a) => [x, side * Math.cos(a) * r, Math.sin(a) * r];
        const angles = [1.25, 0.35, -0.65, -1.7];
        for (let j = 1; j < angles.length; j++) {
            s.limb(turn(angles[j - 1]), turn(angles[j]), 0.52 * k, 0.48 * k, glove, o);
        }
    }
    // thumb on the other side
    s.limb([-1.1 * k, -side * r * 0.75, r * 0.7], [0.3 * k, -side * r * 1.02, -0.1], 0.56 * k, 0.5 * k, glove, o);
    s.limb([0.3 * k, -side * r * 1.02, -0.1], [0.9 * k, -side * r * 0.5, -r * 0.72], 0.5 * k, 0.42 * k, glove, o);
    if (wrist) {
        s.pop();
        s.limb(add(at, unit(back), r + 0.2), wrist, 1.2 * k, 1.35 * k, glove, { k: 0.8 });
        return;
    }
    s.pop();
}
/** Open hand with spread fingers, `palm` = direction the palm faces, `up` = direction of the fingers. */
export function openHand(s, at, up, palm, glove, { side = 1, k = 1, spread = 0.2, bend = 0.25 } = {}) {
    s.push().aim(at, up, palm);
    s.box([0.6, 0, 0], [1.6 * k, 1.5 * k, 0.6 * k], 0.55, glove, { k: 0.6 });
    for (let i = 0; i < 4; i++) {
        const a = (i - 1.5) * spread, y = (i - 1.5) * 0.76 * k, l = [2.2, 2.7, 2.5, 1.9][side > 0 ? i : 3 - i] * k;
        const p = [1.9 * k, y, 0], q = [p[0] + Math.cos(a) * l * 0.55, y + Math.sin(a) * l * 0.55, bend * 0.6], e = [q[0] + Math.cos(a) * l * 0.5, q[1] + Math.sin(a) * l * 0.5, bend * 2.4];
        s.limb(p, q, 0.48 * k, 0.44 * k, glove, { k: 0.3 });
        s.limb(q, e, 0.44 * k, 0.36 * k, glove, { k: 0.2 });
    }
    s.limb([-0.4 * k, -side * 1.3 * k, 0.1], [1 * k, -side * 2.5 * k, 0.5], 0.6 * k, 0.5 * k, glove, { k: 0.4 });
    s.limb([1 * k, -side * 2.5 * k, 0.5], [2 * k, -side * 2.8 * k, 0.9], 0.5 * k, 0.42 * k, glove, { k: 0.2 });
    s.pop();
}
export { TAU, cross };
