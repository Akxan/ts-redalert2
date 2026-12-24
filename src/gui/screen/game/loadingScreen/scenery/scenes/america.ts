import { color, gradient, ramp } from '../colors';
import { flock } from '../effects/Birds';
import { chance } from '../effects/chance';
import { Chutes } from '../effects/Chutes';
import { Flak } from '../effects/Flak';
import { glow } from '../effects/glow';
import { Puffs } from '../effects/Puffs';
import { Column } from '../effects/Smoke';
import { Glitter, Ripples } from '../effects/Surface';
import { sway, type Motion, type Scene } from '../Scene';
/** The transports cross the picture from right to left once per round. */
const FLIGHT: Motion = { period: 250, ahead: 76, path: [[0, 560, 0], [1, -1300, 0]] };
const flightAt = (time: number): number => 560 - 1860 * ((((time + FLIGHT.ahead!) / FLIGHT.period) % 1 + 1) % 1);
/** Open tail of every transport while it stands where the generator put it, and how far away it is. */
const DOORS = [[964, 106, 0], [1118, 66, 1], [824, 62, 1], [1218, 114, 2], [1022, 35, 2]] as const;
const SMOKE = gradient(8, '#41607a', '#5d7888', '#8a9498', '#c9ab97', '#f0c79a');
/** Paratroopers over the harbour of New York, early in the morning. */
export const america: Scene = {
    group: [250, 1230],
    heart: [452, 964],
    top: 140,
    floor: 414,
    flies: true,
    still: 6,
    colors: { ink: '#0d1c33', accent: '#ffc470', bright: '#fff4da', text: '#c0d0dc' },
    rooms: { flak: [0, 0, 1280, 330], drops: [0, 0, 1280, 352] },
    groups: [
        { planes: ['sky'] },
        { planes: ['clouds'], motion: { period: 170, ahead: 42, path: [[0, 30, 0, 'ease-in-out'], [0.5, -30, 0, 'ease-in-out'], [1, 30, 0]] } },
        { planes: ['streaks'], motion: { period: 120, ahead: 30, path: [[0, 40, 0, 'ease-in-out'], [0.5, -40, 0, 'ease-in-out'], [1, 40, 0]] } },
        { planes: ['flak'] },
        { planes: ['city'], motion: sway(2, 46, 12) },
        { planes: ['drops'] },
        { planes: ['flight'], motion: FLIGHT },
        { planes: ['far'], motion: sway(4, 13, 3, 2) },
        { planes: ['mates'], motion: sway(6, 11, 5, 3), own: { mates: sway(1, 7.3, 2, -3) } },
        { planes: ['hero'], motion: sway(9, 9.6, 2.4, 2), own: { hero: sway(-2, 6.1, 1, 4) } },
    ],
    start(stage) {
        const city = stage.layer('city'), drops = stage.layer('drops'), sky = stage.layer('flak'), torch = stage.point('torch');
        const puffs = new Puffs(5, [0.75, -0.1, 0.4]), water = new Ripples(city);
        const sun = new Glitter(city, { x: 1030, y: 356, down: 210, spread: [30, 86], count: Math.round(150 * stage.density), colors: ramp('#f3cf98', '#ffe2a6', '#fff2c4', '#fffbe6') });
        const flak = [
            new Flak(puffs, { area: [40, 60, 700, 250], every: 0.8, life: 7, size: 11, tones: gradient(8, '#2b4560', '#48637a', '#8a8f92', '#e2b48c'), seed: 1 }),
            new Flak(puffs, { area: [820, 40, 1270, 200], every: 1.1, life: 7, size: 9, tones: gradient(8, '#34506a', '#546c80', '#94979a', '#ecc094'), seed: 2 }),
        ];
        const fires = [
            new Column(puffs, { x: 120, y: 344, rate: 0.8, life: 44, size: [3, 30], wind: 3, rise: 4.6, tones: SMOKE, seed: 4, spread: 5, fade: 0.85, bend: 0.4 }),
            new Column(puffs, { x: 336, y: 350, rate: 0.9, life: 30, size: [2, 16], wind: 3, rise: 4, tones: SMOKE, seed: 9, spread: 3, fade: 0.85, bend: 0.4 }),
        ];
        const chutes = new Chutes({
            every: 0.62, life: 38, drift: 2.2, sink: 5, haze: '#8fb0b4',
            door(i, moment) {
                const [x, y, away] = DOORS[Math.floor(chance(i, 7) * DOORS.length)], at = x + flightAt(moment);
                return at > 330 && at < 1300 ? [at, y, away] : undefined;
            },
        });
        const gull = color('#f2e6d2');
        return {
            paint(time) {
                water.draw(time * 0.7, (y) => 0.5 + (y - 352) * 0.008);
                sun.draw(time);
                glow(city, torch[0], torch[1], { radius: 17 + 1.5 * Math.sin(time * 5.3) + Math.sin(time * 8.9), color: color('#ffe9a4'), strength: 0.5, rings: 4, power: 1.5 });
                flak.forEach((part) => part.draw(sky, time));
                fires.forEach((fire) => fire.draw(sky, time));
                chutes.draw(drops, time);
                const round = Math.floor((time + 9) / 17);
                flock(drops, (time + 9) % 17, { count: 7, x: 760, y: 330, speed: [34, -7], spread: [70, 26], color: gull, seed: round });
            },
        };
    },
};
