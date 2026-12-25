import { AIRCRAFT } from '../models/aircraft.mjs';
import { T, paint } from '../models/armor.mjs';
import { ALLIED_MACHINES } from '../models/machines-allied.mjs';
import { SOVIET_MACHINES } from '../models/machines-soviet.mjs';
import { warhead } from '../models/ordnance.mjs';
import { parachutist } from '../models/parachute.mjs';
import { arc, blast, field, hoop, lightOf, shining, smoke } from '../scene/effects.mjs';
import { LOOKS } from '../scene/looks.mjs';
import { base, desert, grassland, ocean, town } from '../scene/sets.mjs';

const high = (look, options) => ({ ...look, ranges: [], clouds: { ...look.clouds, count: 9, low: -14, high: 12, size: 8, ...options } });
/** Cloud of an atomic explosion with its foot at (x, y), `r` = radius of the cap. */
const mushroom = (s, x, y, r) => {
    const ring = (n, use) => {
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + 0.2;
            use(Math.cos(a), Math.sin(a), i);
        }
    };
    smoke(s.stage, [[x, y, 0, r * 0.46], [x, y, r * 0.8, r * 0.27], [x, y, r * 1.6, r * 0.25], [x, y, r * 2.1, r * 0.34]], { kind: 'dark', heat: 0.62, seed: 3, wild: 0.3 });
    ring(13, (u, v, i) => {
        smoke(s.stage, [[x + u * r * 0.74, y + v * r * 0.74, r * 2.2, r * 0.34], [x + u * r * 0.9, y + v * r * 0.9, r * 2.5, r * 0.36], [x + u * r * 0.56, y + v * r * 0.56, r * 2.85, r * 0.4]], { kind: 'dark', heat: 0.3, seed: i + 20, density: 0.9 });
    });
    smoke(s.stage, [[x, y, r * 2.75, r * 0.7], [x, y, r * 3.1, r * 0.5]], { kind: 'dark', heat: 0.05, seed: 9 });
    ring(16, (u, v, i) => {
        smoke(s.stage, [[x + u * r * 0.8, y + v * r * 0.8, 0, r * 0.24], [x + u * r * 1.5, y + v * r * 1.5, 0, r * 0.3]], { kind: 'dust', heat: 0.3, seed: i + 50, density: 0.6 });
    });
    hoop(s, [x, y, r * 1.5], r * 0.74, '#fff0c8', { normal: [0, 0, 1], thick: 1, target: s.stage });
    s.lamps.push({ at: [x, y, r * 0.9], reach: r * 9, radius: r * 0.5, color: lightOf('#ff9a30', 3.4) });
    s.glares.push({ at: [x, y, r * 0.3], size: r * 2, color: lightOf('#ffc860', 0.45) });
};

