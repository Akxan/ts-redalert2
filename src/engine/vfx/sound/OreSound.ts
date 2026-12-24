import type { OreEvent } from "../core/VfxSignals";
import type { LoopName } from "./levels";
import { SoundLoop } from "./SoundLoop";
import type { SoundTools } from "./SoundTools";
/** Seconds without a message after which a miner has stopped. */
const HOLD = 0.35;
/** Seconds to full loudness and back. */
const FADE_IN = 0.3;
const FADE_OUT = 0.55;
/** Pixels outside of the view. */
const REACH = 160;
/** Many miners are louder than one, but only up to this. */
const LOUDEST = 1.5;
/** Seconds the common side takes to follow. */
const FOLLOW = 0.25;
/** How often gems ring in what is heard, by a message. */
const RINGING = 0.35;
const NAMES = { dig: "oreDig", pour: "orePour" } as const satisfies Partial<Record<OreEvent["what"], LoopName>>;
interface Miner extends OreEvent {
    what: keyof typeof NAMES;
    age: number;
}
/** All miners that do the same. */
interface Choir {
    readonly loop: SoundLoop;
    pan: number;
}
/** Ore that is dug up, poured out, ground by tracks and thrown about. */
export class OreSound {
    private readonly miners = new Map<number, Miner>();
    private readonly choirs: Readonly<Record<keyof typeof NAMES, Choir>>;
    constructor(private readonly tools: SoundTools) {
        this.choirs = { dig: { loop: new SoundLoop(NAMES.dig, tools), pan: 0 }, pour: { loop: new SoundLoop(NAMES.pour, tools), pan: 0 } };
    }
    hear(event: OreEvent): void {
        const { voices, ctx: { random } } = this.tools, { what, strength, isGem, id } = event;
        if (isGem && what !== "crack" && random.chance(RINGING)) {
            voices.play("gemClink", event, 0.6 + 0.5 * strength);
        }
        switch (what) {
            case "dig":
            case "pour":
                if (id !== undefined) {
                    this.miners.set(id, { ...event, what, age: 0 });
                }
                break;
            case "scoop":
                // A shovel goes into the stones, then they slide back in it.
                voices.play("scrapeStone", event, 0.8 + 0.5 * strength, { pitch: 0.8 });
                voices.play("gravelSpill", event, 0.35 + 0.45 * strength, { pitch: 1.1, delay: 0.3 });
                break;
            case "crush":
                voices.play("stoneCrunch", event, 0.5 + 0.6 * strength);
                break;
            case "crack":
                voices.play("oreCrack", event, 0.5 + 0.5 * strength);
                break;
            case "fall":
                voices.play("oreFall", event, 0.5 + 0.6 * strength);
                break;
        }
    }
    /** @param seconds Real seconds, the bus is silent in a paused match */
    update(seconds: number): void {
        const { miners, choirs, tools: { listener } } = this;
        for (const [id, miner] of miners) {
            miner.age += seconds;
            if (miner.age > HOLD) {
                miners.delete(id);
            }
        }
        for (const what of ["dig", "pour"] as const) {
            const choir = choirs[what];
            let power = 0, side = 0;
            for (const miner of miners.values()) {
                if (miner.what === what) {
                    const share = (listener.getNearness(miner.x, miner.y, miner.z, REACH) * (0.55 + 0.45 * miner.strength)) ** 2;
                    power += share;
                    side += share * listener.getPan(miner.x, miner.z);
                }
            }
            if (power > 0) {
                choir.pan += (side / power - choir.pan) * (choir.loop.isPlaying ? 1 - Math.exp(-seconds / FOLLOW) : 1);
            }
            choir.loop.update(seconds, Math.min(LOUDEST, Math.sqrt(power)), power > 0 ? FADE_IN : FADE_OUT, choir.pan);
        }
    }
    stop(): void {
        this.choirs.dig.loop.stop();
        this.choirs.pour.loop.stop();
    }
}
