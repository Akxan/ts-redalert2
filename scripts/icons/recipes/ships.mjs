import { ALLIED_MACHINES as A } from '../models/machines-allied.mjs';
import { AIRCRAFT as F } from '../models/aircraft.mjs';
import { T } from '../models/armor.mjs';
import { SHIPS } from '../models/ships.mjs';
import { flash, jet, smoke } from '../scene/effects.mjs';
import { LOOKS } from '../scene/looks.mjs';
import { ocean, wake } from '../scene/sets.mjs';

const calm = (look, seed) => ({ ...look, ranges: [], clouds: { ...look.clouds, seed, count: 8, low: 1, high: 11 } });

export const SHIPS_AT_SEA = {
    dest: ['allied', calm(LOOKS.day, 4), { yaw: 32, pitch: 9, fov: 36, fit: [0.01, 0.06, 0.99, 0.84] }, (s) => {
        const { tips } = SHIPS.destroyer(s.hero);
        ocean(s, { unit: 2, foam: wake(66, 14, 26) });
        flash(s, tips[0], [0.99, 0, 0.14], 4);
    }],
    agis: ['allied', calm(LOOKS.morning, 9), { yaw: -34, pitch: 9, fov: 36, fit: [0.02, 0.05, 0.98, 0.84] }, (s) => {
        const { launch } = SHIPS.aegis(s.hero);
        ocean(s, { unit: 2, foam: wake(68, 16, 26) });
        const [x, y, z] = launch;
        smoke(s.effects, [[x, y, z, 5], [x + 1, y, z + 16, 4], [x + 3, y, z + 30, 3]], { kind: 'white', heat: 0.35 });
        jet(s, [x + 4, y, z + 38], [-0.1, 0, -1], 2, 12);
        s.effects.push().move(x + 5, y, z + 46).rotY(0.1);
        s.effects.lathe(0, 0, [[1.8, -8], [1.8, 6], [0.02, 12]], T.whitePlain, { n: 12, open: true });
        s.effects.pop();
    }],
    carr: ['allied', calm(LOOKS.day, 14), { yaw: 30, pitch: 15, fov: 44, fit: [-0.04, 0.05, 1.04, 0.9] }, (s) => {
        const { start } = SHIPS.carrier(s.hero);
        ocean(s, { unit: 2.4, foam: wake(80, 17, 28) });
        s.hero.push().move(start[0] + 14, start[1] + 12, start[2] + 13).rotZ(-0.1).rotY(-0.2).rotX(0.2).scale(0.62, 0.62, 0.62);
        s.hero.layer(9);
        const { nozzles } = F.hornet(s.hero);
        const from = nozzles.map((p) => s.hero.tf(p));
        s.hero.layer(0).pop();
        for (const p of from) {
            jet(s, p, [-1, 0, -0.24], 1.7, 12);
        }
    }],
    hovr: ['soviet', calm(LOOKS.day, 22), { yaw: -34, pitch: 9, fov: 36, fit: [0.04, 0.08, 0.96, 0.85] }, (s) => {
        const { tips } = SHIPS.seaScorpion(s.hero);
        ocean(s, { unit: 1.8, foam: wake(48, 16, 22), rocks: 3 });
        flash(s, tips[1], [0.83, 0, 0.56], 3);
    }],
    sub: ['soviet', calm(LOOKS.storm, 7), { yaw: -38, pitch: 9, fov: 36, fit: [0.02, 0.1, 0.98, 0.82] }, (s) => {
        s.hero.push().rotY(-0.1);
        SHIPS.submarine(s.hero);
        s.hero.pop();
        ocean(s, { unit: 2, z: 2, foam: wake(66, 9, 26), swell: 1.6, tones: ['#10293c', '#17394a', '#204c5a', '#2f646c', '#467e80', '#739c98'] });
    }],
    dred: ['soviet', calm(LOOKS.sunset, 12), { yaw: 47, pitch: 10, fov: 38, fit: [-0.02, 0.05, 1.02, 0.86] }, (s) => {
        const { rockets, back } = SHIPS.dreadnought(s.hero);
        ocean(s, { unit: 2.2, foam: wake(74, 18, 28), tones: ['#1c2a50', '#2c3a60', '#4a4a70', '#74587a', '#a86c78', '#e09a78'], crest: '#ffe0a8' });
        jet(s, rockets[1], back, 3.6, 14);
        const [x, y, z] = rockets[1];
        smoke(s.effects, [[x - 8, y, z - 2, 5], [x - 22, y + 3, z + 2, 9], [x - 44, y - 3, z + 12, 14]], { kind: 'grey', heat: 0.2 });
    }],
    sapc: ['soviet', calm(LOOKS.dusk, 5), { yaw: -36, pitch: 12, fov: 34, fit: [0.03, 0.07, 0.97, 0.87] }, (s) => {
        A.hovercraft(s.hero, true);
        ocean(s, { unit: 1.8, z: 0.4, foam: wake(46, 21, 22), tones: ['#1c2c5c', '#28406c', '#38567c', '#4c6e8c', '#6c8ca0', '#a0b4b8'] });
    }],
};
