import { color, gradient, ramp } from '../colors';
import { flock } from '../effects/Birds';
import { Flag } from '../effects/Flag';
import { flagOf } from '../effects/flags';
import { fogDrift, fogRoom, paintFog } from '../effects/Fog';
import { petals } from '../effects/Petals';
import { Puffs } from '../effects/Puffs';
import { Column } from '../effects/Smoke';
import { sway, type Scene } from '../Scene';
/** Seconds between two flights of birds around the arch. */
const BIRDS = 13;
/** A demolition truck races out of a sandstorm through Roman ruins. */
export const libya: Scene = {
    group: [30, 1250],
    heart: [440, 952],
    top: 172,
    floor: 424,
    still: 7,
    colors: { ink: '#2c1710', accent: '#ffd87e', bright: '#fff8e2', text: '#f0d8ac' },
    rooms: { back: [560, 100, 720, 230], haze: fogRoom(1280, 214, 130), dust: [0, 120, 1280, 380], blown: fogRoom(1280, 338, 150), air: [0, 0, 1280, 592] },
    groups: [
        { planes: ['sky'] },
        { planes: ['storm'], motion: { period: 96, ahead: 20, path: [[0, -36, 0, 'ease-in-out'], [0.5, 36, 0, 'ease-in-out'], [1, -36, 0]] } },
        { planes: ['haze'], motion: fogDrift(70) },
        { planes: ['back', 'far', 'ruins', 'front', 'dust', 'truck', 'blown', 'air'], motion: sway(6, 48, 12), own: { truck: { period: 0.44, path: [[0, 0, 0, 'ease-in-out'], [0.5, 0, -1, 'ease-in-out'], [1, 0, 0]] }, blown: fogDrift(13) } },
    ],
    start(stage) {
        const back = stage.layer('back'), dust = stage.layer('dust'), air = stage.layer('air'), pole = stage.point('pole'), wheels = stage.points('wheels'), second = stage.point('second');
        paintFog(stage.layer('haze'), { color: color('#d8a468'), share: 150, lumps: 4, high: 44, cover: 0.62, seed: 5 });
        paintFog(stage.layer('blown'), { color: color('#f8dfa6'), share: 105, lumps: 5, high: 22, cover: 0.5, seed: 9 });
        const puffs = new Puffs(8, [0.75, 0.55, 0.35]), tones = gradient(8, '#b07a48', '#cf9c62', '#e6bd82', '#f6dca8', '#fff5d8'), black = gradient(8, '#2e2220', '#4a3a34', '#776356', '#a99478');
        const plumes = wheels.map(([x, y], i) => new Column(puffs, { x: x - 6, y: y - 2, rate: i < 2 ? 8 : 5, life: i < 2 ? 4 : 1.7, size: i < 2 ? [5, 46] : [3, 14], wind: i < 2 ? -74 : -92, rise: i < 2 ? 25 : 9, tones, share: i < 2 ? 178 : 190, fade: 1, seed: i * 23, spread: i < 2 ? 9 : 4, bend: 0 }));
        // Something burns behind the dunes
        const fires = [[690, 306, 5], [1000, 304, 4]].map(([x, y, size], i) => new Column(puffs, { x, y, rate: 1.3, life: 16, size: [size * 0.5, size * 3.4], wind: 7, rise: 9.5, tones: black, share: 200, fade: 0.8, seed: 140 + i * 9, spread: 1, bend: 0.7 }));
        const far = new Column(puffs, { x: second[0], y: second[1], rate: 5, life: 5, size: [2, 13], wind: -17, rise: 5, tones, share: 190, fade: 0.95, seed: 90, spread: 2, bend: 0 });
        const flag = new Flag({ x: pole[0] + 2, y: pole[1] + 2, width: 60, height: 34, design: flagOf('Africans')!, shade: '#2c2418', light: '#fff0b8', speed: 1.8 });
        const grains = ramp('#c08a50', '#e6b878', '#fbe0a6'), bird = color('#33201c');
        return {
            paint(time) {
                fires.forEach((smoke) => smoke.draw(back, time));
                far.draw(dust, time);
                plumes.forEach((plume) => plume.draw(dust, time));
                flag.draw(air, time);
                flock(air, (time + 6) % BIRDS, { count: 8, x: 880, y: 118, speed: [-34, -13], spread: [120, 34], color: bird, seed: Math.floor((time + 6) / BIRDS) });
                petals(air, time, { count: 46, wind: 170, fall: 9, area: [-10, 250, 1290, 560], colors: grains });
            },
        };
    },
};
