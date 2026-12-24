import type { IronEvent, Place } from "../core/VfxSignals";
import { ironHum, type Hum } from "../iron/ironHum";
import type { SingleName } from "./levels";
import { SoundLoop } from "./SoundLoop";
import type { SoundTools } from "./SoundTools";
const SINGLES: Readonly<Record<IronEvent, SingleName>> = {
    rise: "ironRise", slam: "ironSlam", shot: "coilShot", fail: "ironFail", arc: "coilArc", ricochet: "ironRicochet", crack: "ironCrack", hiss: "hiss", freeze: "ironFreeze", fall: "statueFall", break: "statueBreak",
};
/** Pixels outside of the view. */
const REACH: Readonly<Record<Hum, number>> = { coilHum: 220, coilCharge: 260, ironDrone: 130 };
const HUMS = Object.keys(REACH) as Hum[];
/** Seconds from silence to full loudness, and in which the common side and the pitch follow. */
const FADE = 0.7;
const FOLLOW = 0.35;
/** All sources of one kind together. */
interface Choir {
    loop: SoundLoop;
    /** Sums over the sources. */
    loudness: number;
    side: number;
    pitch: number;
    pan: number;
    rate: number;
}
/** The iron curtain: its coils hum and charge, iron slams together and drones, shots ring off it, and it cracks at the end. */
export class IronSound {
    private readonly choirs: Readonly<Record<Hum, Choir>>;
    constructor(private readonly tools: SoundTools) {
        const create = (name: Hum): Choir => ({ loop: new SoundLoop(name, tools), loudness: 0, side: 0, pitch: 0, pan: 0, rate: 1 });
        this.choirs = { coilHum: create("coilHum"), coilCharge: create("coilCharge"), ironDrone: create("ironDrone") };
    }
    play({ x, y, z, kind, strength }: Place & { kind: IronEvent; strength: number }): void {
        this.tools.voices.play(SINGLES[kind], { x, y, z }, strength);
    }
    /** @param seconds Match time */
    update(seconds: number): void {
        const { choirs, tools: { listener } } = this;
        for (const name of HUMS) {
            const choir = choirs[name];
            choir.loudness = choir.side = choir.pitch = 0;
        }
        for (let i = 0; i < ironHum.count; i++) {
            const { kind, x, y, z, loudness, rate } = ironHum.sources[i], choir = choirs[kind], heard = loudness * listener.getNearness(x, y, z, REACH[kind]);
            if (heard > 0) {
                choir.loudness += heard;
                choir.side += heard * listener.getPan(x, z);
                choir.pitch += heard * rate;
            }
        }
        for (const name of HUMS) {
            const choir = choirs[name], { loudness, side, pitch, loop } = choir, share = loop.isPlaying ? 1 - Math.exp(-seconds / FOLLOW) : 1;
            if (loudness > 0) {
                choir.pan += (side / loudness - choir.pan) * share;
                choir.rate += (pitch / loudness - choir.rate) * share;
            }
            // Many of them are not much louder than one.
            loop.update(seconds, 1.5 * (1 - Math.exp(-loudness)), FADE, choir.pan, choir.rate);
        }
    }
    stop(): void {
        HUMS.forEach((name) => this.choirs[name].loop.stop());
    }
}
