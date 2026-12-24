import { Signal } from "../../core/Signal";
import type { Blast } from "../../core/VfxSignals";
import { ironclad } from "../../iron/ironclad";
import type { House } from "./House";
/** A house was shaken. */
export interface Shock {
    readonly house: House;
    /** 0 to 1, how much of what hangs loosely on it comes down. */
    readonly share: number;
    /** Until the shake gets there. */
    readonly seconds: number;
}
/** Points of health lost at once that shake a house, and as many that shake off everything. */
const JOLT = 3;
const HEAVY_JOLT = 28;
/** Tiles that the shake of a blast reaches. */
const REACH = 1.3;
const REACH_PER_POWER = 1.5;
const FARTHEST = 7;
/** World units the shake runs in a second. */
const WAVE_SPEED = 3000;
const TILE = 256;
/** Finds the houses that hits and explosions shake. */
export class Shocks {
    readonly felt = new Signal<Shock>();
    /** Houses below a closed shell of iron. */
    private readonly iron = new Set<House>();
    update(houses: readonly House[]): void {
        for (const house of houses) {
            const lost = house.memory.health - house.health;
            house.memory.health = house.health;
            if (lost >= JOLT) {
                this.felt.emit({ house, share: Math.min(1, 0.2 + lost / HEAVY_JOLT), seconds: 0 });
            }
            this.slam(house);
        }
    }
    /** Iron that closes around a house throws off the snow and the ice at its edges. */
    private slam(house: House): void {
        const { iron, felt } = this;
        if (!ironclad.has(house.building)) {
            iron.delete(house);
        }
        else if (!iron.has(house)) {
            iron.add(house);
            felt.emit({ house, share: 1, seconds: 0 });
        }
    }
    spread({ x, z, power }: Blast, houses: readonly House[]): void {
        const reach = Math.min(FARTHEST, REACH + power * REACH_PER_POWER) * TILE;
        for (const house of houses) {
            const { worldPosition } = house.building.position;
            const distance = Math.hypot(worldPosition.x - x, worldPosition.z - z);
            if (distance < reach) {
                this.felt.emit({ house, share: Math.min(1, 1.25 * (1 - distance / reach)), seconds: distance / WAVE_SPEED });
            }
        }
    }
}
