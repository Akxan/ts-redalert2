import { ALLIED } from '../models/allied.mjs';
import { ALLIED2 } from '../models/allied2.mjs';
import { AIRCRAFT } from '../models/aircraft.mjs';
import { T, both, glow } from '../models/armor.mjs';
import { ore } from '../models/heaps.mjs';
import { ALLIED_MACHINES } from '../models/machines-allied.mjs';
import { SOVIET_MACHINES } from '../models/machines-soviet.mjs';
import { NEUTRAL } from '../models/neutral.mjs';
import { warhead } from '../models/ordnance.mjs';
import { LOOKS as SOLDIERS, POSE, figure } from '../models/people.mjs';
import { SHIPS } from '../models/ships.mjs';
import { SOVIET } from '../models/soviet.mjs';
import { TURRETS } from '../models/turrets.mjs';
import { LOOK as WALLS, wall } from '../models/walls.mjs';
import { arc, beam, field, flash, hoop, jet, lightOf, shining, smoke, sparks } from '../scene/effects.mjs';
import { LOOKS } from '../scene/looks.mjs';
import { base, burning, desert, grassland, highway, ocean, oreField, snowland } from '../scene/sets.mjs';

const UNIT = 1.4;
/** Draws a building with the middle of its foundation at the origin. `at` turns places of its plan into places in the scene. */
const centred = (m, draw) => {
    const first = m.pos.length;
    draw(m);
    const low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9];
    for (let i = first; i < m.pos.length; i++) {
        low[i % 3] = Math.min(low[i % 3], m.pos[i]);
        high[i % 3] = Math.max(high[i % 3], m.pos[i]);
    }
    const middle = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, 0];
    for (let i = first; i < m.pos.length; i++) {
        m.pos[i] -= middle[i % 3];
    }
    return { free: [(high[0] - low[0]) / 2 + 2, (high[1] - low[1]) / 2 + 2], at: (x, y, z) => [x - middle[0], y - middle[1], z] };
};
const site = (side, look, view, build, around) => [side, look, { yaw: 45, pitch: 7, fov: 38, fit: [0.02, 0.05, 0.98, 0.88], ...view }, (s) => around(s, centred(s.hero, build))];
/** The building with its moving parts at rest. */
const whole = (part, options = {}, frame = { k: 0, n: 8, t: 0.1 }) => (m) => {
    part.bib?.(m);
    part.base(m, options);
    for (const [name, draw] of Object.entries(part.anims ?? {})) {
        if (/_A$/.test(name)) {
            draw(m, frame);
        }
    }
};
const put = (m, draw, [x, y, z = 0], { turn = 0, k = 0.62 } = {}) => {
    m.push().move(x, y, z).rotZ(turn).scale(k, k, k);
    const result = draw(m);
    m.pop();
    return result;
};
const troop = (m, look, places, turn, pose = 'ready') => {
    for (const [x, y] of places) {
        m.push().move(x, y, 0.6).rotZ(turn);
        figure(m, SOLDIERS[look], POSE[pose](SOLDIERS[look], 0.2, 1));
        m.pop();
    }
};
const turreted = (part, turret, x, turn) => (m) => {
    whole(part)(m);
    m.push().move(x, x, 0).rotZ(turn);
    turret(m);
    m.pop();
};
/** Pieces of wall at [column, row, type], see `wall`. */
const fence = (m, look, pieces) => {
    for (const [x, y, type] of pieces) {
        m.push().move(x * 40, y * 40, 0);
        wall(m, WALLS[look], type);
        m.pop();
    }
};
const steam = (s, at, r, options) => {
    const [x, y, z] = at, [a, b] = s.place(26, 10);
    smoke(s.effects, [[x, y, z, r], [x + a * 0.3, y + b * 0.3, z + r * 4, r * 1.5], [x + a, y + b, z + r * 8, r * 2.3]], { kind: 'white', density: 0.9, ...options });
};
const swirl = (look, color, changes = {}) => ({ ...look, ranges: look.ranges.slice(0, 1), swirl: { side: 0, up: 8, arms: 3, twist: -0.3, size: 30, color }, ...changes });

