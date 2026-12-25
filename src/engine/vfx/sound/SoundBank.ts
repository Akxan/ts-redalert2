import { VERSION } from "./recordings";
const LOADING_AT_ONCE = 3;
/** Milliseconds until a file that did not arrive is asked for again. The connection may be back by then. */
const RETRY = 20_000;
/** Keeps the decoded recordings. A file is loaded when somebody wants to hear it for the first time. */
export class SoundBank {
    /** Decoded bytes that are kept. What was not wanted for the longest time goes first. */
    room = Infinity;
    /** Saves half of the memory for sounds with two channels. */
    isMono = false;
    private buffers = new Map<string, AudioBuffer>();
    /** Files that are loaded or on their way. */
    private known = new Set<string>();
    /** Files that did not arrive, and when that was. */
    private missed = new Map<string, number>();
    private queue: string[] = [];
    private loading = 0;
    private size = 0;
    constructor(private read: (file: string) => Promise<ArrayBuffer> = downloadFrom("/res/sound/", VERSION)) { }
    /** Undefined until it is loaded. */
    get(file: string, context: BaseAudioContext): AudioBuffer | undefined {
        const buffer = this.touch(file);
        if (!buffer && this.isMissing(file)) {
            this.known.add(file);
            this.queue.unshift(file);
            this.loadNext(context);
        }
        return buffer;
    }
    /** It can be heard at once. */
    has(file: string): boolean {
        return this.buffers.has(file);
    }
    /** It was asked for and did not arrive. */
    isLost(file: string): boolean {
        return this.missed.has(file) && !this.buffers.has(file);
    }
    /** It is still heard, so others have to go first. */
    touch(file: string): AudioBuffer | undefined {
        const buffer = this.buffers.get(file);
        if (buffer) {
            // To the end of the line, a map keeps the order of insertion.
            this.buffers.delete(file);
            this.buffers.set(file, buffer);
        }
        return buffer;
    }
    /** Loads files that will probably be wanted, after those that are. */
    preload(files: readonly string[], context: BaseAudioContext): void {
        for (const file of files) {
            if (this.isMissing(file)) {
                this.known.add(file);
                this.queue.push(file);
            }
        }
        this.loadNext(context);
    }
    private isMissing(file: string): boolean {
        return !this.known.has(file) && performance.now() - (this.missed.get(file) ?? -Infinity) > RETRY;
    }
    private loadNext(context: BaseAudioContext): void {
        while (this.loading < LOADING_AT_ONCE && this.queue.length) {
            void this.load(this.queue.shift()!, context);
        }
    }
    private async load(file: string, context: BaseAudioContext): Promise<void> {
        this.loading++;
        try {
            this.keep(file, this.reduce(await context.decodeAudioData(await this.read(file)), context));
        }
        catch (error) {
            if (!this.missed.has(file)) {
                console.warn(`The sound "${file}" stays silent for now, it could not be loaded`, error);
            }
            this.known.delete(file);
            this.missed.set(file, performance.now());
        }
        this.loading--;
        this.loadNext(context);
    }
    private keep(file: string, buffer: AudioBuffer): void {
        this.buffers.set(file, buffer);
        this.size += getSize(buffer);
        for (const [name, old] of this.buffers) {
            if (this.size <= this.room || name === file) {
                break;
            }
            this.buffers.delete(name);
            this.known.delete(name);
            this.size -= getSize(old);
        }
    }
    private reduce(buffer: AudioBuffer, context: BaseAudioContext): AudioBuffer {
        if (!this.isMono || buffer.numberOfChannels < 2) {
            return buffer;
        }
        const mono = context.createBuffer(1, buffer.length, buffer.sampleRate);
        const samples = mono.getChannelData(0);
        const left = buffer.getChannelData(0);
        const right = buffer.getChannelData(1);
        for (let i = 0; i < samples.length; i++) {
            samples[i] = (left[i] + right[i]) * Math.SQRT1_2;
        }
        return mono;
    }
}
function getSize({ length, numberOfChannels }: AudioBuffer): number {
    return length * numberOfChannels * Float32Array.BYTES_PER_ELEMENT;
}
/** @param version Changes with the files, so that no browser keeps old ones */
export function downloadFrom(folder: string, version: string): (file: string) => Promise<ArrayBuffer> {
    return async (file) => {
        const response = await fetch(`${folder}${file}.mp3?v=${version}`);
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        return response.arrayBuffer();
    };
}
