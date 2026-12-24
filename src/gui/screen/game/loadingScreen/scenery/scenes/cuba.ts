import { color, gradient, ramp } from '../colors';
import { arc } from '../effects/Arc';
import { beam } from '../effects/Beam';
import { between, chance } from '../effects/chance';
import { Flag } from '../effects/Flag';
import { flagOf } from '../effects/flags';
import { glow } from '../effects/glow';
import { petals } from '../effects/Petals';
import { paintRain, rainfall, rainRoom } from '../effects/Rain';
import { onGround, splashes } from '../effects/Splashes';
import { Ripples } from '../effects/Surface';
import { Surge } from '../effects/Surge';
import { sway, type Scene } from '../Scene';
/** Seconds between two strokes of lightning, until the first one, and how each of them flickers. */
const PERIOD = 6.6, FIRST = 1.7;
const STROKES = [[0, 0.09, 1], [0.14, 0.2, 0.6], [0.27, 0.45, 0.9]] as const;
/** Seconds between two waves at the same place, and of the first one. */
const WAVES = [[5.3, 0.5], [6.1, 3.1], [4.4, 1.9]] as const;
/** Storm over the seawall of Havana. */
export const cuba: Scene = {
    group: [40, 1240],
    heart: [424, 936],
    top: 176,
    floor: 420,
    still: FIRST + 0.05,
    colors: { ink: '#10152b', accent: '#ffc27a', bright: '#fff3e0', text: '#bcc6de' },
    rooms: { bolt: [240, 0, 1040, 312], spray: [560, 40, 720, 440], air: [0, 0, 1280, 592], farRain: rainRoom(1280, 592), rain: rainRoom(1280, 592) },
    groups: [
        { planes: ['sky'] },
        { planes: ['clouds'], motion: { period: 64, ahead: 12, path: [[0, 44, 0, 'ease-in-out'], [0.5, -44, 0, 'ease-in-out'], [1, 44, 0]] } },
        { planes: ['bolt', 'sea', 'street', 'spray', 'avenue', 'farRain', 'car', 'man', 'air'], motion: sway(5, 52, 12), own: { farRain: rainfall(0.8) } },
        { planes: ['rain'], motion: rainfall(0.56) },
    ],
    start(stage) {
        const { density } = stage, bolt = stage.layer('bolt'), sea = stage.layer('sea'), street = stage.layer('street'), spray = stage.layer('spray'), air = stage.layer('air');
        const beacon = stage.point('beacon'), flagAt = stage.point('flag'), lights = stage.points('lights'), headlights = stage.points('headlights'), surf = stage.points('surf') as unknown as readonly (readonly number[])[];
        paintRain(stage.layer('farRain'), { count: Math.round(620 * density), length: [4, 9], color: color('#a9bcd8'), share: [40, 80], seed: 4 });
        paintRain(stage.layer('rain'), { count: Math.round(240 * density), length: [11, 22], color: color('#cfe0f0'), share: [50, 104], seed: 5 });
        const water = [new Ripples(sea), new Ripples(street)], mist = color('#c4d8dc'), tones = gradient(8, '#4a6c84', '#7397aa', '#a3c2ca', '#d2e6e4', '#ffffff'), drops = ramp('#8fb4c2', '#c6dfe0', '#f4fffa');
        const slope = (surf[0][1] - surf[1][1]) / (surf[0][0] - surf[1][0]), waves = surf.map(([, , size]) => new Surge({ size, wind: -58, slope, tones, drops, mist }));
        const flag = new Flag({ x: flagAt[0], y: flagAt[1], width: 26, height: 15, side: -1, design: flagOf('Confederation')!, shade: '#1c2440', light: '#ffc89a', speed: 2.2 });
        const strike = { colors: ramp('#ffffff', '#f0ecff', '#c4c0ffc8', '#8f8cf070'), wild: 0.17, branches: 7 }, violet = color('#b8b4ff'), warm = color('#ffc46a'), cold = color('#fff4cc'), drop = color('#cfe2ee');
        lights.forEach(([x, y], i) => i !== 2 && glow(air, x, y, { radius: 62 / (1 + i * 0.62), color: warm, strength: 0.5, rings: 7, power: 1.5 }));
        for (const [x, y] of headlights) {
            beam(air, x, y, 262, { length: 190, width: [4, 30], color: cold, strength: 0.34, fade: 1.5 });
            glow(air, x, y, { radius: 20, color: cold, strength: 0.62, rings: 5, power: 1.5 });
        }
        air.settle();
        const road = onGround([0, 330, 1280, 592], () => true);
        const ageOf = (time: number): number => (time < FIRST ? -1 : (time - FIRST) % PERIOD);
        const strengthOf = (age: number): number => STROKES.find(([from, to]) => age >= from && age < to)?.[2] ?? 0;
        return {
            light(time) {
                const age = ageOf(time);
                stage.setLight('flash', Math.max(strengthOf(age), age > 0.45 && age < 0.9 ? 0.4 - (age - 0.45) * 0.9 : 0));
            },
            paint(time) {
                const age = ageOf(time), round = Math.floor((time - FIRST) / PERIOD), strength = strengthOf(age);
                if (strength > 0) {
                    const x = between(700, 1190, chance(round, 21)), top = between(30, 120, chance(round, 22)), foot = x + between(-90, 60, chance(round, 23));
                    glow(bolt, x, top, { radius: 230, flat: 1.7, color: violet, strength: 0.66 * strength, rings: 8, power: 1.3 });
                    arc(bolt, [x, top], [foot, 301], round * 3 + (age > 0.25 ? 1 : 0), strike);
                    glow(bolt, foot, 300, { radius: 70, flat: 2.6, color: violet, strength: 0.6 * strength, rings: 6 });
                }
                // The lamp of the lighthouse turns: to both sides a beam, towards the viewer a flash.
                const turn = time * 0.9, side = Math.cos(turn), flash = Math.max(0, Math.sin(turn)) ** 10;
                beam(bolt, beacon[0], beacon[1], side > 0 ? 90 : 270, { length: 40 + 300 * Math.abs(side), width: [2, 4 + 26 * Math.abs(side)], color: cold, strength: 0.5 * Math.abs(side), fade: 1.1 });
                glow(sea, beacon[0], beacon[1], { radius: 9 + 30 * flash, color: cold, strength: 0.5 + 0.5 * flash, rings: 6 });
                flag.draw(sea, time);
                water[0].draw(time * 1.7, (y) => 0.5 + (y - 300) * 0.012);
                water[1].draw(time * 1.4, (y) => 0.35 + (y - 320) * 0.004);
                for (let i = surf.length - 1; i >= 0; i--) {
                    const [period, ahead] = WAVES[i], at = (time + ahead) % period;
                    if (at < Surge.LIFE) {
                        waves[i].draw(spray, surf[i][0], surf[i][1], at, Math.floor((time + ahead) / period) * 3 + i);
                    }
                }
                // One of the lamps has a bad contact.
                if (chance(Math.floor(time * 14), 3) > 0.2 + 0.5 * Math.max(0, Math.sin(time * 0.7))) {
                    glow(air, lights[2][0], lights[2][1], { radius: 27, color: warm, strength: 0.5, rings: 6, power: 1.5 });
                }
                splashes(air, time, Math.round(170 * density), drop, road);
                petals(air, time, { count: 20, wind: -190, fall: 34, area: [-10, 120, 1290, 540], colors: ramp('#2c4a38', '#4a7044', '#8a9a54') });
            },
        };
    },
};