export const STRUCTURES = {
    powr: site('allied', LOOKS.day, { fit: [0.02, 0.16, 0.98, 0.88] }, whole(ALLIED.GAPOWR), (s, { at, free }) => {
        grassland(s, { unit: UNIT, seed: 2, trees: 6, free });
        steam(s, at(22, 58, 100), 4.4);
        steam(s, at(22, 22, 100), 4.4, { seed: 5 });
    }),
    ref: site('allied', LOOKS.desert, { yaw: 38, pitch: 10 }, whole(ALLIED.GAREFN), (s, { at, free }) => {
        desert(s, { unit: UNIT, seed: 4, free, rocks: 7 });
        put(s.hero, (m) => ALLIED_MACHINES.chronoMiner(m, ore), at(146, 61, 0.7), { turn: 0.1, k: 0.66 });
        oreField(s, { unit: UNIT * 0.8, seed: 5, count: 26, free: [free[0] + 14, free[1] + 8], gems: 0.2 });
    }),
    brrk: site('allied', { ...LOOKS.day, clouds: { ...LOOKS.day.clouds, seed: 5 } }, { yaw: 52, pitch: 9 }, whole(ALLIED.GAPILE), (s, { at, free }) => {
        grassland(s, { unit: UNIT, seed: 7, trees: 7, free: [free[0] + 14, free[1] + 40] });
        troop(s.hero, 'GI', [[30, 96], [48, 96], [66, 96], [84, 96]].map(([x, y]) => at(x, y, 0)), 1.57);
    }),
    fix: site('allied', LOOKS.morning, { pitch: 17 }, whole(ALLIED.GADEPT), (s, { at }) => {
        base(s, { unit: UNIT, color: '#a8a090' });
        put(s.hero, (m) => ALLIED_MACHINES.grizzly(m), at(60, 60, 5), { turn: 0.25, k: 0.9 });
        for (const [x, y, z] of [[86, 74, 18], [50, 88, 14]]) {
            sparks(s, at(x, y, z), 10, { count: 16, size: 0.05, seed: x });
            s.glares.push({ at: at(x, y, z), size: 16, color: lightOf('#a8d8ff', 0.9) }, { at: at(x, y, z), size: 24, color: lightOf('#ffffff', 0.8), rays: 6, thin: 40 });
            s.lamps.push({ at: at(x, y, z + 4), reach: 50, radius: 2, color: lightOf('#a8d8ff', 4) });
        }
    }),
    tech: site('allied', LOOKS.dusk, { yaw: 40, pitch: -1, fov: 48 }, whole(ALLIED.GATECH), (s, { at, free }) => {
        grassland(s, { unit: UNIT, seed: 9, trees: 7, free, flowers: 0 });
        s.glares.push({ at: at(82, 24, 164), size: 26, color: lightOf('#ff5a4a', 0.7) });
        hoop(s, at(88, 40, 150), 40, '#7ce4ff', { normal: [0.1, 0.1, 1], thick: 0.7 });
        hoop(s, at(88, 40, 138), 48, '#4aa8ff', { normal: [0.1, 0.1, 1], thick: 0.6 });
    }),
    gwep: site('allied', { ...LOOKS.day, clouds: { ...LOOKS.day.clouds, seed: 9 } }, { yaw: 32, pitch: 9 }, (m) => {
        ALLIED.GAWEAP.base(m, { part: 'inside' });
        whole(ALLIED.GAWEAP, { open: true })(m);
    }, (s, { at }) => {
        base(s, { unit: UNIT, color: '#a49c8c' });
        put(s.hero, (m) => ALLIED_MACHINES.grizzly(m), at(166, 60, 0.7), { k: 0.74 });
        s.lamps.push({ at: at(110, 60, 30), reach: 90, radius: 3, color: lightOf('#ffd890', 4) });
    }),
    heli: site('allied', { ...LOOKS.day, clouds: { ...LOOKS.day.clouds, seed: 17, count: 9 } }, { yaw: 40, pitch: 9, fit: [-0.04, 0.04, 1, 0.92] }, whole(ALLIED.GAAIRC), (s, { at }) => {
        base(s, { unit: UNIT, color: '#98948a' });
        for (const [x, y] of [[62, 21], [62, 59], [100, 59]]) {
            put(s.hero, (m) => AIRCRAFT.harrier(m), at(x, y, 6), { turn: 0.1, k: 0.44 });
        }
        s.hero.push().move(...at(112, 6, 64)).rotZ(0.1).rotY(-0.26).rotX(-0.3).scale(0.86, 0.86, 0.86);
        const { tail } = AIRCRAFT.harrier(s.hero), from = s.hero.tf(tail), back = s.hero.tn([-1, 0, 0]);
        s.hero.pop();
        jet(s, from, back, 1.6, 12, { colors: ['#58b4ff', '#bce8ff', '#ffffff'], lamp: 0.4 });
    }),
    asat: site('allied', { ...LOOKS.night, stars: 0.34 }, { pitch: 4 }, whole(ALLIED.GASPST, {}, { k: 0, n: 8, t: 0.02 }), (s, { at, free }) => {
        grassland(s, { unit: UNIT, seed: 3, free, flowers: 0 });
        const from = at(64, 42, 58), to = [from[0] + 60, from[1] + 36, from[2] + 90];
        for (let i = 0; i < 4; i++) {
            const k = 0.12 + i * 0.13, p = from.map((v, c) => v + (to[c] - v) * k);
            hoop(s, p, 5 + i * 4.4, '#8ce0ff', { normal: to.map((v, c) => v - from[c]), thick: 0.6 });
        }
        s.glares.push({ at: from, size: 26, color: lightOf('#8ce0ff', 0.7) });
        s.lamps.push({ at: [from[0] + 6, from[1] + 6, from[2] + 6], reach: 90, radius: 3, color: lightOf('#8ce0ff', 2) });
    }),
    gap: site('allied', swirl(LOOKS.storm, '#0a0e24', { swirl: { side: 0, up: 13, arms: 4, twist: -0.24, size: 26, color: '#070a1c' } }), { pitch: -2, fov: 44 }, whole(ALLIED.GAGAP), (s, { at, free }) => {
        grassland(s, { unit: UNIT * 0.9, seed: 4, free });
        field(s, at(20, 20, 0), 60, '#5a74c8', { thick: 0.34, meridians: 12, rows: 5, high: 1.5, emit: 0.5 });
        arc(s, at(20, 20, 74), at(-26, 40, 80), { r: 0.6, seed: 4, color: '#8c9cff', lamp: 0.3 });
        arc(s, at(20, 20, 74), at(60, 2, 78), { r: 0.6, seed: 9, color: '#8c9cff', lamp: 0.3 });
    }),
    pris: site('allied', LOOKS.dusk, { yaw: 40, pitch: 0, fov: 42, fit: [0.3, 0.06, 0.8, 0.88] }, whole(ALLIED.GAPRIS), (s, { at, free }) => {
        grassland(s, { unit: UNIT * 0.9, seed: 5, free, flowers: 0.1 });
        const top = at(20, 20, 84);
        beam(s, top, [top[0] + 150, top[1] - 26, -8], 1.6, { side: ['#ff5ad0', '#ffd45a', '#5affa0'], lamp: 1.4 });
        // a second tower lends its light
        const far = s.place(120, 90);
        s.stage.push().move(far[0] - 20, far[1] - 20, 0);
        ALLIED.GAPRIS.base(s.stage, {});
        s.stage.pop();
        s.effects.rod(top, [far[0], far[1], 84], 0.8, shining('#b8f0ff', 0.9), { n: 8, open: true });
    }),
    pill: site('allied', LOOKS.morning, { yaw: 40, pitch: 6, fit: [0.08, 0.1, 0.97, 0.88] }, whole(ALLIED.GAPILL), (s, { at, free }) => {
        grassland(s, { unit: 1, seed: 6, trees: 6, free, bare: (x, y) => (Math.hypot(x, y) < 34 ? 0.5 : 0) });
        flash(s, at(44, 24, 13.6), [1, 0.16, 0], 3.4);
    }),
    sam: site('allied', { ...LOOKS.day, clouds: { ...LOOKS.day.clouds, seed: 31, count: 9 } }, { yaw: 34, pitch: 2, fov: 42, fit: [0.1, 0.24, 0.98, 0.88] }, turreted(ALLIED.NASAM, TURRETS.SAM, 20, 0.2), (s, { free }) => {
        grassland(s, { unit: 1, seed: 8, trees: 4, free });
        const p = [21, -6.6, 26.3], d = [0.81, -0.22, 0.54], along = (k) => p.map((v, i) => v + d[i] * k);
        s.effects.push().move(...p).rotZ(Math.atan2(d[1], d[0])).rotY(Math.PI / 2 - Math.asin(d[2])).scale(0.62, 0.62, 0.62);
        s.effects.lathe(0, 0, [[1.5, -8], [1.5, 4], [0.9, 7], [0.02, 9]], T.whitePlain, { n: 14, open: true, bands: [T.whitePlain, T.red, T.red] });
        s.effects.pop();
        jet(s, along(-5), d.map((v) => -v), 1, 6, { lamp: 0.4 });
        smoke(s.effects, [[...along(-10), 0.9], [...along(-14), 1.6], [...along(-19), 2.2]], { kind: 'white' });
    }),
    gcan: site('allied', LOOKS.sunset, { yaw: 30, pitch: 4, fit: [0.05, 0.1, 0.99, 0.88] }, turreted(ALLIED.GTGCAN, (m) => {
        m.push().scale(0.86, 0.86, 0.86);
        TURRETS.GTGCANTUR(m);
        m.pop();
    }, 40, 0.06), (s, { at, free }) => {
        grassland(s, { unit: UNIT, seed: 9, trees: 5, free, flowers: 0 });
        both((q) => flash(s, at(96, 43.4 + q * 3.4, 34.6), [1, 0.06, 0], 5, { seed: q + 2, glare: q > 0, lamp: 0.7 }));
        burning(s, 56, 150, 1.4, { seed: 5 });
    }),
    acnst: site('allied', LOOKS.morning, { yaw: 40, pitch: 11 }, whole(ALLIED2.GACNST), (s) => base(s, { unit: UNIT, color: '#a8a090', seed: 9 })),
    ayar: site('allied', LOOKS.day, { yaw: 38, pitch: 12 }, whole(ALLIED2.GAYARD), (s, { at }) => {
        ocean(s, { unit: 1.8, rocks: 3 });
        put(s.hero, (m) => SHIPS.destroyer(m), at(150, 70, 0), { turn: 0, k: 0.84 });
    }),
    csph: site('allied', swirl(LOOKS.night, '#7ce8ff', { stars: 0.3 }), { yaw: 50, pitch: 13, fit: [0.02, 0.16, 0.98, 0.9] }, whole(ALLIED2.GACSPH), (s, { at, free }) => {
        grassland(s, { unit: UNIT, seed: 3, free, flowers: 0 });
        const centre = at(80, 70, 30), tops = [[119, 76, 49], [96, 99, 49], [64, 99, 49], [41, 76, 49], [41, 44, 49], [64, 28, 49], [96, 28, 49], [119, 44, 49]].map((p) => at(...p));
        s.effects.ball(...centre, 9, shining('#d8f8ff', 1), { n: 24, rows: 16 });
        tops.forEach((p, i) => arc(s, p, centre, { r: 0.7, seed: i + 3, forks: 2, lamp: 0.2, color: '#6cd4ff' }));
        for (const [r, up] of [[24, 34], [34, 44], [46, 58]]) {
            hoop(s, [centre[0], centre[1], up], r, '#7ce8ff', { normal: [0, 0, 1], thick: 0.8 });
        }
        s.glares.push({ at: centre, size: 60, color: lightOf('#7ce8ff', 0.8) });
        s.lamps.push({ at: centre, reach: 150, radius: 8, color: lightOf('#7ce8ff', 5) });
    }),
    weth: site('allied', LOOKS.storm, { yaw: 45, pitch: 6, fit: [0.03, 0.22, 0.97, 0.89] }, whole(ALLIED2.GAWETH), (s, { at, free }) => {
        grassland(s, { unit: UNIT, seed: 3, free, flowers: 0 });
        const top = at(60, 60, 58);
        arc(s, [top[0] - 6, top[1] + 10, top[2] + 90], top, { r: 1.5, seed: 6, forks: 5, amp: 0.13, color: '#8cc4ff', lamp: 1.4 });
        arc(s, s.place(-150, 300).concat(210), s.place(-128, 300).concat(4), { r: 1.6, seed: 12, forks: 5, amp: 0.12, color: '#a8c8ff', lamp: 0.2 });
        arc(s, s.place(130, 240).concat(190), s.place(112, 240).concat(4), { r: 1.3, seed: 15, forks: 5, amp: 0.12, color: '#a8c8ff', lamp: 0.2 });
    }),
    gorep: site('allied', LOOKS.sunset, { yaw: 52, pitch: 10 }, whole(ALLIED2.GAOREP), (s, { at, free }) => {
        desert(s, { unit: UNIT, seed: 9, free, rocks: 6 });
        for (const [x, y, r] of [[74, 100, 17], [104, 74, 14], [106, 104, 12], [84, 128, 13]]) {
            const p = at(x, y, 0);
            ore(s.hero, p[0], p[1], 2, r, r, { high: 13, count: 60, size: 3.4, seed: x, gems: 0.6 });
        }
        for (const [x, y] of [[76, 102], [106, 80]]) {
            s.glares.push({ at: at(x, y, 14), size: 18, color: lightOf('#ffffff', 0.7), rays: 4, thin: 34 });
        }
    }),
    npwr: site('soviet', LOOKS.storm, { yaw: 40, pitch: 5 }, whole(SOVIET.NAPOWR), (s, { at, free }) => {
        grassland(s, { unit: UNIT, seed: 3, free, flowers: 0 });
        const a = at(94, 20, 72), b = at(94, 58, 72);
        arc(s, a, b, { r: 1, seed: 4, forks: 4, amp: 0.24, lamp: 1.2 });
        arc(s, a, b, { r: 0.8, seed: 8, forks: 3, amp: 0.3, lamp: 0.4 });
        arc(s, b, at(66, 40, 44), { r: 0.7, seed: 11, forks: 3, lamp: 0.3 });
    }),
    nref: site('soviet', LOOKS.sunset, { yaw: 38, pitch: 10 }, whole(SOVIET.NAREFN), (s, { at, free }) => {
        desert(s, { unit: UNIT, seed: 4, free, rocks: 5 });
        put(s.hero, (m) => SOVIET_MACHINES.warMiner(m, ore), at(148, 61, 0.7), { turn: 0.1, k: 0.66 });
        oreField(s, { unit: UNIT * 0.8, seed: 9, count: 26, free: [free[0] + 14, free[1] + 8], gems: 0.2 });
        steam(s, at(89, 18, 91), 3.4, { kind: 'dark', heat: 0 });
    }),
    hand: site('soviet', { ...LOOKS.day, clouds: { ...LOOKS.day.clouds, seed: 12, count: 9 } }, { yaw: 42, pitch: 1, fov: 46 }, whole(SOVIET.NAHAND), (s, { at, free }) => {
        grassland(s, { unit: UNIT, seed: 3, free: [free[0] + 20, free[1] + 20], flowers: 0.1 });
        troop(s.hero, 'CONS', [[92, 18], [92, 36], [92, 54], [92, 72]].map(([x, y]) => at(x, y, 0)), 0);
    }),
    nwep: site('soviet', LOOKS.sunset, { yaw: 32, pitch: 9 }, (m) => {
        SOVIET.NAWEAP.base(m, { part: 'inside' });
        whole(SOVIET.NAWEAP, { open: true })(m);
    }, (s, { at }) => {
        base(s, { unit: UNIT, color: '#8e8678', seed: 8 });
        put(s.hero, (m) => SOVIET_MACHINES.rhino(m), at(168, 60, 0.7), { k: 0.72 });
        s.lamps.push({ at: at(110, 60, 30), reach: 90, radius: 3, color: lightOf('#ffc070', 4) });
        steam(s, at(27, 24, 98), 3.4, { kind: 'dark', heat: 0 });
    }),
    ntch: site('soviet', { ...LOOKS.night, disc: { side: 13, up: 13, size: 4.4, color: '#eaf0ff', halo: 7, strength: 0.6, moon: true } }, { yaw: 45, pitch: 0, fov: 46 }, whole(SOVIET.NATECH), (s, { free }) => snowland(s, { unit: UNIT, free, trees: 12, seed: 7 })),
    nrad: site('soviet', LOOKS.dusk, { yaw: 38, pitch: 3, fov: 42, fit: [0.02, 0.12, 0.98, 0.88] }, whole(SOVIET.NARADR, {}, { k: 0, n: 8, t: 0 }), (s, { at, free }) => {
        grassland(s, { unit: UNIT, seed: 3, free, flowers: 0 });
        const from = at(44, 40, 78);
        for (let i = 0; i < 3; i++) {
            hoop(s, [from[0] + 14 + i * 9, from[1] + 6 + i * 3, from[2] + 4 + i * 2], 8 + i * 6, '#ffd070', { normal: [0.84, 0.48, 0.3], thick: 0.4 });
        }
    }),
    psis: site('soviet', swirl(LOOKS.night, '#d880ff', { low: '#7a4ab0', middle: '#3c2284', top: '#140a3c', stars: 0.3 }), { yaw: 45, pitch: -1, fov: 44 }, whole(SOVIET.NAPSIS), (s, { at, free }) => {
        grassland(s, { unit: UNIT, seed: 3, free, flowers: 0 });
        const top = at(40, 40, 92);
        s.effects.ball(...top, 6, shining('#f4d0ff', 1), { n: 22, rows: 14 });
        for (const r of [13, 21, 30]) {
            hoop(s, top, r, '#e08cff', { normal: [1, 1, 0.1], thick: 0.55 });
        }
        s.glares.push({ at: top, size: 40, color: lightOf('#d070ff', 0.8) });
        s.lamps.push({ at: top, reach: 130, radius: 6, color: lightOf('#d070ff', 4) });
    }),
    rfix: site('soviet', LOOKS.day, { pitch: 16 }, whole(SOVIET.NADEPT), (s, { at }) => {
        base(s, { unit: UNIT, color: '#968e80', seed: 5 });
        put(s.hero, (m) => SOVIET_MACHINES.rhino(m), at(100, 60, 5), { turn: 0.25, k: 0.86 });
        for (const [x, y, z] of [[126, 74, 18], [88, 88, 14]]) {
            sparks(s, at(x, y, z), 10, { count: 16, size: 0.05, seed: x });
            s.glares.push({ at: at(x, y, z), size: 16, color: lightOf('#ffd890', 0.9) }, { at: at(x, y, z), size: 24, color: lightOf('#ffffff', 0.8), rays: 6, thin: 40 });
            s.lamps.push({ at: at(x, y, z + 4), reach: 50, radius: 2, color: lightOf('#ffd890', 4) });
        }
    }),
    yard: site('soviet', LOOKS.dusk, { yaw: 38, pitch: 12 }, whole(SOVIET.NAYARD), (s, { at }) => {
        ocean(s, { unit: 1.8, rocks: 3, tones: ['#1c2c5c', '#28406c', '#38567c', '#4c6e8c', '#6c8ca0', '#a0b4b8'] });
        put(s.hero, (m) => SHIPS.submarine(m), at(150, 70, 1), { turn: 0, k: 0.8 });
    }),
    iron: site('soviet', swirl(LOOKS.night, '#ff5a3c', { low: '#a83c44', middle: '#5c1c44', top: '#1c0a2c', fill: '#7a5a9c' }), { yaw: 45, pitch: 9, fit: [0.02, 0.14, 0.98, 0.9] }, whole(SOVIET.NAIRON), (s, { at, free }) => {
        grassland(s, { unit: UNIT, seed: 3, free, flowers: 0 });
        const top = at(60, 60, 62), tips = [[99, 72, 57], [69, 100, 57], [30, 88, 57], [21, 48, 57], [51, 20, 57], [92, 32, 57]].map((p) => at(...p));
        s.effects.ball(...top, 6, shining('#ffd8c0', 1), { n: 22, rows: 14 });
        tips.forEach((p, i) => arc(s, p, top, { r: 0.8, seed: i + 2, forks: 3, color: '#ff4a2a', core: '#ffe0c8', lamp: 0.25 }));
        s.glares.push({ at: top, size: 50, color: lightOf('#ff4a2a', 0.8) });
        s.lamps.push({ at: top, reach: 140, radius: 6, color: lightOf('#ff4a2a', 5) });
    }),
    mssl: site('soviet', LOOKS.sunset, { yaw: 45, pitch: 3, fov: 44 }, whole(SOVIET.NAMISL), (s, { at }) => {
        base(s, { unit: UNIT, color: '#8e8678', seed: 3 });
        s.hero.push().move(...at(74, 74, 62)).scale(1.12, 1.12, 1.12);
        warhead(s.hero);
        s.hero.pop();
        jet(s, at(74, 74, 58), [0, 0, -1], 6, 40, { lamp: 1.4 });
        const p = at(74, 74, 14);
        smoke(s.effects, [[p[0] + 6, p[1] + 6, 12, 9], [p[0] + 30, p[1] + 12, 10, 12], [p[0] + 60, p[1] - 6, 14, 15]], { kind: 'grey', heat: 0.3, seed: 3 });
        smoke(s.effects, [[p[0] + 6, p[1] + 10, 12, 9], [p[0] + 2, p[1] + 34, 10, 12], [p[0] - 20, p[1] + 60, 14, 15]], { kind: 'grey', heat: 0.3, seed: 7 });
    }),
    nrct: site('soviet', { ...LOOKS.storm, low: '#c4d08c', fill: '#90a884' }, { yaw: 45, pitch: 6 }, whole(SOVIET.NANRCT, {}, { k: 0, n: 8, t: 2 }), (s, { at, free }) => {
        grassland(s, { unit: UNIT, seed: 3, free });
        steam(s, at(44, 44, 97), 9);
        steam(s, at(118, 40, 77), 7, { seed: 6 });
        s.lamps.push({ at: at(112, 106, 40), reach: 90, radius: 4, color: lightOf('#b4ff4a', 3) });
        s.glares.push({ at: at(118, 112, 30), size: 40, color: lightOf('#b4ff4a', 0.5) });
    }),
    clon: site('soviet', { ...LOOKS.night, low: '#4a9a7a', middle: '#1c5060', top: '#0a1c30', fill: '#4c8a88' }, { yaw: 45, pitch: 6, fov: 34 }, whole(SOVIET.NACLON), (s, { at }) => {
        base(s, { unit: UNIT * 0.8, color: '#6e7684', lines: 0 });
        const liquid = glow('#5cff9c', 0.55);
        for (const [x, y] of [[24, 58], [60, 58], [60, 24]]) {
            const p = at(x, y, 0);
            s.lamps.push({ at: [p[0] + 14, p[1] + 14, 34], reach: 70, radius: 4, color: lightOf('#5cff9c', 2.4) });
            s.glares.push({ at: [p[0], p[1], 34], size: 26, color: lightOf('#5cff9c', 0.4) });
            s.hero.cyl(p[0], p[1], 20, 24, 7.6, 7.6, liquid, { n: 24 });
        }
    }),
    tsla: site('soviet', LOOKS.night, { yaw: 40, pitch: -3, fov: 44, fit: [0.24, 0.07, 0.76, 0.88] }, whole(SOVIET.NATSLA, {}, { k: 5, n: 8, t: 0 }), (s, { at, free }) => {
        grassland(s, { unit: UNIT * 0.9, seed: 3, free, flowers: 0 });
        const top = at(20, 20, 72);
        for (const [x, y, z, seed] of [[96, 34, 2, 3], [70, 88, 2, 7], [50, -60, 40, 11], [-50, 60, 46, 14]]) {
            arc(s, top, at(x, y, z), { r: 0.3, seed, forks: 4, amp: 0.12, lamp: 0.4 });
        }
        sparks(s, at(96, 34, 2), 10, { color: '#a8e0ff', seed: 3 });
        sparks(s, at(70, 88, 2), 10, { color: '#a8e0ff', seed: 4 });
    }),
    flak: site('soviet', { ...LOOKS.day, clouds: { ...LOOKS.day.clouds, seed: 18 } }, { yaw: 34, pitch: 1, fov: 42, fit: [0.16, 0.22, 0.98, 0.88] }, turreted(SOVIET.NAFLAK, TURRETS.FLAKTUR, 20, 0.2), (s, { at, free }) => {
        grassland(s, { unit: 1, seed: 8, trees: 4, free });
        flash(s, at(37, 26, 34.6), [0.8, 0.16, 0.57], 3);
        for (const [right, back, up, r] of [[-90, 120, 108, 7], [-30, 200, 150, 6], [66, 220, 138, 7]]) {
            const [x, y] = s.place(right, back);
            smoke(s.stage, [[x, y, up, r], [x + 2, y + 2, up + 3, r * 1.2]], { kind: 'dark', heat: 0.6, seed: back });
        }
    }),
    plt: site('soviet', LOOKS.desert, { yaw: 36, pitch: 5, fit: [0.12, 0.08, 0.97, 0.88] }, turreted(SOVIET.NALASR, TURRETS.LASER, 20, 0.2), (s, { at, free }) => {
        desert(s, { unit: 1, seed: 6, free, rocks: 10 });
        both((q) => flash(s, at(37 - q * 0.6, 23.4 + q * 3.2, 16.4), [1, 0.2, 0], 2.6, { seed: q + 5, glare: q > 0, lamp: 0.16 }));
    }),
    scnst: site('soviet', LOOKS.sunset, { yaw: 40, pitch: 9 }, whole(SOVIET.NACNST), (s) => base(s, { unit: UNIT, color: '#8e8678', seed: 12 })),
    wall: site('allied', { ...LOOKS.day, clouds: { ...LOOKS.day.clouds, seed: 3 } }, { yaw: 30, pitch: 9, fit: [-0.16, 0.2, 1.16, 0.84] }, (m) => {
        fence(m, 'GAWALL', [[-3, 0, 2], [-2, 0, 10], [-1, 0, 10], [0, 0, 10], [1, 0, 12], [1, 1, 5], [1, 2, 5]]);
    }, (s, { free }) => grassland(s, { unit: UNIT, seed: 11, trees: 6, free: [free[0], 14] })),
    nwal: site('soviet', LOOKS.sunset, { yaw: 60, pitch: 9, fit: [-0.16, 0.2, 1.16, 0.84] }, (m) => {
        fence(m, 'NAWALL', [[-2, 0, 2], [-1, 0, 10], [0, 0, 10], [1, 0, 12], [1, 1, 5], [1, 2, 5], [1, 3, 5]]);
    }, (s) => highway(s, { unit: UNIT, seed: 3, middle: 260 })),
    oild: site('neutral', LOOKS.sunset, { yaw: 45, pitch: 5, fov: 42 }, whole(NEUTRAL.CAOILD, {}, { k: 0, n: 8, t: 0 }), (s, { free }) => desert(s, { unit: UNIT, seed: 5, free, rocks: 6 })),
    bunk: site('neutral', LOOKS.day, { yaw: 45, pitch: 6 }, whole(NEUTRAL.CABUNK01), (s, { free }) => grassland(s, { unit: UNIT, seed: 13, free })),
    psyb: site('soviet', swirl(LOOKS.dusk, '#ff9ad8', { low: '#ff9a7c', middle: '#b0488c', top: '#2c1454', stars: 0.12 }), { yaw: 40, pitch: 0, fov: 42, fit: [0.1, 0.12, 0.9, 0.88] }, (m) => {
        m.cyl(0, 0, 0, 5, 34, 32, T.dark, { n: 8 });
        m.cyl(0, 0, 5, 9, 26, 24, T.teamPlain, { n: 8 });
        m.lathe(0, 0, [[13, 9], [9, 24], [8, 54], [11, 60], [11, 64]], T.warmPlain, { n: 18 });
        for (let i = 0; i < 4; i++) {
            m.push().rotZ(i * Math.PI / 2 + 0.3);
            m.pipe([[24, 0, 7], [17, 0, 34], [22, 0, 62], [20, 0, 86], [9, 0, 100]], 2.4, T.gun, { n: 12 });
            m.ball(22, 0, 62, 3.6, T.teamClean, { n: 14, rows: 9 });
            m.ball(9, 0, 100, 2.8, T.copper, { n: 14, rows: 9 });
            m.pop();
        }
    }, (s, { free }) => {
        grassland(s, { unit: UNIT, seed: 16, free, flowers: 0 });
        const top = [0, 0, 78];
        s.effects.ball(...top, 11, shining('#ffd8f0', 1), { n: 28, rows: 18 });
        for (const [r, up] of [[24, 78], [34, 70], [44, 62]]) {
            hoop(s, [0, 0, up], r, '#ff8ad8', { normal: [0, 0, 1], thick: 0.7 });
        }
        s.glares.push({ at: top, size: 46, color: lightOf('#ff70d0', 0.7) });
        s.lamps.push({ at: top, reach: 130, radius: 8, color: lightOf('#ff70d0', 4) });
    }),
};
