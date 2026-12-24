import { color, gradient } from '../colors';
import { beam } from '../effects/Beam';
import { flock } from '../effects/Birds';
import { FIRE } from '../effects/Blast';
import { Flag } from '../effects/Flag';
import { flagOf } from '../effects/flags';
import { fogDrift, fogRoom, paintFog } from '../effects/Fog';
import { glow } from '../effects/glow';
import { Puffs } from '../effects/Puffs';
import { Column } from '../effects/Smoke';
import { Lights, Ripples } from '../effects/Surface';
import { sway, type Scene } from '../Scene';
/** Seconds between two shots, and until the first one. */
const PERIOD = 9, FIRST = 3.4;
const at = (seconds: number): number => (FIRST + seconds) / PERIOD;
/** A sniper on a roof by the Thames, Big Ben in the fog. */
export const britain: Scene = {
    group: [60, 1230],
    heart: [440, 952],
    top: 138,
    floor: 422,
    still: 6,
    colors: { ink: '#07151a', accent: '#ffd98e', bright: '#f9f7de', text: '#b6cec2' },
    rooms: { beams: [0, 0, 1280, 340], farFog: fogRoom(1280, 210, 200), lowFog: fogRoom(1280, 330, 190), nearFog: fogRoom(1280, 290, 200), smoke: [80, 20, 560, 300], air: [0, 0, 1280, 592] },
    groups: [
        { planes: ['sky'] },
        { planes: ['clouds'], motion: { period: 120, ahead: 30, path: [[0, 44, 0, 'ease-in-out'], [0.5, -44, 0, 'ease-in-out'], [1, 44, 0]] } },
        { planes: ['beams'] },
        { planes: ['balloons'], motion: sway(5, 17, 4, 3) },
        { planes: ['farFog'], motion: fogDrift(120, 30) },
        // The bus crosses the river and vanishes behind Parliament.
        { planes: ['city', 'bus', 'tower', 'lowFog'], motion: sway(3, 50, 12), own: { bus: { period: 34, ahead: 12, path: [[0, -470, 0], [0.82, 380, 0], [1, 380, 0]] }, lowFog: fogDrift(-88, 20) } },
        { planes: ['nearFog'], motion: fogDrift(56, 10) },
        { planes: ['smoke', 'roofs', 'sniper', 'air'], motion: sway(10, 50, 12), own: { sniper: { period: PERIOD, path: [[0, 0, 0], [at(0), 0, 0], [at(0.04), -3, -1, 'ease-out'], [at(0.5), 0, 0], [1, 0, 0]] } } },
    ],
    start(stage) {
        const city = stage.layer('city'), tower = stage.layer('tower'), beams = stage.layer('beams'), smoke = stage.layer('smoke'), air = stage.layer('air');
        const clock = stage.point('clock'), muzzle = stage.point('muzzle'), mast = stage.point('mast');
        paintFog(stage.layer('farFog'), { color: color('#8db39a'), share: 150, lumps: 4, high: 58, cover: 0.62, seed: 3 });
        paintFog(stage.layer('lowFog'), { color: color('#a3c4a4'), share: 170, lumps: 5, high: 40, cover: 0.6, seed: 8 });
        paintFog(stage.layer('nearFog'), { color: color('#7da08f'), share: 90, lumps: 4, high: 50, cover: 0.55, seed: 13 });
        const river = new Ripples(city), windows = [new Lights(city, color('#2f4a48'), 0.3), new Lights(tower, color('#4a5a4c'), 0.16, [12, 12], (_, y) => y > 290)], puffs = new Puffs(4, [-0.75, 0.55, 0.35]);
        const tones = gradient(8, '#22393e', '#3f5b5a', '#6a8a7c', '#a4bf9e', '#d8e4ba');
        const fumes = stage.points('stacks').map(([x, y], i) => new Column(puffs, { x, y, rate: 1.5, life: 11, size: [3, 24], wind: 13, rise: 12, tones, share: 170, fade: 0.9, seed: i * 17, spread: 5, bend: 0.7 }));
        const flag = new Flag({ x: mast[0] + 1, y: mast[1], width: 30, height: 16, design: flagOf('British')!, shade: '#2a4a50', light: '#e2ecc0', speed: 1.1 });
        const crow = color('#101c20'), pale = color('#d9ecd0'), warm = color('#fff0b4');
        return {
            paint(time) {
                beam(beams, 236, 336, 24 + 14 * Math.sin(time * 0.24), { length: 420, width: [4, 34], color: pale, strength: 0.4, fade: 0.9 });
                beam(beams, 1016, 336, -20 + 16 * Math.sin(time * 0.19 + 2), { length: 430, width: [4, 36], color: pale, strength: 0.4, fade: 0.9 });
                river.draw(time * 0.7, (y) => 0.35 + (y - 400) * 0.006);
                windows.forEach((lights) => lights.draw(time));
                glow(tower, clock[0], clock[1], { radius: 62 + 2 * Math.sin(time * 1.3), color: warm, strength: 0.42, rings: 7, power: 1.7 });
                flag.draw(tower, time);
                fumes.forEach((fume) => fume.draw(smoke, time));
                const age = time < FIRST ? -1 : (time - FIRST) % PERIOD, shot = Math.floor((time - FIRST) / PERIOD);
                if (age < 0) {
                    return;
                }
                if (age < 0.09) {
                    glow(air, muzzle[0] + 7, muzzle[1], { radius: 40, color: color('#ffcf80'), strength: 0.6, rings: 5 });
                    glow(air, muzzle[0] + 6, muzzle[1], { radius: 11, flat: 1.8, color: FIRE[0], strength: 1, rings: 3 });
                }
                if (age < 0.4) {
                    // Track of the bullet in the fog
                    air.touch(muzzle[0], muzzle[1] - 8, 1280, muzzle[1] + 2);
                    for (let x = muzzle[0] + 10; x < 1280; x++) {
                        air.mix(x, Math.round(muzzle[1] - (x - muzzle[0]) * 0.012), pale, Math.round(150 * (1 - age / 0.4) * (1 - (x - muzzle[0]) / 900)));
                    }
                }
                puffs.draw(air, muzzle[0] + 10 + age * 12, muzzle[1] - age * 6, 3 + age * 5, shot, tones, Math.min(1, age / 1.6), Math.max(0, Math.round(200 - age * 130)));
                flock(air, age - 0.15, { count: 9, x: 230, y: 236, speed: [44, -34], spread: [150, 40], color: crow, seed: shot });
            },
        };
    },
};