export const POWERS = {
    nuke: ['soviet', { ...LOOKS.sunset, low: '#ffd070', middle: '#e85c30', top: '#4a1838', ranges: [], clouds: { ...LOOKS.sunset.clouds, count: 7, seed: 3 } }, { yaw: 35, pitch: 7, fov: 40, frame: [[0, -46, 116], [0, 46, 116], [0, -46, 0], [0, 46, 0]], fit: [0, 0, 1, 0.95] }, (s) => {
        desert(s, { unit: 1.2, seed: 3, rocks: 6 });
        mushroom(s, ...s.place(34, 90), 35);
        const at = s.place(-24, -30);
        s.hero.push().move(at[0], at[1], 116).rotZ(0.61).rotX(0.42).rotX(Math.PI).scale(1.06, 1.06, 1.06);
        warhead(s.hero);
        s.hero.pop();
    }],
    ircr: ['soviet', { ...LOOKS.night, low: '#c84a44', middle: '#6c1c40', top: '#200a2c', fill: '#8a4a84', rim: { side: 155, up: 25, color: '#ff6a4a', power: 2.6 }, swirl: { side: 0, up: 8, arms: 3, twist: -0.3, size: 30, color: '#ff5a3c' } }, { yaw: 34, pitch: 7, fov: 36, fit: [0.1, 0.24, 0.94, 0.85] }, (s) => {
        SOVIET_MACHINES.rhino(s.hero);
        // the shell of the curtain: everything dark red and shining
        for (const material of new Set(s.hero.mats)) {
            const shade = material.shade.bind(material);
            const i = s.hero.mats.indexOf(material);
            s.hero.mats[i] = { ...material, shade(o, ...at) {
                shade(o, ...at);
                const k = (o.r * 0.3 + o.g * 0.5 + o.b * 0.2) / 255;
                [o.r, o.g, o.b] = [70 + k * 185, 10 + k * 46, 14 + k * 34];
                o.house = false;
                o.gloss = 0.8;
                o.mirror = 0.12;
                o.emit = 0.1 + k * 0.16;
            } };
        }
        grassland(s, { unit: 1.8, seed: 12, trees: 0, free: [38, 24], flowers: 0 });
        field(s, [0, 0, 0], 56, '#ff4a2a', { thick: 0.42, meridians: 12, rows: 5, high: 0.92, emit: 0.75 });
        arc(s, [30, -40, 30], [10, 8, 34], { r: 0.34, seed: 3, color: '#ff5a3a', core: '#ffe8d8', lamp: 0.3 });
        arc(s, [40, 34, 24], [22, 10, 26], { r: 0.34, seed: 8, color: '#ff5a3a', core: '#ffe8d8', lamp: 0.3 });
        s.lamps.push({ at: [50, 0, 46], reach: 130, radius: 6, color: lightOf('#ff4a2a', 2.4) });
    }],
    bolt: ['allied', { ...LOOKS.storm, low: '#7a90a8', clouds: { ...LOOKS.storm.clouds, count: 14, low: 9, high: 17, size: 10, seed: 6 }, ranges: LOOKS.storm.ranges.slice(0, 1) }, { yaw: 35, pitch: 4, fov: 44, frame: [[0, -70, 120], [0, 70, 120], [0, -70, 0], [0, 70, 0]], fit: [0, 0, 1, 0.94] }, (s) => {
        grassland(s, { unit: 1.8, seed: 4, trees: 5, flowers: 0 });
        town(s, { unit: 1.5, seed: 5, count: 9, back: 62, lit: 0.4, tone: ['#8c8c94', '#7c808c', '#9c988c'] });
        const strike = (right, back, r, seed, lamp) => {
            const at = s.place(right, back);
            arc(s, [...s.place(right - 12, back), 190], [...at, 2], { r, seed, forks: 6, amp: 0.1, steps: 12, color: '#8cc4ff', lamp });
            s.glares.push({ at: [...at, 6], size: 46, color: lightOf('#a8d4ff', 0.7) });
            return at;
        };
        const at = strike(-14, 30, 1.6, 5, 2);
        strike(52, 110, 1.3, 9, 0.6);
        strike(-78, 150, 1.4, 14, 0.4);
        blast(s, [...at, 8], 15, { seed: 3, lamp: 0.6 });
    }],
    chro: ['allied', { ...LOOKS.night, low: '#4a9ad8', middle: '#2450a8', top: '#0e1850', swirl: { side: 0, up: 8, arms: 4, twist: -0.36, size: 34, color: '#8ceaff' }, stars: 0.3, ranges: [], clouds: { ...LOOKS.night.clouds, tones: ['#183a7c', '#2a5ca4', '#4a90cc', '#8cd8f4'], count: 6, low: -14, high: -6, size: 8 } }, { yaw: 34, pitch: 4, fov: 38, fit: [0.1, 0.2, 0.92, 0.82] }, (s) => {
        s.hero.push().move(0, 0, 60).rotY(-0.14).rotX(0.12);
        ALLIED_MACHINES.grizzly(s.hero);
        s.hero.pop();
        const middle = [0, 0, 78];
        for (const [r, turn] of [[46, 0.1], [54, -0.12], [62, 0.05]]) {
            const a = (s.view.yaw * Math.PI) / 180 + turn;
            hoop(s, [middle[0] - Math.cos(a) * 34, middle[1] - Math.sin(a) * 34, middle[2]], r, '#8ceaff', { normal: [Math.cos(a), Math.sin(a), turn], thick: 0.9 });
        }
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * 6.28 + 0.4, back = s.place(Math.cos(a) * 50, 30), tip = s.place(Math.cos(a) * 24, 0);
            arc(s, [...back, 78 + Math.sin(a) * 50], [...tip, 78 + Math.sin(a) * 20], { r: 0.44, seed: i + 2, forks: 2, lamp: 0.2, color: '#7ce0ff' });
        }
        s.glares.push({ at: [...s.place(0, 60), 80], size: 80, color: lightOf('#9cecff', 0.7) });
        s.lamps.push({ at: [...s.place(0, 70), 90], reach: 200, radius: 20, color: lightOf('#8ceaff', 5) });
    }],
    para: ['neutral', high(LOOKS.sunset, { seed: 7 }), { yaw: 35, pitch: -6, fov: 40, frame: [[0, -46, 176], [0, 46, 176], [0, -46, 104], [0, 46, 104]], fit: [0, 0, 1, 1] }, (s) => {
        drop(s, 'CONS', [[-19, -18, 108, 1], [26, 40, 122, 0.94], [2, 110, 142, 0.9], [62, 130, 112, 0.9], [-66, 120, 128, 0.9]]);
        grassland(s, { unit: 1.8, trees: 0 });
    }],
    apar: ['allied', high(LOOKS.day, { seed: 11 }), { yaw: 35, pitch: -6, fov: 40, frame: [[0, -46, 176], [0, 46, 176], [0, -46, 104], [0, 46, 104]], fit: [0, 0, 1, 1] }, (s) => {
        drop(s, 'GI', [[20, -18, 104, 1], [-26, 60, 112, 0.94], [60, 150, 134, 0.9], [-74, 170, 134, 0.9]]);
        const [x, y] = s.place(-16, 70);
        s.hero.push().move(x, y, 178).rotZ(-0.35).rotY(-0.1).rotX(0.16).scale(0.8, 0.8, 0.8);
        AIRCRAFT.transport(s.hero);
        s.hero.pop();
        ocean(s, { unit: 2 });
    }],
    ionc: ['allied', { ...LOOKS.night, stars: 0.4 }, { yaw: 35, pitch: 6, fov: 42, frame: [[0, -60, 110], [0, 60, 110], [0, -60, 0], [0, 60, 0]], fit: [0, 0, 1, 0.94] }, (s) => {
        base(s, { unit: 1.6, color: '#5a6274', lines: 0 });
        const at = s.place(0, 40);
        s.effects.rod([...at, 0], [...at, 400], 9, shining('#e8fbff', 1), { n: 24, open: true });
        for (const [up, r] of [[4, 40], [16, 30], [34, 22], [56, 18], [82, 16]]) {
            hoop(s, [...at, up], r, '#7ce0ff', { normal: [0, 0, 1], thick: 1.1 });
        }
        blast(s, [...at, 6], 20, { seed: 5, dark: 0.2, lamp: 0.4 });
        s.glares.push({ at: [...at, 20], size: 90, color: lightOf('#7ce0ff', 0.9) });
        s.lamps.push({ at: [...at, 40], reach: 260, radius: 12, color: lightOf('#7ce0ff', 9) });
        for (const [right, back, turn] of [[-46, 0, 0.4], [48, 10, 2.4]]) {
            s.hero.push().move(...s.place(right, back), 0).rotZ(turn).scale(0.7, 0.7, 0.7);
            SOVIET_MACHINES.rhino(s.hero);
            s.hero.pop();
        }
    }],
    obmb: ['neutral', high(LOOKS.day, { seed: 23 }), { yaw: 35, pitch: 10, fov: 34, fit: [0.03, 0.06, 0.97, 0.8] }, (s) => {
        s.hero.push().move(0, 0, 220).rotY(-0.06).rotX(-0.2);
        AIRCRAFT.transport(s.hero);
        s.hero.pop();
        ocean(s, { unit: 1.6 });
    }],
};
const drop = (s, look, places) => {
    const panels = look === 'GI' ? undefined : [undefined, paint('#f0ecdc', 0.05)].map((p) => p ?? T.teamClean);
    for (const [right, back, up, k] of places) {
        const [x, y] = s.place(right, back);
        s.hero.push().move(x, y, up).rotZ(0.6 + right * 0.01).rotX(right * 0.002).scale(k, k, k);
        parachutist(s.hero, look, panels ? { panels } : {});
        s.hero.pop();
    }
};
