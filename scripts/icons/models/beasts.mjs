// Animals and the machine that looks like one. +x front, +y left, z up.
import { T, block, both, glow, metal, paint, slab, team } from './armor.mjs';
import { hex } from './colors.mjs';
import { clamp, noise3 } from './Model.mjs';
import { cloth, shell } from './person.mjs';
import { Sculpt } from './Sculpt.mjs';

const HALF = Math.PI / 2;
/** Short fur in the colour that `tone(x, y, z)` names. */
const fur = (tone, { gloss = 0.05 } = {}) => {
    const cache = new Map();
    const rgb = (c) => cache.get(c) ?? cache.set(c, hex(c)).get(c);
    return { shade(o, s, t, w, h, x, y, z) {
        const strand = noise3(x * 0.9 + z * 0.7, y * 4.4, z * 1.6 - x * 0.5), c = rgb(tone(x, y, z, noise3(x * 0.9, y * 0.9, z * 0.9) - 0.5));
        const k = 0.86 + strand * 0.3;
        o.r = c[0] * k;
        o.g = c[1] * k;
        o.b = c[2] * k;
        o.gloss = gloss;
    } };
};

/** Shepherd dog, barking. Origin at the shoulders, the head is 12 units long. */
export function dog(m, { tan = '#b98448', dark = '#4a3424', light = '#dcb47c', vest = true, spikes = false, nod = 0.1, turn = 0.1, eyes = '#d89030' } = {}) {
    const s = new Sculpt(), rough = { wrinkle: [0.5, 1.5] };
    const coat = fur((x, y, z, n) => (z > 1.6 + n * 5 ? dark : z < -5 + n * 3 ? light : tan));
    const legs = fur(() => light), face = fur((x, y, z, n) => {
        if (x > 3.4 + n * 1.6 - Math.abs(y) * 0.5 || (z > 1.7 + n && x < 2.6 && Math.abs(y) < 1.5) || Math.hypot(x - 2.2, (Math.abs(y) - 1.7) * 1.2, z - 1.1) < 1) {
            return dark;
        }
        return Math.abs(y) > 2 && z < 0.4 ? light : tan;
    }), black = shell('#26222a', { gloss: 0.55 });
    // body from the chest to the haunches
    s.ball([-4, 0, -1.6], [6.4, 4.9, 6], coat, { k: 2, ...rough });
    s.ball([-13, 0, -0.6], [8, 4.4, 5.2], coat, { k: 3, ...rough });
    s.ball([-22, 0, -1], [6, 4.4, 5.6], coat, { k: 3, ...rough });
    s.path([[-26, 0, 1.6, 1.6], [-31, 1, 3.6, 1.7], [-36, 3, 7.4, 1.1], [-38, 4, 10.6, 0.4]], coat, { k: 1.4, ...rough });
    for (const [x, y, reach, high] of [[-0.6, 2.9, 7.6, 3.2], [-1.6, -2.9, 1.4, 0], [-22, 3.2, -5.4, 0.8], [-20, -3.2, 2.4, 0]]) {
        const rear = x < -10, knee = [x + reach * 0.5 + (rear ? 2.6 : -1), y * 1.06, -7.4], foot = [x + reach, y * 1.08, -15.4 + high];
        s.path([[x, y, -1.8, rear ? 3.2 : 2.7], [...knee, 1.5], [rear ? foot[0] - 1.8 : (knee[0] + foot[0]) / 2, y * 1.07, -11.6 + high * 0.8, 0.95], [...foot, 1]], legs, { k: 1.4, wrinkle: [0.16, 1.5] });
        s.ball([foot[0] + 1, foot[1], foot[2] - 0.6], [1.7, 1.2, 0.85], legs, { k: 0.5 });
    }
    // neck and head
    s.limb([-3, 0, 1.6], [3.4, 0, 8], 4.4, 3.2, coat, { k: 2, wrinkle: [0.8, 1.2] });
    s.push().move(4.2, 0, 10).rotZ(turn).rotY(nod);
    m.push().move(4.2, 0, 10).rotZ(turn).rotY(nod);
    s.ball([0, 0, 0.4], [3.3, 2.75, 2.8], face, { k: 1.6, ...rough });
    s.limb([1.6, 0, 0.1], [6.1, 0, -0.5], 1.9, 1.18, face, { k: 1.2 });
    s.limb([1, 0, -1.9], [5, 0, -3.6], 1.25, 0.72, face, { k: 0.9 });
    s.ball([-0.4, 0, -1.6], [2.6, 2.7, 2.2], face, { k: 1.2, ...rough });
    // open mouth: throat, tongue, teeth
    s.add((x, y, z) => Math.max(Math.abs(y) - 0.95, z + 0.95 + (x - 2) * 0.12, -(z + 1.75 + (x - 1) * 0.42), 1.4 - x), [4, 0, -1.8], 3.4, face, { cut: true, k: 0.2 });
    s.path([[1.6, 0, -1.7, 0.7], [4, 0, -2.4, 0.66], [5.6, 0.3, -3, 0.5]], shell('#e0606c', { gloss: 0.5 }), { k: 0 });
    const ivory = shell('#fbf4e0', { gloss: 0.4 });
    for (const q of [1, -1]) {
        s.limb([5.7, q * 0.72, -1.2], [5.8, q * 0.7, -2.4], 0.27, 0.06, ivory, { k: 0 });
        s.limb([5.2, q * 0.58, -3.3], [5.4, q * 0.6, -2.3], 0.24, 0.06, ivory, { k: 0 });
        for (let i = 0; i < 4; i++) {
            s.limb([5 - i * 0.7, q * (0.86 + i * 0.05), -1.2], [5 - i * 0.7, q * (0.84 + i * 0.05), -1.75], 0.19, 0.05, ivory, { k: 0 });
        }
        s.ball([2.35, q * 1.72, 1], 0.62, shell(eyes, { gloss: 0.7 }), { k: 0 });
        s.ball([2.78, q * 1.92, 1.02], 0.3, black, { k: 0 });
        s.limb([1.7, q * 2.05, 1.75], [3.2, q * 1.15, 1.5], 0.42, 0.34, fur(() => dark), { k: 0.4 });
        // ear
        s.push().move(-0.9, q * 1.7, 2.5).rotX(-q * 0.22).rotZ(q * 0.35);
        const cone = (x, y, z, r) => Math.max(Math.hypot(x * 1.5, y) - r * clamp(1 - z / 4.4), -z - 0.8, z - 4.4) * 0.75;
        s.add((x, y, z) => cone(x, y, z, 1.7), [0, 0, 1.8], 3, fur((x, y, z) => (x > 0.1 && z > 0.1 ? '#8c5c48' : dark)), { k: 0.4 });
        s.add((x, y, z) => cone(x - 0.75, y, z - 0.5, 1.15), [0.5, 0, 1.6], 2.6, face, { cut: true, k: 0.2 });
        s.pop();
    }
    s.ball([7, 0, -0.1], [0.62, 0.78, 0.6], black, { k: 0.1 });
    const mouth = [7, 0, -1.6];
    s.pop();
    m.pop();
    // collar and harness
    const strap = cloth('', { house: true }), buckle = shell('#d8b050', { gloss: 0.6 });
    s.push().move(0.6, 0, 5.2).rotY(0.78);
    s.ring([0, 0, 0], 3.75, 0.72, vest ? strap : cloth('#2c2830', { gloss: 0.2 }), { k: 0 });
    s.pop();
    if (spikes) {
        m.push().move(0.6, 0, 5.2).rotY(0.78);
        for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2, d = [Math.cos(a), Math.sin(a)];
            m.rod([d[0] * 4.1, d[1] * 4.1, 0], [d[0] * 6.2, d[1] * 6.2, 0], 0.62, T.chrome, { r1: 0.05, n: 10 });
        }
        m.pop();
    }
    s.add((x, y, z) => {
        const d = Math.hypot((x + 8) / 11, y / 5.25, (z + 1) / 6.3) - 1;
        return Math.max(d * 5, -x - 14.4 + Math.abs(z) * 0.12, x + 5.4 - Math.max(0, z) * 0.3, -3.4 - z);
    }, [-9, 0, 0], 8, strap, { k: 0.05 });
    for (const x of [-6.4, -13.4]) {
        s.push().move(x, 0, -0.8).rotY(HALF);
        s.ring([0, 0, 0], 5.6, 0.42, cloth('#33303a', { gloss: 0.1 }), { k: 0, squash: 0.95 });
        s.pop();
    }
    s.ball([-9.6, 5.2, 1.4], [1.1, 0.4, 1.1], buckle, { k: 0 });
    s.mesh(m, 0.24);
    return { mouth };
}

