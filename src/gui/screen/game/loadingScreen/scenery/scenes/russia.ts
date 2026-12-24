import { color, gradient, ramp } from '../colors';
import { arc, sparks } from '../effects/Arc';
import { chance } from '../effects/chance';
import { Flag } from '../effects/Flag';
import { flagOf } from '../effects/flags';
import { Flame } from '../effects/Flame';
import { fogDrift, fogRoom, paintFog } from '../effects/Fog';
import { glow } from '../effects/glow';
import { Puffs } from '../effects/Puffs';
import { Column } from '../effects/Smoke';
import { paintSnow, snowfall, snowRoom } from '../effects/Snow';
import { Lights } from '../effects/Surface';
import { sway, type Scene } from '../Scene';
/** Seconds between two discharges, until the first one and for loading the coil. */
const PERIOD = 7.4, FIRST = 1.6, CHARGE = 1.3;
/** Strokes of one discharge: begin and end in seconds. */
const STROKES = [[0, 0.14], [0.2, 0.42], [0.5, 0.6]] as const;
const LEAN = -0.4;
/** A tesla tank before the Kremlin. */
export const russia: Scene = {
    group: [40, 1240],
    heart: [428, 940],
    top: 168,
    floor: 424,
    still: FIRST + CHARGE + 0.05,
    colors: { ink: '#0c1536', accent: '#ffc27a', bright: '#fff4ea', text: '#c3cdee' },
    rooms: { smoke: [700, 60, 580, 320], air: [0, 0, 1280, 592], drift: fogRoom(1280, 316, 130), farSnow: snowRoom(1280, 592, LEAN), snow: snowRoom(1280, 592, LEAN), nearSnow: snowRoom(1280, 592, LEAN) },
    groups: [
        { planes: ['sky'] },
        { planes: ['clouds'], motion: { period: 110, ahead: 30, path: [[0, -44, 0, 'ease-in-out'], [0.5, 44, 0, 'ease-in-out'], [1, -44, 0]] } },
        { planes: ['airship'], motion: { period: 84, ahead: 21, path: [[0, 60, 5, 'ease-in-out'], [0.5, -60, -5, 'ease-in-out'], [1, 60, 5]] } },
        { planes: ['city', 'farSnow', 'church', 'square', 'smoke', 'drift', 'tank', 'air'], motion: sway(5, 56, 14), own: { farSnow: snowfall(13, LEAN), drift: fogDrift(24) } },
        { planes: ['snow'], motion: snowfall(8.5, LEAN) },
        { planes: ['nearSnow'], motion: snowfall(5.4, LEAN) },
    ],
    start(stage) {
        const { density } = stage, city = stage.layer('city'), smoke = stage.layer('smoke'), air = stage.layer('air');
        const coil = stage.point('coil'), hit = stage.point('hit'), wreck = stage.point('wreck'), flagAt = stage.point('flag'), stars = stage.points('stars');
        paintSnow(stage.layer('farSnow'), { count: Math.round(900 * density), size: [1, 1], color: color('#c9d6f6'), share: [110, 190], lean: LEAN, seed: 1 });
        paintSnow(stage.layer('snow'), { count: Math.round(420 * density), size: [1, 3], color: color('#e8efff'), share: [150, 230], lean: LEAN, seed: 2 });
        paintSnow(stage.layer('nearSnow'), { count: Math.round(70 * density), size: [2, 4], color: color('#ffffff'), share: [150, 215], lean: LEAN, seed: 3 });
        paintFog(stage.layer('drift'), { color: color('#b9c6f0'), share: 120, lumps: 4, high: 26, cover: 0.5, seed: 6 });
        const windows = new Lights(city, color('#4a5488'), 0.12), puffs = new Puffs(5, [0.6, 0.45, 0.4]), hot = gradient(8, '#a8301c', '#e8651e', '#ffb03a', '#ffe48a', '#fffbe0');
        const flames = [[-12, 6, 17, 34], [10, 5, 15, 27], [0, 8, 24, 48]].map(([dx, dy, width, height], i) => new Flame({ x: wreck[0] + dx, y: wreck[1] + dy, width, height, wind: 7, seed: i * 9 }));
        const black = new Column(puffs, { x: wreck[0], y: wreck[1] - 14, rate: 3.4, life: 11, size: [6, 38], wind: 23, rise: 27, tones: gradient(8, '#0f1330', '#1f2344', '#3a375a', '#6d5470', '#b97b7c'), hot, share: 235, fade: 0.8, seed: 7, spread: 5, bend: 0.8 });
        const fumes = stage.points('exhausts').map(([x, y], i) => new Column(puffs, { x, y, rate: 4, life: 2.4, size: [1.5, 10], wind: 14, rise: 17, tones: gradient(8, '#5a6a9c', '#8c9cc8', '#c4cdea', '#f0f0fa'), share: 150, seed: i * 31, spread: 2 }));
        const flag = new Flag({ x: flagAt[0] + 1, y: flagAt[1], width: 34, height: 19, design: flagOf('Russians')!, shade: '#2c1238', light: '#ffc0a0', speed: 1.3 });
        const bolt = { colors: ramp('#ffffff', '#e6fbff', '#8fdcffd8', '#4a9cff90', '#3468f050'), wild: 0.1, branches: 5 }, spark = { colors: ramp('#ffffff', '#b8ecff', '#5aa8ffa0'), wild: 0.24 }, cold = color('#8fd8ff'), grains = ramp('#ffffff', '#d4f4ff', '#ffe49a', '#ffb04a', '#e0602a'), red = color('#ff3a2c');
        for (const [x, y] of stage.points('lights')) {
            const near = (y - 342) / -90;
            glow(air, x, y, { radius: 34 * Math.max(0.3, near), color: color('#ffc46a'), strength: 0.5, rings: 6, power: 1.5 });
        }
        air.settle();
        /** Seconds of the running round, less than 0 before the first one. */
        const ageAt = (time: number): number => (time < FIRST ? -1 : (time - FIRST) % PERIOD);
        const struck = (age: number): boolean => STROKES.some(([from, to]) => age - CHARGE >= from && age - CHARGE < to);
        return {
            light(time) {
                const age = ageAt(time), after = age - CHARGE - 0.6;
                stage.setLight('flash', struck(age) ? (Math.floor(time * 24) % 3 ? 1 : 0.7) : age > 0 && age < CHARGE ? (chance(Math.floor(time * 11), 5) < age / CHARGE ? 0.3 : 0.1) : after > 0 ? 0.4 - after * 2 : age > CHARGE ? 0.4 : 0);
            },
            paint(time) {
                const age = ageAt(time), shot = Math.floor((time - FIRST) / PERIOD), after = age - CHARGE;
                windows.draw(time);
                flag.draw(city, time);
                stars.forEach(([x, y], i) => glow(city, x, y, { radius: (i ? 11 : 17) + Math.sin(time * 1.7 + i * 2) * 1.5, color: red, strength: 0.75, rings: 5, power: 1.5 }));
                black.draw(smoke, time);
                flames.forEach((flame) => flame.draw(smoke, time));
                glow(smoke, wreck[0], wreck[1], { radius: 44 + 5 * Math.sin(time * 9) + 3 * Math.sin(time * 23), color: color('#ff9a3c'), strength: 0.34, rings: 6, power: 1.4 });
                fumes.forEach((fume) => fume.draw(air, time));
                if (age > 0 && after < 0) {
                    const load = age / CHARGE;
                    glow(air, ...coil, { radius: 8 + 28 * load, color: cold, strength: 0.25 + 0.5 * load, rings: 6 });
                    for (let i = 0; i < 4; i++) {
                        const strike = Math.floor(time * 18) * 5 + i;
                        if (chance(strike, 9) < load) {
                            const turn = chance(strike, 10) * Math.PI * 2, far = 9 + 16 * chance(strike, 11);
                            arc(air, coil, [coil[0] + Math.cos(turn) * far, coil[1] + Math.sin(turn) * far], strike, spark);
                        }
                    }
                }
                if (struck(age)) {
                    const strike = Math.floor(time * 22);
                    glow(air, ...coil, { radius: 52, color: cold, strength: 0.75, rings: 7 });
                    glow(air, ...hit, { radius: 62, color: cold, strength: 0.75, rings: 7 });
                    arc(air, coil, hit, strike, bolt);
                }
                if (after > 0) {
                    STROKES.forEach(([from], i) => sparks(air, ...hit, after - from, { count: 26, speed: 120, fall: 190, life: 1.1, colors: grains, seed: shot * 3 + i }));
                }
            },
        };
    },
};
