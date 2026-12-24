import { color, gradient, ramp } from '../colors';
import { Flame } from '../effects/Flame';
import { glow } from '../effects/glow';
import { petals } from '../effects/Petals';
import { Puffs } from '../effects/Puffs';
import { ring } from '../effects/Rings';
import { Column } from '../effects/Smoke';
import { Lights, Ripples } from '../effects/Surface';
import { sway, type Scene } from '../Scene';
/** Seconds between two waves, seconds that one is on its way. */
const PERIOD = 2.6, WAY = 3.4;
/** A desolator between burning oil wells. */
export const iraq: Scene = {
    group: [20, 1260],
    heart: [372, 884],
    top: 142,
    floor: 436,
    still: 9.1,
    colors: { ink: '#170c12', accent: '#b6f05a', bright: '#fff0d6', text: '#e0b48c' },
    rooms: { smoke: [120, 0, 1160, 330], fire: [120, 0, 1160, 340], air: [0, 0, 1280, 592] },
    groups: [
        { planes: ['sky'] },
        { planes: ['clouds'], motion: { period: 100, ahead: 25, path: [[0, -44, 0, 'ease-in-out'], [0.5, 44, 0, 'ease-in-out'], [1, -44, 0]] } },
        { planes: ['far', 'smoke', 'wells', 'fire', 'ground', 'man', 'air'], motion: sway(5, 54, 13) },
    ],
    start(stage) {
        const far = stage.layer('far'), ground = stage.layer('ground'), smoke = stage.layer('smoke'), fire = stage.layer('fire'), air = stage.layer('air');
        const fires = stage.points('fires') as readonly (readonly number[])[], feet = stage.point('feet'), gun = stage.point('gun');
        // Lit by the fire below
        const puffs = new Puffs(12, [-0.35, -0.55, 0.45]), tones = gradient(8, '#0d080e', '#1b1017', '#32191c', '#5a2820', '#a04c26');
        const wells = fires.map(([x, y, high], i) => {
            const near = i < 2, tall = high * (near ? 1.2 : 1.5);
            return {
                flame: new Flame({ x, y: y - (near ? high * 0.16 : 0), width: high * (near ? 0.42 : 0.5), height: tall, wind: tall * 0.14, speed: near ? 1.1 : 1.6, seed: i * 7 }),
                light: { radius: high * (near ? 0.42 : 0.62), x: x + tall * 0.03, y: y - tall * 0.3 },
                smoke: new Column(puffs, { x: x + tall * 0.03, y: y - tall * 0.5, rate: near ? 1.7 : 1.1, life: near ? 10 : 11, size: near ? [high * 0.09, 46] : [high * 0.13, high * 0.55], wind: near ? 25 : 8, rise: near ? 25 : 8, tones, share: 244, fade: 0.7, seed: i * 19, spread: near ? 4 : 2, bend: 0.75 }),
            };
        });
        const pools = [new Ripples(far), new Ripples(ground)], windows = new Lights(far, color('#5c2c24'), 0.4), green = color('#a8ff4a'), pale = color('#e6ffb0'), orange = color('#ff9a3a');
        const ageOf = (time: number): number => time % PERIOD;
        return {
            light(time) {
                const age = ageOf(time);
                stage.setLight('pulse', age < 0.12 ? age / 0.12 : 0.2 + 0.8 * Math.exp((0.12 - age) * 1.7));
            },
            paint(time) {
                pools.forEach((pool) => pool.draw(time * 0.6, (y) => 0.3 + (y - 330) * 0.004));
                windows.draw(time);
                wells.forEach((well, i) => {
                    well.smoke.draw(smoke, time);
                    glow(smoke, well.light.x, well.light.y, { radius: well.light.radius * (1 + 0.05 * Math.sin(time * 8 + i) + 0.03 * Math.sin(time * 19 + i * 2)), color: orange, strength: 0.42, rings: 7, power: 1.4 });
                    well.flame.draw(fire, time);
                });
                const wave = Math.floor(time / PERIOD);
                for (const k of [wave - 1, wave]) {
                    const age = time - k * PERIOD, t = age / WAY;
                    if (k >= 0 && t < 1) {
                        ring(air, gun[0], feet[1] + 2, { radius: 16 + 330 * t ** 0.8, flat: 6.6, band: 0.34 + 0.3 * (1 - t), color: green, strength: 0.62 * (1 - t) ** 1.3 });
                    }
                }
                const beat = Math.exp(-ageOf(time) * 2.2);
                glow(air, gun[0], feet[1] - 2, { radius: 44 + 34 * beat, flat: 2.6, color: green, strength: 0.4 + 0.35 * beat, rings: 7 });
                glow(air, gun[0], gun[1], { radius: 10 + 12 * beat, color: pale, strength: 0.5 + 0.4 * beat, rings: 5 });
                petals(air, time, { count: 46, wind: 22, fall: -24, area: [-10, 90, 1290, 520], colors: ramp('#4a1c18', '#8a3018', '#d8601e', '#ffb040') });
            },
        };
    },
};