/** Dolphin leaping, with its sonar harness. Origin in the middle of the body, 30 units long. */
export function dolphin(m) {
    const s = new Sculpt();
    const skin = { shade(o, a, b, w, h, x, y, z) {
        // light belly, dark back, border in a soft curve
        const v = z - Math.sin(x * 0.2 + 1) * 0.6 + 0.4, k = 0.96 + noise3(x * 0.8, y * 0.8, z * 0.8) * 0.08;
        const c = v < -1.1 ? [226, 232, 234] : v < -0.1 ? [150, 176, 198] : [78, 112, 146];
        o.r = c[0] * k;
        o.g = c[1] * k;
        o.b = c[2] * k;
        o.gloss = 0.55;
        o.mirror = 0.1;
    } };
    const bend = (x) => -((x / 15) ** 2) * 4.4;
    const body = [[-15, 0.7], [-12, 1.35], [-8, 2.4], [-3, 3.5], [2, 3.8], [6, 3.45], [9.4, 2.6]];
    s.path(body.map(([x, r]) => [x, 0, bend(x), r]), skin, { k: 2 });
    s.push().move(9.6, 0, bend(9.6)).rotY(0.52);
    s.ball([0.4, 0, 0.5], [2.6, 2.35, 2.2], skin, { k: 1.6 });
    // beak with a smile
    s.limb([2, 0, -0.35], [5.4, 0, -0.62], 1.05, 0.62, skin, { k: 0.8 });
    s.limb([1.4, 0, -1.2], [5, 0, -1.35], 0.95, 0.42, skin, { k: 0.4 });
    s.add((x, y, z) => Math.max(Math.abs(z + 0.98 - Math.max(0, 2.4 - x) * 0.16) - 0.09, 1 - x), [3.4, 0, -0.9], 2.8, skin, { cut: true, k: 0.05 });
    for (const q of [1, -1]) {
        s.ball([0.95, q * 2.16, 0.25], 0.46, shell('#1c1c28', { gloss: 0.8 }), { k: 0.05 });
        s.ball([1.18, q * 2.42, 0.46], 0.14, shell('#ffffff', { gloss: 0.5 }), { k: 0 });
    }
    s.pop();
    const fin = (from, to, wide, thick) => {
        // flat blade from a wide root to its tip
        const d = to.map((v, i) => v - from[i]), l = Math.hypot(...d);
        s.push().aim(from, d, [0, 0, 1]);
        s.add((x, y, z) => {
            const t = clamp(x / l), w = wide * (1 - t) ** 0.62 + 0.12;
            return Math.max(Math.hypot(Math.max(0, Math.abs(y + t * t * wide * 1.1) - w) * 0.8, Math.max(0, Math.abs(z) - thick * (1 - t * 0.7))) - 0.12, x - l, -x - 0.6);
        }, [l / 2, 0, 0], l * 0.75, skin, { k: 0.8 });
        s.pop();
    };
    for (const q of [1, -1]) {
        s.push().move(4.4, q * 2.4, bend(4.4) - 1.8);
        fin([0, 0, 0], [-3.4, q * 6.2, -3.2], 1.5, 0.26);
        s.pop();
        s.push().move(-14.4, 0, bend(-14.4));
        fin([0, q * 0.2, 0], [-3, q * 5, -1.2], 1.5, 0.24);
        s.pop();
    }
    s.push().move(-1.2, 0, bend(-1) + 3).rotX(HALF);
    s.add((x, y, z) => {
        const t = clamp(y / 4.6), w = 2.3 * (1 - t) ** 0.7 + 0.1;
        return Math.max(Math.hypot(Math.max(0, Math.abs(x + t * t * 3) - w) * 0.8, Math.max(0, Math.abs(z) - 0.3 * (1 - t * 0.6))) - 0.12, y - 4.6, -y - 0.6);
    }, [-0.6, 2, 0], 4.4, skin, { k: 0.8 });
    s.pop();
    // harness with the sonar
    const strap = cloth('', { house: true, gloss: 0.2 }), steel = shell('#c8ccd4', { gloss: 0.6 });
    for (const x of [6.4, 1.2]) {
        s.push().move(x, 0, bend(x)).rotY(HALF - x * 0.03);
        s.ring([0, 0, 0], x > 4 ? 3.42 : 3.86, 0.36, strap, { k: 0 });
        s.pop();
    }
    s.box([4, 0, bend(4) + 4.1], [2.6, 1.3, 0.8], 0.5, strap, { k: 0.1 });
    s.limb([5.4, 0, bend(4) + 5], [8, 0, bend(4) + 5.2], 0.7, 0.9, steel, { k: 0 });
    s.mesh(m, 0.16);
    m.ball(8.8, 0, bend(4) + 5.24, 0.75, glow('#7ce8ff', 1), { n: 14, rows: 9 });
    return { sonar: [9.6, 0, bend(4) + 5.2] };
}

