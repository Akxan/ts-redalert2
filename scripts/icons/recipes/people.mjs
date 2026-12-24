import { ALLIED } from '../models/allied.mjs';
import { ALLIED2 } from '../models/allied2.mjs';
import { SOVIET } from '../models/soviet.mjs';
import { ARMS, aimed } from '../models/arms.mjs';
import { T, glow, star } from '../models/armor.mjs';
import { BLACK, Figure, HOUSE, HOUSE_SHELL, LEATHER, bowl, cloth, shell } from '../models/Figure.mjs';
import { arc, beam, blast, flash, jet, lightOf, shining, smoke } from '../scene/effects.mjs';
import { LOOKS } from '../scene/looks.mjs';
import { base, desert, forest, grassland, ocean } from '../scene/sets.mjs';

const HALF = Math.PI / 2;
/** A portrait: from the top of the hat to the chest. The ground is far away, haze starts late. */
const portrait = (look, changes = {}) => ({ ...look, sun: { ...look.sun, power: look.sun.power * 0.88 }, haze: { ...look.haze, from: 9, to: 60, most: 0.72 }, ...changes });
const bust = ({ yaw = 28, pitch = 2, top = 75.6, low = 51.5, wide = 10, side = 0, fit = [0.05, 0.05, 0.95, 0.99] } = {}) => {
    const a = (yaw * Math.PI) / 180, across = [-Math.sin(a), Math.cos(a)];
    const corner = (k, z) => [across[0] * (side + k * wide), across[1] * (side + k * wide), z];
    return { yaw, pitch, fov: 30, frame: [corner(-1, top), corner(1, top), corner(-1, low), corner(1, low)], fit };
};
/** Building of the game far behind the subject. */
const behind = (s, draw, { right, back, k = 5, turn = 0, up = 0 }) => {
    const [x, y] = s.place(right, back);
    s.stage.push().move(x, y, up).rotZ(turn).scale(k, k, k);
    draw(s.stage);
    s.stage.pop();
};
/** Rings of light around a point, for those who bend minds or time. `turn` = degrees they are turned from the camera. */
const rings = (s, at, radii, color, { turn = 0, tilt = 0, thick = 0.2 } = {}) => {
    const material = shining(color, 0.9), n = 56, a = ((s.view.yaw + turn) * Math.PI) / 180;
    radii.forEach((r) => {
        s.effects.push().move(...at).rotZ(a).rotY(tilt);
        const p = (i) => [0, Math.cos((i / n) * 2 * Math.PI) * r, Math.sin((i / n) * 2 * Math.PI) * r];
        for (let i = 0; i < n; i++) {
            s.effects.rod(p(i), p(i + 1), thick, material, { n: 6, open: true });
        }
        s.effects.pop();
    });
};
const SPACE = (low, middle, top, swirl, cloud) => ({
    ...LOOKS.night, low, middle, top, stars: 0.25, ranges: [], swirl: { side: 6, up: 6, arms: 3, twist: -0.34, size: 26, color: swirl },
    clouds: { ...LOOKS.night.clouds, tones: cloud, count: 6, low: -16, high: -8, size: 9 },
});
const CHRONO = SPACE('#3a86c8', '#1f4aa0', '#0c1650', '#7ce8ff', ['#183a7c', '#2a5ca4', '#4a90cc', '#8cd8f4']);
const MIND = SPACE('#8a48b8', '#4a2288', '#180a3c', '#d880ff', ['#2c1458', '#4c2484', '#7a3cb0', '#b070dc']);
const BLOOD = SPACE('#c84a5c', '#741c44', '#220824', '#ff9a78', ['#3c0c2c', '#681a3c', '#a4344c', '#e0706c']);

/** Open mouth with teeth. In the frame of the head. */
const laugh = (p) => {
    p.add((x, y, z) => {
        const u = Math.abs(y) / 1.6, low = -3.2 + u * u * 1, high = -2.12 + u * u * 0.62;
        return Math.max(Math.max(low - z, z - high), Math.abs(y) - 1.55, 3.3 - x);
    }, [4.2, 0, -2.4], 2, shell('#5c1a1c'), { cut: true, k: 0.15 });
    const row = (r, z, h, material) => p.add((x, y, Z) => Math.max((Math.hypot((x - 0.6) / r, y / 2.05) - 1) * 2.05, Math.abs(Z - z) - h, Math.abs(y) - 1.3, 2 - x), [3, 0, z], 2.2, material, { k: 0 });
    row(3.22, -2.36, 0.36, shell('#fbf6e6', { gloss: 0.4 }));
    row(3, -2.8, 0.4, shell('#8c2c28'));
};
/** Dark glasses. In the frame of the head. */
const shades = (p) => {
    const glass = shell('#20232f', { gloss: 0.8, mirror: 0.16 });
    for (const q of [1, -1]) {
        p.push().move(4.1, q * 1.55, 0.35).rotZ(q * 0.3);
        p.box([0, 0, 0], [0.42, 1.36, 1.02], 0.4, glass, { k: 0 });
        p.pop();
        p.limb([3.7, q * 2.8, 0.7], [-0.6, q * 3.75, 0.7], 0.2, 0.2, glass, { k: 0 });
    }
    p.limb([4.5, -0.6, 0.75], [4.5, 0.6, 0.75], 0.2, 0.2, glass, { k: 0 });
};
const fuse = (s, at) => {
    s.glares.push({ at, size: 2.6, color: lightOf('#ffb040', 0.9) }, { at, size: 5, color: lightOf('#fff0c0', 0.9), rays: 6, thin: 44 });
    s.effects.ball(...at, 0.6, shining('#fff4c8', 1), { n: 10, rows: 7 });
    s.lamps.push({ at, reach: 22, radius: 1, color: lightOf('#ffb040', 2.4) });
};

