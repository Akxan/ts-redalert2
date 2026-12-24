import { Wave } from "./Wave";
const RATE = 22050;
/** Loudness steps of an old sound chip. */
const LEVELS = 15;
interface Note {
    at: number;
    seconds: number;
    /** Hz */
    pitch: number;
    /** Share of the period that is up: 0.5 sounds round, 0.125 thin. */
    duty: number;
    gain: number;
}
/** A pulse tone whose loudness falls in steps, as on an 8-bit console. */
function pulse({ seconds, pitch, duty, gain }: Note): Wave {
    const wave = Wave.single(RATE, seconds);
    const { samples } = wave;
    // Whole numbers of samples keep the tone clean.
    const period = Math.round(RATE / pitch);
    const up = Math.max(1, Math.round(period * duty));
    for (let i = 0; i < samples.length; i++) {
        const level = Math.ceil((1 - i / samples.length) * LEVELS) / LEVELS;
        samples[i] = gain * level * (i % period < up ? 1 - duty : -duty);
    }
    return wave;
}
function play(seconds: number, ...notes: Note[]): Wave {
    const wave = Wave.single(RATE, seconds);
    notes.forEach((note) => wave.mix(pulse(note), 1, note.at));
    return wave;
}
export function hoverBlip(): Wave {
    return play(0.04, { at: 0, seconds: 0.034, pitch: 1378, duty: 0.25, gain: 1 }).finish(LEVELS, 0.5);
}
export function pressBlip(): Wave {
    return play(0.1, { at: 0, seconds: 0.03, pitch: 689, duty: 0.25, gain: 1 },
        { at: 0.03, seconds: 0.062, pitch: 1050, duty: 0.25, gain: 1 }).finish(LEVELS, 0.7);
}
export function backBlip(): Wave {
    return play(0.12, { at: 0, seconds: 0.036, pitch: 787, duty: 0.25, gain: 1 },
        { at: 0.036, seconds: 0.076, pitch: 525, duty: 0.25, gain: 1 }).finish(LEVELS, 0.7);
}
export function errorBlip(): Wave {
    return play(0.24, { at: 0, seconds: 0.08, pitch: 156, duty: 0.125, gain: 1 },
        { at: 0.105, seconds: 0.125, pitch: 139, duty: 0.125, gain: 1 }).finish(LEVELS, 0.75);
}