/** Giant squid holding on to something: `arms` = points the arms run through. */
export function squid(m, arms) {
    const s = new Sculpt();
    const skin = { shade(o, a, b, w, h, x, y, z) {
        const n = noise3(x * 0.32, y * 0.32, z * 0.32), spot = noise3(x * 1.1, y * 1.1, z * 1.1);
        const c = spot > 0.68 ? [116, 34, 58] : n > 0.55 ? [222, 98, 92] : [190, 62, 78];
        const k = 0.94 + n * 0.14;
        o.r = c[0] * k;
        o.g = c[1] * k;
        o.b = c[2] * k;
        o.gloss = 0.6;
        o.mirror = 0.05;
    } }, pale = shell('#f0b8a0', { gloss: 0.5 });
    // mantle, leaning back, with its fins
    s.path([[0, 0, 2, 4.4], [-1.6, 0, 8, 6], [-4, 0, 15, 5.4], [-7, 0, 21.4, 3], [-9.4, 0, 26, 0.6]], skin, { k: 3 });
    s.ball([2.2, 0, 1.6], [4.6, 4.8, 4], skin, { k: 1.6 });
    for (const q of [1, -1]) {
        s.push().move(-6.6, q * 2, 20.4).rotX(-q * 0.55).rotY(-0.3);
        s.add((x, y, z) => (Math.hypot(x / 0.5, y / 5.4, z / 4.4) - 1) * 0.5, [0, 0, 0], 5.6, skin, { k: 1.2 });
        s.pop();
        s.ball([4.4, q * 3.3, 2.6], 1.75, shell('#ffd84a', { gloss: 0.7 }), { k: 0.1 });
        s.ball([5.35, q * 4, 2.75], [0.95, 0.95, 1.2], shell('#1a1420', { gloss: 0.8 }), { k: 0 });
        s.limb([5.4, q * 1.7, 4.5], [3.4, q * 5, 4.6], 0.8, 0.7, skin, { k: 0.8 });
    }
    // band of the player
    s.push().move(-2.6, 0, 11.4).rotY(-0.32);
    s.ring([0, 0, 0], 5.75, 0.62, cloth('', { house: true, gloss: 0.2 }), { k: 0 });
    s.pop();
    for (const arm of arms) {
        const points = [];
        for (let i = 0; i < arm.length - 1; i++) {
            const p = [arm[Math.max(0, i - 1)], arm[i], arm[i + 1], arm[Math.min(arm.length - 1, i + 2)]];
            for (let k = 0; k < 6; k++) {
                const t = k / 6;
                points.push([0, 1, 2].map((c) => 0.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * t + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * t * t + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * t * t * t)));
            }
        }
        points.push(arm.at(-1));
        const n = points.length - 1;
        s.path(points.map((p, i) => [...p, 2.1 * (1 - i / n) ** 0.8 + 0.34]), skin, { k: 1 });
        for (let i = 3; i < n; i++) {
            const p = points[i], q = points[i - 1], r = 2.1 * (1 - i / n) ** 0.8 + 0.34, d = [p[0] - q[0], p[1] - q[1]], l = Math.hypot(...d) || 1;
            s.ball([p[0] + (d[1] / l) * r * 0.75, p[1] - (d[0] / l) * r * 0.75, p[2] + r * 0.5], r * 0.36, pale, { k: 0.05 });
        }
    }
    s.mesh(m, 0.3);
}

