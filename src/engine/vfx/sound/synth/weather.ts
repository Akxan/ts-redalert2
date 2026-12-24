import type { VfxRandom } from "../../core/VfxRandom";
import { Wave, type SlowRecipe } from "./Wave";
const FINE = 22050;
const COARSE = 11025;
const CURVE_POINTS = 1024;
/** Curves of claps have this many points per second. */
const CLAP_RATE = 1000;
/** Grains that are strewn at a time. */
const PORTION = 1500;
/** A part of a slow recipe that changes a sound in place. */
type SlowStep = Generator<void, void>;
/** A slow loop between 0 and 1: some whole periods with random phases, so that it does not repeat inside. */
function createSwell(random: VfxRandom, periods: readonly number[]): Wave {
    const curve = Wave.loop(CURVE_POINTS, 1);
    const { samples } = curve;
    for (const count of periods) {
        const phase = random.next();
        const weight = random.range(0.6, 1);
        for (let i = 0; i < CURVE_POINTS; i++) {
            samples[i] += weight * Math.sin(2 * Math.PI * ((i * count) / CURVE_POINTS + phase));
        }
    }
    const low = Math.min(...samples);
    const high = Math.max(...samples);
    for (let i = 0; i < CURVE_POINTS; i++) {
        samples[i] = (samples[i] - low) / (high - low);
    }
    return curve;
}
/** A few small sounds that are strewn over a loop again and again. */
function createGrains(count: number, seconds: number, draw: (grain: Wave) => void): Wave[] {
    return Array.from({ length: count }, () => {
        const grain = Wave.single(FINE, seconds);
        draw(grain);
        return grain;
    });
}
/** Most are far away and faint, few are near. */
function pickLoudness(random: VfxRandom, faintest: number): number {
    return (random.sign() * faintest) / (faintest + random.next() * (1 - faintest));
}
interface Strewing {
    /** How many fall per second. */
    density: number;
    /** Loudness of the faintest one compared to the loudest one. */
    faintest: number;
    gain: number;
    /** Lets the loudness follow a curve. */
    force?: Wave;
}
/** Strews grains over a loop. */
function* strew(wave: Wave, random: VfxRandom, grains: Wave[], { density, faintest, gain, force }: Strewing): SlowStep {
    const seconds = wave.samples.length / wave.rate;
    for (let i = Math.round(density * seconds); i > 0; i--) {
        const place = random.next();
        const loudness = gain * pickLoudness(random, faintest) * (force ? force.at(place) : 1);
        wave.mix(random.pick(grains), loudness, place * seconds);
        if (i % PORTION === 0) {
            yield;
        }
    }
    yield;
}
function* cutBand(wave: Wave, low: number, high: number): SlowStep {
    wave.filter("high", low);
    yield;
    wave.filter("low", high);
    yield;
}
interface Rain {
    seconds: number;
    /** Per second: all drops, those that fall close by, those that ring in a puddle. */
    drops: number;
    near: number;
    puddles: number;
    /** Deep noise of the rain all around. */
    roar: number;
}
function* createRain(random: VfxRandom, { seconds, drops, near, puddles, roar }: Rain): SlowRecipe {
    const wave = Wave.loop(FINE, seconds).noise(random);
    yield;
    yield* cutBand(wave, 180, 950);
    wave.shape(createSwell(random, [1, 2, 3, 5]), roar * 0.75, roar * 0.5);
    yield;
    yield* strew(wave, random, createGrains(32, 0.0045, (grain) =>
        grain.strike(0, 800 * Math.pow(5, random.next()), random.range(0.0004, 0.0012), 1)), { density: drops, faintest: 0.16, gain: 0.42 });
    yield* strew(wave, random, createGrains(16, 0.02, (grain) =>
        grain.strike(0, random.range(420, 1100), random.range(0.002, 0.004), 0.6)
            .burst(random, 0, { low: 1000, high: 5500, attack: 0.0002, decay: random.range(0.0012, 0.003), gain: 0.8 })),
        { density: near, faintest: 0.3, gain: 0.65 });
    yield* strew(wave, random, createGrains(16, 0.07, (grain) =>
        grain.strike(0, random.range(800, 2200), random.range(0.006, 0.013), 0.8, random.range(1.15, 1.5))),
        { density: puddles, faintest: 0.3, gain: 0.6 });
    return wave;
}
/** A patter in which the nearest drops and a few puddles can be told apart. */
export function* rainLight(random: VfxRandom): SlowRecipe {
    const wave = yield* createRain(random, { seconds: 5.5, drops: 600, near: 34, puddles: 12, roar: 0.2 });
    wave.drive(1.1);
    yield;
    return wave.finish(56);
}
/** A downpour: dense, with a roar below. */
export function* rainHeavy(random: VfxRandom): SlowRecipe {
    const wave = yield* createRain(random, { seconds: 4, drops: 2000, near: 90, puddles: 20, roar: 0.44 });
    wave.drive(1.3);
    yield;
    return wave.finish(48);
}
/** Gusts: the stronger it blows, the louder and higher it sounds. The strongest ones howl a little. */
export function* wind(random: VfxRandom): SlowRecipe {
    const gust = createSwell(random, [1, 2, 3, 4, 7]);
    const howl = Wave.loop(COARSE, 9).noise(random);
    yield;
    howl.filter("band", (place) => 390 + 330 * gust.at(place), 11).shape(gust, 0, 0.16);
    yield;
    const wave = Wave.loop(COARSE, 9).noise(random);
    yield;
    wave.filter("band", (place) => 170 + 260 * gust.at(place), 1);
    yield;
    wave.filter("low", (place) => 420 + 700 * gust.at(place)).mix(howl);
    yield;
    wave.shape(gust, 0.3, 0.7).shape(createSwell(random, [29, 43, 61, 88]), 0.7, 0.3);
    yield;
    wave.drive(1.1);
    yield;
    return wave.finish(96);
}
/** Grains driven over the ground in streams. */
export function* sandHiss(random: VfxRandom): SlowRecipe {
    const force = createSwell(random, [19, 31, 46, 67]).shape(createSwell(random, [1, 2, 4]), 0.35, 0.65);
    const wave = Wave.loop(FINE, 5).noise(random);
    yield;
    wave.filter("band", (place) => 1500 + 2300 * force.at(place), 0.9).shape(force, 0.08, 0.6);
    yield;
    const grains = createGrains(24, 0.004, (grain) => grain.strike(0, random.range(2600, 7200), random.range(0.0003, 0.0008), 1));
    yield* strew(wave, random, grains, { density: 1200, faintest: 0.15, gain: 0.7, force });
    wave.drive(1.2);
    yield;
    return wave.finish(40);
}
/** Snow in the air is almost silent: a breath and the tick of single crystals. */
export function* snowHiss(random: VfxRandom): SlowRecipe {
    const wave = Wave.loop(FINE, 6).noise(random);
    yield;
    yield* cutBand(wave, 320, 1500);
    wave.shape(createSwell(random, [1, 2, 3]), 0.2, 0.3);
    const crystals = createGrains(16, 0.01, (grain) => grain.strike(0, random.range(2800, 6400), random.range(0.0006, 0.0018), 1));
    yield* strew(wave, random, crystals, { density: 170, faintest: 0.1, gain: 0.35 });
    return wave.finish(48);
}
/** Flames flap, embers snap in small volleys. */
export function* fire(random: VfxRandom): SlowRecipe {
    const seconds = 5;
    const wave = Wave.loop(FINE, seconds).noise(random);
    yield;
    const breath = wave.copy();
    yield* cutBand(breath, 450, 1500);
    yield* cutBand(wave, 70, 260);
    wave.mix(breath, 0.22);
    wave.shape(createSwell(random, [17, 29, 41, 58]), 0.3, 0.7).shape(createSwell(random, [1, 2, 3]), 0.6, 0.4);
    const snaps = createGrains(24, 0.03, (grain) => {
        const center = random.range(1300, 5000);
        grain.burst(random, 0, { low: center * 0.7, high: center * 1.5, attack: 0.0002, decay: random.range(0.0008, 0.004), gain: 1 })
            .strike(0, random.range(300, 650), 0.003, 0.5);
    });
    for (let i = 0; i < 40; i++) {
        let at = random.next() * seconds;
        for (let volley = random.int(1, 5); volley > 0; volley--) {
            wave.mix(random.pick(snaps), pickLoudness(random, 0.12), at);
            at += random.range(0.008, 0.06);
        }
    }
    yield;
    wave.drive(1.4);
    yield;
    return wave.finish(48);
}
/** One piece of a bolt or its echo. */
interface Clap {
    at: number;
    /** Seconds in which it swells and falls to a third. */
    attack: number;
    decay: number;
    gain: number;
}
interface Roll {
    rate: number;
    seconds: number;
    claps: readonly Clap[];
    /** Hz at the start and in the end, and the seconds between. */
    bright: number;
    dark: number;
    fade: number;
    /** Lower edge in Hz. */
    deep: number;
}
/** Noise that comes in overlapping claps and grows duller, as sound does that comes from further and further away. */
function* createRoll(random: VfxRandom, { rate, seconds, claps, bright, dark, fade, deep }: Roll): SlowRecipe {
    const getBrightness = (place: number) => dark + (bright - dark) * Math.exp((-place * seconds) / fade);
    const curve = Wave.single(CLAP_RATE, seconds);
    for (const { at, attack, decay, gain } of claps) {
        const clap = Wave.single(CLAP_RATE, attack + decay * 6);
        clap.samples.fill(1);
        curve.mix(clap.swell(attack, decay), gain, at);
    }
    // A narrow band holds less of the noise, make up for it.
    curve.samples.forEach((level, i, all) => all[i] = level * Math.sqrt(bright / getBrightness(i / all.length)));
    const wave = Wave.single(rate, seconds).noise(random).shape(curve, 0, 1);
    yield;
    wave.filter("low", getBrightness);
    yield;
    wave.filter("high", deep);
    yield;
    return wave;
}
/** Echoes that come later and later, each softer than the ones before. */
function createEchoes(random: VfxRandom, count: number, from: number, to: number, length: number, gain: number): Clap[] {
    return Array.from({ length: count }, (_, i) => {
        const age = i / count;
        return {
            at: from + (to - from) * (age + random.range(0, 0.8 / count)), attack: length * random.range(0.3, 0.8),
            decay: length * random.range(0.6, 1.2), gain: gain * random.range(0.45, 1) * (1 - 0.7 * age),
        };
    });
}
/** A bolt close by: it cracks, tears, booms and rolls away. */
export function* thunderNear(random: VfxRandom): SlowRecipe {
    const claps: Clap[] = [{ at: 0, attack: 0, decay: 0.012, gain: 1 }];
    for (let at = random.range(0.03, 0.05); at < 0.24; at += random.range(0.022, 0.055)) {
        claps.push({ at, attack: 0, decay: random.range(0.008, 0.022), gain: random.range(0.5, 1) });
    }
    claps.push({ at: 0.13, attack: 0.05, decay: 0.24, gain: 0.8 }, ...createEchoes(random, 7, 0.45, 2.5, 0.26, 0.42));
    const wave = yield* createRoll(random, { rate: FINE, seconds: 3.6, claps, bright: 6500, dark: 260, fade: 0.2, deep: 55 });
    wave.drive(2);
    yield;
    return wave.finish(64);
}
/** Thunder behind the horizon: no crack, it swells and rolls. */
export function* thunderFar(random: VfxRandom): SlowRecipe {
    const claps = [{ at: 0, attack: 0.3, decay: 0.3, gain: 0.8 }, ...createEchoes(random, 6, 0.7, 3.4, 0.3, 1)];
    const wave = yield* createRoll(random, { rate: COARSE, seconds: 5, claps, bright: 520, dark: 190, fade: 1.2, deep: 60 });
    wave.drive(1.4);
    yield;
    return wave.finish(96);
}
/** The ground shakes after something big blew up. */
export function* rumble(random: VfxRandom): SlowRecipe {
    const claps = [{ at: 0, attack: 0.01, decay: 0.16, gain: 1 }, ...createEchoes(random, 5, 0.2, 1.3, 0.16, 0.95)];
    const wave = yield* createRoll(random, { rate: COARSE, seconds: 2.4, claps, bright: 620, dark: 130, fade: 0.22, deep: 48 });
    wave.strike(0, 120, 0.1, 0.5, 0.45).drive(1.8);
    yield;
    return wave.finish(96);
}
/** After a nuclear missile: the blast wave rolls over the land and comes back from the hills. */
export function* rumbleHuge(random: VfxRandom): SlowRecipe {
    const claps = [
        { at: 0, attack: 0.03, decay: 0.6, gain: 1 }, ...createEchoes(random, 6, 0.3, 1.3, 0.3, 0.6),
        { at: 1.4, attack: 0.25, decay: 0.7, gain: 0.75 }, ...createEchoes(random, 8, 1.8, 4.4, 0.45, 0.6),
    ];
    const wave = yield* createRoll(random, { rate: COARSE, seconds: 6.4, claps, bright: 1100, dark: 140, fade: 0.7, deep: 42 });
    wave.strike(0, 84, 0.45, 0.5, 0.55).drive(1.8);
    yield;
    return wave.finish(96);
}
