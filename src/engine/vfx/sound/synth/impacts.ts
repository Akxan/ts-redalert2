import type { VfxRandom } from "../../core/VfxRandom";
import { Wave } from "./Wave";
const FINE = 22050;
const COARSE = 11025;
/** Frequency in Hz, seconds until it has fallen to a third, loudness. */
type Tone = readonly [number, number, number];
/** All overtones of a struck body, slightly off from piece to piece. */
function strikeBody(wave: Wave, random: VfxRandom, at: number, tones: readonly Tone[], pitch: number, gain: number, ringing: number = 1): void {
    for (const [frequency, decay, loudness] of tones) {
        wave.strike(at, frequency * pitch * random.range(0.98, 1.02), decay * ringing, loudness * gain * random.range(0.75, 1));
    }
}
const BRASS: Tone[] = [[3350, 0.05, 0.8], [3385, 0.045, 0.4], [5120, 0.036, 1], [7240, 0.022, 0.6], [9150, 0.012, 0.4]];
const SHEET: Tone[] = [
    [310, 0.05, 0.5], [545, 0.09, 0.8], [830, 0.1, 1], [1240, 0.085, 0.8], [1710, 0.075, 0.75], [2380, 0.06, 0.6],
    [3150, 0.045, 0.5], [4300, 0.03, 0.4], [6100, 0.018, 0.25],
];
const PLANK: Tone[] = [[310, 0.024, 1], [505, 0.02, 0.8], [860, 0.014, 0.6], [1430, 0.008, 0.45], [2250, 0.005, 0.25]];
const PEBBLE: Tone[] = [[640, 0.007, 0.7], [1480, 0.008, 1], [2350, 0.006, 0.8], [3700, 0.004, 0.5]];
/** A case drops on something hard: a high tink with two or three tiny hops. */
export function brassOnStone(random: VfxRandom): Wave {
    const wave = Wave.single(FINE, 0.24);
    const pitch = random.range(0.93, 1.07);
    let at = 0;
    let gain = 1;
    for (let hop = 0; hop < 3; hop++) {
        wave.burst(random, at, { low: 4000, high: 9500, attack: 0.0002, decay: 0.0012, gain: gain * 1.2 });
        strikeBody(wave, random, at, BRASS, pitch * random.range(0.995, 1.005), gain);
        at += random.range(0.03, 0.05) / (hop + 1);
        gain *= random.range(0.3, 0.45);
    }
    return wave.finish(56);
}
export function brassOnSoil(random: VfxRandom): Wave {
    const wave = Wave.single(FINE, 0.09);
    strikeBody(wave, random, 0, BRASS, random.range(0.82, 0.92), 0.5, 0.22);
    wave.strike(0, 420, 0.009, 0.7, 0.8);
    wave.burst(random, 0, { low: 400, high: 2600, attack: 0.001, decay: 0.009, gain: 0.7 });
    return wave.finish(32);
}
/** Torn sheet metal: clangs, tips over and settles. */
export function metalOnStone(random: VfxRandom): Wave {
    const wave = Wave.single(FINE, 0.55);
    const pitch = random.range(0.8, 1.2);
    let at = 0;
    let gain = 1;
    for (let hop = 0; hop < 4; hop++) {
        wave.burst(random, at, { low: 900, high: 8000, attack: 0.0005, decay: 0.007, gain: gain * 1.5 });
        strikeBody(wave, random, at, SHEET, pitch * (1 + hop * 0.04), gain, 0.85);
        at += random.range(0.05, 0.095);
        gain *= random.range(0.4, 0.7);
    }
    return wave.finish(40);
}
export function metalOnSoil(random: VfxRandom): Wave {
    const wave = Wave.single(COARSE, 0.26);
    strikeBody(wave, random, 0, SHEET, random.range(0.7, 0.9), 0.55, 0.4);
    wave.strike(0, 130, 0.035, 1, 0.65);
    wave.burst(random, 0, { low: 180, high: 1100, attack: 0.002, decay: 0.022, gain: 0.8 });
    return wave.finish(32);
}
/** Rubble: a dry clack and crumbs that roll away. */
export function stone(random: VfxRandom): Wave {
    const wave = Wave.single(FINE, 0.24);
    strikeBody(wave, random, 0, PEBBLE, random.range(0.8, 1.2), 1);
    wave.strike(0, 260, 0.014, 0.8, 0.85);
    wave.burst(random, 0, { low: 700, high: 5000, attack: 0.0005, decay: 0.006, gain: 0.9 });
    wave.burst(random, 0.01, { low: 1400, high: 6000, attack: 0.012, decay: 0.04, gain: 0.2 });
    for (let i = random.int(5, 8); i > 0; i--) {
        const at = random.range(0.02, 0.17);
        strikeBody(wave, random, at, PEBBLE, random.range(1.3, 2.1), random.range(0.2, 0.4) * (1 - at / 0.22), 0.7);
    }
    return wave.finish(40);
}
/** A splintered board: a hollow knock and one more as it falls over. */
export function wood(random: VfxRandom): Wave {
    const wave = Wave.single(COARSE, 0.24);
    const pitch = random.range(0.85, 1.2);
    strikeBody(wave, random, 0, PLANK, pitch, 1);
    wave.burst(random, 0, { low: 500, high: 3500, attack: 0.0005, decay: 0.004, gain: 0.7 });
    const second = random.range(0.055, 0.1);
    strikeBody(wave, random, second, PLANK, pitch * random.range(1.1, 1.25), 0.45);
    wave.burst(random, second, { low: 700, high: 3500, attack: 0.0005, decay: 0.003, gain: 0.3 });
    return wave.finish(32);
}
/** Glass: a bright crash that breaks up into single tinkling shards. */
export function glass(random: VfxRandom): Wave {
    const wave = Wave.single(FINE, 0.5);
    wave.strike(0, 980, 0.008, 0.5, 0.8);
    wave.burst(random, 0, { low: 2200, high: 9500, attack: 0.0006, decay: 0.02, gain: 1.3 });
    for (let i = 0; i < 34; i++) {
        const at = i < 10 ? random.range(0, 0.015) : Math.min(0.36, -0.09 * Math.log(1 - random.next()));
        const pitch = random.range(2600, 6200);
        const gain = random.range(0.25, 0.6) * Math.exp(-at / 0.2);
        const decay = random.range(0.008, 0.026);
        wave.strike(at, pitch, decay, gain).strike(at, pitch * random.range(1.4, 1.75), decay * 0.6, gain * 0.6);
    }
    return wave.finish(48);
}
/** Something wet falls: a dull thud, a slap, a short squelch. */
export function flesh(random: VfxRandom): Wave {
    const wave = Wave.single(COARSE, 0.26);
    wave.strike(0, random.range(170, 200), 0.03, 1, 0.5);
    wave.burst(random, 0, { low: 260, high: 1500, attack: 0.002, decay: 0.016, gain: 1 });
    let at = random.range(0.035, 0.05);
    for (let i = random.int(3, 5); i > 0; i--) {
        const center = random.range(420, 900);
        wave.burst(random, at, { low: center, high: center * 1.7, attack: 0.004, decay: 0.01, gain: random.range(0.25, 0.5) });
        wave.strike(at, center * 0.8, 0.009, 0.2, 1.4);
        at += random.range(0.016, 0.034);
    }
    return wave.drive(1.5).finish(36);
}
/** Lands in sand: grains spray and trickle. */
export function sandPuff(random: VfxRandom): Wave {
    const wave = Wave.single(FINE, 0.26);
    wave.strike(0, 190, 0.016, 0.45, 0.7);
    wave.burst(random, 0, { low: 1500, high: 6500, attack: 0.006, decay: 0.028, gain: 0.8 });
    wave.burst(random, 0.03, { low: 3200, high: 8500, attack: 0.03, decay: 0.04, gain: 0.3 });
    return wave.finish(32);
}
/** Lands in snow: softer and lower, with a crunch. */
export function snowPuff(random: VfxRandom): Wave {
    const wave = Wave.single(COARSE, 0.2);
    wave.strike(0, 150, 0.018, 0.5, 0.75);
    wave.burst(random, 0, { low: 350, high: 1800, attack: 0.004, decay: 0.02, gain: 0.7 });
    for (let i = random.int(6, 9); i > 0; i--) {
        const at = random.range(0.005, 0.09);
        wave.burst(random, at, { low: 1400, high: 4200, attack: 0.0005, decay: 0.003, gain: random.range(0.2, 0.5) * (1 - at / 0.12) });
    }
    return wave.finish(32);
}
/** A drop or splinter falls into water: a patter and a few bubbles whose tone rises a little. */
export function splashSmall(random: VfxRandom): Wave {
    const wave = Wave.single(FINE, 0.3);
    wave.burst(random, 0, { low: 500, high: 3500, attack: 0.001, decay: 0.01, gain: 1 });
    wave.burst(random, 0.012, { low: 1100, high: 6500, attack: 0.018, decay: 0.036, gain: 0.55 });
    let at = random.range(0.02, 0.035);
    for (let i = random.int(3, 5); i > 0; i--) {
        wave.strike(at, random.range(700, 1900), random.range(0.007, 0.014), random.range(0.3, 0.6), random.range(1.15, 1.4));
        at += random.range(0.018, 0.045);
    }
    return wave.finish(40);
}
/** Something heavy falls into water: a hollow plunge, then the spray comes down in bursts. */
export function splashBig(random: VfxRandom): Wave {
    const wave = Wave.single(FINE, 1);
    wave.strike(0, random.range(120, 150), 0.05, 0.7, 1.5);
    wave.burst(random, 0, { low: 220, high: 1600, attack: 0.008, decay: 0.06, gain: 1.2 });
    let at = 0.02;
    for (let gain = 0.75; gain > 0.15; gain *= 0.72) {
        const low = random.range(700, 1300);
        wave.burst(random, at, { low, high: low * 5, attack: random.range(0.02, 0.05), decay: random.range(0.05, 0.11), gain });
        at += random.range(0.06, 0.14);
    }
    for (let i = 0; i < 24; i++) {
        const drop = 0.1 + 0.7 * random.next() * random.next();
        wave.strike(drop, random.range(600, 2600), random.range(0.004, 0.012), random.range(0.15, 0.4) * (1.1 - drop), random.range(1.1, 1.35));
    }
    return wave.finish(40);
}
/** Contact points of a mechanism. */
const CATCH: Tone[] = [[1450, 0.005, 0.6], [2320, 0.006, 1], [3680, 0.004, 0.8], [5400, 0.0025, 0.5]];
const BREECH: Tone[] = [
    [168, 0.05, 1], [395, 0.06, 0.8], [640, 0.05, 0.75], [1120, 0.04, 0.6], [1790, 0.028, 0.5], [2900, 0.016, 0.35], [4300, 0.009, 0.2],
];
/** A rifle magazine: out with a click, in with a firmer clack. */
export function magazineClick(random: VfxRandom): Wave {
    const wave = Wave.single(FINE, 0.3);
    const pitch = random.range(0.94, 1.06);
    strikeBody(wave, random, 0, CATCH, pitch * 1.15, 0.55);
    wave.burst(random, 0.006, { low: 2500, high: 7500, attack: 0.02, decay: 0.014, gain: 0.12 });
    const seat = random.range(0.115, 0.14);
    wave.strike(seat, 310, 0.009, 0.7, 0.85);
    strikeBody(wave, random, seat, CATCH, pitch * 0.82, 1, 1.5);
    wave.burst(random, seat, { low: 900, high: 5200, attack: 0.0005, decay: 0.005, gain: 0.7 });
    strikeBody(wave, random, seat + 0.026, CATCH, pitch * 1.3, 0.35);
    return wave.finish(40);
}
/** The breech of a gun: it swings open, a shell slides in, it falls shut. */
export function breechClack(random: VfxRandom): Wave {
    const wave = Wave.single(FINE, 0.62);
    const pitch = random.range(0.92, 1.08);
    strikeBody(wave, random, 0, BREECH, pitch * 1.25, 0.5, 0.7);
    wave.burst(random, 0, { low: 800, high: 5000, attack: 0.0005, decay: 0.006, gain: 0.4 });
    wave.burst(random, 0.05, { low: 500, high: 2600, attack: 0.1, decay: 0.03, gain: 0.26 });
    const shut = random.range(0.24, 0.27);
    wave.strike(shut, 105, 0.045, 0.9, 0.8);
    strikeBody(wave, random, shut, BREECH, pitch, 1);
    wave.burst(random, shut, { low: 500, high: 4500, attack: 0.0005, decay: 0.009, gain: 0.8 });
    strikeBody(wave, random, shut + 0.055, CATCH, pitch * 0.7, 0.4, 1.6);
    return wave.drive(1.3).finish(48);
}
