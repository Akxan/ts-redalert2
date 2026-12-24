import { color, gradient, ramp } from '../colors';
import { beam } from '../effects/Beam';
import { chance } from '../effects/chance';
import { Flag } from '../effects/Flag';
import { flagOf } from '../effects/flags';
import { glow } from '../effects/glow';
import { petals } from '../effects/Petals';
import { Puffs } from '../effects/Puffs';
import { paintRain, rainfall, rainRoom } from '../effects/Rain';
import { Column } from '../effects/Smoke';
import { onGround, onTop, splashes } from '../effects/Splashes';
import { Lights, Ripples } from '../effects/Surface';
import { sway, type Scene } from '../Scene';
/** Searchlights in the park behind the gate: column, row, middle direction, swing in degrees, seconds of a swing. */
const LAMPS = [[404, 344, -14, 17, 21], [668, 344, 8, 20, 27], [968, 340, 20, 16, 24]] as const;
/** Seconds between two flashes of far guns. */
const GUNS = 3.7;
/** A tank destroyer in the rain before the Brandenburg Gate. */
export const germany: Scene = {
    group: [150, 1190],
    heart: [440, 952],
    top: 192,
    whole: [112, 190],
    floor: 442,
    still: 5,
    colors: { ink: '#0a1522', accent: '#ffbf6a', bright: '#fff3da', text: '#b9ccd4' },
    rooms: { beams: [0, 0, 1280, 352], smoke: [760, 180, 300, 240], air: [0, 0, 1280, 592], farRain: rainRoom(1280, 592), rain: rainRoom(1280, 592), nearRain: rainRoom(1280, 592) },
    groups: [
        { planes: ['sky'] },
        { planes: ['clouds'], motion: { period: 80, ahead: 18, path: [[0, 44, 0, 'ease-in-out'], [0.5, -44, 0, 'ease-in-out'], [1, 44, 0]] } },
        { planes: ['beams'] },
        { planes: ['gate', 'farRain', 'avenue', 'smoke', 'tank', 'air'], motion: sway(5, 52, 12), own: { farRain: rainfall(0.92) } },
        { planes: ['rain'], motion: rainfall(0.66) },
        { planes: ['nearRain'], motion: rainfall(0.47) },
    ],
    start(stage) {
        const { density } = stage, gate = stage.layer('gate'), avenue = stage.layer('avenue'), tank = stage.layer('tank'), smoke = stage.layer('smoke'), air = stage.layer('air'), beams = stage.layer('beams');
        const headlight = stage.point('headlight'), exhausts = stage.points('exhausts'), pole = stage.point('pole');
        paintRain(stage.layer('farRain'), { count: Math.round(760 * density), length: [4, 8], color: color('#a6c6d2'), share: [44, 84], seed: 1 });
        paintRain(stage.layer('rain'), { count: Math.round(360 * density), length: [9, 17], color: color('#bfdce6'), share: [56, 112], seed: 2 });
        paintRain(stage.layer('nearRain'), { count: Math.round(110 * density), length: [20, 34], color: color('#d8eef4'), share: [54, 104], seed: 3 });
        const puddles = new Ripples(gate), windows = new Lights(gate, color('#2a3038'), 0.1, [12, 12], (x) => x < 300 || x > 930), puffs = new Puffs(9, [-0.5, 0.5, 0.4]);
        const fumes = exhausts.map(([x, y], i) => new Column(puffs, { x: x + 2, y, rate: 4, life: 2.6, size: [1.5, 11], wind: 21, rise: 15, tones: gradient(8, '#26333e', '#44545c', '#7f8780', '#c9a878'), share: 150, seed: i * 31, spread: 2 }));
        const flag = new Flag({ x: pole[0] + 2, y: pole[1] + 2, width: 66, height: 40, design: flagOf('Germans')!, shade: '#16303f', light: '#ffd08a', droop: 0.22, speed: 1.1 });
        const covered = (x: number, y: number): boolean => [avenue, tank].some((layer) => { const i = layer.at(x, y); return i >= 0 && layer.rest[i] >>> 24 > 0; });
        const street = onGround([0, 362, 1280, 592], (x, y) => !covered(x, y)), steel = onTop(tank), drop = color('#d4edf5');
        // Light of the headlamp in the rain. The gun hides the other one.
        const cold = color('#dff4ff');
        beam(air, ...headlight, 257, { length: 230, width: [5, 38], color: cold, strength: 0.46, fade: 1.4 });
        glow(air, ...headlight, { radius: 26, color: cold, strength: 0.6, rings: 5, power: 1.5 });
        glow(air, ...headlight, { radius: 6, color: color('#ffffff'), strength: 1, rings: 3 });
        air.settle();
        return {
            paint(time) {
                LAMPS.forEach(([x, y, angle, swing, period], i) => {
                    const way = angle + swing * Math.sin((time / period) * Math.PI * 2 + i * 2), a = (way * Math.PI) / 180;
                    beam(beams, x, y, way, { length: 390, width: [5, 30], color: color('#cfe6e0'), strength: 0.42, fade: 0.8 });
                    glow(beams, x + Math.sin(a) * 268, y - Math.cos(a) * 268, { radius: 46, flat: 2.3, color: color('#dcebdc'), strength: 0.36, rings: 5 });
                });
                const shot = Math.floor(time / GUNS), age = time - shot * GUNS - chance(shot, 1) * 1.6;
                if (age > 0 && age < 0.5 && chance(Math.floor(age * 22), shot) > 0.35) {
                    glow(beams, 320 + chance(shot, 2) * 660, 330, { radius: 190, flat: 1.7, color: color('#ffb469'), strength: 0.42 * (1 - age * 1.7), rings: 7 });
                }
                puddles.draw(time * 1.5, (y) => 0.35 + (y - 350) * 0.0045);
                windows.draw(time);
                fumes.forEach((fume) => fume.draw(smoke, time));
                flag.draw(air, time);
                splashes(air, time, Math.round(210 * density), drop, street);
                splashes(air, time * 1.2, Math.round(44 * density), drop, steel);
                petals(air, time, { count: 16, wind: -46, fall: 30, area: [-10, 190, 1290, 560], colors: ramp('#7d6a34', '#b08a3a', '#d8b04c') });
            },
        };
    },
};
