import type { VfxContext } from "../core/VfxContext";
import type { Budget } from "./Budget";
import type { CombatTypes } from "./CombatTypes";
import { ReloadBook, ReloadStep } from "./ReloadBook";
import type { Muzzle, Shot } from "./Shot";
import type { SmokeSources } from "./SmokeSources";
import { WeaponClass } from "./weaponClass";
const MAX_STEPS = 160;
/** World units from the muzzle back to the breech. */
const BARREL: Partial<Record<WeaponClass, number>> = {
    [WeaponClass.TankGun]: 150, [WeaponClass.NavalGun]: 150, [WeaponClass.Artillery]: 210, [WeaponClass.Rocket]: 70, [WeaponClass.Flak]: 90,
};
const SHORT_BARREL = 38;
/** Cartridges, magazines, smoking breeches: what happens at a weapon between two shots. */
export class ReloadFx {
    private book = new ReloadBook<Shot>(MAX_STEPS);
    private at: Muzzle = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 };
    constructor(private ctx: VfxContext, private types: CombatTypes, private smoke: SmokeSources, private casings: Budget,
        private magazines: Budget) { }
    /** Plans the reload after a shot, see `ReloadBook.shoot`. */
    shoot(shooter: object, shot: Shot, now: number, cooldown: number, burstOver: boolean): void {
        this.book.shoot(shooter, shot, now, cooldown, burstOver);
    }
    update(now: number): void {
        this.book.advance(now, this.show);
    }
    clear(): void {
        this.book.clear();
    }
    /** A small cartridge flies out to the right. */
    ejectBrass(muzzle: Muzzle): void {
        const { random, bodies } = this.ctx;
        if (this.ctx.amount(1) && this.casings.take(3.6)) {
            const side = random.range(60, 130);
            bodies.spawn(this.types.brass, muzzle.x - muzzle.dx * SHORT_BARREL, muzzle.y + 6, muzzle.z - muzzle.dz * SHORT_BARREL,
                -muzzle.dz * side + random.spread(25), random.range(80, 170), muzzle.dx * side + random.spread(30));
        }
    }
    private show = (step: ReloadStep, shot: Shot): void => {
        const { at, ctx, types } = this;
        copyMuzzle(shot, at);
        if (shot.locate && !shot.locate(at)) {
            return;
        }
        const { random, particles } = ctx;
        const length = BARREL[shot.weapon] ?? SHORT_BARREL;
        const heavy = !shot.byHand;
        const x = at.x - at.dx * length;
        const y = at.y + (heavy ? 14 : 0);
        const z = at.z - at.dz * length;
        switch (step) {
            case ReloadStep.Vent:
                this.vent(shot);
                break;
            case ReloadStep.Casing:
                if (heavy) {
                    this.ejectShell(at, x, y, z);
                }
                else {
                    this.ejectBrass(at);
                }
                break;
            case ReloadStep.Magazine:
                if (heavy) {
                    break;
                }
                if (this.magazines.take(6)) {
                    ctx.bodies.spawn(types.magazine, x, y - 12, z, random.spread(30) - at.dz * 25, random.range(10, 50), random.spread(30) + at.dx * 25);
                }
                break;
            case ReloadStep.Breech:
                for (let i = ctx.amount(4); i > 0; i--) {
                    particles.spawn(types.gunSmoke, x + random.spread(14), y, z + random.spread(14),
                        random.spread(60), random.range(90, 260), random.spread(60));
                }
                break;
            case ReloadStep.Ready:
                particles.spawn(types.glint, x + random.spread(8), y + 8, z + random.spread(8));
                ctx.signals.reload.emit({ x, y, z, heavy });
                break;
        }
    };
    /** A big cartridge drops out behind the turret and smokes. */
    private ejectShell({ dx, dz }: Muzzle, x: number, y: number, z: number): void {
        const { random, bodies } = this.ctx;
        const back = random.range(35, 90);
        const side = random.range(35, 100) * random.sign();
        bodies.spawn(this.types.shell, x, y + 10, z, -dx * back - dz * side, random.range(190, 270), -dz * back + dx * side);
    }
    private vent(shot: Shot): void {
        const muzzle = copyMuzzle(shot, { ...this.at });
        this.smoke.add({
            type: this.types.gunSmoke, x: muzzle.x, y: muzzle.y, z: muzzle.z, seconds: 1.5, perSecond: 22, radius: 5, rise: 34,
            follow: (source) => {
                const found = shot.locate?.(muzzle) ?? true;
                source.x = muzzle.x;
                source.y = muzzle.y;
                source.z = muzzle.z;
                return found;
            },
        });
    }
}
function copyMuzzle({ x, y, z, dx, dy, dz }: Muzzle, target: Muzzle): Muzzle {
    return Object.assign(target, { x, y, z, dx, dy, dz });
}
