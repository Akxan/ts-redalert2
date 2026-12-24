import { dog, dolphin, drone, squid } from '../models/beasts.mjs';
import { SHIPS } from '../models/ships.mjs';
import { arc, hoop, lightOf, sparks } from '../scene/effects.mjs';
import { LOOKS } from '../scene/looks.mjs';
import { desert, grassland, ocean, repaint, snowland } from '../scene/sets.mjs';

const near = (look, changes) => ({ ...look, haze: { ...look.haze, from: 7, to: 50 }, ...changes });

export const BEASTS = {
    adog: ['allied', near(LOOKS.day), { yaw: 32, pitch: 5, fov: 34, fit: [0.02, 0.05, 1.12, 1.08] }, (s) => {
        s.hero.push().move(0, 0, 17.4).rotY(-0.12);
        dog(s.hero, { nod: 0.02 });
        s.hero.pop();
        grassland(s, { unit: 1.5, trees: 6, seed: 5 });
    }],
    dog: ['soviet', near(LOOKS.snow), { yaw: -34, pitch: 5, fov: 34, fit: [-0.12, 0.05, 0.98, 1.08] }, (s) => {
        s.hero.push().move(0, 0, 17.4).rotY(-0.12);
        dog(s.hero, { tan: '#6c5c58', dark: '#2c2830', light: '#b4a498', spikes: true, turn: -0.1, nod: 0.02, eyes: '#f0c040' });
        s.hero.pop();
        snowland(s, { unit: 1.5, trees: 9, seed: 4 });
    }],
    dlph: ['allied', near(LOOKS.day, { ranges: LOOKS.day.ranges }), { yaw: 48, pitch: 4, fov: 34, fit: [0.11, 0.16, 0.98, 0.78] }, (s) => {
        s.hero.push().move(0, 0, 13).rotY(-0.3);
        const { sonar } = dolphin(s.hero);
        const at = s.hero.tf(sonar), d = s.hero.tn([1, 0, 0.12]);
        s.hero.pop();
        ocean(s, { unit: 0.9, foam: (x, y) => Math.max(0, 1 - Math.hypot((x + 14) / 9, y / 7)) });
        // drops and rings of sound
        sparks(s, [-13, 0, 1], 8, { count: 22, color: '#f0fbff', size: 0.045, up: 1.6 });
        for (let i = 0; i < 3; i++) {
            hoop(s, at.map((v, c) => v + d[c] * (1.3 + i * 1.5)), 0.75 + i * 0.5, '#a4f0ff', { normal: d, thick: 0.15 });
        }
    }],
    sqd: ['soviet', near(LOOKS.storm), { yaw: -36, pitch: 9, fov: 34, fit: [0.03, 0.02, 0.97, 0.88] }, (s) => {
        s.hero.push().move(-6, 0, 2);
        squid(s.hero, [
            [[3, 2, 0], [12, 7, 2], [20, 6, 12], [22, -4, 20], [14, -9, 22]],
            [[3, -2, 0], [12, -8, 3], [22, -10, 10], [27, -3, 17], [24, 5, 13]],
            [[2, 3.4, 0], [8, 14, 0], [12, 22, 8], [6, 27, 15], [1, 23, 18]],
            [[2, -3.4, 0], [8, -14, 0], [12, -23, 7], [7, -28, 14], [2, -24, 18]],
            [[4, 0, 0], [16, 1, -1], [28, 3, 3], [36, -2, 5], [39, -8, 3]],
            [[0, 4, -1], [0, 16, -1], [-8, 26, 4], [-16, 25, 9]],
            [[0, -4, -1], [2, -16, -1], [-6, -26, 3], [-14, -27, 8]],
        ]);
        s.hero.pop();
        ocean(s, { unit: 1.1, foam: (x, y) => Math.max(0, 1.05 - Math.hypot((x - 2) / 26, y / 26)), swell: 1.5, tones: ['#10293c', '#17394a', '#204c5a', '#2f646c', '#467e80', '#739c98'] });
        const [x, y] = s.place(-80, 190);
        s.stage.push().move(x, y, -4).rotZ(1.9).rotX(0.24).scale(0.8, 0.8, 0.8);
        const first = s.stage.mat.length;
        SHIPS.destroyer(s.stage);
        repaint(s.stage, first, '#3a78e8');
        s.stage.pop();
        arc(s, s.place(60, 400).concat(150), s.place(40, 400).concat(4), { r: 1.4, seed: 4, forks: 4, amp: 0.1, lamp: 0.2, color: '#a8c8ff' });
    }],
    dron: ['soviet', LOOKS.desert, { yaw: -32, pitch: 12, fov: 38, fit: [0.02, 0.04, 0.98, 0.9] }, (s) => {
        const { eyes } = drone(s.hero);
        desert(s, { unit: 1, seed: 4, rocks: 12 });
        for (const at of eyes) {
            s.glares.push({ at, size: 4, color: lightOf('#ff4a2a', 0.6) });
        }
    }],
};
