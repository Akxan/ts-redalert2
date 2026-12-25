/** Time constant in seconds with which volume, side and pitch follow. */
const FOLLOW = 0.04;
/** Changes smaller than this cannot be heard. */
const STEP = 0.004;
export interface PlaybackOptions {
    buffer: AudioBuffer;
    /** Where it starts in the buffer, in seconds. */
    offset: number;
    /** Plays only this many seconds of the buffer. A loop goes on without an end. */
    seconds?: number;
    /** Start and end of the round of a loop. */
    loop?: readonly [number, number];
    volume: number;
    pan: number;
    rate: number;
    /** Seconds until it starts. */
    delay?: number;
    /** Wanders to this side while it plays. */
    panTo?: number;
    /** Seconds until it has arrived there, as long as it plays if missing. */
    panSeconds?: number;
    /** Hertz above which it gets dull. */
    tone?: number;
    /** Seconds in which it comes up, for a start in the middle of a recording. */
    rise?: number;
}
/** One sound that is playing. */
export class Playback {
    isOver = false;
    private source: AudioBufferSourceNode;
    private gain: GainNode;
    private panner: StereoPannerNode;
    private filter?: BiquadFilterNode;
    private volume: number;
    private pan: number;
    private rate: number;
    constructor(private output: AudioNode, { buffer, offset, seconds, loop, volume, pan, rate, delay = 0, panTo, panSeconds, tone, rise }: PlaybackOptions) {
        const { context } = output;
        const source = (this.source = context.createBufferSource());
        const gain = (this.gain = context.createGain());
        const panner = (this.panner = context.createStereoPanner());
        this.volume = gain.gain.value = volume;
        this.pan = panner.pan.value = pan;
        this.rate = source.playbackRate.value = rate;
        source.buffer = buffer;
        if (tone) {
            this.filter = context.createBiquadFilter();
            this.filter.frequency.value = tone;
            source.connect(this.filter).connect(gain);
        }
        else {
            source.connect(gain);
        }
        gain.connect(panner).connect(output);
        source.addEventListener("ended", this.finish);
        const start = context.currentTime + delay;
        if (loop) {
            source.loop = true;
            [source.loopStart, source.loopEnd] = loop;
            source.start(start, offset);
        }
        else {
            source.start(start, offset, seconds);
        }
        if (rise) {
            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(volume, start + rise);
        }
        if (panTo !== undefined && seconds) {
            panner.pan.setValueAtTime(pan, start);
            panner.pan.linearRampToValueAtTime(panTo, start + (panSeconds ?? seconds) / rate);
        }
    }
    setVolume(volume: number): void {
        if (Math.abs(volume - this.volume) > STEP * Math.max(volume, this.volume)) {
            this.volume = volume;
            this.follow(this.gain.gain, volume);
        }
    }
    setPan(pan: number): void {
        if (Math.abs(pan - this.pan) > STEP) {
            this.pan = pan;
            this.follow(this.panner.pan, pan);
        }
    }
    setRate(rate: number): void {
        if (Math.abs(rate - this.rate) > STEP) {
            this.rate = rate;
            this.follow(this.source.playbackRate, rate);
        }
    }
    /** Ends it within some milliseconds, so that nobody hears a click. */
    stop(): void {
        if (!this.isOver) {
            const { currentTime } = this.output.context;
            this.gain.gain.setTargetAtTime(0, currentTime, FOLLOW / 3);
            this.source.stop(currentTime + 2 * FOLLOW);
            this.isOver = true;
        }
    }
    private follow(parameter: AudioParam, value: number): void {
        parameter.setTargetAtTime(value, this.output.context.currentTime, FOLLOW);
    }
    private finish = (): void => {
        this.isOver = true;
        this.source.disconnect();
        this.filter?.disconnect();
        this.gain.disconnect();
        this.panner.disconnect();
    };
}
