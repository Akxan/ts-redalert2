import { EffectsQuality, WeatherMode } from "@/performance/quality/VisualQuality";
import type { VfxContext } from "../core/VfxContext";
import { WeatherKind } from "../WeatherInfo";
import type { AudioGate } from "./AudioGate";
import type { Crackle } from "./Crackle";
import type { SoundBank } from "./SoundBank";
import { SoundLoop } from "./SoundLoop";
import { LOOPS, type LoopName } from "./sounds";
/** Seconds from silence to full loudness. */
const FADE = 1.6;
const FADE_FIRE = 0.6;
/** Used when the match is paused or the weather is switched off. */
const FADE_QUICK = 0.25;
/** World units per second at which the wind can first be heard and at which it is loudest. */
const BREEZE = 120;
const GALE = 850;
/** From here on single drops give way to the noise of a downpour, up to the second value. */
const DOWNPOUR = [0.4, 0.85] as const;
/** The endless sounds: rain, wind, sand, snow and fire, as loud as the weather is strong. */
export class Ambience {
    private loops: Record<LoopName, SoundLoop>;
    constructor(private ctx: VfxContext, private crackle: Crackle, bank: SoundBank, gate: AudioGate) {
        this.loops = {} as Record<LoopName, SoundLoop>;
        for (const name of Object.keys(LOOPS) as LoopName[]) {
            this.loops[name] = new SoundLoop(name, bank, gate);
        }
    }
    /** @param seconds Real time, so that the sounds can fade out while the match stands still */
    update(seconds: number, paused: boolean): void {
        const { loops, crackle, ctx } = this;
        const { rain, snowfall, kind, intensity } = ctx.weather;
        const isWeak = ctx.quality.tier === EffectsQuality.Minimal;
        const isOn = !paused && ctx.source.settings.weather.value !== WeatherMode.Off;
        const gain = isOn ? 1 : 0;
        const fade = isOn ? FADE : FADE_QUICK;
        // One rain fades into the other and the sum stays equally loud.
        const share = isWeak ? 0 : Math.max(0, Math.min(1, (rain - DOWNPOUR[0]) / (DOWNPOUR[1] - DOWNPOUR[0])));
        loops.rainLight.update(seconds, gain * Math.cos((share * Math.PI) / 2) * Math.min(1, rain * 2.5), fade);
        loops.rainHeavy.update(seconds, gain * Math.sin((share * Math.PI) / 2) * (0.4 + 0.6 * rain), fade);
        loops.wind.update(seconds, (gain * (Math.hypot(ctx.wind.x, ctx.wind.z) - BREEZE)) / (GALE - BREEZE), fade);
        loops.sandHiss.update(seconds, kind === WeatherKind.Sand ? gain * intensity : 0, fade);
        loops.snowHiss.update(seconds, isWeak ? 0 : gain * snowfall, fade);
        loops.fire.update(seconds, paused || isWeak ? 0 : crackle.level, paused ? FADE_QUICK : FADE_FIRE, crackle.pan);
    }
    stop(): void {
        for (const loop of Object.values(this.loops)) {
            loop.stop();
        }
    }
}
