import { WeatherKind } from "../WeatherInfo";
import { getDistance } from "./lookAround";
import { LoopSet } from "./LoopSet";
import type { SoundTools } from "./SoundTools";
import { ramp } from "./WeatherSound";
const NAMES = ["whirlRoar", "whirlDebris", "whirlFar"] as const;
/** Tiles from the middle of the view: up to the first the tornado is all around, beyond the second only its rumble arrives, beyond the third nothing. */
const CLOSE = 8;
const AWAY = 38;
const GONE = 130;
/** Tiles in which its load is heard. */
const LOAD = 22;
/** Turns per second of the loud side of the funnel, and how far that moves the sound. */
const SPIN = 0.36;
const SWING = 0.14;
/** Seconds in which the roar dies away after the funnel has left the ground. */
const LIFT_OFF = 2.5;
/** Rumble of a tornado that is not on the map yet. */
const RUMOUR = 0.45;
/** The tornado roars from the place where it stands. */
export class Twister {
    readonly loops: LoopSet<(typeof NAMES)[number]>;
    private turn = 0;
    constructor(private tools: SoundTools) {
        this.loops = new LoopSet(NAMES, tools, 1.6, ["whirlDebris"]);
    }
    listen(seconds: number): void {
        const { listener, ctx, ctx: { weather: { kind, intensity, whirl } } } = this.tools;
        const { loops, loops: { wanted } } = this;
        if (!whirl) {
            const rest = Math.exp(-seconds / LIFT_OFF);
            NAMES.forEach((name) => wanted[name] *= rest);
            wanted.whirlFar = Math.max(wanted.whirlFar, kind === WeatherKind.Tornado ? RUMOUR * intensity : 0);
            loops.pan *= rest;
            return;
        }
        const { x, z, strength } = whirl;
        const distance = getDistance(ctx, x, z);
        const away = (ramp(distance, CLOSE, AWAY) * Math.PI) / 2;
        const force = Math.sqrt(strength);
        wanted.whirlRoar = force * Math.cos(away);
        wanted.whirlFar = force * Math.max(0.35, Math.sin(away)) * (1 - ramp(distance, AWAY, GONE));
        wanted.whirlDebris = strength * (1 - ramp(distance, CLOSE, LOAD));
        this.turn = (this.turn + seconds * SPIN) % 1;
        const swing = SWING * Math.cos(away) * Math.sin(2 * Math.PI * this.turn);
        loops.pan = Math.max(-1, Math.min(1, listener.getPan(x, z) + swing));
        loops.rate = 0.94 + 0.08 * strength;
    }
}
