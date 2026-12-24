import { clamp } from "@/util/math";
interface ReloadingWeapon {
    readonly rof: number;
    readonly rules: {
        burst: number;
    };
    getCooldownTicks(): number;
    getBurstsFired(): number;
    hasBurstsLeft(): boolean;
}
export interface ReloadingObject {
    /** Undefined for units with unlimited ammunition. */
    ammo?: number;
    primaryWeapon?: ReloadingWeapon;
    secondaryWeapon?: ReloadingWeapon;
}
/** Rifles and machine guns reload so fast that a bar would only flicker. */
const MIN_RELOAD_TICKS = 30;
const READY_TIME = 240;
/**
 * How far the weapons are loaded, 0..1. Undefined if there is nothing to wait for.
 * Within a salvo it is the share of shots that are left, without ammunition it stays at 0.
 */
export function getReloadProgress({ ammo, primaryWeapon, secondaryWeapon }: ReloadingObject): number | undefined {
    if (ammo === 0) {
        return 0;
    }
    const primaryCooldown = primaryWeapon?.getCooldownTicks() ?? 0;
    const secondaryCooldown = secondaryWeapon?.getCooldownTicks() ?? 0;
    const weapon = secondaryCooldown > primaryCooldown ? secondaryWeapon : primaryWeapon;
    const cooldown = Math.max(primaryCooldown, secondaryCooldown);
    if (!weapon || cooldown <= 0) {
        return undefined;
    }
    const duration = weapon.rof;
    if (duration < MIN_RELOAD_TICKS) {
        return undefined;
    }
    if (weapon.hasBurstsLeft()) {
        const { burst } = weapon.rules;
        return burst > 1 ? clamp((burst - weapon.getBurstsFired() - 1) / burst, 0, 1) : undefined;
    }
    return clamp(1 - cooldown / duration, 0, 1);
}
/** Remembers the end of a reload, so the full bar can light up once before it goes away. */
export class ReloadMeter {
    private isLoading = false;
    private readyTime?: number;
    /** Progress to show, undefined hides the bar. */
    update(object: ReloadingObject, now: number): number | undefined {
        const progress = getReloadProgress(object);
        if (progress !== undefined) {
            this.isLoading = true;
            this.readyTime = undefined;
            return progress;
        }
        if (this.isLoading) {
            this.isLoading = false;
            this.readyTime = now;
        }
        if (this.readyTime !== undefined && now - this.readyTime < READY_TIME) {
            return 1;
        }
        this.readyTime = undefined;
        return undefined;
    }
    reset(): void {
        this.isLoading = false;
        this.readyTime = undefined;
    }
}
