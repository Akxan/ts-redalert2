import { describe, expect, test } from "bun:test";
import { HealthChip } from "@/engine/renderable/entity/pip/HealthChip";
import { getReloadProgress, ReloadMeter, type ReloadingObject } from "@/engine/renderable/entity/pip/ReloadMeter";
import { getStep } from "@/engine/renderable/entity/pip/stepped";
type Weapon = NonNullable<ReloadingObject["primaryWeapon"]>;
interface WeaponState {
    rof?: number;
    cooldown?: number;
    burst?: number;
    fired?: number;
    burstsLeft?: boolean;
}
const weapon = ({ rof = 60, cooldown = 0, burst = 1, fired = 0, burstsLeft = false }: WeaponState): Weapon => ({
    rof,
    rules: { burst },
    getCooldownTicks: () => cooldown,
    getBurstsFired: () => fired,
    hasBurstsLeft: () => burstsLeft,
});
describe("lost health", () => {
    test("flashes, waits and is then used up from its end", () => {
        const chip = new HealthChip();
        expect(chip.getSize(5, 0)).toBe(0);
        chip.hit(12, 1000);
        expect(chip.isFlashing(1050)).toBe(true);
        expect(chip.isFlashing(1200)).toBe(false);
        expect(chip.getSize(5, 1300)).toBe(7);
        let last = 7;
        for (let now = 1300; now < 2200; now += 16) {
            const size = chip.getSize(5, now);
            expect(size).toBeLessThanOrEqual(last);
            expect(last - size).toBeLessThanOrEqual(1);
            last = size;
        }
        expect(last).toBe(0);
        expect(chip.isRunning).toBe(false);
    });
    test("a second hit adds to the first one", () => {
        const chip = new HealthChip();
        chip.hit(12, 0);
        chip.hit(8, 100);
        expect(chip.getSize(6, 110)).toBe(6);
        expect(chip.isFlashing(110)).toBe(true);
    });
    test("a repair covers the lost part", () => {
        const chip = new HealthChip();
        chip.hit(8, 0);
        expect(chip.getSize(8, 10)).toBe(0);
        expect(chip.isRunning).toBe(false);
    });
});
describe("reload bar", () => {
    test("fills up while the weapon cools down", () => {
        expect(getReloadProgress({ primaryWeapon: weapon({ cooldown: 60 }) })).toBe(0);
        expect(getReloadProgress({ primaryWeapon: weapon({ cooldown: 15 }) })).toBe(0.75);
        expect(getReloadProgress({ primaryWeapon: weapon({ cooldown: 0 }) })).toBeUndefined();
        expect(getReloadProgress({})).toBeUndefined();
    });
    test("shows the weapon that takes longer", () => {
        expect(getReloadProgress({ primaryWeapon: weapon({ cooldown: 6 }), secondaryWeapon: weapon({ rof: 80, cooldown: 40 }) })).toBe(0.5);
    });
    test("is not shown for weapons that fire all the time", () => {
        expect(getReloadProgress({ primaryWeapon: weapon({ rof: 20, cooldown: 10 }) })).toBeUndefined();
    });
    test("counts the shots that are left in a salvo", () => {
        const salvo = (fired: number): ReloadingObject => ({ primaryWeapon: weapon({ burst: 4, cooldown: 3, fired, burstsLeft: true }) });
        expect(getReloadProgress(salvo(0))).toBe(0.75);
        expect(getReloadProgress(salvo(2))).toBe(0.25);
    });
    test("stays empty without ammunition", () => {
        expect(getReloadProgress({ ammo: 0, primaryWeapon: weapon({}) })).toBe(0);
        expect(getReloadProgress({ ammo: 1, primaryWeapon: weapon({}) })).toBeUndefined();
    });
    test("lights up once when the weapon is ready", () => {
        const meter = new ReloadMeter();
        const ready = { primaryWeapon: weapon({}) };
        expect(meter.update(ready, 0)).toBeUndefined();
        expect(meter.update({ primaryWeapon: weapon({ cooldown: 30 }) }, 100)).toBe(0.5);
        expect(meter.update(ready, 200)).toBe(1);
        expect(meter.update(ready, 400)).toBe(1);
        expect(meter.update(ready, 500)).toBeUndefined();
        expect(meter.update(ready, 600)).toBeUndefined();
    });
});
test("a stepped motion stays inside its table", () => {
    expect([-50, 0, 49, 50, 500].map((elapsed) => getStep([3, 2, 0], elapsed, 50))).toEqual([3, 3, 3, 2, 0]);
});
