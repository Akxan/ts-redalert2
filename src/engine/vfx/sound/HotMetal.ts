import type { VfxWorld } from "../core/VfxContext";
import { findHouse, findMachine } from "./lookAround";
import type { SoundTools } from "./SoundTools";
/** Heat from which on sheet metal creeps, and that in which a drop boils. */
const HOT = 0.25;
/** Per second at full heat. */
const TICKS = 0.14;
const DROPS = 2.5;
/** Vehicles and roofs in the sun tick, and the first drops on them boil away. */
export class HotMetal {
    scan?: VfxWorld["scan"];
    constructor(private tools: SoundTools) { }
    listen(seconds: number): void {
        const { scan, tools: { voices, ctx, ctx: { random, weather: { heat, rain } } } } = this;
        if (heat < HOT) {
            return;
        }
        const isTick = random.chance(TICKS * heat * seconds);
        const isDrop = rain > 0.03 && random.chance(DROPS * heat * Math.min(1, 2 * rain) * seconds);
        if (isTick || isDrop) {
            const place = findMachine(ctx, scan) ?? findHouse(ctx, scan);
            if (place) {
                voices.play(isDrop ? "hotDrop" : "tinTick", place, random.range(0.4, 1.1));
            }
        }
    }
}
