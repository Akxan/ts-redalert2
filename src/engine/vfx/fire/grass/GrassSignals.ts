import type { VfxContext } from "../../core/VfxContext";
import type { Blast, BlastKind } from "../../core/VfxSignals";
import type { GrassFires } from "./GrassFires";
/** Fires that anything but flames may start at once, and per second. */
const MAX_CREDIT = 3;
const CREDIT_RATE = 0.2;
/** Chance that a stray bullet lights the grass. */
const TRACER = 0.004;
/** Chances that burning wrecks and lightning do. */
const WRECK = 0.8;
const LIGHTNING = 0.6;
/** Chance that a blast of power 1 lights dry grass. Flames and nuclear explosions always do. */
const CHANCE: Record<Exclude<BlastKind, "fire" | "nuke">, number> = { shell: 0.2, building: 0.4, electric: 0.12, toxic: 0 };
/** Fires around the place of a nuclear explosion. */
const NUKE_FIRES = 5;
/** Share of the radius that a crater takes. */
const CRATER = 0.45;
/** Around a crater the earth that a shell has thrown out lies on the grass, those pieces count that fly over it. */
const OVER_EARTH = 1.4;
/** Hot pieces lie in the grass for some seconds before it burns. */
const SMOULDER_SECONDS = [0.4, 1.6] as const;
/** Seconds after which burning grass is heard again, and cells in flames from which on it is. */
const CRACKLE_SECONDS = 4;
const HEARD = 3;
/** Hot pieces around a place, about to light the grass. */
interface Spark {
    x: number;
    z: number;
    radius: number;
    count: number;
    /** Seconds left. */
    clock: number;
}
/** Links burning grass with the other effects: explosions, wrecks, lightning and tracers light it, and they hear about it. */
export class GrassSignals {
    private credit = MAX_CREDIT;
    private sparks: Spark[] = [];
    private isOwn = false;
    constructor(private ctx: VfxContext, private grass: GrassFires) {
        const { blast, fire, lightning } = ctx.signals;
        blast.on((blast) => this.explode(blast));
        fire.on(({ x, z, size }) => {
            if (!this.isOwn) {
                this.throwSparks(x, z, 90 + 70 * size, 2 + Math.round(size * 2), WRECK);
            }
        });
        lightning.on(({ x, z, strength }) => this.throwSparks(x, z, 80, 3, strength * LIGHTNING));
    }
    update(dt: number): void {
        this.credit = Math.min(MAX_CREDIT, this.credit + CREDIT_RATE * dt);
        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const spark = this.sparks[i];
            spark.clock -= dt;
            if (spark.clock <= 0) {
                this.sparks.splice(i, 1);
                const reach = spark.radius * (this.ctx.terrain.turfAt(spark.x, spark.z) < 0.5 ? OVER_EARTH : 1);
                this.credit -= this.grass.ignite(spark.x, spark.z, reach, spark.count, CRATER) ? 1 : 0;
            }
        }
        this.crackle(dt);
    }
    /** A bullet hits the ground. */
    trace(x: number, z: number): void {
        this.throwSparks(x, z, 30, 1, TRACER);
    }
    private explode({ x, z, power, kind }: Blast): void {
        const { grass, ctx: { random } } = this;
        const reach = 110 * Math.sqrt(power);
        if (kind === "fire") {
            grass.ignite(x, z, reach, 3 + Math.round(power * 4));
        }
        else if (kind === "nuke") {
            // The middle is a crater, what burns is the grass around it.
            const turn = random.next() * Math.PI * 2;
            for (let i = 0; i < NUKE_FIRES; i++) {
                const angle = turn + ((i + random.next() * 0.5) / NUKE_FIRES) * Math.PI * 2;
                const distance = reach * random.range(2, 2.9);
                grass.ignite(x + Math.cos(angle) * distance, z + Math.sin(angle) * distance, 110, 7);
            }
        }
        else {
            this.throwSparks(x, z, reach * 1.7, 5, CHANCE[kind] * Math.min(2, power));
        }
    }
    private throwSparks(x: number, z: number, radius: number, count: number, chance: number): void {
        const { ctx: { random }, grass, sparks } = this;
        if (sparks.length + 1 <= this.credit && random.chance(chance * grass.dryness)) {
            sparks.push({ x, z, radius, count, clock: random.range(...SMOULDER_SECONDS) });
        }
    }
    private crackle(dt: number): void {
        const { ground, signals, view } = this.ctx;
        for (const fire of this.grass.fires) {
            fire.clock -= dt;
            if (fire.count >= HEARD && fire.clock <= 0) {
                const { x, z, count } = fire;
                const y = ground.groundY(x, z);
                fire.clock = CRACKLE_SECONDS;
                if (view.contains(x, y, z, 0)) {
                    this.isOwn = true;
                    signals.fire.emit({ x, y, z, seconds: CRACKLE_SECONDS, size: 0.3 + count / 100 });
                    this.isOwn = false;
                }
            }
        }
    }
}
