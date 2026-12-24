import { Coords } from "@/game/Coords";
import { Surface } from "../core/GroundModel";
import type { Blast, Clatter } from "../core/VfxSignals";
import type { SingleName } from "./levels";
import type { SoundTools } from "./SoundTools";
/** World units per second. Slower things only touch the ground, and up to the second value they roll on or bounce low. */
const SLOWEST = 90;
const SLOW = 240;
const USUAL_SPEED = 500;
/** Depth from which water swallows what falls into a puddle. */
const PUDDLE = 2;
const DEEP_SNOW = 0.4;
/** Mud from which on it swallows what falls into it. */
const DEEP_MUD = 0.5;
/** Hertz above which soft ground takes the sound of a piece. */
const DULL = 1500;
/** Splash sizes from which on something else is heard: a cartridge case, a splinter, a big one, a heavy part, the shell of a battleship. */
const SPLASHES: readonly (readonly [number, SingleName])[] = [[4.5, "splashHuge"], [1.6, "splashBig"], [0.6, "splashSmall"], [0.2, "plop"], [0, "drip"]];
/** Of that size and bigger it takes air along that comes up again. */
const SINKING = 1.2;
/** Blast power from which the ground rumbles, and that of a nuclear missile. */
const RUMBLE = 2.5;
const RUMBLE_HUGE = 8;
/** What an explosion tears apart comes down within these seconds and tiles. */
const FALLING = 3.5;
const FLUNG = 6 * Coords.LEPTONS_PER_TILE;
const MOST_BLASTS = 12;
/** Weight of a piece when nothing big blew up near by, and from which on it is a beam or a lump of a wall. */
const LIGHT = 0.3;
const HEAVY = 0.9;
/** Share of the heavy pieces that slide on after they have hit a hard ground. */
const SLIDING = 0.35;
interface Hit {
    name: SingleName;
    /** Compared to other pieces of that speed. */
    loudness?: number;
    pitch?: number;
    tone?: number;
    /** What is heard when it slides on. */
    slide?: SingleName;
}
interface Past extends Blast {
    age: number;
}
/** Everything that falls, breaks and blows up, except for what the game itself has a sound for. */
export class Impacts {
    private blasts: Past[] = [];
    constructor(private tools: SoundTools) { }
    /** @param seconds Match time */
    update(seconds: number): void {
        if (this.blasts.length) {
            this.blasts = this.blasts.filter((blast) => (blast.age += seconds) < FALLING);
        }
    }
    /** A piece hits the ground or a wall. */
    clatter({ x, y, z, speed, material, surface }: Clatter): void {
        if (speed < SLOWEST) {
            return;
        }
        const { voices, ctx: { terrain, random } } = this.tools;
        const place = { x, y, z };
        const force = Math.min(1.3, Math.pow(speed / USUAL_SPEED, 0.7));
        const weight = this.getWeight(x, z);
        if (surface === Surface.Water || terrain.waterAt(x, z) > PUDDLE) {
            this.splash(x, y, z, material === "brass" ? 0.1 : force * (0.4 + weight));
            return;
        }
        const isSnow = surface === Surface.Snow || terrain.snowAt(x, z) > DEEP_SNOW;
        if (material !== "brass" && (isSnow || surface === Surface.Sand)) {
            voices.play(isSnow ? "snowPuff" : "sandPuff", place, force * (0.6 + 0.4 * weight));
            if (weight < HEAVY) {
                return;
            }
        }
        const isHard = !isSnow && (surface === Surface.Hard || surface === Surface.Rock);
        if (!isSnow && !isHard && terrain.mudAt(x, z) > DEEP_MUD) {
            voices.play("squelch", place, force * (0.3 + 0.7 * weight), { pitch: 1.3 - 0.3 * weight });
            return;
        }
        const { name, loudness = 1, pitch = 1, tone, slide } = this.getHit(material, isHard, weight, speed);
        voices.play(name, place, force * loudness, { pitch, tone });
        if (slide && random.chance(SLIDING)) {
            voices.play(slide, place, force, { pitch, delay: random.range(0.04, 0.15) });
        }
    }
    /** @param size 1 = a big splinter */
    splash(x: number, y: number, z: number, size: number): void {
        const { voices, ctx: { random } } = this.tools;
        const [least, name] = SPLASHES.find(([from]) => size >= from)!;
        const place = { x, y, z };
        voices.play(name, place, Math.min(1.3, 0.6 + 0.35 * (size - least)));
        if (size > SINKING && random.chance(0.6)) {
            voices.play("bubbles", place, Math.min(1.2, 0.4 + 0.2 * size), { delay: random.range(0.5, 1.2) });
        }
    }
    /** @param heavy The breech of a gun instead of a magazine */
    reload(x: number, y: number, z: number, heavy: boolean): void {
        this.tools.voices.play(heavy ? "breechClack" : "magazineClick", { x, y, z });
    }
    /** The game itself plays the bang. Here follows what the ground and the pieces do. */
    blast(blast: Blast): void {
        const { voices, ctx: { random } } = this.tools;
        const { power, kind } = blast;
        if (this.blasts.length < MOST_BLASTS) {
            this.blasts.push({ ...blast, age: 0 });
        }
        if (power >= RUMBLE) {
            voices.play(power >= RUMBLE_HUGE ? "rumbleHuge" : "rumble", blast, Math.min(1.3, 0.6 + power / 12));
        }
        if (kind === "building" && power >= 0.5) {
            voices.play("gravelSpill", blast, Math.min(1.2, 0.5 + 0.25 * power), { delay: random.range(0.3, 1.1) });
            if (random.chance(0.5)) {
                voices.play("glassWindow", blast, Math.min(1, 0.5 + 0.2 * power), { delay: random.next() * 0.25 });
            }
        }
    }
    /** Nobody tells how heavy a piece is, but what a big explosion throws around is heavy. */
    private getWeight(x: number, z: number): number {
        let weight = LIGHT;
        for (const { x: bx, z: bz, power } of this.blasts) {
            weight = Math.max(weight, Math.min(1.5, power) * (1 - Math.hypot(x - bx, z - bz) / FLUNG));
        }
        return weight;
    }
    private getHit(material: Clatter["material"], isHard: boolean, weight: number, speed: number): Hit {
        const { random } = this.tools.ctx;
        const isSlow = speed < SLOW;
        // Only some of the pieces are big ones.
        const isHeavy = !isSlow && weight > HEAVY && random.chance(0.4);
        const pitch = 1.12 - 0.12 * weight;
        const soft = isHard ? undefined : { loudness: 0.6, pitch: pitch * 0.92, tone: DULL };
        switch (material) {
            case "brass":
                return { name: isHard ? "brassOnStone" : "brassOnSoil" };
            case "flesh":
                return { name: "flesh" };
            case "glass":
                return { name: "glassShards", loudness: isHard ? 1 : 0.5 };
            case "metal":
                return isSlow ? { name: "kickMetal", ...soft } :
                    !isHard ? { name: "metalSoft", loudness: 0.7 + 0.3 * weight, pitch } :
                        isHeavy ? { name: "metalHeavy", pitch, slide: "scrapeMetal" } : { name: random.pick(["metalPlate", "metalPipe"]), pitch };
            case "stone":
                return { name: isSlow ? "kickStone" : isHeavy ? "stoneBig" : "stoneSmall", pitch, slide: isHeavy && isHard ? "scrapeStone" : undefined, ...soft };
            case "wood":
                return { name: isSlow ? "kickWood" : isHeavy ? "woodBreak" : "woodPlank", pitch, ...soft };
        }
    }
}
