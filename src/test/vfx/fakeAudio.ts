import { ChannelType } from '@/engine/sound/ChannelType';
import { LOOPS, SINGLES, type Take } from '@/engine/vfx/sound/library';
import type { AudioOutput } from '@/engine/vfx/sound/SoundDesk';

interface Change {
    kind: 'set' | 'ramp' | 'target';
    value: number;
    time: number;
    constant: number;
}
/** Like a browser: a value that is no number is an error. */
function check(...values: number[]): void {
    if (!values.every(Number.isFinite)) {
        throw new TypeError('The provided float value is non-finite.');
    }
}
/** Works out its value like a real parameter. */
class FakeParam {
    changes: Change[] = [];
    constructor(private context: FakeContext, private start: number) { }
    get value(): number {
        return this.at(this.context.currentTime);
    }
    set value(value: number) {
        check(value);
        this.start = value;
        this.changes.length = 0;
    }
    cancelScheduledValues(time: number): void {
        this.changes = this.changes.filter((change) => change.time < time);
    }
    setValueAtTime(value: number, time: number): void {
        this.add({ kind: 'set', value, time, constant: 0 });
    }
    linearRampToValueAtTime(value: number, time: number): void {
        if (!this.changes.length) {
            this.setValueAtTime(this.start, this.context.currentTime);
        }
        this.add({ kind: 'ramp', value, time, constant: 0 });
    }
    setTargetAtTime(value: number, time: number, constant: number): void {
        this.add({ kind: 'target', value, time, constant });
    }
    /** In the order of time, and behind what is there for the same time. */
    private add(change: Change): void {
        check(change.value, change.time, change.constant);
        const later = this.changes.findIndex(({ time }) => time > change.time);
        this.changes.splice(later < 0 ? this.changes.length : later, 0, change);
    }
    at(time: number): number {
        let value = this.start;
        let from = 0;
        let target: Change | undefined;
        const reach = (end: number) => {
            if (target) {
                value = target.value + (value - target.value) * Math.exp(-Math.max(0, end - from) / target.constant);
            }
            from = end;
        };
        for (const change of this.changes) {
            if (change.kind === 'ramp') {
                if (time < change.time) {
                    return value + ((change.value - value) * (time - from)) / (change.time - from);
                }
                [value, from, target] = [change.value, change.time, undefined];
                continue;
            }
            if (change.time > time) {
                break;
            }
            reach(change.time);
            target = change.kind === 'target' ? change : undefined;
            value = change.kind === 'set' ? change.value : value;
        }
        reach(time);
        return value;
    }
}
class FakeNode {
    readonly outputs = new Set<FakeNode>();
    constructor(readonly context: FakeContext) { }
    connect(node: FakeNode): FakeNode {
        this.outputs.add(node);
        return node;
    }
    disconnect(node?: FakeNode): void {
        if (node && !this.outputs.has(node)) {
            throw new Error('not connected');
        }
        node ? this.outputs.delete(node) : this.outputs.clear();
    }
}
class FakeGain extends FakeNode {
    readonly gain = new FakeParam(this.context, 1);
}
class FakePanner extends FakeNode {
    readonly pan = new FakeParam(this.context, 0);
}
class FakeFilter extends FakeNode {
    readonly frequency = new FakeParam(this.context, 350);
}
class FakeCompressor extends FakeNode {
    readonly threshold = new FakeParam(this.context, -24);
    readonly knee = new FakeParam(this.context, 30);
    readonly ratio = new FakeParam(this.context, 12);
    readonly attack = new FakeParam(this.context, 0.003);
    readonly release = new FakeParam(this.context, 0.25);
}
class FakeAnalyser extends FakeNode {
    fftSize = 2048;
    getFloatTimeDomainData(samples: Float32Array): void {
        samples.fill(this.context.gameLevel);
    }
}
export interface FakeBuffer {
    file: string;
    /** Longer than every recording. */
    duration: number;
    length: number;
    numberOfChannels: number;
    sampleRate: number;
    getChannelData(channel: number): Float32Array;
}
export class FakeSource extends FakeNode {
    buffer!: FakeBuffer;
    loop = false;
    loopStart = 0;
    loopEnd = 0;
    readonly playbackRate = new FakeParam(this.context, 1);
    startTime = Infinity;
    endTime = Infinity;
    offset = 0;
    private listeners: (() => void)[] = [];
    addEventListener(_: 'ended', listener: () => void): void {
        this.listeners.push(listener);
    }
    start(time: number, offset: number, seconds: number = Infinity): void {
        this.startTime = time;
        this.offset = offset;
        this.endTime = time + seconds / this.playbackRate.at(time);
        this.context.onStart(this);
    }
    stop(time: number = 0): void {
        this.endTime = Math.min(this.endTime, time);
    }
    end(): void {
        this.listeners.forEach((listener) => listener());
    }
}
/** Several sounds may share a file whose name is none of theirs. */
const ALL_TAKES: readonly Take[] = Object.values<readonly Take[]>(SINGLES).flat();
/** One sound as the player hears it. */
export class Heard {
    /** @param tone Hertz above which it is dull */
    constructor(readonly source: FakeSource, private gain: FakeGain, private panner: FakePanner, private bus: FakeGain, readonly channel: ChannelType,
        readonly tone?: number) { }
    /** Name of the recording, without the number of a take in a file of its own. */
    get name(): string {
        return this.source.buffer.file.replace(/_\d+$/, '');
    }
    /** Which take of the recording it is. */
    get take(): Take {
        const { offset, buffer, loop } = this.source;
        const takes: readonly Take[] = loop ? [LOOPS[this.name as keyof typeof LOOPS]] : SINGLES[this.name as keyof typeof SINGLES] ?? ALL_TAKES;
        return takes.find(([file, start]) => file === buffer.file && (loop || start === offset))!;
    }
    /** Seconds from the request to the first sound. */
    get startTime(): number {
        return this.source.startTime;
    }
    get pan(): number {
        return this.panner.pan.value;
    }
    panAt(time: number): number {
        return this.panner.pan.at(time);
    }
    get rate(): number {
        return this.source.playbackRate.value;
    }
    /** Loudness in dB on the scale of `levels`, before the volume settings of the game. */
    get level(): number {
        return 20 * Math.log10(this.gain.gain.value * this.bus.gain.value + 1e-9) + this.take[3];
    }
    /** As above, but as if nothing was faded for the whole channel. */
    get ownLevel(): number {
        return 20 * Math.log10(this.gain.gain.value + 1e-9) + this.take[3];
    }
    get isPlaying(): boolean {
        return this.source.endTime > this.source.context.currentTime;
    }
}
/** Stands in for the audio of the browser: notes down what is played and lets it end in time. */
export class FakeContext {
    state: 'running' | 'suspended' = 'running';
    currentTime = 0;
    sampleRate = 48000;
    /** How loud the game itself is, 0 to 1. */
    gameLevel = 0;
    readonly sources: FakeSource[] = [];
    readonly decoded: string[] = [];
    private mix!: FakeBuffer;
    onStart: (source: FakeSource) => void = () => { };
    createGain = () => new FakeGain(this);
    createStereoPanner = () => new FakePanner(this);
    createBiquadFilter = () => new FakeFilter(this);
    createAnalyser = () => new FakeAnalyser(this);
    createDynamicsCompressor = () => new FakeCompressor(this);
    createBufferSource = () => {
        const source = new FakeSource(this);
        this.sources.push(source);
        return source;
    };
    createBuffer = (numberOfChannels: number, length: number, sampleRate: number): FakeBuffer =>
        (this.mix = { file: '', duration: 60, numberOfChannels, length, sampleRate, getChannelData: () => new Float32Array(length) });
    /** The bytes are the name of the file. */
    decodeAudioData = async (bytes: ArrayBuffer) => {
        const file = new TextDecoder().decode(bytes);
        this.decoded.push(file);
        return {
            file, duration: 60, length: 48000, numberOfChannels: file in LOOPS ? 2 : 1, sampleRate: 48000,
            getChannelData: () => {
                // Somebody mixes it down.
                this.mix.file = file;
                return new Float32Array(48000);
            },
        };
    };
    advance(seconds: number): void {
        const last = this.currentTime;
        this.currentTime += seconds;
        for (const source of this.sources) {
            if (source.endTime > last && source.endTime <= this.currentTime) {
                source.end();
            }
        }
    }
}
/** The audio system of the game with its channels. */
export class FakeAudio implements AudioOutput {
    readonly context = new FakeContext();
    /** Everything that was ever started, in order. */
    readonly sounds: Heard[] = [];
    isMissing = false;
    private channels = new Map<ChannelType, FakeGain>();
    constructor() {
        this.context.onStart = (source) => this.sounds.push(this.follow(source));
    }
    /** What is playing right now. */
    get live(): Heard[] {
        return this.sounds.filter((sound) => sound.isPlaying);
    }
    /** Names of the loops that are playing right now. */
    get loops(): string[] {
        return this.live.filter(({ source }) => source.loop).map(({ name }) => name).sort();
    }
    /** The one that started last. */
    find(name: string): Heard | undefined {
        return this.live.reverse().find((sound) => sound.name === name);
    }
    getInput(channel: ChannelType): AudioNode | undefined {
        if (this.isMissing) {
            return undefined;
        }
        let node = this.channels.get(channel);
        if (!node) {
            node = new FakeGain(this.context);
            this.channels.set(channel, node);
        }
        return node as unknown as AudioNode;
    }
    private follow(source: FakeSource): Heard {
        const path: FakeNode[] = [];
        for (let node: FakeNode | undefined = source; node; [node] = node.outputs) {
            path.push(node);
        }
        const gains = path.filter((node): node is FakeGain => node instanceof FakeGain);
        const [gain, bus] = gains;
        const channel = gains[gains.length - 1];
        const panner = path.find((node): node is FakePanner => node instanceof FakePanner)!;
        const filter = path.find((node): node is FakeFilter => node instanceof FakeFilter);
        return new Heard(source, gain, panner, bus, [...this.channels].find(([, node]) => node === channel)![0], filter?.frequency.value);
    }
}
