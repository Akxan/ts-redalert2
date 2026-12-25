import { Coords } from "@/game/Coords";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { viewFrame } from "../core/ViewFrame";
import type { Blast, BlastKind } from "../core/VfxSignals";
import type { Flow } from "../terrain/paint/LandAir";
import type { LoopName } from "./levels";
import { SoundLoop } from "./SoundLoop";
import type { SoundTools } from "./SoundTools";
import { isTree } from "./Surroundings";
const TILE = Coords.LEPTONS_PER_TILE;
const MOST_FIRES = 20;
/** What burns closer together than this is one fire. */
const TOGETHER = 1.5 * TILE;
/** Pixels outside of the view. */
const REACH = 150;
/** Share of its time in which a fire dies down to embers. */
const DYING = 0.5;
/** Seconds from silence to full loudness. */
const FADE = 1.2;
/** Seconds the common side takes to follow when the view moves. */
const FOLLOW = 0.4;
/** Compared to a burning tank. */
const BIG = 0.6;
const CATCHING = 0.45;
/** World units beside a big fire where the air rushes into it, and its speed there that lets it roar as in the recording. */
const BESIDE = 90;
const DRAFT = 480;
/** Embers that burst and drops that boil away, per second at a fire of size 1. */
const EMBERS = 1.1;
const HISSES = 0.8;
/** Seconds that something goes on burning after a blast, and the blast power from which a shell leaves more than a hole. */
const BURNING: Partial<Record<BlastKind, number>> = { fire: 4, nuke: 8, shell: 12, building: 18 };
const SHELL_FIRE = 0.7;
type FireLoop = Extract<LoopName, "fireSmall" | "fireBig" | "fireTrees" | "fireDraft">;
interface Fire {
    x: number;
    y: number;
    z: number;
    size: number;
    seconds: number;
    secondsLeft: number;
    name: FireLoop;
}
/** All fires of a kind together. */
interface Choir {
    loop: SoundLoop;
    /** Sums over the fires. */
    loudness: number;
    side: number;
    pan: number;
}
/** Fires near the view crackle, hiss in the rain and end as embers. */
export class Fires {
    private fires: Fire[] = [];
    private choirs: Record<FireLoop, Choir>;
    private readonly flow: Flow = { x: 0, y: 0, z: 0 };
    constructor(private tools: SoundTools) {
        const create = (name: FireLoop): Choir => ({ loop: new SoundLoop(name, tools), loudness: 0, side: 0, pan: 0 });
        this.choirs = { fireSmall: create("fireSmall"), fireBig: create("fireBig"), fireTrees: create("fireTrees"), fireDraft: create("fireDraft") };
    }
    /** Something that blew up goes on burning. */
    blast({ x, y, z, power, kind }: Blast): void {
        const seconds = BURNING[kind];
        if (seconds && (kind !== "shell" || power >= SHELL_FIRE)) {
            this.add(x, y, z, seconds, Math.min(1.5, power));
        }
    }
    /** Something catches fire. @param size 1 = a tank */
    burn(x: number, y: number, z: number, seconds: number, size: number): void {
        if (size >= CATCHING) {
            this.tools.voices.play("ignite", { x, y, z }, Math.min(1.2, 0.5 + 0.5 * size));
        }
        this.add(x, y, z, seconds, size);
    }
    /** @param seconds Match time */
    update(seconds: number): void {
        const { choirs, tools: { ctx: { weather: { rain } }, listener } } = this;
        const all = Object.values(choirs);
        all.forEach((choir) => choir.loudness = choir.side = 0);
        this.fires = this.fires.filter((fire) => (fire.secondsLeft -= seconds * (1 + 2 * rain)) > 0);
        for (const fire of this.fires) {
            const nearness = listener.getNearness(fire.x, fire.y, fire.z, REACH);
            if (nearness > 0) {
                const life = fire.secondsLeft / fire.seconds;
                const loudness = nearness * fire.size * Math.min(1, life / DYING);
                const choir = choirs[fire.name];
                choir.loudness += loudness;
                choir.side += loudness * listener.getPan(fire.x, fire.z);
                if (fire.size >= BIG && life >= DYING) {
                    this.fan(fire, loudness);
                }
                this.snap(fire, loudness, seconds, rain, life < DYING);
            }
        }
        for (const choir of all) {
            const { loudness, side, loop } = choir;
            if (loudness > 0) {
                choir.pan += (side / loudness - choir.pan) * (loop.isPlaying ? 1 - Math.exp(-seconds / FOLLOW) : 1);
            }
            // Many fires are not much louder than some.
            loop.update(seconds, 1.4 * (1 - Math.exp(-loudness)), FADE, choir.pan);
        }
    }
    /** The air that a big fire draws in, and the wind or a rotor that blows into it: the harder, the louder it breathes. */
    private fan({ x, y, z }: Fire, loudness: number): void {
        const { flow, choirs: { fireDraft }, tools: { listener, ctx: { air, quality } } } = this;
        if (viewFrame.isSolid && quality.tier > EffectsQuality.Low) {
            air.at(x + BESIDE, y + 20, z, flow);
            const draft = loudness * Math.min(1.5, Math.hypot(flow.x, flow.z) / DRAFT);
            fireDraft.loudness += draft;
            fireDraft.side += draft * listener.getPan(x, z);
        }
    }
    stop(): void {
        Object.values(this.choirs).forEach(({ loop }) => loop.stop());
    }
    /** If there are too many, the one that would go out first makes room. */
    private add(x: number, y: number, z: number, seconds: number, size: number): void {
        const { fires } = this;
        const same = fires.find((fire) => Math.hypot(fire.x - x, fire.z - z) < TOGETHER);
        if (same) {
            same.size = Math.max(same.size, size);
            if (seconds > same.secondsLeft) {
                same.seconds = same.secondsLeft = seconds;
            }
            return;
        }
        if (fires.length >= MOST_FIRES) {
            const shortest = fires.reduce((least, fire) => (fire.secondsLeft < least.secondsLeft ? fire : least));
            fires.splice(fires.indexOf(shortest), 1);
        }
        fires.push({ x, y, z, size, seconds, secondsLeft: seconds, name: this.getLoop(x, z, size) });
    }
    private getLoop(x: number, z: number, size: number): FireLoop {
        const { quality, source: { map } } = this.tools.ctx;
        if (quality.tier <= EffectsQuality.Low) {
            return "fireBig";
        }
        const tile = map.tiles.getByMapCoords(Math.floor(x / TILE), Math.floor(z / TILE));
        return tile && map.tileOccupation.getObjectsOnTile(tile).some(isTree) ? "fireTrees" : size < BIG ? "fireSmall" : "fireBig";
    }
    private snap(fire: Fire, loudness: number, seconds: number, rain: number, isDying: boolean): void {
        const { voices, ctx: { random } } = this.tools;
        if (random.chance(EMBERS * fire.size * (isDying ? 2 : 1) * seconds)) {
            voices.play("ember", fire, random.range(0.5, 1.2));
        }
        if (rain > 0.1 && random.chance(HISSES * loudness * rain * seconds)) {
            voices.play(isDying || fire.size < BIG ? "hotDrop" : "hiss", fire, random.range(0.5, 1));
        }
    }
}
