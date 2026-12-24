import type { VfxRandom } from "../../core/VfxRandom";
export interface Burst {
    /** Edges of the band in Hz. */
    low: number;
    high: number;
    /** Seconds until it is loudest. */
    attack: number;
    /** Seconds in which it then falls to a third. */
    decay: number;
    gain: number;
}
/** Long sounds are computed in parts: the game goes on at every `yield`. */
export type SlowRecipe = Generator<void, Wave>;
/** Puts a sound together. The same random numbers give the same sound. */
export type Recipe = (random: VfxRandom) => Wave | SlowRecipe;
/** After this many `decay` times nothing is left to hear. */
const DECAYS = 6;
/** Things that move are followed in short steps of this many samples. */
const SEGMENT = 16;
/** Filters of a loop run in for this long before the start. */
const LEAD = 0.2;
const FADE_IN = 0.0005;
/** Share of a single sound over which it is led to silence, so that the last coarse steps do not sputter. */
const FADE_OUT = 0.35;
/** Hz. Below this no speaker plays anything, it only wastes level. */
const LOWEST = 25;
/** Length in samples of the quiet place where a loop is joined. */
const CALM = 24;
/**
 * A sound being put together, samples around -1 to 1. A looped one is a ring:
 * what runs over the end goes on at the start, so that no seam can be heard.
 * Waves with few samples also serve as slow curves that steer others.
 */
