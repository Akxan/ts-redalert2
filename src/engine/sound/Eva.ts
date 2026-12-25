import { ChannelType } from "./ChannelType";
import { EvaPriority } from "./EvaSpecs";
/** Milliseconds for which a message waits for its turn, unless it is of the kind that queues up. */
const PATIENCE = 2000;
const QUEUE_PATIENCE = 10000;
/** Milliseconds until the same message may come again. Low ones like "unit ready" come as often as they are true. */
const REPEAT_INTERVAL = 5000;
interface EvaSpec {
    sound: string;
    priority: number;
    queue?: boolean;
}
interface EvaSpecs {
    getSpec(name: string): EvaSpec | undefined;
}
interface PlaybackHandle {
    isPlaying(): boolean;
    stop(): void;
}
interface Sound {
    getWavFile(name: string): any;
    audioSystem: {
        playWavFile(file: any, channel: ChannelType): PlaybackHandle;
    };
}
interface Renderer {
    onFrame: {
        subscribe(handler: (time: number) => void): void;
        unsubscribe(handler: (time: number) => void): void;
    };
}
interface Message {
    name: string;
    spec: EvaSpec;
    queue: boolean;
    /** Time of the frame since which it waits. */
    since?: number;
}
/** The announcer. Says one message after the other, the most important one first. */
export class Eva {
    private evaSpecs: EvaSpecs;
    private sound: Sound;
    private renderer: Renderer;
    private waiting: Message[] = [];
    private current?: {
        name: string;
        handle: PlaybackHandle;
    };
    private lastTimes = new Map<string, number>();
    private time?: number;
    constructor(evaSpecs: EvaSpecs, sound: Sound, renderer: Renderer) {
        this.evaSpecs = evaSpecs;
        this.sound = sound;
        this.renderer = renderer;
    }
    private handleFrame = (time: number): void => {
        this.time = time;
        if (this.waiting.length) {
            this.waiting = this.waiting.filter((message) => time - (message.since ??= time) <= (message.queue ? QUEUE_PATIENCE : PATIENCE));
            while (this.waiting.length && !this.spokenName) {
                this.say(this.waiting.shift()!);
            }
        }
    };
    init(): void {
        this.renderer.onFrame.subscribe(this.handleFrame);
    }
    dispose(): void {
        this.renderer.onFrame.unsubscribe(this.handleFrame);
        this.current?.handle.stop();
    }
    play(name: string, queue: boolean = false): void {
        const spec = this.getSpec(name);
        if (!spec || this.spokenName === name || this.waiting.some((message) => message.name === name)) {
            return;
        }
        const last = this.lastTimes.get(name);
        if (spec.priority > EvaPriority.Low && last !== undefined && this.time! - last < REPEAT_INTERVAL) {
            return;
        }
        const next = this.waiting.findIndex((message) => message.spec.priority < spec.priority);
        this.waiting.splice(next < 0 ? this.waiting.length : next, 0, { name, spec, queue: queue || !!spec.queue, since: this.time });
    }
    /** The last words of a match: at once and instead of everything else, as no frame may follow any more. */
    playFinal(name: string): void {
        const spec = this.getSpec(name);
        if (spec) {
            this.waiting = [];
            this.current?.handle.stop();
            this.say({ name, spec, queue: false });
        }
    }
    get isSpeaking(): boolean {
        return !!this.spokenName;
    }
    private get spokenName(): string | undefined {
        return this.current?.handle.isPlaying() ? this.current.name : undefined;
    }
    private getSpec(name: string): EvaSpec | undefined {
        const spec = this.evaSpecs.getSpec(name);
        if (!spec) {
            console.warn(`No EVA with name ${name} was found. Skipping.`);
        }
        return spec;
    }
    private say({ name, spec }: Message): void {
        const file = this.sound.getWavFile(spec.sound);
        if (file) {
            this.current = { name, handle: this.sound.audioSystem.playWavFile(file, ChannelType.Voice) };
            if (this.time !== undefined) {
                this.lastTimes.set(name, this.time);
            }
        }
    }
}
