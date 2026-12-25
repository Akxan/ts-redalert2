import type { EnergyNoise, Place } from "../core/VfxSignals";
import { energyHum, type EnergyHumKind } from "../energy/energyHum";
import { SoundLoop } from "./SoundLoop";
import type { SoundTools } from "./SoundTools";
/** Pixels outside of the view. */
const REACH: Readonly<Record<EnergyHumKind, number>> = { chronoHum: 160, riftField: 320, timeRay: 140, stormCell: 700, stormBrew: 160, weldArc: 90, mindHold: 60, gapDrone: 160 };
const HUMS = Object.keys(REACH) as EnergyHumKind[];
/** Seconds from silence to full loudness, and in which the common side and the pitch follow. */
const FADE = 0.45;
const FOLLOW = 0.3;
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
/** Time travel, storms that a machine makes, and the other weapons of energy: what the recordings of the game do not have. */
export class EnergySound {
    private readonly choirs: ReadonlyMap<EnergyHumKind, Choir>;
    constructor(private readonly tools: SoundTools) {
        this.choirs = new Map(HUMS.map((name) => [name, { loop: new SoundLoop(name, tools), loudness: 0, side: 0, pitch: 0, pan: 0, rate: 1 }]));
    }
    play({ x, y, z, noise, strength }: Place & { noise: EnergyNoise; strength: number }): void {
        this.tools.voices.play(noise, { x, y, z }, strength);
    }
    /** @param seconds Match time */
    update(seconds: number): void {
        const { choirs, tools: { listener } } = this;
        choirs.forEach((choir) => choir.loudness = choir.side = choir.pitch = 0);
        for (let i = 0; i < energyHum.count; i++) {
            const { kind, x, y, z, loudness, rate } = energyHum.sources[i], choir = choirs.get(kind)!, heard = loudness * listener.getNearness(x, y, z, REACH[kind]);
            if (heard > 0) {
                choir.loudness += heard;
                choir.side += heard * listener.getPan(x, z);
                choir.pitch += heard * rate;
            }
        }
        energyHum.clear();
        choirs.forEach((choir) => {
            const { loudness, side, pitch, loop } = choir, share = loop.isPlaying ? 1 - Math.exp(-seconds / FOLLOW) : 1;
            if (loudness > 0) {
                choir.pan += (side / loudness - choir.pan) * share;
                choir.rate += (pitch / loudness - choir.rate) * share;
            }
            // Many of them are not much louder than one.
            loop.update(seconds, 1.5 * (1 - Math.exp(-loudness)), FADE, choir.pan, choir.rate);
        });
    }
    stop(): void {
        this.choirs.forEach(({ loop }) => loop.stop());
    }
}
