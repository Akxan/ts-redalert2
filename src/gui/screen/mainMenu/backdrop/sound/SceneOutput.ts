import { ChannelType } from "@/engine/sound/ChannelType";
import { Fader } from "@/engine/sound/Fader";
import type { AudioOutput } from "@/engine/vfx/sound/SoundDesk";
/** The limiter: above this level in dB hardly anything gets louder. */
const CEILING = -6;
const RATIO = 20;
/** Compressors of browsers lift everything by this share of what they take from the loudest sound, here it is taken back. */
const MAKEUP = 0.6;
const ATTACK = 0.002;
const RELEASE = 0.18;
interface Way {
    entrance: AudioNode;
    fader: Fader;
}
/** The last stretch of the scene on its way into the channels of the game: keeps the peaks in check and fades the whole of it. */
export class SceneOutput implements AudioOutput {
    private ways = new Map<ChannelType, Way>();
    private level = 0;
    private seconds = 0;
    constructor(private audio: AudioOutput) { }
    getInput(channel: ChannelType): AudioNode | undefined {
        const goal = this.audio.getInput(channel);
        if (!goal || (channel !== ChannelType.Ambient && channel !== ChannelType.Effect)) {
            return goal;
        }
        let way = this.ways.get(channel);
        if (!way) {
            way = this.build(goal);
            this.ways.set(channel, way);
        }
        return way.entrance;
    }
    fade(level: number, seconds: number): void {
        this.level = level;
        this.seconds = seconds;
        this.ways.forEach(({ fader }) => fader.fade(level, seconds));
    }
    dispose(): void {
        this.ways.forEach(({ fader }) => fader.node.disconnect());
        this.ways.clear();
    }
    private build(goal: AudioNode): Way {
        const { context } = goal;
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = CEILING;
        limiter.knee.value = 0;
        limiter.ratio.value = RATIO;
        limiter.attack.value = ATTACK;
        limiter.release.value = RELEASE;
        const fader = new Fader(context);
        fader.fade(this.level, this.seconds);
        const evener = context.createGain();
        evener.gain.value = Math.pow(10, (MAKEUP * (CEILING - CEILING / RATIO)) / 20);
        limiter.connect(evener).connect(fader.node).connect(goal);
        return { entrance: limiter, fader };
    }
}
