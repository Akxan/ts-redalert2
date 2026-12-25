import type { VfxWorld } from "../core/VfxContext";
import type { Blast, Clatter } from "../core/VfxSignals";
import { Frost } from "./Frost";
import { Gale } from "./Gale";
import { Hail } from "./Hail";
import { HotMetal } from "./HotMetal";
import { findMasts } from "./lookAround";
import type { LoopSet } from "./LoopSet";
import type { SoundTools } from "./SoundTools";
import { Twister } from "./Twister";
import { findWeatherHit } from "./weatherHits";
/** Speed at which something breaks as loud as in `levels`. */
const USUAL_SPEED = 420;
const LOUDEST = 1.1;
/** Seconds in which the last icicles come down after the thaw. */
const LAST_ICICLES = 4;
interface Part {
    readonly loops?: Pick<LoopSet<never>, "update" | "hush" | "stop">;
    /** Units and buildings on the screen. Without a match there are none. */
    scan?: VfxWorld["scan"];
    /** Decides how loud the loops are and plays single sounds. @param seconds Match time */
    listen(seconds: number): void;
}
/** Gale, blizzard, hail, ice, heat and tornado. Nothing of them is loaded before the weather brings them. */
export class RareWeather {
    private frost: Frost;
    private gale: Gale;
    /** Seconds in which there will still be icicles. */
    private icicles = 0;
    private parts: readonly Part[];
    constructor(private tools: SoundTools) {
        this.frost = new Frost(tools);
        this.gale = new Gale(tools);
        this.parts = [this.frost, this.gale, new Hail(tools), new HotMetal(tools), new Twister(tools)];
    }
    connect(world: VfxWorld): void {
        this.parts.forEach((part) => part.scan = world.scan);
        this.gale.masts = findMasts(world);
    }
    /**
     * @param seconds Match time
     * @param isOn False if the player switched the weather off
     */
    update(seconds: number, realSeconds: number, isOn: boolean): void {
        this.icicles = this.tools.ctx.weather.ice > 0 ? LAST_ICICLES : this.icicles - seconds;
        for (const part of this.parts) {
            if (isOn) {
                part.listen(seconds);
            }
            else {
                part.loops?.hush();
            }
            part.loops?.update(realSeconds);
        }
    }
    blast(blast: Blast): void {
        this.frost.blast(blast);
    }
    /** Side from which the wind is louder, -1 to 1. */
    set windPan(pan: number) {
        this.gale.loops.pan = pan;
    }
    /** A piece strikes something. Returns whether the weather has a sound of its own for that. */
    clatter(clatter: Clatter): boolean {
        const { ctx, voices } = this.tools;
        const name = findWeatherHit(ctx, clatter, this.icicles > 0);
        if (name) {
            voices.play(name, clatter, Math.min(LOUDEST, clatter.speed / USUAL_SPEED));
        }
        return !!name;
    }
    stop(): void {
        this.parts.forEach(({ loops }) => loops?.stop());
    }
}
