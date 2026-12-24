import { FRAME, type Mp3Frames } from "./Mp3Frames";
/**
 * Frames that are decoded at once. Parts begin at multiples of 49 frames: there every sample of 44.1 kHz falls on one of
 * 48 kHz, and parts that a browser has converted one by one still fit together.
 */
const GRID = 49;
const PART = 6 * GRID;
/** A decoder needs some frames to get going, and what stands at the very end may be cut off. */
const WARM_UP = 6;
const TAIL = 3;
/** Seconds that are scheduled in advance, more than one part: a match that loads, or a tab in the background, keeps everybody waiting. */
const AHEAD = 12;
/** Seconds in which one part goes over into the next. Both are the same there, so nobody can hear it. */
const JOINT = 0.012;
const SOON = 0.08;
/** How far a decoder may place a part differently from the last one, in frames, and how much of it is compared. */
const WANDER = 2;
const COMPARED = 0.02;
const SAME = 0.95;
interface Part {
    buffer: AudioBuffer;
    /** Second of the piece at which the buffer begins. */
    start: number;
}
interface StreamOptions {
    /** The part that repeats, in seconds. */
    loop: readonly [number, number] | null;
    onEnded(): void;
    onError(error: unknown): void;
}
/** Plays an MP3 file in small decoded parts without gaps, also where it jumps back to its beginning. */
export class PieceStream {
    readonly length: number;
    private sources = new Set<AudioBufferSourceNode>();
    private isOver = false;
    /** What is scheduled next: second of the piece, and the time of the context at which that is heard. */
    private position = 0;
    private time = 0;
    private last?: Part;
    private lastGain?: GainNode;
    /** By how many seconds this browser places parts from the middle of a file differently. */
    private drift = 0;
    private isFilling = false;
    /** @param output Belongs to the stream, which cuts it off at its end */
    constructor(private frames: Mp3Frames, private output: AudioNode, private options: StreamOptions) {
        this.length = this.snap((frames.count * FRAME - frames.delay) / frames.rate);
    }
    start(): void {
        void this.fill();
    }
    /** @param seconds Time in which somebody else fades it out */
    stop(seconds: number = 0): void {
        this.isOver = true;
        const { currentTime } = this.output.context;
        this.sources.forEach((source) => source.stop(currentTime + seconds));
    }
    private get end(): number {
        const { loop } = this.options;
        return loop ? Math.min(this.snap(loop[1]), this.length) : this.length;
    }
    /** To a whole sample. Between two of them a browser would have to guess, and dull the sound. */
    private snap(seconds: number): number {
        const { sampleRate } = this.output.context;
        return Math.round(seconds * sampleRate) / sampleRate;
    }
    private async fill(): Promise<void> {
        if (this.isFilling) {
            return;
        }
        this.isFilling = true;
        try {
            while (!this.isOver && this.position < Infinity && this.time < this.output.context.currentTime + AHEAD) {
                await this.add();
            }
        }
        catch (error) {
            if (!this.isOver) {
                this.stop();
                this.options.onError(error);
            }
        }
        this.isFilling = false;
    }
    /** Decodes and schedules the next part. */
    private async add(): Promise<void> {
        const { frames, position, output: { context } } = this;
        const from = position;
        const wanted = Math.floor((from * frames.rate + frames.delay) / FRAME) - WARM_UP;
        const first = Math.max(0, Math.floor(wanted / GRID) * GRID);
        const to = first + PART + WARM_UP + TAIL + GRID;
        const buffer = await context.decodeAudioData(frames.slice(first, to));
        if (this.isOver) {
            return;
        }
        const part: Part = { buffer, start: this.snap((first * FRAME - frames.delay) / frames.rate) };
        if (first > 0) {
            part.start += this.drift;
            const shift = this.last ? findShift(this.last, part, from) : 0;
            part.start += shift;
            this.drift += shift;
        }
        const isLast = to >= frames.count;
        const until = Math.min(this.end, isLast ? this.length : this.snap(((to - TAIL) * FRAME - frames.delay) / frames.rate));
        this.play(part, from, until);
        this.last = part;
        const { loop } = this.options;
        if (until < this.end - JOINT) {
            this.position = until;
        }
        else if (loop) {
            this.position = this.snap(loop[0]);
            this.last = undefined;
        }
        else {
            this.position = Infinity;
        }
    }
    /** From one second of the piece to another. */
    private play({ buffer, start }: Part, from: number, until: number): void {
        const { output, output: { context } } = this;
        const isFirst = this.time === 0;
        if (isFirst || this.time < context.currentTime) {
            this.time = this.snap(context.currentTime + SOON);
        }
        const lead = isFirst ? 0 : this.snap(JOINT / 2);
        const begin = this.time - lead;
        const source = context.createBufferSource();
        const gain = context.createGain();
        source.buffer = buffer;
        source.connect(gain).connect(output);
        if (!isFirst) {
            // Also before the ramp, or a rounded time lets one sample through.
            gain.gain.value = 0;
            gain.gain.setValueAtTime(0, begin);
            gain.gain.linearRampToValueAtTime(1, begin + JOINT);
            const before = this.lastGain!;
            before.gain.setValueAtTime(1, begin);
            before.gain.linearRampToValueAtTime(0, begin + JOINT);
        }
        source.start(begin, from - lead - start, until - from + lead + JOINT);
        this.sources.add(source);
        source.addEventListener("ended", () => this.finish(source, gain));
        this.lastGain = gain;
        this.time = this.snap(this.time + until - from);
    }
    private finish(source: AudioBufferSourceNode, gain: GainNode): void {
        gain.disconnect();
        this.sources.delete(source);
        if (this.isOver) {
            if (!this.sources.size) {
                this.output.disconnect();
            }
            return;
        }
        if (this.position < Infinity) {
            void this.fill();
        }
        else if (!this.sources.size) {
            this.isOver = true;
            this.output.disconnect();
            this.options.onEnded();
        }
    }
}
/** Seconds by which a part has to be moved to fit the last one, where they overlap. */
function findShift(last: Part, next: Part, at: number): number {
    const { sampleRate } = next.buffer;
    const a = last.buffer.getChannelData(0);
    const b = next.buffer.getChannelData(0);
    const count = Math.round(COMPARED * sampleRate);
    const [inLast, inNext] = [last, next].map(({ start }) => Math.round((at - start) * sampleRate));
    const compare = (shift: number): number => {
        let product = 0;
        let powerA = 1e-9;
        let powerB = 1e-9;
        for (let i = 0; i < count; i++) {
            const [x, y] = [a[inLast + i] ?? 0, b[inNext + shift + i] ?? 0];
            product += x * y;
            powerA += x * x;
            powerB += y * y;
        }
        return product / Math.sqrt(powerA * powerB);
    };
    if (compare(0) > SAME) {
        return 0;
    }
    const reach = Math.round((WANDER * FRAME * sampleRate) / 44100);
    let best = 0;
    let most = SAME;
    for (let shift = -reach; shift <= reach; shift++) {
        const likeness = compare(shift);
        if (likeness > most) {
            most = likeness;
            best = shift;
        }
    }
    return -best / sampleRate;
}