export class Wave {
    constructor(readonly rate: number, readonly samples: Float32Array, readonly looped: boolean) { }
    static single(rate: number, seconds: number): Wave {
        return new Wave(rate, new Float32Array(Math.round(rate * seconds)), false);
    }
    static loop(rate: number, seconds: number): Wave {
        return new Wave(rate, new Float32Array(Math.round(rate * seconds)), true);
    }
    copy(): Wave {
        return new Wave(this.rate, this.samples.slice(), this.looped);
    }
    /** Something was hit: a tone that dies away. Meanwhile its pitch slides to `glide` times the first one. */
    strike(at: number, frequency: number, decay: number, gain: number, glide: number = 1): this {
        const { samples, rate } = this;
        const size = samples.length;
        const keep = Math.exp(-1 / (decay * rate));
        const slide = 1 - Math.exp(-SEGMENT / (decay * rate));
        let index = this.getIndex(at);
        let left = this.getRoom(index, Math.round(decay * DECAYS * rate));
        let angle = (2 * Math.PI * frequency) / rate;
        const lastAngle = angle * glide;
        let cosine = gain;
        let sine = 0;
        for (; left > 0; left -= SEGMENT) {
            const turnX = Math.cos(angle) * keep;
            const turnY = Math.sin(angle) * keep;
            for (let i = Math.min(left, SEGMENT); i > 0; i--) {
                samples[index] += sine;
                const turned = cosine * turnX - sine * turnY;
                sine = cosine * turnY + sine * turnX;
                cosine = turned;
                index = index + 1 === size ? 0 : index + 1;
            }
            angle += (lastAngle - angle) * slide;
        }
        return this;
    }
    /** A puff of noise. It is equally loud whatever the width of its band. */
    burst(random: VfxRandom, at: number, { low, high, attack, decay, gain }: Burst): this {
        const { rate } = this;
        const puff = Wave.single(rate, attack + decay * DECAYS).noise(random).band(low, high);
        const level = 0.6 * gain * Math.sqrt(rate / 2 / (high - low));
        return this.mix(puff.swell(attack, decay), level, at);
    }
    /** Rises for `attack` seconds, then falls to a third in every `decay`. */
    swell(attack: number, decay: number): this {
        const { samples, rate } = this;
        const rise = Math.min(samples.length, Math.max(1, Math.round(attack * rate)));
        const keep = Math.exp(-1 / (decay * rate));
        for (let i = 0; i < rise; i++) {
            samples[i] *= (i + 1) / rise;
        }
        let level = 1;
        for (let i = rise; i < samples.length; i++) {
            level *= keep;
            samples[i] *= level;
        }
        return this;
    }
    /** Fills it with white noise, the raw material of rain and wind. */
    noise(random: VfxRandom): this {
        const { samples } = this;
        for (let i = 0; i < samples.length; i++) {
            samples[i] = random.next() * 2 - 1;
        }
        return this;
    }
    /** Adds another sound, from `at` on. */
    mix(other: Wave, gain: number = 1, at: number = 0): this {
        const { samples } = this;
        const size = samples.length;
        const piece = other.samples;
        let index = this.getIndex(at);
        const count = this.getRoom(index, piece.length);
        for (let i = 0; i < count; i++) {
            samples[index] += piece[i] * gain;
            index = index + 1 === size ? 0 : index + 1;
        }
        return this;
    }
    /** Keeps what lies between two frequencies. */
    band(low: number, high: number): this {
        return this.filter("high", low).filter("low", high);
    }
    /**
     * Two-pole filter that stays stable while its frequency moves.
     * @param frequency Hz, may depend on the place in the sound, 0 to 1
     * @param resonance 0.7 is even, from 5 on it whistles
     */
    filter(keep: "low" | "band" | "high", frequency: number | ((place: number) => number), resonance: number = 0.7): this {
        const { samples, rate } = this;
        const size = samples.length;
        const damping = 1 / resonance;
        const [fromInput, fromBand, fromLow] = keep === "low" ? [0, 0, 1] : keep === "band" ? [0, 1, 0] : [1, -damping, -1];
        const tuning = this.tune(frequency);
        let state1 = 0;
        let state2 = 0;
        // In a ring the filter runs in on the end, so that it joins the start.
        const lead = this.looped ? Math.min(tuning.length, Math.round((LEAD * rate) / SEGMENT)) : 0;
        for (let turn = -lead; turn < tuning.length; turn++) {
            const segment = turn < 0 ? turn + tuning.length : turn;
            const g = tuning[segment];
            const a1 = 1 / (1 + g * (g + damping));
            const a2 = g * a1;
            const a3 = g * a2;
            const end = Math.min(size, (segment + 1) * SEGMENT);
            for (let i = segment * SEGMENT; i < end; i++) {
                const input = samples[i];
                const rest = input - state2;
                const band = a1 * state1 + a2 * rest;
                const low = state2 + a2 * state1 + a3 * rest;
                state1 = 2 * band - state1;
                state2 = 2 * low - state2;
                if (turn >= 0) {
                    samples[i] = fromInput * input + fromBand * band + fromLow * low;
                }
            }
        }
        return this;
    }
    /** Lets the loudness follow a curve: `base` where it is 0, `base + amount` where it is 1. */
    shape(curve: Wave, base: number, amount: number): this {
        const { samples } = this;
        const size = samples.length;
        let level = base + amount * curve.at(0);
        for (let start = 0; start < size; start += SEGMENT) {
            const end = Math.min(size, start + SEGMENT);
            const step = (base + amount * curve.at(end / size) - level) / (end - start);
            for (let i = start; i < end; i++) {
                samples[i] *= level;
                level += step;
            }
        }
        return this;
    }
    /** Value at a place between 0 and 1. */
    at(place: number): number {
        const { samples, looped } = this;
        const size = samples.length;
        const position = place * size;
        const index = Math.floor(position);
        const from = samples[looped ? index % size : Math.min(index, size - 1)];
        const to = samples[looped ? (index + 1) % size : Math.min(index + 1, size - 1)];
        return from + (to - from) * (position - index);
    }
    /** Overdrive: loud parts are pressed together, which adds overtones that small speakers can play. */
    drive(amount: number): this {
        const { samples } = this;
        const scale = amount / this.getPeak();
        for (let i = 0; i < samples.length; i++) {
            const x = Math.max(-3, Math.min(3, samples[i] * scale));
            samples[i] = (x * (27 + x * x)) / (27 + 9 * x * x);
        }
        return this;
    }
    /** Sets the level and rounds to `steps` loudness steps in each direction, the grain of an old sound chip. */
    finish(steps: number, peak: number = 0.9): Wave {
        this.filter("high", LOWEST);
        if (this.looped) {
            this.turnToCalmestPlace();
        }
        else {
            this.fadeEdges();
        }
        const { samples } = this;
        const scale = (peak * steps) / this.getPeak();
        for (let i = 0; i < samples.length; i++) {
            samples[i] = Math.round(samples[i] * scale) / steps;
        }
        return this.looped ? this : this.cutSilence();
    }
    /** Filter coefficient of every segment. */
    private tune(frequency: number | ((place: number) => number)): Float32Array {
        const count = Math.ceil(this.samples.length / SEGMENT);
        const toCoefficient = (hertz: number) => Math.tan((Math.PI * Math.min(hertz, this.rate * 0.45)) / this.rate);
        const tuning = new Float32Array(count);
        if (typeof frequency === "number") {
            return tuning.fill(toCoefficient(frequency));
        }
        for (let i = 0; i < count; i++) {
            tuning[i] = toCoefficient(frequency(i / count));
        }
        return tuning;
    }
    private getIndex(seconds: number): number {
        const index = Math.round(seconds * this.rate);
        return this.looped ? index % this.samples.length : index;
    }
    /** How many of `count` samples have a place from `index` on. */
    private getRoom(index: number, count: number): number {
        return this.looped ? count : Math.min(count, this.samples.length - index);
    }
    private getPeak(): number {
        const { samples } = this;
        let peak = 1e-6;
        for (let i = 0; i < samples.length; i++) {
            peak = Math.max(peak, Math.abs(samples[i]));
        }
        return peak;
    }
    private fadeEdges(): void {
        const { samples, rate } = this;
        const rise = Math.ceil(FADE_IN * rate);
        const fall = Math.ceil(FADE_OUT * samples.length);
        for (let i = 0; i < rise; i++) {
            samples[i] *= i / rise;
        }
        for (let i = 0; i < fall; i++) {
            samples[samples.length - 1 - i] *= i / fall;
        }
    }
    private cutSilence(): Wave {
        const { samples } = this;
        let end = samples.length;
        while (end > 1 && samples[end - 1] === 0) {
            end--;
        }
        return new Wave(this.rate, samples.subarray(0, end), false);
    }
    /** The browser smooths the ends of a file when it converts the rate. That goes unheard where nearly nothing sounds. */
    private turnToCalmestPlace(): void {
        const { samples } = this;
        const size = samples.length;
        let sum = 0;
        for (let i = 0; i < CALM; i++) {
            sum += Math.abs(samples[i]);
        }
        let least = sum;
        let start = 0;
        for (let i = 0; i < size - 1; i++) {
            const next = i + CALM < size ? i + CALM : i + CALM - size;
            sum += Math.abs(samples[next]) - Math.abs(samples[i]);
            if (sum < least) {
                least = sum;
                start = i + 1;
            }
        }
        const turn = (start + CALM / 2) % size;
        const head = samples.slice(0, turn);
        samples.copyWithin(0, turn);
        samples.set(head, size - turn);
    }
}
