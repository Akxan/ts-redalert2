import { color, gradient, ramp } from '../colors';
import { arc } from '../effects/Arc';
import { beam } from '../effects/Beam';
import { chance } from '../effects/chance';
import { Flag } from '../effects/Flag';
import { flagOf } from '../effects/flags';
import { glow } from '../effects/glow';
import { petals } from '../effects/Petals';
import { Puffs } from '../effects/Puffs';
import { Column } from '../effects/Smoke';
import { Ripples } from '../effects/Surface';
import { sway, type Scene } from '../Scene';
/** Searchlights: column, middle direction, swing in degrees, seconds of a swing, whose. */
const LAMPS = [[96, 16, 15, 23, 0], [262, -9, 13, 29, 0], [1020, 11, 14, 26, 1], [1188, -17, 15, 21, 1]] as const;
/** Seconds between two sparks from coil to coil. */
const SPARK = 3.1;
/** The two armies face to face. For everybody who takes no side. */
export const duel: Scene = {
    group: [110, 1170],
    heart: [384, 896],
    top: 138,
    floor: 412,
    still: 6,
    colors: { ink: '#15112e', accent: '#ffc870', bright: '#fff4de', text: '#d0c3dc' },
    rooms: { halo: [340, 0, 600, 338], boil: [500, 150, 280, 200], beams: [0, 0, 1280, 338], air: [0, 0, 1280, 592] },
    groups: [
        { planes: ['sky'] },
        { planes: ['clouds'], motion: { period: 100, ahead: 25, path: [[0, -44, 0, 'ease-in-out'], [0.5, 44, 0, 'ease-in-out'], [1, -44, 0]] } },
        { planes: ['halo', 'nuke', 'boil'], motion: sway(2, 46, 10), own: { nuke: { period: 38, path: [[0, 0, 2, 'ease-in-out'], [0.5, 0, -3, 'ease-in-out'], [1, 0, 2]] } } },
        { planes: ['beams'] },
        { planes: ['far', 'bases', 'front', 'left', 'right', 'air'], motion: sway(5, 46, 10), own: { left: { period: 0.31, path: [[0, 0, 0], [0.5, 0.34, 0], [1, 0, 0]] }, right: { period: 0.27, path: [[0, 0, 0], [0.5, -0.34, 0], [1, 0, 0]] } } },
    ],
    start(stage) {
        const halo = stage.layer('halo'), boil = stage.layer('boil'), beams = stage.layer('beams'), bases = stage.layer('bases'), air = stage.layer('air'), far = stage.layer('far'), front = stage.layer('front');
        const coils = stage.points('coils'), masts = stage.points('masts'), hot = new Puffs(3, [0, -0.6, 0.6]), cool = new Puffs(6, [0, 0.7, 0.4]);
        const fire = gradient(8, '#a8403a', '#e0703e', '#fca650', '#ffd880', '#fff4c0');
        const stem = new Column(hot, { x: 640, y: 316, rate: 3.6, life: 4.6, size: [15, 13], wind: 0, rise: 28, tones: fire, share: 236, fade: 0.95, seed: 1, spread: 7, bend: 0 });
        const skirts = [-1, 1].map((side) => new Column(hot, { x: 640 + side * 20, y: 326, rate: 2.4, life: 5, size: [15, 9], wind: side * 15, rise: 2.4, tones: fire, share: 224, fade: 1, seed: 60 + side, spread: 4, bend: 0 }));
        const blue = color('#9ccaff'), red = color('#ff9a86'), sides = [{ smoke: gradient(8, '#26335c', '#4a5f92', '#8aa4cc', '#cfe0f4'), wind: -13 }, { smoke: gradient(8, '#4a1c28', '#84363a', '#c06a5c', '#f0b496'), wind: 13 }];
        const fumes = stage.points('exhausts').map(([x, y], i) => new Column(cool, { x, y, rate: 4, life: 2.8, size: [2, 13], wind: sides[i].wind, rise: 17, tones: sides[i].smoke, share: 160, seed: i * 31, spread: 2 }));
        // The blast blows both flags away from the middle.
        const flags = ['Americans', 'Russians'].map((name, i) => new Flag({ x: masts[i][0] + (i ? 2 : -2), y: masts[i][1] + 2, width: 62, height: 35, side: i ? 1 : -1, design: flagOf(name)!, shade: i ? '#3a1024' : '#1a2450', light: '#ffd49a', speed: 1.5 }));
        const roads = [new Ripples(far), new Ripples(front)], spark = { colors: ramp('#ffffff', '#ffe4dc', '#ff8c7cd0', '#ff4a4a70'), wild: 0.16, branches: 2 }, ember = color('#ffcf7e'), coil = color('#ff8c7c');
        return {
            paint(time) {
                glow(halo, 640, 172, { radius: 208 + 7 * Math.sin(time * 0.9), color: ember, strength: 0.42 + 0.05 * Math.sin(time * 2.1), rings: 9, power: 1.5 });
                glow(halo, 640, 316, { radius: 150, flat: 2.2, color: ember, strength: 0.5, rings: 7 });
                skirts.forEach((skirt) => skirt.draw(boil, time));
                stem.draw(boil, time);
                LAMPS.forEach(([x, angle, swing, period, side], i) => beam(beams, x, 338, angle + swing * Math.sin((time / period) * Math.PI * 2 + i * 1.7), { length: 420, width: [4, 27], color: side ? red : blue, strength: 0.4, fade: 0.8 }));
                roads.forEach((road) => road.draw(time * 0.8, (y) => 0.3 + (y - 330) * 0.0035));
                const round = Math.floor(time / SPARK), age = time - round * SPARK;
                if (age < 0.42 && chance(Math.floor(time * 20), 2) > 0.18) {
                    arc(bases, coils[0], coils[1], Math.floor(time * 20), spark);
                    coils.forEach(([x, y]) => glow(bases, x, y, { radius: 34, color: coil, strength: 0.6, rings: 6 }));
                }
                coils.forEach(([x, y], i) => glow(bases, x, y, { radius: 13 + 2 * Math.sin(time * 5 + i * 2), color: coil, strength: 0.42, rings: 5 }));
                flags.forEach((flag) => flag.draw(air, time));
                fumes.forEach((fume) => fume.draw(air, time));
                petals(air, time, { count: 54, wind: 9, fall: 15, area: [-10, -10, 1290, 560], colors: ramp('#5a4a62', '#8a6a70', '#d8804a', '#ffc070') });
            },
        };
    },
};
