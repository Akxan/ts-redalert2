import { ARMS, aimed } from './arms.mjs';
import { T, block, drum, glow, metal, paint, star, team } from './armor.mjs';
import { Sculpt } from './Sculpt.mjs';
import { arm, bowl, cloth, face, fist, openHand, shell, shoulder, trunk } from './person.mjs';

const HALF = Math.PI / 2;
/** Height of the base of the neck above the ground. */
const NECK = 62;
export const LEATHER = cloth('#4a3626', { gloss: 0.12 }), STRAP = cloth('#3a3428', { gloss: 0.06 }), BLACK = cloth('#2c303c', { gloss: 0.1 }), HOUSE = cloth('', { house: true }), HOUSE_SHELL = shell('', { house: true, gloss: 0.24 });
const GLOVE = cloth('#3c342c', { gloss: 0.1 }), RIM = metal('#3a3f4c', 0.4);

/** A soldier from the belt upwards: soft parts in a `Sculpt`, hard ones in the model. */
export class Figure {
    constructor(model) {
        this.m = model.push().move(0, 0, NECK);
        this.s = new Sculpt();
    }

    #both(name, ...values) {
        this.m[name](...values);
        this.s[name](...values);
        return this;
    }

    /** Runs `draw` in the frame of the head, see `face`. */
    head({ turn = 0, nod = 0, tilt = 0, k = 1 } = {}, draw) {
        this.#both('push').#both('move', -0.1, 0, 1.4).#both('rotZ', turn).#both('rotY', nod).#both('rotX', tilt).#both('move', 0.4, 0, 5 * k);
        const result = draw(this.s, this.m);
        this.#both('pop');
        return result;
    }

    face(options) {
        this.flesh = face(this.s, options);
        return this.flesh;
    }

    trunk(shirt, options = {}) {
        this.shirt = shirt;
        this.bulk = options.bulk ?? 1;
        trunk(this.s, shirt, { neck: this.flesh ?? shirt, ...options });
    }

    /** Weapon with both hands on it. `at` = place of the grip. */
    hold(name, { at = [6.4, -3.6, -9], dir = [0.36, 0.78, 0.5], up = [0, -0.4, 1], k = 1, glove = GLOVE, sleeve = this.shirt, fore, poles = [[-0.5, -1, -0.7], [-0.3, 1, -0.9]], hands = 2, hand = -1, options } = {}) {
        const w = aimed(this.m, at, dir, up, (m) => {
            m.scale(k, k, k);
            const points = ARMS[name](m, options);
            return Object.fromEntries(Object.entries(points).map(([key, p]) => [key, p.map((v) => v * k)]));
        });
        const down = w.z.map((v) => -v), side = w.y;
        // The hand at the grip comes from outside, the other one from below.
        this.fist(hand, w.grip, down, side.map((v, i) => hand * v * 0.9 - w.x[i] * 0.45), { pole: poles[0], sleeve, fore, glove });
        if (hands > 1 && w.fore) {
            this.fist(1, w.fore, w.x, side.map((v, i) => v * 0.55 - w.z[i] * 0.85), { pole: poles[1], sleeve, fore, glove });
        }
        return w;
    }

    fist(side, at, along, back, { pole = [-0.4, side, -0.8], sleeve = this.shirt, fore, glove = GLOVE, k = 1 } = {}) {
        const l = Math.hypot(...back), b = back.map((v) => v / l);
        const from = shoulder(side, this.bulk);
        const d = from.map((v, i) => v - at[i]), n = Math.hypot(...d);
        // The wrist lies behind the hand, towards the shoulder.
        const wrist = at.map((v, i) => v + b[i] * 1.5 + (d[i] / n) * 1.9);
        fist(this.s, at, along, b, glove, { side, k });
        this.s.limb(at.map((v, i) => v + b[i] * 1.3), wrist, 1.25 * k, 1.3 * k, glove, { k: 0.7 });
        return arm(this.s, side, wrist, pole, sleeve, { bulk: this.bulk, fore });
    }

    open(side, at, up, palm, { pole = [-0.4, side, -0.8], sleeve = this.shirt, fore, glove = GLOVE, spread = 0.2, bend, k = 1 } = {}) {
        openHand(this.s, at, up, palm, glove, { side: -side, spread, bend, k });
        const l = Math.hypot(...up), wrist = at.map((v, i) => v - (up[i] / l) * 1.9);
        this.s.limb(at, wrist, 1.15 * k, 1.15 * k, glove, { k: 0.6 });
        return arm(this.s, side, wrist, pole, sleeve, { bulk: this.bulk, fore });
    }

    done(step = 0.17) {
        this.s.mesh(this.m, step);
        this.m.pop();
        return this;
    }

    // ---- things to wear

    /** Thick vest with plates in the colour of the player and pouches. */
    vest({ base = cloth('#5c5a44'), plate = HOUSE, pouches = cloth('#6c6848'), k = this.bulk, count = 3 } = {}) {
        const { s } = this;
        s.box([-0.2, 0, -9.4], [4.9 * k, 5.9 * k, 6.4], 2.6, base, { k: 0.5 });
        s.box([4.15 * k, 0, -6.6], [0.9, 3.9 * k, 3.1], 0.7, plate, { k: 0.1 });
        for (const q of [1, -1]) {
            s.box([-0.6, q * 4.1 * k, -1.6], [3, 1.25, 1.2], 0.6, base, { k: 0.8 });
        }
        for (let i = 0; i < count; i++) {
            const y = (i - (count - 1) / 2) * 3.4;
            s.box([4.7 * k, y, -12.6], [1.1, 1.45, 1.9], 0.45, pouches, { k: 0.08 });
            s.box([5 * k, y, -11.2], [1.05, 1.5, 0.75], 0.35, pouches, { k: 0.05 });
        }
    }

    pads({ material = HOUSE_SHELL, k = 1, rim, z = -3 } = {}) {
        for (const q of [1, -1]) {
            const y = q * 7.9 * this.bulk;
            this.s.push().move(-0.9, y, z).rotX(-q * 0.5);
            bowl(this.s, [0, 0, 0], [3.3 * k, 3 * k, 3.1 * k], -0.9, material, { thick: 0.7, k: 0 });
            if (rim) {
                this.s.ring([0, 0, -0.9], 3 * k, 0.32, rim, { k: 0, squash: 0.92 });
            }
            this.s.pop();
        }
    }

    strap(points, material = STRAP, r = 0.5) {
        this.s.path(points.map((p) => [...p, r]), material, { k: 0.02 });
    }

    /** Round steel helmet. In the frame of the head. */
    helmet({ material = shell('#66704a', { gloss: 0.1 }), band = HOUSE, rim = 1.35, chin = true, size = 1, camo } = {}) {
        const { s } = this, k = size;
        const cover = camo ? cloth('#77805a', { camo, depth: 0.12 }) : material;
        bowl(s, [-0.7, 0, 1.9], [5.35 * k, 4.55 * k, 4.75 * k], rim, cover, { drop: -0.1, back: -0.3, thick: 0.7, k: 0.02 });
        s.add((x, y, z) => {
            const q = Math.hypot((x + 0.6) / 1.13, y), edge = rim + 0.18 + (x > 0 ? -x * 0.1 : -x * -0.3);
            return Math.hypot(q - 4.62 * k, (z - edge) * 1.4) - 0.42;
        }, [-0.6, 0, rim], 7, cover, { k: 0.4 });
        if (band) {
            s.add((x, y, z) => {
                const q = Math.hypot((x + 0.7) / 5.4, y / 4.6, (z - 1.9) / 4.8) / k, edge = rim + 1.45 + (x > 0 ? -x * 0.1 : x * 0.3);
                return Math.max((q - 1.012) * 4.4, Math.abs(z - edge) - 0.42);
            }, [-0.7, 0, 1.9], 6, band, { k: 0 });
        }
        if (chin) {
            for (const q of [1, -1]) {
                s.path([[1.2, q * 3.85, 1.2, 0.24], [1.3, q * 3.35, -2.2, 0.24], [2.9, q * 1.3, -4.7, 0.24], [3.1, 0, -4.9, 0.24]], STRAP, { k: 0 });
            }
        }
    }

    /** Overcoat: lapels, a row of buttons and a belt. */
    coat({ lapel = HOUSE, buttons = shell('#e0b048', { gloss: 0.6 }), belt = LEATHER, seam = LEATHER } = {}) {
        const { s } = this, k = this.bulk;
        for (const q of [1, -1]) {
            s.path([[2.6 * k, q * 2.7, -0.6, 0.75], [4.4 * k, q * 2.2, -3.8, 0.95], [5 * k, q * 0.5, -8, 0.5]], lapel, { k: 0.15 });
        }
        s.path([[4.8 * k, -0.5, -7.6, 0.16], [5 * k, -0.5, -10, 0.16], [4.5 * k, -0.5, -17, 0.16]], seam, { k: 0 });
        for (let i = 0; i < 3; i++) {
            for (const y of [1, -2]) {
                s.ball([4.9 * k - i * 0.1, y, -9 - i * 2.6], [0.34, 0.5, 0.5], buttons, { k: 0 });
            }
        }
        if (belt) {
            s.ring([-0.4, 0, -14.8], 4.7 * k, 0.75, belt, { k: 0, squash: 1.36 });
        }
    }

    /** Fur hat with the flaps tied up. */
    ushanka({ fur = '#6e5c4a', badge = true, flaps = false, top = '#574838' } = {}) {
        const { s, m } = this, soft = cloth(fur, { depth: 0.7 }), roof = cloth(top);
        bowl(s, [-0.6, 0, 2.7], [4.9, 4.2, 4.3], 1.4, roof, { drop: 0, back: 0, k: 0.3 });
        s.add((x, y, z) => {
            const q = Math.hypot((x + 0.5) / 1.1, y);
            const d = [Math.abs(q - 4.05) - 0.5, Math.abs(z - 2.6) - 1.05];
            return Math.hypot(Math.max(d[0], 0), Math.max(d[1], 0)) + Math.min(Math.max(...d), 0) - 0.55;
        }, [-0.5, 0, 2.6], 6.4, soft, { k: 0.2, wrinkle: [0.7, 1.6] });
        s.box([3.95, 0, 3], [0.85, 2.7, 1.5], 0.6, soft, { k: 0.3, wrinkle: [0.6, 1.6] });
        if (flaps) {
            for (const q of [1, -1]) {
                s.box([-0.8, q * 4.15, -0.9], [1.7, 0.6, 2.6], 0.55, soft, { k: 0.4, wrinkle: [0.5, 1.6] });
            }
        }
        if (badge) {
            m.push().move(4.85, 0, 3.1).rotY(HALF).rotZ(Math.PI);
            star(m, 0, 0, 0.05, 1.25, T.red);
            m.lathe(0, 0, [[1.3, -0.1], [1.3, 0.02]], T.brass, { n: 18 });
            m.pop();
        }
    }

    /** Goggles over the eyes or pushed up. */
    goggles({ z = 0.5, x = 4.1, glass = shell('#e8963a', { gloss: 0.7, mirror: 0.3 }), frame = BLACK, strap = LEATHER, r = 1.2, band = 4.5 } = {}) {
        const { s } = this;
        for (const q of [1, -1]) {
            s.push().move(x - 0.5, q * 1.62, z).rotZ(q * 0.3).rotY(HALF);
            s.ring([0, 0, 0.3], r, 0.4, frame, { k: 0.05 });
            s.ball([0, 0, 0.1], [r, r, 0.5], glass, { k: 0 });
            s.pop();
        }
        s.limb([x + 0.05, -0.4, z], [x + 0.05, 0.4, z], 0.3, 0.3, frame, { k: 0.1 });
        s.add((X, Y, Z) => {
            const q = Math.hypot((X + 0.6) / 1.12, Y), d = [Math.abs(q - band * 0.9) - 0.16, Math.abs(Z - z - (X < 2 ? (2 - X) * 0.04 : 0)) - 0.55];
            return X > x - 0.4 ? 9 : Math.hypot(Math.max(d[0], 0), Math.max(d[1], 0)) + Math.min(Math.max(...d), 0) - 0.1;
        }, [-0.6, 0, z], 6, strap, { k: 0 });
    }

    /** Closed helmet with a window for the eyes. */
    dome({ material = shell('#d8d6cc', { gloss: 0.3 }), visor = shell('#2f6f98', { gloss: 0.7, mirror: 0.3 }), k = 1, window = [1.5, 3.1, 1.9], crest, mask } = {}) {
        const { s } = this, [low, wide, high] = window;
        s.ball([-0.3, 0, 0.7], [5.6 * k, 4.9 * k, 5.6 * k], material, { k: 0.3 });
        s.limb([0.4, 0, -2.4], [1.6, 0, -3.4], 3.7 * k, 2.7 * k, material, { k: 1.4 });
        s.add((x, y, z) => {
            const q = (Math.hypot((x + 0.3) / 5.6, y / 4.9, (z - 0.7) / 5.6) / k - 1.0) * 5;
            const frame = Math.hypot(Math.max(Math.abs(y) - wide, 0), Math.max(Math.abs(z - (high - low) / 2 - 0.4) - (high + low) / 2, 0)) - 0.35;
            return x < 0 ? 9 : Math.max(Math.abs(q - 0.12) - 0.32, frame);
        }, [2.4, 0, 0.7], 6, visor, { k: 0 });
        if (crest) {
            s.box([-0.9, 0, 5.8 * k], [3.6, 0.7, 0.8], 0.4, crest, { k: 0.2 });
        }
        if (mask) {
            // breathing mask with two filters
            s.limb([4.2, 0, -2.6], [5.4, 0, -3], 1.5, 1.15, mask, { k: 0.4 });
            for (const q of [1, -1]) {
                s.push().move(4.3, q * 2.1, -3.2).rotZ(q * 0.75).rotY(HALF);
                s.add((x, y, z) => Math.max(Math.hypot(x, y) - 1.35, Math.abs(z) - 1) - 0.12, [0, 0, 0], 1.8, mask, { k: 0.1 });
                s.pop();
                this.m.push().move(4.3, q * 2.1, -3.2).rotZ(q * 0.75).rotY(HALF);
                this.m.cyl(0, 0, 1.12, 1.24, 0.95, 0.95, T.slats, { n: 14 });
                this.m.pop();
            }
        }
    }

    tuft(points, material, r = 1) {
        this.s.path(points.map((p) => [...p.slice(0, 3), (p[3] ?? 1) * r]), material, { k: 0.5, wrinkle: [0.4, 1.4] });
    }

    // ---- things on the back

    /** Ring of the time machine: glowing hoops behind the shoulders. */
    chrono({ color = '#7ce4ff' } = {}) {
        const { m } = this, light = glow(color, 1), body = paint('#c8ccd0', 0.35);
        block(m, -9, -4.6, -12, -4.4, 4.6, 0.6, body, { c: 1 });
        for (const q of [1, -1]) {
            m.push().move(-6.6, q * 4.4, 0.6).rotX(-q * 0.3);
            m.lathe(0, 0, [[1.5, 0], [1.5, 4], [1, 4.6], [1, 6]], RIM, { n: 16, open: true });
            for (const z of [1, 2.2, 3.4]) {
                m.lathe(0, 0, [[1.5, z], [1.95, z + 0.2], [1.95, z + 0.5], [1.5, z + 0.7]], light, { n: 16, open: true });
            }
            m.ball(0, 0, 7, 1.6, light, { n: 16, rows: 10 });
            m.pop();
        }
    }

    /** Coils of the tesla suit. */
    coils() {
        const { m } = this, balls = [];
        for (const q of [1, -1]) {
            m.push().move(-6.4, q * 5.6, -4).rotX(-q * 0.2);
            m.lathe(0, 0, [[2.4, 0], [2.4, 2], [1.1, 2.4], [1.1, 12]], RIM, { n: 18, open: true });
            for (let i = 0; i < 4; i++) {
                m.lathe(0, 0, [[1.1, 3 + i * 2], [2.5 - i * 0.24, 3.2 + i * 2], [2.5 - i * 0.24, 4 + i * 2], [1.1, 4.2 + i * 2]], T.copper, { n: 20, open: true });
            }
            m.ball(0, 0, 12.8, 1.9, T.chrome, { n: 18, rows: 12 });
            balls.push(m.tf([0, 0, 12.8]));
            m.pop();
        }
        return balls;
    }

    /** Two rocket engines. */
    jetpack({ mat = team({ px: 0, py: 0, mud: 0, bolts: false }) } = {}) {
        const { m } = this, nozzles = [];
        block(m, -7.4, -3, -12, -4, 3, 0, paint('#8a909a', 0.35), { c: 0.8 });
        for (const q of [1, -1]) {
            m.push().move(-7.4, q * 5.2, -12);
            m.lathe(0, 0, [[2.2, -2.6], [1.5, 0], [3, 1.4], [3.2, 4], [3.2, 13], [2.6, 15.6], [1.2, 17.4], [0.02, 17.8]], mat, { n: 22, open: true, smooth: false, bands: [T.gun, T.gun, mat, T.whitePlain, mat, mat, mat] });
            m.lathe(0, 0, [[3.2, 6], [3.42, 6.1], [3.42, 6.9], [3.2, 7]], T.gun, { n: 22, open: true });
            nozzles.push(m.tf([0, 0, -2.6]));
            m.pop();
            drum(m, -4.4, q * 7, -1.6, 0.5, 3, { mat: T.gun });
        }
        return nozzles;
    }
}
export { bowl, cloth, shell };
