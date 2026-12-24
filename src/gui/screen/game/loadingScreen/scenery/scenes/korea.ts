import { color, gradient, ramp } from '../colors';
import { Flak } from '../effects/Flak';
import { glow } from '../effects/glow';
import { Afterburner, strobe, vapour } from '../effects/Jet';
import { petals } from '../effects/Petals';
import { Puffs } from '../effects/Puffs';
import { Glitter, Lights, Ripples } from '../effects/Surface';
import { tracers } from '../effects/Tracers';
import { sway, type Scene } from '../Scene';
type Place = readonly [number, number];
/** What the generator says about a jet: its engines, a place behind them, its wing tips, pixels per metre. */
interface JetPoints {
    fires: readonly Place[];
    back: Place;
    tips: readonly Place[];
    size: number;
}
/** Black Eagles over the palace pond of Seoul. */
export const korea: Scene = {
    group: [150, 1130],
    heart: [466, 984],
    top: 76,
    floor: 442,
    flies: true,
    still: 4,
    colors: { ink: '#0c0a28', accent: '#ff92c2', bright: '#fff0f7', text: '#cbc4ec' },
    rooms: { war: [0, 0, 1280, 372], fireOfWingmen: [60, 40, 860, 240], fireOfHero: [340, 60, 340, 220], air: [0, 0, 1280, 592] },
    groups: [
        { planes: ['sky'] },
        { planes: ['streaks'], motion: { period: 90, ahead: 22, path: [[0, 44, 0, 'ease-in-out'], [0.5, -44, 0, 'ease-in-out'], [1, 44, 0]] } },
        { planes: ['war'] },
        { planes: ['city'], motion: sway(2, 46, 12) },
        { planes: ['fireOfWingmen', 'wingmen'], motion: sway(9, 8.3, 1, -4) },
        { planes: ['fireOfHero', 'hero'], motion: sway(7, 6.7, 2, 5) },
        { planes: ['trees'], motion: sway(11, 46, 12) },
        { planes: ['air'] },
    ],
    start(stage) {
        const city = stage.layer('city'), war = stage.layer('war'), air = stage.layer('air'), jets = stage.points('jets') as unknown as readonly JetPoints[], mast = stage.point('mast');
        const fire = new Afterburner(ramp('#ffffff', '#dff6ff', '#a6dcff', '#b79bff', '#ee7be0', '#ff6aa8', '#c2408c')), puffs = new Puffs(3, [0.2, -0.75, 0.4]);
        const pond = new Ripples(city), windows = new Lights(city, color('#38204e'), 0.24, [12, 12], (x) => x < 590 || x > 1022);
        const moon = new Glitter(city, { x: 586, y: 394, down: 196, spread: [40, 70], count: Math.round(110 * stage.density), colors: ramp('#b9a7e0', '#e6d2ea', '#fff2ea') });
        const flak = new Flak(puffs, { area: [30, 40, 1250, 230], every: 0.9, life: 6, size: 10, tones: gradient(8, '#2b2a6a', '#4a3d86', '#8a5aa4', '#d481b8'), seed: 5 });
        const red = color('#ff5a5a'), mist = color('#d8dcff'), rose = color('#ff7ac0');
        return {
            paint(time) {
                flak.draw(war, time);
                tracers(war, time, { from: [380, 700, 366], every: 1.7, speed: 190, lean: [-34, 26], color: color('#fff3c8'), glow: color('#ff8a5c'), seed: 1 });
                tracers(war, time, { from: [990, 1240, 366], every: 2.3, speed: 170, lean: [-40, 10], color: color('#e8fbff'), glow: color('#48c8ff'), seed: 2 });
                pond.draw(time * 0.6, (y) => 0.4 + (y - 390) * 0.009);
                moon.draw(time);
                windows.draw(time);
                if (strobe(time, 2.1)) {
                    glow(war, mast[0], mast[1], { radius: 9, color: red, strength: 0.8, rings: 3 });
                }
                jets.forEach(({ fires, back, tips, size }, i) => {
                    const layer = stage.layer(i ? 'fireOfWingmen' : 'fireOfHero'), [x, y] = fires[0], away = Math.hypot(back[0] - x, back[1] - y), dx = (back[0] - x) / away, dy = (back[1] - y) / away;
                    tips.forEach((tip) => vapour(layer, tip[0], tip[1], dx, dy, size * 9, mist, time + i));
                    glow(layer, x + dx * size * 1.6, y + dy * size * 1.6, { radius: size * 3.2, color: rose, strength: 0.4, rings: 5, power: 1.4 });
                    fires.forEach(([fx, fy], k) => fire.draw(layer, fx - dx * size * 0.4, fy - dy * size * 0.4, dx, dy, size * 6.4, size * 0.56, time, i * 2 + k));
                    if (strobe(time + i * 0.4)) {
                        glow(layer, tips[0][0], tips[0][1], { radius: Math.max(4, size * 0.7), color: color('#ffffff'), strength: 0.9, rings: 3 });
                    }
                });
                petals(air, time, { count: Math.round(90 * stage.density), wind: 22, fall: 13, area: [-10, 150, 1290, 600], colors: ramp('#8f5fae', '#c47ec0', '#f4a6cf', '#ffd3e4') });
            },
        };
    },
};
