import { Surface } from "../core/GroundModel";
import type { BodyNoise } from "../core/VfxSignals";
import type { SingleName } from "./levels";
import type { SoundTools } from "./SoundTools";
/** Depth of water into which somebody falls with a splash, and snow and mud from which on they take what falls on them. */
const WATER = 3;
const SNOW = 0.35;
const MUD = 0.35;
/** Wetness of the ground from which on a fall sounds wet. */
const WET = 0.55;
/** Hertz above which earth and snow swallow the sound of a helmet or a rifle. */
const EARTH = 3400;
const SNOWED_IN = 1300;
/** Force from which on a bullet is heard with its full weight, and from which on something wet goes with it. */
const HARD = 0.5;
const FLESHY = 0.34;
/** Seconds that the ear needs to tell the bullet from what it does. */
const AFTER = 0.018;
enum Bed {
    Hard,
    Soft,
    Snow,
    Wet,
    Water
}
/** How somebody falls on every ground, and what the ground adds. */
const FALLS: Record<Bed, readonly [SingleName, SingleName?]> = {
    [Bed.Hard]: ["fallHard"], [Bed.Soft]: ["fallSoft"], [Bed.Snow]: ["fallSoft", "snowPuff"], [Bed.Wet]: ["fallWet"], [Bed.Water]: ["bodySplash"],
};
/** Something light that he loses, by what it falls on. Hard ground lets it sound as it is. */
const SWALLOWED: Partial<Record<Bed, SingleName>> = { [Bed.Snow]: "snowPuff", [Bed.Water]: "splashSmall", [Bed.Wet]: "squelch" };
/** What is heard of somebody who is hit: the bullet, his helmet and his gear, the air it takes him, and how he comes down. Voices belong to the game. */
export class Bodies {
    constructor(private readonly tools: SoundTools) { }
    hear(noise: BodyNoise): void {
        const { voices, ctx: { random } } = this.tools, { sound, force } = noise;
        switch (sound) {
            case "bullet":
                voices.play(force > HARD ? "bulletHard" : "bulletLight", noise, 0.6 + 0.6 * force, { pitch: 1.12 - 0.2 * force });
                if (force > FLESHY) {
                    voices.play("flesh", noise, 0.3 + 0.5 * force, { pitch: 1.2 - 0.3 * force, delay: AFTER });
                }
                break;
            case "pierce":
                voices.play("bulletPierce", noise, 0.7 + 0.4 * force);
                break;
            case "blow":
                voices.play("bodyBlow", noise, 0.5 + 0.7 * force, { pitch: 1.15 - 0.25 * force });
                break;
            case "tear":
                voices.play("bodyTear", noise, 0.6 + 0.5 * force);
                voices.play("flesh", noise, 0.4 + 0.5 * force, { delay: random.range(0.05, 0.16) });
                break;
            case "helmet":
                voices.play("helmetRing", noise, 0.65 + 0.5 * force, { pitch: 1.08 - 0.12 * force });
                break;
            case "helmetDrop":
            case "hatDrop":
            case "rifle":
                this.drop(noise, sound);
                break;
            case "gear":
                voices.play("gearRattle", noise, 0.5 + 0.6 * force);
                break;
            case "cloth":
                voices.play("clothRustle", noise, 0.5 + 0.6 * force);
                break;
            case "fall":
                this.fall(noise, 1);
                break;
            case "knees":
                this.fall(noise, 0.55);
                break;
            case "breath":
                voices.play("breathOut", noise, 0.6 + 0.5 * force, { delay: random.range(0.03, 0.09) });
                break;
            case "pat":
                voices.play("patOut", noise, 0.6 + 0.5 * force);
                break;
            case "whip":
                voices.play("whipCrack", noise, 0.45 + 0.6 * force);
                break;
            case "arc":
                voices.play("bodyArc", noise, 0.55 + 0.5 * force);
                break;
        }
    }
    /** @param weight Share of him that comes down: all of him or only a knee */
    private fall(noise: BodyNoise, weight: number): void {
        const { voices } = this.tools, { force } = noise, bed = this.getBed(noise), [name, more] = FALLS[bed], loudness = (0.45 + 0.65 * force) * weight;
        voices.play(name, noise, loudness, { pitch: 1.05 + 0.35 * (1 - weight) - 0.1 * force });
        if (more) {
            voices.play(more, noise, loudness);
        }
    }
    /** A helmet, a cap or a weapon hits the ground. */
    private drop(noise: BodyNoise, sound: "helmetDrop" | "hatDrop" | "rifle"): void {
        const { voices } = this.tools, { force } = noise, bed = this.getBed(noise), swallowed = SWALLOWED[bed];
        if (swallowed) {
            voices.play(swallowed, noise, (sound === "hatDrop" ? 0.3 : 0.55) + 0.4 * force);
        }
        if (bed !== Bed.Water) {
            voices.play(sound === "rifle" ? "rifleDrop" : sound, noise, (swallowed ? 0.4 : bed === Bed.Hard ? 1 : 0.75) * (0.5 + 0.6 * force),
                { tone: swallowed ? SNOWED_IN : bed === Bed.Hard ? undefined : EARTH });
        }
    }
    private getBed({ x, y, z }: BodyNoise): Bed {
        const { terrain, ground, weather } = this.tools.ctx;
        const surface = ground.surfaceAt(x, z, y);
        if (surface === Surface.Water || terrain.waterAt(x, z) > WATER) {
            return Bed.Water;
        }
        if (surface === Surface.Snow || terrain.snowAt(x, z) > SNOW) {
            return Bed.Snow;
        }
        const isHard = surface === Surface.Hard || surface === Surface.Rock;
        return !isHard && (terrain.mudAt(x, z) > MUD || weather.wetness > WET) ? Bed.Wet : isHard ? Bed.Hard : Bed.Soft;
    }
}