/** Steel spider with saw blades. The body is 26 units long. */
export function drone(m) {
    const steel = metal('#8c96a6', 0.5), dark = metal('#3a4154', 0.4), blade = metal('#d0d8e0', 0.75), house = team({ px: 0, py: 0, mud: 0, bolts: false });
    const joints = [];
    for (let i = 0; i < 6; i++) {
        const s = i & 1 ? 1 : -1, row = i >> 1, a = (1 - row) * 0.62 * s + (s * HALF), up = i === 0 ? 7 : 0;
        const p = (r, z) => [Math.cos(a) * r + (1 - row) * 5, Math.sin(a) * r, z];
        const hip = p(7, 15), knee = p(21, 27 + up), ankle = p(30, 12 + up * 1.6), foot = p(33, up * 1.6);
        m.rod(hip, knee, 2, steel, { r1: 1.5, n: 12 });
        m.rod(knee, ankle, 1.6, house, { r1: 1.3, n: 12 });
        m.rod(ankle, foot, 1.2, blade, { r1: 0.12, n: 10 });
        for (const [q, r] of [[hip, 2.8], [knee, 2.5], [ankle, 1.8]]) {
            m.ball(...q, r, dark, { n: 14, rows: 9 });
        }
        m.rod(p(9, 17.4), p(18, 26 + up), 0.7, T.chrome, { n: 8 });
        joints.push(knee);
    }
    // body in three rings, head with jaws and eyes
    m.push().move(0, 0, 15).rotY(-0.08);
    m.push().scale(1.35, 1, 0.8);
    m.lathe(0, 0, [[4, -7], [8.4, -4], [10, 0], [9.4, 3], [6.6, 6.4], [3, 8.4], [0.02, 9]], house, { n: 28, open: true, smooth: false, bands: [dark, dark, steel, house, house, house] });
    m.pop();
    for (let i = 0; i < 6; i++) {
        m.push().move(-8 + i * 2.2, 0, 6.4 - Math.abs(i - 2.5) * 0.5);
        block(m, -0.6, -3.4, 0, 0.6, 3.4, 1.4, dark, { c: 0.2 });
        m.pop();
    }
    m.push().move(13, 0, 0.4);
    m.push().scale(1.1, 1, 0.9).ball(0, 0, 0, 5, steel, { n: 24, rows: 14 }).pop();
    slab(m, [[-3, 2.4], [4, 1.8], [2, 5], [-3, 5.4]], -3, 3, house, { c: 0.8 });
    const eyes = [];
    both((s) => {
        m.push().move(3.8, s * 2.2, 1.1).rotY(HALF);
        m.lathe(0, 0, [[1.5, -0.8], [1.5, 0.8], [1.1, 1]], dark, { n: 18, open: true });
        m.pop();
        m.ball(4.4, s * 2.2, 1.1, 1.05, glow('#ff4a2a', 1), { n: 14, rows: 9 });
        eyes.push(m.tf([5, s * 2.2, 1.1]));
        // jaws
        m.push().move(3.4, s * 2.4, -2.2).rotZ(s * 0.5);
        slab(m, [[0, -1], [6, -0.6], [12, 0], [7, 1.2], [0, 1.4]], -0.45, 0.45, blade, { c: 0.2 });
        for (let i = 0; i < 4; i++) {
            m.rod([3 + i * 2, -s * 0.2, 0.2], [3.4 + i * 2, -s * 1.8, 0.2], 0.55, blade, { r1: 0.04, n: 7 });
        }
        m.pop();
    });
    m.pop();
    m.pop();
    m.rod([-10, 0, 20], [-15, 0, 32], 0.4, paint('#262b3a'), { n: 7 });
    m.ball(-15, 0, 32.4, 1, T.red, { n: 12, rows: 8 });
    return { eyes, joints };
}
