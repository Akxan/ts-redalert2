import type { Clatter, Thing } from "../../core/VfxSignals";
import type { Impacts } from "../Impacts";
import type { SingleName } from "../levels";
import type { SoundTools } from "../SoundTools";
import { getBed } from "./bed";
import { guessThing, nameThing, THING_SOUNDS, type ThingSound } from "./things";
/** World units per second. Slower things only touch the ground, and up to the second value they do not slide on. */
const SLOWEST = 90;
const SLOW = 240;
const USUAL_SPEED = 500;
/** How much of a landing is left on earth, and hertz above which nothing of it is heard. */
const ON_EARTH = 0.72;
const DULL = 1800;
/** The same for heavy things in sand, snow and mud. */
const IN_SAND = [0.45, 1500] as const;
const IN_SNOW = [0.35, 1100] as const;
const IN_MUD = [0.4, 1000] as const;
/** Share of the pieces that slide on after they have hit a hard ground. */
const SLIDING = 0.35;
/** Pieces of every kind come down and every one sounds like what it is: tyres, sheets, bricks, boughs, helmets. */
export class Pieces {
    /** @param impacts Knows how things of every size splash */
    constructor(private tools: SoundTools, private impacts: Pick<Impacts, "splash">) { }
    /** @returns False for what is not known here: cartridges, bodies, and things that nobody can name */
    clatter({ x, y, z, speed, surface, material, size, thing }: Clatter): boolean {
        const { ctx } = this.tools;
        const hitter = thing || material === "brass" ? undefined : ctx.bodies.hitting;
        const what = thing ?? (hitter ? nameThing(hitter) : size && guessThing(material, size, ctx.random.next()));
        if (!what) {
            return false;
        }
        if (what === "soft" || speed < SLOWEST) {
            return true;
        }
        const kind = THING_SOUNDS[what as Exclude<Thing, "soft">];
        const reach = hitter ? hitter.piece?.tumbler.radius ?? hitter.type.radius : kind.reach;
        this.land(kind, { x, y, z }, speed, reach / kind.reach, getBed(ctx, x, y, z, surface));
        return true;
    }
    /** @param share Its size compared to the one that was recorded */
    private land(kind: ThingSound, place: { x: number; y: number; z: number }, speed: number, share: number, bed: ReturnType<typeof getBed>): void {
        const { voices, ctx: { random } } = this.tools;
        const { hard, soft, dull = DULL, isHeavy, splash, also, slide } = kind;
        const force = Math.min(1.3, Math.pow(speed / USUAL_SPEED, 0.7));
        const loudness = force * (kind.loudness ?? 1) * Math.min(1.3, Math.max(0.6, Math.sqrt(share)));
        const pitch = (kind.pitch ?? 1) * Math.min(1.35, Math.max(0.74, Math.pow(share, -0.35)));
        const swallow = (name: SingleName, [rest, tone]: readonly [number, number]) => {
            voices.play(name, place, Math.min(1.3, loudness * (isHeavy ? 1.2 : 0.9)), { pitch: isHeavy ? 0.85 : 1.05 });
            if (isHeavy) {
                voices.play(soft ?? hard, place, loudness * rest, { pitch, tone });
            }
        };
        switch (bed) {
            case "water":
                this.impacts.splash(place.x, place.y, place.z, force * splash * Math.min(2, Math.max(0.5, share)));
                return;
            case "sand":
                swallow("sandPuff", IN_SAND);
                return;
            case "snow":
                swallow("snowPuff", IN_SNOW);
                return;
            case "mud":
                swallow("dropMud", IN_MUD);
                return;
            case "soil":
                voices.play(soft ?? hard, place, loudness * (soft ? 0.9 : ON_EARTH), { pitch: pitch * 0.96, tone: soft ? undefined : dull });
                break;
            default:
                voices.play(hard, place, loudness, { pitch });
                if (slide && speed > SLOW && random.chance(SLIDING)) {
                    voices.play(slide, place, force, { pitch: pitch * 1.05, delay: random.range(0.05, 0.16) });
                }
        }
        if (also && speed > SLOW) {
            const [name, rest, height] = also;
            voices.play(name, place, loudness * rest, { pitch: height });
        }
    }
}
