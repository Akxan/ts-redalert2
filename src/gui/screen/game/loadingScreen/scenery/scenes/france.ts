import { color, gradient, ramp } from '../colors';
import { flock } from '../effects/Birds';
import { Blast } from '../effects/Blast';
import { between, chance, limit } from '../effects/chance';
import { Flag } from '../effects/Flag';
import { flagOf } from '../effects/flags';
import { glow } from '../effects/glow';
import { Puffs } from '../effects/Puffs';
import { Column } from '../effects/Smoke';
import { Lights, Ripples } from '../effects/Surface';
import { sway, type Scene } from '../Scene';
/** Seconds between two shots, and until the first one. */
const PERIOD = 8, FIRST = 1.6, RECOIL = 0.13;
const at = (seconds: number): number => (FIRST + seconds) / PERIOD;
/** Pixels per second to the right. */
const WIND = 13;
/** Smoke in the last sun. */
const SMOKE = ramp('#35295a', '#4c3868', '#6d4a78', '#97627f', '#c57c7d', '#ea9a78', '#ffbf80', '#ffdfa6');
const FAR_SMOKE = gradient(8, '#4b3569', '#5e3f72', '#7d4c79', '#a8617d', '#d98478');
/** The grand cannon on a bastion above Paris. */
export const france: Scene = {
    group: [398, 1118],
    heart: [462, 966],
    top: 158,
    floor: 508,
    flies: true,
    still: FIRST + 0.9,
    colors: { ink: '#15112c', accent: '#ffb45e', bright: '#fff1d6', text: '#cfc3dc' },
    rooms: { city: [0, 144, 1280, 448], air: [0, 0, 1280, 592] },
    groups: [
        { planes: ['sky'] },
        { planes: ['clouds'], motion: { period: 150, ahead: 40, path: [[0, 34, 0, 'ease-in-out'], [0.5, -34, 0, 'ease-in-out'], [1, 34, 0]] } },
        { planes: ['streaks'], motion: { period: 110, ahead: 25, path: [[0, 44, 0, 'ease-in-out'], [0.5, -44, 0, 'ease-in-out'], [1, 44, 0]] } },
        { planes: ['city'], motion: sway(2.5, 46, 12) },
        { planes: ['front', 'barrel', 'gun', 'air'], motion: sway(13, 46, 12), own: {
            // Back in a blow, home again slowly.
            barrel: { period: PERIOD, path: [[0, 0, 0], [at(0), 0, 0, 'ease-out'], [at(RECOIL), 30, 14.6], [at(0.24), 30, 14.6, 'cubic-bezier(.45,0,.3,1)'], [at(1.9), 0, 0], [1, 0, 0]] },
        } },
    ],
    shake: { period: PERIOD, path: [[0, 0, 0], [at(0), 0, 0], [at(0.04), 2, 1.5], [at(0.09), -1.5, -1], [at(0.15), 1, 0.75], [at(0.23), -0.5, -0.5], [at(0.34), 0, 0], [1, 0, 0]] },
    start(stage) {
        const front = stage.layer('front'), city = stage.layer('city'), air = stage.layer('air'), muzzle = stage.point('muzzle'), back = stage.point('back'), pole = stage.point('pole');
        const direction = [muzzle[0] - back[0], muzzle[1] - back[1]] as const, length = Math.hypot(...direction), ax = direction[0] / length, ay = direction[1] / length;
        const puffs = new Puffs(7, [-0.8, 0.35, 0.45]), far = new Puffs(23, [-0.7, -0.35, 0.3], 7), blast = new Blast({ direction, size: 118 });
        const flag = new Flag({ x: pole[0] + 3, y: pole[1] + 4, width: 96, height: 60, design: flagOf('French')!, shade: '#2c1f58', light: '#ffc98a', droop: 0.16 });
        const river = new Ripples(city), puddles = new Ripples(front), windows = new Lights(city, color('#4a3560'), 0.3);
        const fires = [
            new Column(far, { x: 330, y: 376, rate: 0.9, life: 46, size: [2.6, 34], wind: 1.7, rise: 4.4, tones: FAR_SMOKE, seed: 3, step: 24, spread: 7, fade: 0.8, bend: 0.5 }),
            new Column(far, { x: 742, y: 372, rate: 1, life: 26, size: [1.6, 13], wind: 1.6, rise: 3.6, tones: FAR_SMOKE, seed: 11, step: 24, spread: 3, fade: 0.8, bend: 0.5 }),
        ];
        stage.points('lamps').forEach(([x, y], i) => {
            glow(air, x, y, { radius: i ? 20 : 32, color: color('#ffc070'), strength: 0.3, rings: 4, power: 1.5 });
            glow(air, x, y, { radius: i ? 8 : 13, color: color('#fff0b8'), strength: 0.6, rings: 2, power: 1 });
        });
        air.settle();
        return {
            light(time) {
                const age = ageOf(time);
                stage.setLight('flash', age < 0 ? 0 : age < 0.06 ? 1 : Math.exp((0.06 - age) / 0.1));
            },
            paint(time) {
                const age = ageOf(time), shot = Math.floor((time - FIRST) / PERIOD);
                river.draw(time, () => 1.3);
                windows.draw(time);
                fires.forEach((fire) => fire.draw(city, time));
                if (age > 0 && age < 2.4) {
                    puddles.draw(time * 3, () => 2.6 * Math.exp(-age * 1.7));
                }
                flag.draw(air, time);
                if (shot >= 0) {
                    flock(air, age - 0.25, { count: 11, x: 566, y: 400, speed: [-26, -24], spread: [120, 46], color: color('#2b2048'), seed: shot });
                    drawShotSmoke(age, shot);
                    if (age < 0.12) {
                        glow(air, muzzle[0] + ax * 40, muzzle[1] + ay * 40, { radius: 120, color: color('#ff8468'), strength: 0.55, rings: 7, power: 1.6 });
                        glow(air, muzzle[0] + ax * 34, muzzle[1] + ay * 34, { radius: 62, color: color('#ffe9a8'), strength: 0.7, rings: 5, power: 1.3 });
                    }
                    const gone = 33 * (1 - (1 - Math.min(1, age / RECOIL)) ** 2);
                    blast.draw(air, muzzle[0] - ax * gone, muzzle[1] - ay * gone, age, shot);
                    blast.sparks(air, muzzle[0], muzzle[1], age, shot);
                }
            },
        };
        /** Smoke that the shot pushes out and the wind carries away. */
        function drawShotSmoke(age: number, shot: number): void {
            for (let i = 0; i < 40; i++) {
                const born = 0.02 + i * 0.006, own = age - born, life = between(2.4, 6.4, chance(i, shot, 1)), t = own / life;
                if (t <= 0 || t >= 1) {
                    continue;
                }
                // The first ones stay at the muzzle, the last ones shoot far ahead.
                const speed = between(20, 560, (i / 40) ** 1.5) * between(0.7, 1.15, chance(i, shot, 2)), side = (chance(i, shot, 3) - 0.5) * between(1.3, 0.5, i / 40), way = (speed * (1 - Math.exp(-own * 4.6))) / 4.6 - 14;
                const x = muzzle[0] + (ax - ay * side) * way + WIND * own * Math.min(1, 0.25 + own * 0.3), y = muzzle[1] + (ay + ax * side) * way - own * between(4, 11, chance(i, shot, 4));
                const lit = Math.round(limit((muzzle[0] - 26 + own * 9 - x) / 34, -1.6, 1.4)), radius = between(7, between(16, 33, chance(i, shot, 5)), 1 - Math.exp(-own * 4.5));
                puffs.draw(air, x, y, radius, i + shot, SMOKE, limit((t - 0.34) / 0.66) * 0.97, t < 0.5 ? 256 : Math.round(256 - (t - 0.5) * 300), 0, lit);
            }
        }
    },
};
function ageOf(time: number): number {
    return time < FIRST ? -1 : (time - FIRST) % PERIOD;
}
