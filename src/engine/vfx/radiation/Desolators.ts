import { StanceType } from "@/game/gameobject/infantry/StanceType";
import type { VfxContext } from "../core/VfxContext";
import { landPoison } from "../terrain/paint/LandPoison";
import type { PoisonParticles } from "./poisonParticles";
/** Seconds between two looks for somebody who carries radiation. */
const LOOK_SECONDS = 0.4;
/** Seconds between two pulses of his tanks, and when he has driven the gun into the ground. */
const PULSES = [1.9, 3.1] as const;
const FAST_PULSES = [1.35, 1.75] as const;
/** Seconds in which a pulse ebbs away. */
const EBB = 1;
/** World units that a pulse runs through the land, and the shock when he poisons it anew. */
const REACH = 2300;
const SHOCK_REACH = 3000;
/** The level of the land rises by this much when he does. */
const RISE = 0.18;
/** Seconds in which the light wells up after a shock: that is still the same poisoning. */
const WELLS_UP = 1.2;
/** World units around him that the shock burns. */
const BURNT = 95;
interface Carrier {
    /** Seconds until the next pulse. */
    clock: number;
    /** 1 when it comes, and then it ebbs away. */
    swell: number;
    level: number;
    /** Seconds until the land can be poisoned anew. */
    rest: number;
}
const charges = new WeakMap<object, number>();
/** How bright the tanks on the back of a unit of the match glow, 0 to 1. Nothing for everybody who has none. */
export function chargeOf(unit: object): number {
    return charges.get(unit) ?? 0;
}
/** Whoever carries radiation on his back: his tanks pulse, and with every pulse he sends the light through the land below him. */
export class Desolators {
    private readonly carriers = new Map<any, Carrier>();
    private look = 0;
    constructor(private readonly ctx: VfxContext, private readonly types: PoisonParticles, private readonly isRevealed: (x: number, z: number) => boolean) { }
    /** @param infantry On the screen */
    update(dt: number, infantry: readonly any[]): void {
        const { carriers, ctx: { random } } = this;
        this.look += dt;
        if (this.look > LOOK_SECONDS) {
            this.look = 0;
            for (const unit of infantry) {
                if (!carriers.has(unit) && carriesRadiation(unit)) {
                    carriers.set(unit, { clock: random.range(0, 1), swell: 0, level: 1, rest: 0 });
                }
            }
        }
        for (const [unit, carrier] of carriers) {
            if (!unit.isSpawned || unit.isDestroyed) {
                carriers.delete(unit);
                charges.delete(unit);
                continue;
            }
            const isDeployed = unit.stance === StanceType.Deployed;
            carrier.clock -= dt;
            carrier.swell = Math.max(0, carrier.swell - dt / EBB);
            carrier.rest -= dt;
            if (carrier.clock <= 0) {
                carrier.clock = random.range(...(isDeployed ? FAST_PULSES : PULSES) as [number, number]);
                carrier.swell = 1;
            }
            const { x, y, z } = unit.position.worldPosition, level = isDeployed ? landPoison.glowAt(x, z) : 1;
            if (isDeployed && this.isRevealed(x, z)) {
                if (level > carrier.level + RISE && carrier.rest <= 0) {
                    carrier.swell = 1;
                    carrier.rest = WELLS_UP;
                    this.shock(x, y, z);
                }
                else if (carrier.swell === 1) {
                    this.pulse(x, y, z);
                }
            }
            // What he had before he drove it in does not count.
            carrier.level = isDeployed ? carrier.swell === 1 || carrier.rest > 0 ? level : Math.min(carrier.level, level) : 0;
            charges.set(unit, (isDeployed ? 0.5 : 0.22) + (isDeployed ? 0.5 : 0.4) * carrier.swell ** 2);
        }
    }
    clear(): void {
        this.carriers.forEach((_, unit) => charges.delete(unit));
        this.carriers.clear();
    }
    /** Light runs through the cracks around him, and it bubbles out of the hole of his gun. */
    private pulse(x: number, y: number, z: number): void {
        const { ctx: { particles, random, view, amount }, types } = this;
        landPoison.ring(x, z, REACH, 0.6);
        if (view.contains(x, y, z, 200)) {
            for (let i = amount(5); i > 0; i--) {
                particles.spawn(types.drop, x + random.spread(20), y + 4, z + random.spread(20), random.spread(90), random.range(130, 300), random.spread(90), random.range(0.6, 1.1));
            }
            particles.spawn(types.fume, x, y + 8, z, random.spread(20), 40, random.spread(20), 1.5);
        }
    }
    /** The land is poisoned anew: a ring of fumes and ash is driven out over it. */
    private shock(x: number, y: number, z: number): void {
        const { ctx: { particles, random, view, amount, kit, terrain }, types } = this;
        landPoison.ring(x, z, SHOCK_REACH, 1);
        this.ctx.signals.corrode.emit({ x, y, z, strength: 1 });
        if (!view.contains(x, y, z, 600)) {
            return;
        }
        terrain.scorch(x, z, BURNT, 0.6);
        kit.flash(x, y, z, 460, "acid", 0.6, 1);
        for (let i = amount(46); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, outX = Math.cos(angle), outZ = Math.sin(angle), speed = random.range(380, 620);
            const type = random.chance(0.6) ? types.fume : random.chance(0.5) ? types.ash : types.mote;
            particles.spawn(type, x + outX * 50, y + random.range(6, 30), z + outZ * 50, outX * speed, random.range(5, 45), outZ * speed, random.range(1.1, 2));
        }
    }
}
function carriesRadiation({ primaryWeapon, secondaryWeapon }: any): boolean {
    return [primaryWeapon, secondaryWeapon].some((weapon) => weapon?.rules?.isRadBeam || weapon?.rules?.radLevel > 0);
}
