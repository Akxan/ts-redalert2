import type { GroundZero } from "../core/GroundZeros";
import { ParticleType } from "../core/ParticlePool";
import { BatchMode } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import { NUKE_POWER } from "./blastClass";
import type { CombatTypes } from "./CombatTypes";
import type { GroundFire } from "./GroundFire";
import type { SmokeSources } from "./SmokeSources";
import type { Timeline } from "./Timeline";
/** Fires that the front lights on its way: seconds after it, from where to where in radii of the hole, and how many. */
const FIRES = [[0.35, 1.1, 2.1, 15], [0.9, 2, 3.3, 22]] as const;
/** The hole smokes as soon as the cloud has left it, for so many seconds, and so do some places around it. */
const SMOKE_FROM = 5;
const SMOKE_SECONDS = 52;
const PLUMES = 7;
/** Seconds between which ash comes down, flakes per second on the whole area, and how high above the ground they begin. */
const ASH_FROM = 6;
const ASH_UNTIL = 62;
const FLAKES = 230;
const HIGH = [60, 620] as const;
/** Seconds that the melt lights up what is around it, and those of one of its lights. Two of them go over into each other. */
const GLOW_SECONDS = 46;
const LIGHT_SECONDS = 3;
const BRIGHT = 0.6;
/** Pixels of the classic view per world unit, at most. */
const PIXELS = 0.17;
/** What goes on for a minute after one of the strongest explosions: fires around the hole, smoke that stands over it, falling ash, light from the melt. */
export class Aftermath {
    private readonly light: ParticleType;
    /** Zeros whose melt shines, with the seconds until its next light. */
    private readonly shining = new Map<GroundZero, number>();
    constructor(private ctx: VfxContext, private types: CombatTypes, private timeline: Timeline, private groundFire: GroundFire, private smoke: SmokeSources) {
        this.light = new ParticleType({
            sprite: ctx.kit.sprites.pool[2], palettes: [ctx.palette.row("fire")], mode: BatchMode.Light, life: [1, 1], coverage: [0, BRIGHT / 2, BRIGHT, BRIGHT / 2, 0],
        });
    }
    start(zero: GroundZero): void {
        const { ctx: { kit, random, ground }, types, timeline, groundFire, smoke } = this;
        const { x, y, z, core } = zero, scale = Math.min(1, zero.power / NUKE_POWER);
        for (const [seconds, inner, outer, count] of FIRES) {
            timeline.after(seconds, () => groundFire.ignite(x, y, z, core * outer, Math.round(count * Math.sqrt(scale)), core * inner));
        }
        if (ground.isWater(x, z)) {
            return;
        }
        this.shining.set(zero, 1.5);
        timeline.after(SMOKE_FROM, () => {
            const place = { x, y: ground.groundY(x, z) + 20, z };
            smoke.add({ ...place, type: kit.blackSmoke, seconds: SMOKE_SECONDS * scale, perSecond: 13, radius: core * 0.5, rise: 420, size: 2 });
            smoke.add({ ...place, type: kit.smoke, seconds: SMOKE_SECONDS * 1.3 * scale, perSecond: 9, radius: core * 0.7, rise: 300, size: 2 });
            for (let i = Math.round(PLUMES * scale); i > 0; i--) {
                const angle = random.next() * Math.PI * 2, away = core * random.range(1.05, 2.1);
                const px = x + Math.cos(angle) * away, pz = z + Math.sin(angle) * away;
                smoke.add({ type: types.plume, x: px, y: ground.groundY(px, pz) + 6, z: pz, seconds: random.range(0.4, 1) * SMOKE_SECONDS, perSecond: 3.5, radius: 26, rise: 150 });
            }
        });
    }
    update(dt: number): void {
        for (const zero of this.ctx.zeros.all) {
            if (zero.age > ASH_FROM && zero.age < ASH_UNTIL) {
                this.dropAsh(zero, dt);
            }
        }
        for (const [zero, left] of this.shining) {
            // Only what is remembered gets older: a zero that later ones have pushed out would shine until the end of the match.
            if (zero.age > GLOW_SECONDS || !this.ctx.zeros.all.includes(zero)) {
                this.shining.delete(zero);
            }
            else {
                this.shining.set(zero, left > 0 ? left - dt : LIGHT_SECONDS / 2);
                if (left <= 0) {
                    this.shine(zero);
                }
            }
        }
    }
    clear(): void {
        this.shining.clear();
    }
    /** It gets smaller the colder the melt is. */
    private shine({ x, z, core, age }: GroundZero): void {
        const { ctx: { particles, ground }, light } = this;
        const reach = core * (0.35 + 1.25 * (1 - age / GLOW_SECONDS));
        particles.spawn(light, x, ground.groundY(x, z) + 40, z, 0, 0, 0, Math.max(1, Math.round((reach * 2 * PIXELS) / light.sprite.w[0])), -1, LIGHT_SECONDS);
    }
    /** Everywhere around the hole, but only what can be seen. */
    private dropAsh({ x, y, z, reach, age }: GroundZero, dt: number): void {
        const { ctx, types } = this, { view, random, ground, particles, weather } = ctx;
        if (!view.contains(x, y, z, reach * PIXELS)) {
            return;
        }
        const much = Math.min(1, (age - ASH_FROM) / 4) * (1 - (age - ASH_FROM) / (ASH_UNTIL - ASH_FROM)) * (1 - 0.7 * weather.rain);
        for (let n = random.round(FLAKES * much * dt); n > 0; n--) {
            const angle = random.next() * Math.PI * 2, away = reach * Math.sqrt(random.next());
            const px = x + Math.cos(angle) * away, pz = z + Math.sin(angle) * away, py = ground.groundY(px, pz) + random.range(...HIGH);
            if (view.contains(px, py, pz, 20) && ctx.amount(1)) {
                particles.spawn(types.ash, px, py, pz, random.spread(30), 0, random.spread(30), random.chance(0.2) ? 2 : 1);
            }
        }
    }
}