export const PEOPLE = {
    gi: ['allied', portrait(LOOKS.day), bust(), (s) => {
        const f = new Figure(s.hero), shirt = cloth('#8a8258', { camo: ['#6a6c44', '#a89a6c'] });
        f.head({ turn: 0.16, nod: 0.04 }, () => {
            f.face({ stubble: 0.35, look: [0.1, 0] });
            f.helmet({ camo: ['#5c6840', '#97976a'] });
        });
        f.trunk(shirt, { collar: cloth('#5c5a3c') });
        f.vest();
        f.hold('rifle');
        f.done();
        grassland(s, { unit: 4, trees: 6, near: 60, seed: 4 });
        behind(s, (m) => ALLIED.GAPILE.base(m, {}), { right: 270, back: 1000, k: 5.4 });
    }],
    e2: ['soviet', portrait(LOOKS.morning), bust({ yaw: -26 }), (s) => {
        const f = new Figure(s.hero), coat = cloth('#8a7454', { depth: 0.24 });
        f.head({ turn: -0.12, nod: 0.05 }, () => {
            f.face({ tone: 'tan', stubble: 0.2, brows: '#5a4028', iris: '#6a5a3a', look: [-0.1, 0], brow: 0.2 });
            f.ushanka({ flaps: true });
        });
        f.trunk(coat, { bulk: 1.06, belly: 0.4, collar: HOUSE });
        f.coat();
        f.strap([[3.6, 6, -2], [5.6, 2.2, -5.6], [5.9, -2, -9.4], [4.6, -5.8, -13]], cloth('#c89a48', { gloss: 0.4, depth: 0.6 }), 0.85);
        f.pads({ material: HOUSE, k: 0.86 });
        f.hold('kalashnikov', { dir: [0.4, 0.7, 0.56], at: [7.4, -4.4, -9.4] });
        f.done();
        grassland(s, { unit: 4, trees: 3, seed: 8, side: -1, flowers: 0.1 });
        behind(s, (m) => SOVIET.NAHAND.base(m, {}), { right: -260, back: 900, k: 5.4 });
    }],
    engn: ['neutral', portrait(LOOKS.day, { clouds: { ...LOOKS.day.clouds, seed: 21 } }), bust({ yaw: 24 }), (s) => {
        const f = new Figure(s.hero), shirt = cloth('#4c6c98', { depth: 0.24 }), hair = cloth('#6a4a30', { depth: 0.5 });
        f.head({ turn: 0.06, nod: 0.02 }, (p) => {
            f.face({ tone: 'light', brows: '#6a4a30', iris: '#4a6a4a', look: [0.1, 0], open: 0.6 });
            // moustache and glasses
            for (const q of [1, -1]) {
                p.path([[4.7, 0, -1.8, 0.5], [4.5, q * 1.1, -2.05, 0.46], [3.9, q * 1.9, -2.6, 0.2]], hair, { k: 0.2 });
            }
            f.goggles({ x: 4.75, r: 1.18, glass: shell('#b8e4f0', { gloss: 0.8, mirror: 0.35 }), frame: shell('#2a2c34', { gloss: 0.4 }), strap: BLACK, band: 4.35 });
            const hat = HOUSE_SHELL;
            bowl(p, [-0.6, 0, 2.2], [5.3, 4.6, 4.6], 1.7, hat, { drop: 0, back: -0.1, thick: 0.6, k: 0 });
            p.add((x, y, z) => Math.hypot(Math.max(0, Math.hypot((x - 0.5) / 1.16, y) - 5), z - 1.8) - 0.34, [0.5, 0, 1.8], 7, hat, { k: 0.4 });
            p.box([-0.7, 0, 6.6], [3.4, 0.55, 0.7], 0.4, hat, { k: 0.5 });
        });
        f.trunk(shirt, { collar: shirt, belly: 0.8, bulk: 1.02 });
        // reflecting vest
        const vest = cloth('#e8862a', { gloss: 0.08 }), band = shell('#f4f0dc', { gloss: 0.5 });
        f.s.box([-0.2, 0, -10.4], [5.2, 6.1, 6.6], 2.8, vest, { k: 0.4 });
        for (const q of [1, -1]) {
            f.strap([[-0.4, q * 4.4, -0.6], [4, q * 4, -4], [5.3, q * 3.6, -8], [5.1, q * 3.6, -16]], band, 0.62);
        }
        f.hold('wrench', { at: [6.6, -7.4, -6.4], dir: [0.12, 0.2, 0.97], up: [-0.9, 0.3, 0.1], k: 1.35, hands: 1, glove: cloth('#d8a84c', { gloss: 0.1 }) });
        f.fist(1, [6.4, 6.6, -13], [0, 1, 0], [0.3, 0.2, 1], { glove: cloth('#d8a84c', { gloss: 0.1 }) });
        f.done();
        base(s, { unit: 5, color: '#a89c88' });
        behind(s, (m) => ALLIED2.GACNST.base(m, {}), { right: -170, back: 900, k: 4.6 });
    }],
    shk: ['soviet', portrait(LOOKS.night), bust({ yaw: -24, top: 77, wide: 13 }), (s) => {
        const f = new Figure(s.hero), suit = shell('#66708a', { gloss: 0.4 }), dark = shell('#3a4154', { gloss: 0.35 }), copper = shell('#d08a48', { gloss: 0.6 });
        f.head({ turn: -0.1, nod: 0.08, k: 0.86 }, (p, m) => {
            f.dome({ material: suit, visor: shell('#58c8f4', { emit: 0.42 }), window: [0.1, 2.7, 0.8], crest: HOUSE_SHELL });
            for (const q of [1, -1]) {
                p.push().move(0.2, q * 4.9, 0).rotX(HALF);
                p.add((x, y, z) => Math.max(Math.hypot(x, y) - 1.7, Math.abs(z) - 0.6) - 0.15, [0, 0, 0], 2.2, dark, { k: 0.1 });
                p.pop();
                m.rod([3.4, q * 2.4, -3.6], [2, q * 3.8, -5.6], 0.7, T.copper, { n: 10 });
            }
        });
        f.trunk(dark, { bulk: 1.34, wrinkle: [0.15, 0.4], collar: suit });
        f.s.box([1.8, 0, -6.4], [4.8, 6.6, 4.2], 2.4, HOUSE_SHELL, { k: 0.3 });
        f.s.box([1.6, 0, -13.6], [5, 6, 3], 1.6, suit, { k: 0.3 });
        f.pads({ material: suit, k: 1.4, rim: copper, z: -2.6 });
        const balls = f.coils();
        const left = [8.4, 9.6, 1.4], right = [8.6, -7.6, -10.4];
        f.fist(1, left, [0.2, 1, 0], [-0.4, 0, -1], { glove: dark, k: 1.35, fore: suit, pole: [-0.1, 1, -0.8] });
        f.fist(-1, right, [0, 1, 0.1], [0.1, -0.2, -1], { glove: dark, k: 1.35, fore: suit });
        f.done();
        const up = (p) => [p[0], p[1], p[2] + 62];
        arc(s, up([9.4, 9.6, 3.6]), balls[1], { r: 0.22, seed: 3, forks: 4, amp: 0.2, lamp: 0.4 });
        arc(s, up([9.4, 9.6, 3.6]), balls[0], { r: 0.2, seed: 8, forks: 3, amp: 0.16, lamp: 0.3 });
        arc(s, up([9.6, -7.6, -8.4]), up([9.4, 9.6, 3.2]), { r: 0.22, seed: 5, forks: 4, amp: 0.12, lamp: 0.4 });
        grassland(s, { unit: 4, trees: 5, seed: 6 });
        behind(s, (m) => SOVIET.NATSLA.base(m, {}), { right: 190, back: 620, k: 5 });
    }],
    jjet: ['allied', portrait({ ...LOOKS.day, ranges: [], clouds: { ...LOOKS.day.clouds, seed: 5, count: 9, low: -14, high: 10, size: 8 } }), bust({ yaw: 30, pitch: -7, top: 76, low: 49, wide: 13 }), (s) => {
        s.hero.push().move(0, 0, 60).rotY(0.16).rotX(0.12).move(0, 0, -60);
        const f = new Figure(s.hero), suit = cloth('#dcd6c4', { depth: 0.16 });
        f.head({ turn: 0.12, nod: -0.06 }, (p) => {
            f.face({ look: [0.1, 0] });
            f.helmet({ material: HOUSE_SHELL, band: shell('#f0ece0', { gloss: 0.3 }), rim: 1.2 });
            f.goggles({ glass: shell('#ffb24a', { gloss: 0.8, mirror: 0.4 }), r: 1.3, x: 4.4 });
            for (const q of [1, -1]) {
                p.ball([-0.4, q * 4.2, 0.2], [1.6, 0.7, 1.8], BLACK, { k: 0.1 });
            }
        });
        f.trunk(suit, { collar: shell('#f0ece0', { gloss: 0.2 }) });
        f.s.box([0.2, 0, -6.6], [4.7, 5.6, 3.8], 2, HOUSE_SHELL, { k: 0.3 });
        for (const q of [1, -1]) {
            f.strap([[-1.4, q * 4.6, 0.2], [3, q * 4.4, -2.6], [5.2, q * 3.4, -7], [4.4, q * 4.4, -13]], LEATHER, 0.6);
        }
        f.pads({ material: shell('#f0ece0', { gloss: 0.25 }), k: 0.95 });
        const nozzles = f.jetpack();
        const w = f.hold('rotary', { at: [7, -4.6, -8.6], dir: [0.86, 0.42, 0.1], up: [0, 0, 1] });
        f.done();
        const muzzle = s.hero.tf([w.muzzle[0], w.muzzle[1], w.muzzle[2] + 62]);
        flash(s, muzzle, s.hero.tn([0.86, 0.42, 0.1]), 2.4, { seed: 4 });
        s.hero.pop();
        for (const n of nozzles) {
            jet(s, n, [-0.2, 0, -1], 2, 17, { colors: ['#ff7a1c', '#ffc23c', '#fff8d0'], lamp: 0.6 });
        }
    }],
    yuri: ['soviet', portrait(MIND), bust({ yaw: -22, top: 75, low: 52.5 }), (s) => {
        const f = new Figure(s.hero), coat = cloth('#3e3c50', { depth: 0.2 }), metal = shell('#b8bcc8', { gloss: 0.6 }), hair = cloth('#2c2428', { depth: 0.4 });
        f.head({ turn: -0.12, nod: 0.12 }, (p, m) => {
            f.face({ tone: 'pale', brows: '#2c2428', brow: 0.9, glow: '#e8a0ff', open: 0.42 });
            p.path([[4.3, 0, -3.6, 0.5], [4.2, 0, -5, 0.42], [3.8, 0, -6, 0.2]], hair, { k: 0.3 });
            for (const q of [1, -1]) {
                p.path([[4.7, q * 0.3, -1.95, 0.24], [4.1, q * 1.35, -2.5, 0.22], [3.7, q * 1.6, -3.6, 0.2]], hair, { k: 0.1 });
                // device at the temples
                p.path([[-3.4, q * 3.2, 3.6, 0.34], [0, q * 4.25, 2.6, 0.4], [2.2, q * 3.4, 2.5, 0.36]], metal, { k: 0.1 });
                m.ball(0.2, q * 4.4, 2.6, 0.95, glow('#ff7ae0', 1), { n: 14, rows: 8 });
            }
            p.path([[-3.6, 0, 5.4, 0.5], [-0.4, 0, 6.5, 0.55], [2.6, 0, 5, 0.4]], metal, { k: 0.1 });
            m.ball(0, 0, 7.1, 0.9, glow('#ff7ae0', 1), { n: 14, rows: 8 });
        });
        f.trunk(coat, { bulk: 0.98 });
        // stand-up collar
        const { s: p } = f;
        for (const q of [1, -1]) {
            p.path([[-3.4, q * 1.5, 0.6, 0.9], [-1, q * 4, 0.6, 0.9], [2, q * 2.9, -1.2, 0.8]], HOUSE, { k: 0.4 });
        }
        f.coat({ lapel: HOUSE });
        f.open(-1, [4.2, -7.6, 4.4], [0.06, 0.3, 1], [-0.2, 0.95, -0.1], { glove: f.flesh, spread: 0.2, bend: 0.5 });
        f.fist(1, [6, 5.4, -13], [0, 1, 0], [0.6, 0, 0.8], { glove: BLACK });
        f.done();
        rings(s, [-3, 0, 69.6], [8.4, 10.6, 13.2], '#e890ff', { thick: 0.17 });
        s.lamps.push({ at: [10, -12, 72], reach: 34, radius: 2, color: lightOf('#d880ff', 2) });
    }],
    yurp: ['soviet', portrait(BLOOD), bust({ yaw: 8, pitch: -3, top: 76, low: 51.5, wide: 13 }), (s) => {
        const f = new Figure(s.hero), robe = cloth('', { house: true, depth: 0.2 }), gold = shell('#e2b04c', { gloss: 0.6 }), hair = cloth('#2c2428', { depth: 0.4 });
        f.head({ turn: 0, nod: 0.1 }, (p, m) => {
            f.face({ tone: 'grey', brows: '#2c2428', brow: 1, glow: '#ffd060', open: 0.4 });
            p.path([[4.3, 0, -3.6, 0.6], [4.4, 0, -5.2, 0.5], [3.9, 0, -6.8, 0.2]], hair, { k: 0.3 });
            for (const q of [1, -1]) {
                p.path([[4.7, q * 0.3, -1.95, 0.24], [4.1, q * 1.35, -2.5, 0.22], [3.7, q * 1.7, -3.8, 0.2]], hair, { k: 0.1 });
                p.path([[-2, q * 3.8, 1.2, 0.7], [1, q * 4.2, 2.6, 0.55], [3.2, q * 2.6, 3.4, 0.4], [4, 0, 3.9, 0.4]], gold, { k: 0.2 });
                m.push().move(-0.4, q * 4.4, 1.6).rotX(-q * HALF);
                m.lathe(0, 0, [[1.5, -0.2], [1.5, 0.9], [1.1, 1.3]], T.gun, { n: 20, open: true });
                m.ball(0, 0, 1.1, 1, glow('#ffd060', 1), { n: 16, rows: 9 });
                m.pop();
                m.pipe([[-0.6, q * 4.6, 0.6], [-1.4, q * 5.4, -2.4], [-2.4, q * 4.6, -5]], 0.42, T.gunLight, { n: 9 });
            }
            m.ball(4.2, 0, 4, 0.7, glow('#ff5a4a', 1), { n: 14, rows: 8 });
        });
        f.trunk(robe, { bulk: 1.12 });
        const { s: p } = f, lining = cloth('#3a1c30', { depth: 0.2 });
        // tall collar with a golden rim and heavy shoulders
        for (const q of [1, -1]) {
            p.path([[-3.6, q * 2, 3.8, 0.7], [-2.6, q * 5.4, 4.4, 0.7], [0.4, q * 6, 1.4, 0.7], [3.4, q * 3.2, -2.4, 0.6]], gold, { k: 0.3 });
            p.path([[-3.4, q * 2, 1.6, 1.4], [-2, q * 4.8, 1.8, 1.3], [0.6, q * 5, -0.6, 1.1], [3, q * 2.8, -3, 0.8]], lining, { k: 0.6 });
        }
        f.pads({ material: gold, k: 1.16, z: -2.8 });
        p.path([[5, 0, -4, 0.7], [5.4, 0, -14, 0.7]], gold, { k: 0.1 });
        for (const q of [1, -1]) {
            f.open(q, [8.4, q * 10.4, -1.6], [0.1, q * 0.36, 1], [1, 0, 0.1], { glove: f.flesh, spread: 0.3 });
        }
        f.done();
        for (const q of [1, -1]) {
            const at = [10.2, q * 10.6, 62];
            s.lamps.push({ at, reach: 26, radius: 2, color: lightOf('#ff8a5a', 2) });
            rings(s, at, [3, 4.8], '#ffb070', { thick: 0.14 });
        }
    }],
    ivan: ['soviet', portrait(LOOKS.sunset, { ranges: [] }), bust({ yaw: -30, top: 76.4, low: 51.5, wide: 12.5, side: -1.4 }), (s) => {
        const f = new Figure(s.hero), coat = cloth('#7c5c40', { depth: 0.3 }), fur = cloth('#c8b492', { depth: 0.6 });
        f.head({ turn: 0.1, nod: 0.06, tilt: -0.14 }, (p) => {
            f.face({ tone: 'light', stubble: 0.55, brows: '#8a4a20', iris: '#3a8a4a', open: 0.95, brow: -0.9, beard: '#7a4424', laughing: true });
            laugh(p);
            f.ushanka({ fur: '#5a4a3c', flaps: true, badge: false });
            f.goggles({ z: 3.3, x: 5, glass: shell('#6ad06a', { gloss: 0.7, mirror: 0.3 }), r: 1.25, band: 5 });
        });
        f.trunk(coat, { bulk: 1.05, belly: 0.6, collar: fur });
        f.coat({ lapel: fur });
        const h = f.hold('dynamite', { at: [6.4, -12.4, 1.4], dir: [0.1, -0.2, 0.97], up: [1, 0, 0], hands: 1, k: 0.9 });
        f.fist(1, [8, 5.4, -9.4], [0, 1, 0.2], [0.2, 0, -1]);
        f.m.push().move(8.6, 5.6, -6.4).rotZ(-0.5).rotY(HALF);
        ARMS.clock(f.m, 3);
        f.m.pop();
        f.done();
        fuse(s, [h.end[0], h.end[1], h.end[2] + 62]);
        blast(s, s.place(64, 190).concat(70), 28, { seed: 4, lamp: 0.5, target: s.stage });
        grassland(s, { unit: 4, trees: 0, seed: 3, flowers: 0 });
    }],
    ivnc: ['allied', portrait(CHRONO), bust({ yaw: 26, top: 76, low: 51.5, wide: 12 }), (s) => {
        const f = new Figure(s.hero), coat = cloth('#7c5c40', { depth: 0.3 }), fur = cloth('#c8b492', { depth: 0.6 });
        f.head({ turn: -0.04, nod: 0.06, tilt: 0.12 }, (p) => {
            f.face({ tone: 'light', stubble: 0.55, brows: '#8a4a20', iris: '#3a8a4a', open: 0.9, brow: -0.8, beard: '#7a4424', laughing: true });
            laugh(p);
            f.ushanka({ fur: '#5a4a3c', flaps: true, badge: false });
            f.goggles({ glass: shell('#8ce8ff', { emit: 0.35, gloss: 0.7 }), r: 1.3, x: 4.4 });
        });
        f.trunk(coat, { bulk: 1.05, belly: 0.6, collar: fur });
        f.coat({ lapel: HOUSE });
        f.chrono();
        const h = f.hold('dynamite', { at: [8.4, -5, -6.4], dir: [-0.1, 0.5, 0.86], up: [1, 0, 0], hands: 1 });
        f.fist(1, [7.4, 7.4, -12], [0, 1, 0.2], [0.4, 0, 1]);
        f.done();
        fuse(s, [h.end[0], h.end[1], h.end[2] + 62]);
        rings(s, [-14, 0, 70], [17, 19.4], '#8ce8ff', { turn: 14, thick: 0.4 });
    }],
    deso: ['soviet', portrait({ ...LOOKS.storm, low: '#c8d86c', middle: '#6c8a4a', top: '#24402c', fill: '#7ca060', rim: { side: 150, up: 20, color: '#b8ff50', power: 1.6 }, clouds: { ...LOOKS.storm.clouds, tones: ['#24382a', '#3c5836', '#6a8a44', '#a4c45c'] }, ranges: [{ kind: 'peaks', height: 6.5, scale: 0.15, lit: '#5a7444', shade: '#42593a' }], haze: { color: '#9ab05c' } }), bust({ yaw: 30, top: 76, low: 50.5, wide: 12.5 }), (s) => {
        const f = new Figure(s.hero), suit = cloth('#8a8c54', { depth: 0.2, gloss: 0.12 }), dark = shell('#3c4234', { gloss: 0.3 });
        f.head({ turn: 0.1, nod: 0.08 }, () => {
            f.dome({ material: shell('#6a7248', { gloss: 0.3 }), visor: shell('#b4ff4a', { emit: 0.6 }), window: [0.6, 2.9, 1.5], crest: HOUSE_SHELL, mask: dark, k: 0.98 });
        });
        f.trunk(suit, { bulk: 1.18, collar: dark, wrinkle: [0.7, 0.3] });
        f.vest({ base: cloth('#4c5238'), plate: HOUSE_SHELL, pouches: cloth('#3c4234') });
        f.pads({ material: HOUSE_SHELL, k: 1.14, rim: dark });
        for (const q of [1, -1]) {
            f.m.push().move(-6.6, q * 3.6, -11);
            f.m.lathe(0, 0, [[2.7, 0], [2.9, 0.6], [2.9, 13], [2, 15], [0.8, 15.4], [0.8, 17]], T.olivePlain, { n: 20, open: true, bands: [T.gun, T.olivePlain, T.gun, T.gun, T.brass] });
            f.m.cyl(0, 0, 4, 9, 3, 3, glow('#a8ff3c', 0.8), { n: 20 });
            f.m.pop();
        }
        const w = f.hold('radiation', { at: [7.6, -5, -8.6], dir: [0.84, 0.5, 0.2], up: [0, 0, 1], glove: dark });
        f.done();
        const from = [w.muzzle[0], w.muzzle[1], w.muzzle[2] + 62];
        beam(s, from, from.map((v, i) => v + [0.84, 0.5, 0.2][i] * 60), 0.42, { color: '#a4ff3a', core: '#f4ffd0', lamp: 0.5 });
        desert(s, { unit: 4, seed: 4, rocks: 6, tones: ['#4a5a2c', '#5e7034', '#768a3c', '#92a848', '#b2c858', '#d8ee7a'] });
    }],
    cleg: ['allied', portrait(CHRONO, { swirl: { ...CHRONO.swirl, side: -10, up: 4 } }), bust({ yaw: 32, top: 76, low: 50.5, wide: 12.5 }), (s) => {
        const f = new Figure(s.hero), suit = shell('#e2ded0', { gloss: 0.3 }), dark = cloth('#4a5468', { gloss: 0.2 });
        f.head({ turn: 0.1, nod: 0.02 }, () => {
            f.dome({ material: suit, visor: shell('#3aa8e8', { gloss: 0.8, mirror: 0.35, emit: 0.12 }), window: [1.1, 3.2, 2.1], crest: HOUSE_SHELL });
        });
        f.trunk(dark, { bulk: 1.1, wrinkle: [0.3, 0.4], collar: suit });
        f.s.box([1.2, 0, -6.4], [4.3, 5.8, 3.8], 2.2, suit, { k: 0.3 });
        f.s.box([5.3, 0, -5.8], [0.6, 2.4, 1.1], 0.5, HOUSE_SHELL, { k: 0 });
        f.s.box([1, 0, -13.4], [4.4, 5, 2.6], 1.4, suit, { k: 0.3 });
        f.pads({ material: suit, k: 1.16, rim: HOUSE_SHELL });
        f.chrono();
        const w = f.hold('neutron', { at: [7, -4.6, -8.6], dir: [0.66, 0.66, 0.36], glove: dark, fore: suit });
        f.done();
        const m = [w.muzzle[0], w.muzzle[1], w.muzzle[2] + 62];
        rings(s, [-16, 0, 68], [18, 20.4], '#8ce8ff', { turn: 20, thick: 0.4 });
        s.glares.push({ at: m, size: 3.4, color: lightOf('#7ce4ff', 0.6) }, { at: m, size: 6, color: lightOf('#ffffff', 0.4), rays: 6, thin: 60 });
    }],
    spy: ['allied', portrait({ ...LOOKS.dusk, ranges: [{ kind: 'city', height: 11, scale: 0.5, lit: '#3c3a72', shade: '#2c2a5c', cap: '#ffd884', windows: 0.45 }] }), bust({ yaw: 30, top: 77, low: 53, wide: 10.5 }), (s) => {
        const f = new Figure(s.hero), jacket = cloth('#30344a', { depth: 0.22, gloss: 0.08 }), hat = cloth('#3a3e54', { depth: 0.2 }), white = cloth('#f0ece0', { depth: 0.1 });
        f.head({ turn: 0.14, nod: 0.1 }, (p) => {
            f.face({ tone: 'light', brows: '#3a2a20', iris: '#4a8ab8', brow: 0.35, look: [0.2, 0] });
            bowl(p, [-0.5, 0, 2.6], [4.7, 4, 4.4], 2.2, hat, { k: 0.2 });
            p.add((x, y, z) => Math.hypot(Math.max(0, Math.hypot(x / 1.12, y) - 6), z - 2.5 - Math.abs(y) * 0.12 + (x > 3 ? (x - 3) * 0.24 : 0)) - 0.34, [0, 0, 2.5], 8, hat, { k: 0.5 });
            p.limb([4.4, 0, 6.6], [-4, 0, 7], 1.2, 1.2, hat, { cut: true, k: 1 });
            p.ring([-0.5, 0, 3.2], 4.35, 0.5, HOUSE, { squash: 0.9, k: 0 });
        });
        f.trunk(jacket, { bulk: 0.98 });
        const { s: p } = f;
        p.push().move(3.5, 0, -6).rotY(-0.12);
        p.box([0, 0, 0], [0.9, 2.7, 5.4], 0.8, white, { k: 0.4 });
        p.pop();
        for (const q of [1, -1]) {
            // collar, lapels and bow tie
            p.path([[1.9, q * 2.4, 0.3, 0.6], [3.7, q * 0.9, -1.3, 0.5]], white, { k: 0.1 });
            p.path([[0.8, q * 3.9, 0, 0.7], [3.8, q * 3.5, -4, 1], [5.2, q * 0.9, -11, 0.5]], shell('#262a40', { gloss: 0.3 }), { k: 0.1 });
            p.path([[4.7, q * 0.3, -1.9, 0.34], [4.5, q * 1.7, -1.8, 0.78]], HOUSE, { k: 0.05 });
        }
        p.ball([4.8, 0, -1.9], 0.46, HOUSE, { k: 0 });
        for (const z of [-4.4, -6.8]) {
            p.ball([4.9, 0, z], 0.26, shell('#2a2c3a'), { k: 0 });
        }
        const gun = { at: [6.6, -6.6, -5.4], dir: [0.14, -0.12, 0.98], up: [-1, 0, 0.1] };
        f.hold('pistol', { ...gun, hands: 1, glove: BLACK, options: { long: 8 } });
        aimed(f.m, gun.at, gun.dir, gun.up, (m) => {
            m.push().move(8.4, 0, 1.9).rotY(HALF);
            m.lathe(0, 0, [[0.4, 0], [1, 0.3], [1, 8.6], [0.4, 8.8]], T.gun, { n: 16, open: true });
            m.pop();
        });
        f.done();
        base(s, { unit: 5, color: '#5a5a78', lines: 0 });
    }],
    ccom: ['allied', portrait({ ...CHRONO, low: '#4a6ac8', middle: '#2a3490', top: '#120c40', swirl: { ...CHRONO.swirl, color: '#a8b8ff', side: 12 } }), bust({ yaw: -28, top: 76, low: 51, wide: 12 }), (s) => {
        const f = new Figure(s.hero), suit = cloth('#39405a', { depth: 0.24, gloss: 0.1 });
        f.head({ turn: -0.1, nod: 0.04 }, (p) => {
            f.face({ tone: 'light', brows: '#2a2a34', stubble: 0.3 });
            f.helmet({ material: shell('#48506e', { gloss: 0.25 }), band: HOUSE, rim: 1.6 });
            f.goggles({ glass: shell('#8cf0ff', { emit: 0.5, gloss: 0.6 }), r: 1.3, x: 4.4 });
        });
        f.trunk(suit, { collar: suit, bulk: 1.04 });
        f.vest({ base: cloth('#2c3248'), plate: HOUSE, pouches: cloth('#48506e') });
        f.pads({ material: HOUSE_SHELL, k: 0.95 });
        f.chrono({ color: '#9cc4ff' });
        f.hold('submachine', { dir: [0.4, 0.74, 0.5], at: [7, -3.8, -8.8], glove: BLACK });
        f.done();
        rings(s, [-16, 0, 68], [16, 18.4], '#a8ccff', { turn: -16, thick: 0.4 });
    }],
    psic: ['allied', portrait({ ...MIND, low: '#d85a9a', middle: '#7a2a80', top: '#26083c' }), bust({ yaw: 30, top: 76, low: 51, wide: 12 }), (s) => {
        const f = new Figure(s.hero), suit = cloth('#4a4060', { depth: 0.24, gloss: 0.1 }), metal = shell('#9aa0b4', { gloss: 0.55 });
        f.head({ turn: 0.08, nod: 0.06 }, (p, m) => {
            f.face({ tone: 'tan', brows: '#2a2a34', stubble: 0.35, brow: 0.6 });
            f.helmet({ material: metal, band: null, rim: 0.9, chin: false });
            p.add((x, y, z) => {
                const q = (Math.hypot((x + 0.3) / 5.5, y / 4.7, (z - 0.7) / 5.6) - 1) * 5;
                return x < 1 ? 9 : Math.max(Math.abs(q - 0.1) - 0.3, Math.hypot(Math.max(Math.abs(y) - 3, 0), Math.max(Math.abs(z - 0.5) - 0.5, 0)) - 0.35);
            }, [2.4, 0, 0.5], 6, shell('#e88aff', { emit: 0.6 }), { k: 0 });
            for (const q of [1, -1]) {
                m.push().move(-1, q * 4.4, 2.6).rotX(-q * 0.5);
                m.lathe(0, 0, [[1.1, 0], [0.8, 2.4], [0.3, 5]], T.gun, { n: 14, open: true });
                m.ball(0, 0, 5.4, 0.8, glow('#f0a0ff', 1), { n: 12, rows: 8 });
                m.pop();
            }
        });
        f.trunk(suit, { bulk: 1.04, collar: metal });
        f.vest({ base: cloth('#33294a'), plate: HOUSE_SHELL, pouches: cloth('#5c5078') });
        f.pads({ material: metal, k: 1 });
        f.open(1, [7.4, 11.6, -3.4], [0.4, 0.3, 0.9], [0.6, -0.5, 0.5], { glove: cloth('#2c2440'), spread: 0.32 });
        f.hold('dynamite', { at: [7.6, -5.4, -9.4], dir: [0.1, 0.9, 0.42], up: [1, 0, 0], hands: 1, glove: cloth('#2c2440'), options: { fuse: false }, k: 0.8 });
        f.done();
        const at = [11, 12.2, 63];
        s.effects.ball(...at, 1.1, shining('#ffe4ff', 1), { n: 18, rows: 12 });
        rings(s, at, [2.4, 3.8, 5.4], '#f090ff', { thick: 0.12 });
        s.lamps.push({ at, reach: 26, radius: 2, color: lightOf('#e070ff', 1.6) });
        s.glares.push({ at, size: 4.4, color: lightOf('#e070ff', 0.5) });
    }],
    snip: ['allied', portrait(LOOKS.day, { haze: { color: '#b8d890', from: 3, to: 22, most: 0.82 } }), bust({ yaw: 52, top: 74.6, low: 50, wide: 16, side: -8.5 }), (s) => {
        const f = new Figure(s.hero), shirt = cloth('#6f7a48', { camo: ['#4c5a34', '#98985c', '#5c4c34'] }), hat = cloth('#66734a', { camo: ['#48552f', '#8c8c58'] });
        f.head({ turn: 0.06, nod: 0.16, tilt: 0.2 }, (p) => {
            f.face({ tone: 'light', brows: '#4a3a24', iris: '#4a7a4a', brow: 0.6, open: 0.36, stubble: 0.3 });
            bowl(p, [-0.6, 0, 2.2], [5, 4.3, 3.9], 1.9, hat, { k: 0.2 });
            p.add((x, y, z) => Math.hypot(Math.max(0, Math.hypot(x / 1.05, y) - 6.6), z - 2 + Math.hypot(x, y) * 0.1) - 0.36, [0, 0, 1.6], 8, hat, { k: 0.5, wrinkle: [0.5, 0.6] });
            p.ring([-0.6, 0, 2.9], 4.55, 0.4, HOUSE, { squash: 0.9, k: 0 });
        });
        f.trunk(shirt);
        // scarf
        for (const [z, r] of [[-0.4, 3.4], [0.9, 3]]) {
            f.s.push().move(-0.2, 0, z).rotY(0.3).rotX(z * 0.08);
            f.s.ring([0, 0, 0], r, 0.95, HOUSE, { k: 0.4, squash: 1.1, wrinkle: [0.5, 0.8] });
            f.s.pop();
        }
        f.strap([[1.4, 5.4, -0.8], [4.8, 1.4, -6], [4.4, -4, -12]], LEATHER, 0.5);
        f.hold('sniper', { at: [5.4, -3.8, -1], dir: [0.98, 0.16, 0.02], up: [0, 0.16, 1], glove: cloth('#4c4a34') });
        f.done();
        forest(s, { unit: 3, count: 22, seed: 5 });
    }],
    tany: ['allied', portrait(LOOKS.sunset), bust({ yaw: 24, top: 76, low: 51.5, wide: 11.5 }), (s) => {
        const f = new Figure(s.hero), hair = cloth('#7a3a1c', { depth: 0.5, gloss: 0.25 });
        f.head({ turn: 0.1, nod: 0.02, tilt: 0.06 }, (p) => {
            f.face({ female: true, tone: 'light', lips: '#c83c3c', iris: '#3a8a5a', brows: '#5a2c18', open: 0.5, look: [0.14, -0.04], brow: 0.1 });
            bowl(p, [-1, 0, 1.9], [4.9, 4.1, 4.6], 1.4, hair, { drop: 0.42, back: 0.62, k: 0.2, wrinkle: [0.4, 0.8] });
            // fringe and strands beside the face
            f.tuft([[2, 1.2, 5.6, 1.1], [3.7, 2.4, 4.2, 0.8], [3.2, 3.5, 1.8, 0.3]], hair);
            f.tuft([[2, 0.6, 5.8, 1.1], [3.9, -1, 4.7, 0.8], [3.5, -2.9, 3, 0.3]], hair);
            for (const q of [1, -1]) {
                f.tuft([[-0.6, q * 3.5, 3.4, 1.5], [0.2, q * 4, 0, 1.45], [0.2, q * 3.9, -3.4, 1.2], [0.9, q * 3.3, -6, 0.3]], hair);
                f.tuft([[1.9, q * 3.3, 3.4, 0.7], [2.3, q * 3.7, 0.4, 0.55], [2, q * 3.4, -2.6, 0.2]], hair);
            }
            f.tuft([[-4.6, 0, 3, 1.5], [-7, 1.6, 3.4, 1.9], [-8.4, 3.6, 0, 1.7], [-8, 5, -4.6, 1.1], [-7.4, 5, -7.4, 0.3]], hair);
            p.ring([-5.4, 0.5, 3.2], 1.3, 0.4, HOUSE, { k: 0 });
        });
        const top = HOUSE;
        f.trunk(f.flesh, { female: true, wrinkle: [0, 1] });
        const { s: p } = f;
        p.ball([-0.4, 0, -11.4], [4.5, 5.2, 7.2], top, { k: 0.4, wrinkle: [0.4, 0.5] });
        for (const q of [1, -1]) {
            p.ball([2.9, q * 2.6, -7.7], 2.86, top, { k: 0.6 });
            p.path([[3.4, q * 2.9, -5.4, 0.8], [1.4, q * 3.5, -1.6, 0.7], [-1.4, q * 3.4, -0.9, 0.7]], top, { k: 0.3 });
        }
        f.strap([[1.8, 1.8, 0.2], [4, 0.5, -3.4]], shell('#c8ccd0', { gloss: 0.6 }), 0.14);
        f.strap([[1.8, -1.6, 0.2], [4, 0.1, -3.4]], shell('#c8ccd0', { gloss: 0.6 }), 0.14);
        p.box([4.5, 0.3, -4.2], [0.2, 0.55, 0.9], 0.2, shell('#d8dce0', { gloss: 0.7 }), { k: 0 });
        const glove = cloth('#3a2c28', { gloss: 0.12 });
        f.hold('pistol', { at: [8, -6.6, -4.4], dir: [0.1, -0.12, 0.98], up: [-1, 0, 0.1], hands: 1, glove, sleeve: f.flesh });
        f.hold('pistol', { at: [8, 6.4, -4.4], dir: [0.1, 0.24, 0.96], up: [-1, 0, 0.1], hands: 1, hand: 1, poles: [[-0.4, 1, -0.8]], glove, sleeve: f.flesh });
        f.done();
        blast(s, s.place(-52, 190).concat(66), 26, { seed: 9, lamp: 0.4, target: s.stage });
        blast(s, s.place(70, 260).concat(60), 24, { seed: 12, lamp: 0.4, target: s.stage, star: false });
        grassland(s, { unit: 4, trees: 0, seed: 7, flowers: 0 });
    }],
    flkt: ['soviet', portrait(LOOKS.day, { clouds: { ...LOOKS.day.clouds, seed: 14 } }), bust({ yaw: -32, pitch: -4, top: 78, low: 51, wide: 12.5, side: 1.5 }), (s) => {
        const f = new Figure(s.hero), coat = cloth('#7c7c74', { depth: 0.24 });
        f.head({ turn: -0.1, nod: -0.08 }, (p, m) => {
            f.face({ tone: 'tan', stubble: 0.6, brows: '#3a2a20', iris: '#6a5a3a', brow: 0.5 });
            f.helmet({ material: shell('#76808a', { gloss: 0.2 }), band: null, rim: 1.5, size: 1.03 });
            const hair = cloth('#4a3424', { depth: 0.5 });
            for (const q of [1, -1]) {
                p.path([[4.7, 0, -1.8, 0.44], [4.5, q * 1.1, -2.1, 0.42], [3.8, q * 2, -2.9, 0.2]], hair, { k: 0.2 });
            }
            m.push().move(4.75, 0, 3.6).rotY(HALF - 0.35).rotZ(Math.PI);
            star(m, 0, 0, 0.1, 1.5, T.red);
            m.pop();
        });
        f.trunk(coat, { bulk: 1.12, belly: 0.4, collar: HOUSE });
        f.vest({ base: cloth('#5a5a54'), plate: HOUSE, pouches: LEATHER });
        f.pads({ material: HOUSE_SHELL, k: 0.95 });
        const w = f.hold('flak', { at: [6.8, -5, -9.4], dir: [0.5, 0.52, 0.68], up: [-0.6, 0, 0.7], k: 1.04 });
        f.done();
        flash(s, [w.muzzle[0], w.muzzle[1], w.muzzle[2] + 62], [0.5, 0.52, 0.68], 1.9);
        for (const [right, back, up, r] of [[-150, 480, 230, 17], [30, 640, 330, 15], [170, 520, 200, 15], [-60, 700, 190, 12]]) {
            const [x, y] = s.place(right, back);
            smoke(s.stage, [[x, y, up, r], [x + 4, y + 4, up + 6, r * 1.2]], { kind: 'dark', heat: 0.55, seed: back });
        }
        grassland(s, { unit: 4, trees: 0, seed: 8 });
    }],
    trst: ['soviet', portrait(LOOKS.desert), bust({ yaw: 26, top: 75.4, low: 51, wide: 11.5 }), (s) => {
        const f = new Figure(s.hero), shirt = cloth('#b8a884', { depth: 0.24 }), band = HOUSE, hair = cloth('#2c2224', { depth: 0.6 });
        f.head({ turn: 0.06, nod: 0.04 }, (p) => {
            f.face({ tone: 'tan', stubble: 0.95, brows: '#2c2224', beard: '#2c2224' });
            for (const q of [1, -1]) {
                p.path([[0.6, q * 3.1, -2.2, 0.7], [2.6, q * 1.9, -4, 0.9], [3.6, 0, -4.3, 0.9]], hair, { k: 0.5, wrinkle: [0.4, 1.6] });
                p.path([[4.7, 0, -1.85, 0.34], [4.2, q * 1.5, -2.5, 0.34], [3.4, q * 1.9, -3.8, 0.4]], hair, { k: 0.2, wrinkle: [0.2, 1.6] });
            }
            shades(p);
            bowl(p, [-0.8, 0, 2], [5, 4.2, 4.3], 1.8, band, { k: 0.1, back: 0.2, wrinkle: [0.4, 0.7] });
            f.tuft([[-4.6, 1.4, 1.4, 0.9], [-6.4, 3.4, 0, 0.8], [-7, 4.6, -3, 0.5]], band);
        });
        f.trunk(shirt, { collar: shirt });
        const { s: p } = f;
        p.box([-0.2, 0, -10], [4.9, 5.6, 5.4], 2.6, cloth('#5a4a34'), { k: 0.4 });
        for (let i = 0; i < 6; i++) {
            f.m.push().move(5.6 - Math.abs(i - 2.5) * 0.3, (i - 2.5) * 1.85, -13);
            f.m.lathe(0, 0, [[0.02, 0], [0.85, 0], [0.85, 7], [0.02, 7]], T.red, { n: 14, open: true });
            f.m.cyl(0, 0, 2.2, 4.4, 0.9, 0.9, T.whitePlain, { n: 14 });
            f.m.pop();
        }
        f.m.pipe([[5.6, -4, -5.8], [6.6, -2, -4.6], [6.2, 1, -5.6], [6.8, 3, -4.4], [6, 7, -3]], 0.18, T.red, { n: 6 });
        f.m.pipe([[5.6, 4, -5.8], [6.6, 1, -4.8], [6.2, -2, -5.4]], 0.18, T.black, { n: 6 });
        // detonator
        f.fist(1, [8, 10.4, -0.6], [0.05, 0.1, 1], [-0.2, 1, 0], { glove: f.flesh });
        f.m.push().move(8, 10.4, -0.6);
        f.m.lathe(0, 0, [[0.8, -3], [0.8, 2.6], [1.05, 2.7], [1.05, 3.4]], T.gun, { n: 16 });
        f.m.cyl(0, 0, 3.4, 4.4, 0.6, 0.6, T.red, { n: 14 });
        f.m.pop();
        f.fist(-1, [6.8, -6.4, -13], [0, 1, 0], [0.6, 0, 0.8], { glove: f.flesh });
        f.done();
        s.glares.push({ at: [8, 10.4, 65.8], size: 2.6, color: lightOf('#ff4a2a', 0.8) });
        desert(s, { unit: 4, seed: 7, rocks: 10 });
    }],
    seal: ['allied', portrait(LOOKS.night, { disc: { side: -9, up: 6, size: 3.4, color: '#eaf0ff', halo: 5, strength: 0.5, moon: true } }), bust({ yaw: 28, top: 75, low: 51.5, wide: 11 }), (s) => {
        const f = new Figure(s.hero), suit = cloth('#3c4660', { depth: 0.24, gloss: 0.18 });
        f.head({ turn: 0.12, nod: 0.05 }, (p) => {
            f.face({ tone: 'light', brows: '#2a2a34', iris: '#5aa0d0', stubble: 0.2, brow: 0.7, open: 0.3, ears: false });
            // tight hood with the diving mask pushed up
            p.add((x, y, z) => {
                const q = Math.hypot((x + 0.5) / 5, y / 4.15, (z - 1) / 5.2), hole = Math.hypot(y / 3.2, (z + 0.9) / 3.5) - 1;
                return x > 1.6 ? Math.max((q - 1) * 4.2, -hole * 3) : (q - 1) * 4.2;
            }, [-0.5, 0, 0.6], 6.4, suit, { k: 0.1 });
            p.limb([-0.6, 0, -2], [0, 0, -5], 3.5, 2.9, suit, { k: 0.8 });
            // diving mask pushed up
            p.push().move(4.3, 0, 3.7).rotY(-0.42);
            p.box([0, 0, 0], [0.75, 2.75, 1.4], 0.7, shell('#2a3044', { gloss: 0.4 }), { k: 0 });
            p.box([0.35, 0, 0], [0.62, 2.3, 1], 0.5, shell('#58c0e8', { gloss: 0.8, mirror: 0.4 }), { k: 0 });
            p.pop();
            p.push().move(-0.5, 0, 3.4).rotY(-0.1);
            p.ring([0, 0, 0], 4.6, 0.36, HOUSE, { squash: 0.86, k: 0 });
            p.pop();
        });
        f.trunk(suit, { bulk: 1.06, wrinkle: [0.3, 0.4] });
        f.vest({ base: cloth('#2a3044'), plate: HOUSE, pouches: cloth('#48526c') });
        f.hold('submachine', { dir: [0.42, 0.72, 0.52], at: [6.8, -3.8, -8.8], glove: BLACK });
        f.done();
        ocean(s, { unit: 4, tones: ['#0c2248', '#123058', '#1a3f6a', '#265480', '#3a6c98', '#6098bc'], rocks: 3 });
    }],
};
