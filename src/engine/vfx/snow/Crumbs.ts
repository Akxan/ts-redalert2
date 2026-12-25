import { GRAVITY } from "@/engine/view3d/things/proportions";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
import type { PowderCloud } from "./PowderCloud";
import type { SnowField } from "./SnowField";
import type { SnowPack } from "./SnowPack";
/** Snow of so many cells makes a handful of crumbs, and how many those are on a good device. */
const HANDFUL = 1.1;
const CRUMBS = 2.4;
/** Speed at which they set off, as a share of the speed of the air, and how they are thrown up. */
const SET_OFF = [0.22, 0.6] as const;
const KICK = [0.06, 0.24] as const;
/** Wet snow is heavy: it only creeps, and what flies are drops. */
const HEAVY = 0.55;
/** Snow that a lump leaves where it lands, in cells of the field, and what of it bursts to powder. */
const LUMP = 0.5;
const PUFF = 0.22;
/** What moving air breaks off snow that is not loose: frozen crumbs that hop along, or lumps of slush that splash where they land. And what falls down from trees and roofs. */
export class Crumbs {
    private readonly crumb: ParticleType;
    private readonly slush: ParticleType;
    private readonly drop: ParticleType;
    private readonly lump: ParticleType;
    private pending = 0;
    constructor(private readonly ctx: VfxContext, private readonly pack: SnowPack, field: SnowField, cloud: PowderCloud) {
        const { kit: { sprites }, palette, random } = ctx, flying = { gravity: GRAVITY, priority: 0 as const, nearer: 3 };
        this.crumb = new ParticleType({
            ...flying, sprite: sprites.chip, palettes: [palette.row("snow")], life: [0.7, 1.7], drag: 0.5, animation: Animation.Still, ground: GroundRule.Bounce, bounce: 0.38,
            spin: 11, turned: true, coverage: [1, 1, 1, 0.4],
        });
        this.drop = new ParticleType({ ...flying, sprite: sprites.dot, palettes: [palette.row("water")], life: [0.4, 0.8], ground: GroundRule.Die });
        this.slush = new ParticleType({
            ...flying, sprite: sprites.chip, palettes: [palette.row("snow")], life: [0.6, 1.2], drag: 0.8, animation: Animation.Still, ground: GroundRule.Die, spin: 7,
            turned: true, onGround: (x, y, z) => ctx.kit.burst(this.drop, ctx.amount(1), x, y + 3, z, 70, 120),
        });
        this.lump = new ParticleType({
            ...flying, sprite: sprites.chip, palettes: [palette.row("snow")], life: [2.4, 2.4], animation: Animation.Still, ground: GroundRule.Die, spin: 5, turned: true,
            onGround: (x, y, z) => {
                field.drop(x, z, 80, LUMP, 0.7);
                ctx.kit.burst(this.crumb, ctx.amount(1.6), x, y + 5, z, 90, 110, 0.7);
                if (cloud.room > 0.35 && random.chance(pack.powder)) {
                    cloud.lift(x, y + 14, z, random.spread(40), 36, random.spread(40), PUFF, 30);
                }
            },
        });
    }
    /** @param amount Snow that leaves the place, 1 = a full cell. (wayX, wayZ) is the air there with the length `speed` */
    throw(amount: number, x: number, z: number, wayX: number, wayZ: number, speed: number): void {
        this.pending += amount;
        if (this.pending < HANDFUL) {
            return;
        }
        this.pending -= HANDFUL;
        const { ctx, crumb, slush, drop, pack: { wet } } = this, { random, particles, ground } = ctx;
        for (let i = ctx.amount(CRUMBS); i > 0; i--) {
            const atX = x + random.spread(60), atZ = z + random.spread(60), isWet = random.chance(wet), pace = random.range(...SET_OFF) * (isWet ? HEAVY : 1);
            particles.spawn(isWet ? random.chance(0.5) ? drop : slush : crumb, atX, ground.groundY(atX, atZ) + 5, atZ, wayX * pace + random.spread(50),
                speed * random.range(...KICK) * (isWet ? HEAVY : 1), wayZ * pace + random.spread(50), random.range(0.6, 1.2));
        }
    }
    /** A lump of snow comes down, bursts where it lands and leaves a small heap there. */
    fall(x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
        const { ctx: { particles, random }, lump } = this;
        particles.spawn(lump, x, y, z, vx + random.spread(30), vy, vz + random.spread(30), random.range(1.2, 2.4));
    }
}
