import { T } from '../models/armor.mjs';
import { AIRCRAFT as F, missile } from '../models/aircraft.mjs';
import { jet } from '../scene/effects.mjs';
import { sea } from '../scene/grounds.mjs';
import { CUMULUS, LOOKS } from '../scene/looks.mjs';
import { ocean } from '../scene/sets.mjs';
import { plane } from '../scene/stage.mjs';

/** Turns the machine in the air: bank around its length, climb upwards. */
const flying = (m, { bank = 0, climb = 0, up = 0 }, draw) => {
    m.push().move(0, 0, up).rotY(-climb).rotX(bank);
    const points = draw(m), out = {};
    for (const [key, list] of Object.entries(points)) {
        out[key] = Array.isArray(list[0]) ? list.map((p) => m.tf(p)) : m.tf(list);
    }
    out.back = m.tn([-1, 0, 0]);
    m.pop();
    return out;
};
const cloudy = (look, options) => ({ ...look, clouds: { ...(look.clouds ?? CUMULUS), count: 11, low: -14, high: 14, size: 8, ...options }, ranges: [] });

export const AIRCRAFT = {
    falc: ['allied', cloudy(LOOKS.day, { seed: 3 }), { yaw: 38, pitch: 16, fov: 34, fit: [0.03, 0.06, 0.97, 0.82] }, (s) => {
        const { tail, back } = flying(s.hero, { bank: -0.42, climb: 0.1, up: 200 }, F.harrier);
        ocean(s, { unit: 1.4 });
        jet(s, tail, back, 2, 16, { colors: ['#58b4ff', '#bce8ff', '#ffffff'], lamp: 0.4 });
    }],
    beag: ['allied', cloudy(LOOKS.sunset, { seed: 6 }), { yaw: -40, pitch: 14, fov: 34, fit: [0.03, 0.06, 0.97, 0.82] }, (s) => {
        const { nozzles, back } = flying(s.hero, { bank: 0.5, climb: 0.14, up: 220 }, F.blackEagle);
        plane(s.stage, sea({ unit: 1.6, tones: ['#3c2a58', '#54345e', '#74425e', '#985460', '#c07060', '#e89a68'], crest: '#ffd49a' }));
        for (const n of nozzles) {
            jet(s, n, back, 3.4, 26);
        }
    }],
    pro: ['allied', cloudy({ ...LOOKS.day, ground: '#a8c8e0' }, { seed: 12, tones: ['#7c98c4', '#a8c0dc', '#dce6ee', '#ffffff'] }), { yaw: 30, pitch: -10, fov: 34, fit: [0.03, 0.05, 0.97, 0.82] }, (s) => {
        const { nozzles, back } = flying(s.hero, { bank: 0.35, climb: 0.2, up: 260 }, F.hornet);
        for (const n of nozzles) {
            jet(s, n, back, 2.6, 18);
        }
    }],
    shad: ['allied', { ...cloudy(LOOKS.night, { seed: 5, count: 6, low: 1, high: 12, size: 6 }), ambient: 1.7, rim: { side: 150, up: 30, color: '#a8ccff', power: 2.6 }, disc: { side: 8, up: 8, size: 6.4, color: '#e8eeff', halo: 6, strength: 0.6, moon: true }, ranges: LOOKS.night.ranges }, { yaw: 36, pitch: 2, fov: 34, fit: [0.03, 0.03, 0.97, 0.84] }, (s) => {
        flying(s.hero, { bank: -0.1, climb: -0.1, up: 60 }, (m) => F.nighthawk(m, { turn: 0.3 }));
        ocean(s, { unit: 2, tones: ['#0c2248', '#123058', '#1a3f6a', '#265480', '#3a6c98', '#6098bc'] });
    }],
    zep: ['soviet', { ...cloudy({ ...LOOKS.sunset, ground: '#e8b090' }, { seed: 8 }), rim: { side: 160, up: 10, color: '#ff9a4a', power: 1.6 } }, { yaw: 32, pitch: -9, fov: 38, fit: [0.02, 0.02, 0.98, 0.7] }, (s) => {
        const { bay } = flying(s.hero, { climb: -0.05, up: 300 }, F.kirov);
        for (let i = 0; i < 3; i++) {
            s.hero.push().move(bay[0] - i * 4, bay[1], bay[2] - 7 - i * 11).rotY(0.4 + i * 0.35);
            s.hero.layer(9);
            missile(s.hero, 0, 0, 0, 13, 3, T.red);
            s.hero.layer(0);
            s.hero.pop();
        }
    }],
};
