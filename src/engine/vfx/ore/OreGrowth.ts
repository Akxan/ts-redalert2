import { CloudKind } from "../core/cloudShader";
import { GroundRule, ParticleType } from "../core/ParticlePool";
import { SpriteFlag } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import type { OreKit } from "./OreKit";
import { defineCrack } from "./oreSprites";
const TILE = 256;
/** Seconds between two looks at what has changed. */
const LOOK = 0.25;
/** So much richer since the last look, and new ore comes up there. */
const RISE = 0.004;
/** Pixels around the screen in which it is worth the trouble. */
const MARGIN = 80;
/** Per look and cell: grains that roll off the stones which push up, lumps of earth, clouds. */
const GRAINS = 1.6;
const LUMPS = 0.35;
const CLOUDS = 0.3;
/** The same for cracks, and seconds until one has crumbled and is gone. */
const CRACKS = 0.3;
const CRACK_LIFE = [9, 15] as const;
/** Seconds until the ground is heard again. */
const QUIET = [1.6, 3.4] as const;
/** New ore comes slowly out of the ground: earth breaks open above it and crumbles off. */
export class OreGrowth {
    /** False where the player sees only shroud: he does not hear either what grows there. The match sets it. */
    isRevealed: (x: number, z: number) => boolean = () => true;
    /** How rich the cells were when they were looked at last. */
    private readonly known = new Map<number, number>();
    private readonly lump: ParticleType;
    private readonly haze: ParticleType;
    private readonly crack: ParticleType;
    private due = 0;
    private quiet = 0;
    constructor(private readonly ctx: VfxContext, private readonly ore: OreKit) {
        const { palette, kit: { sprites } } = ctx;
        this.lump = new ParticleType({
            sprite: sprites.chip, palettes: [palette.row("dust")], life: [0.8, 1.6], gravity: 1200, ground: GroundRule.Bounce, bounce: 0.12, turned: true, spin: 3,
            coverage: [1, 1, 1, 0.4], priority: 0,
        });
        this.haze = new ParticleType({
            sprite: sprites.wisp, palettes: [ore.dustRow(0)], life: [0.7, 1.3], drag: 2.4, gravity: -10, wind: 0.6, coverage: [0.5, 0.45, 0.2], priority: 0,
        });
        this.crack = new ParticleType({
            sprite: defineCrack(ctx.sprites), palettes: [palette.row("dust")], life: CRACK_LIFE, turned: true, coverage: [0.2, 0.85, 0.9, 0.85, 0.7, 0.5, 0.25, 0], flags: SpriteFlag.Ground,
            cloud: CloudKind.Shape, single: true, nearer: 1, priority: 0,
        });
        // The field as it is when the match begins has not just grown.
        this.look(false);
    }
    update(dt: number): void {
        this.quiet -= dt;
        this.due += dt;
        if (this.due >= LOOK) {
            this.due %= LOOK;
            this.look(this.ore.isShown);
        }
    }
    private look(isShown: boolean): void {
        const { known, ore: { field }, ctx: { view, ground } } = this;
        for (const { rx, ry } of field.takeChanges(this)) {
            const x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE, key = rx * 4096 + ry, rich = field.richnessAt(x, z), before = known.get(key) ?? 0;
            known.set(key, rich);
            if (isShown && rich > before + RISE && view.contains(x, ground.groundY(x, z), z, MARGIN) && this.isRevealed(x, z)) {
                this.push(x, z);
            }
        }
    }
    private push(middleX: number, middleZ: number): void {
        const { ctx: { random, particles, ground, terrain, weather, signals }, ore, ore: { field } } = this;
        const x = middleX + random.spread(TILE * 0.6), z = middleZ + random.spread(TILE * 0.6), rich = field.richnessAt(x, z);
        if (rich <= 0) {
            return;
        }
        const y = ground.groundY(x, z), kind = ore.kindAt(x, z), isDry = weather.wetness < 0.3 && terrain.mudAt(x, z) < 0.1 && terrain.snowAt(x, z) < 0.2;
        for (let i = this.ctx.amount(LUMPS); i > 0; i--) {
            particles.spawn(this.lump, x + random.spread(18), y + 4, z + random.spread(18), random.spread(38), random.range(25, 70), random.spread(38));
        }
        ore.spray(kind, GRAINS, x, y, z, 0, 0, 48, 26);
        if (isDry && this.ctx.amount(CRACKS)) {
            particles.spawn(this.crack, x, y + 1, z, 0, 0, 0);
        }
        if (isDry && this.ctx.amount(CLOUDS)) {
            particles.spawn(this.haze, x, y + 4, z, random.spread(16), random.range(12, 30), random.spread(16), 1, ore.dustRow(kind));
        }
        if (this.quiet <= 0) {
            this.quiet = random.range(...QUIET);
            signals.ore.emit({ what: "crack", x, y, z, strength: random.range(0.5, 1) });
        }
    }
}
