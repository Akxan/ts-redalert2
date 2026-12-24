import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { LoopName } from "./levels";
import { SoundLoop } from "./SoundLoop";
import type { SoundTools } from "./SoundTools";
/** Loops that belong together, each as loud as it is `wanted`. */
export class LoopSet<Name extends LoopName> {
    /** 0 = silent, 1 = as in `levels` */
    readonly wanted: Record<Name, number>;
    pan = 0;
    rate = 1;
    private loops: Record<Name, SoundLoop>;
    /**
     * @param fade Seconds from silence to full loudness
     * @param details What a weak device leaves out
     */
    constructor(private names: readonly Name[], private tools: SoundTools, private fade: number, private details: readonly Name[] = []) {
        this.wanted = Object.fromEntries(names.map((name) => [name, 0])) as Record<Name, number>;
        this.loops = Object.fromEntries(names.map((name) => [name, new SoundLoop(name, tools)])) as Record<Name, SoundLoop>;
    }
    update(seconds: number): void {
        const isWeak = this.tools.ctx.quality.tier <= EffectsQuality.Low;
        for (const name of this.names) {
            const isLeftOut = isWeak && this.details.includes(name);
            this.loops[name].update(seconds, isLeftOut ? 0 : this.wanted[name], this.fade, this.pan, this.rate);
        }
    }
    /** From now on nothing is wanted. */
    hush(): void {
        this.names.forEach((name) => this.wanted[name] = 0);
    }
    /** At once. */
    stop(): void {
        this.names.forEach((name) => this.loops[name].stop());
    }
}
