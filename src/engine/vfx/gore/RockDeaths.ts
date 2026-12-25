import { EventType } from "@/game/event/EventType";
import type { TerrainBreachEvent } from "@/game/event/TerrainBreachEvent";
import { DeathType } from "@/game/gameobject/common/DeathType";
import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import { findHold } from "../breach/findHold";
import type { VfxWorld } from "../core/VfxContext";
import type { Casualty } from "./Casualty";
import { Place } from "./deathPlan";
/** Seconds until the blocks of a cliff are down where he stands. */
const STRUCK = [0.75, 1.1] as const;
interface Struck {
    casualty: Casualty;
    isOwnWay: boolean;
    wait: number;
}
/**
 * People whom a cliff kills. The match lets them all die in the moment in which it breaks: who stood on its edge falls with it,
 * and who stood below is hit when the blocks arrive.
 */
export class RockDeaths {
    /** Of the present tick. The match tells of the dead right after it. */
    private readonly events: TerrainBreachEvent[] = [];
    private readonly struck: Struck[] = [];
    constructor(world: VfxWorld) {
        world.on(EventType.TerrainBreach, (event: TerrainBreachEvent) => this.events.push(event));
    }
    /**
     * @param takeOver Keeps the match from showing him, true if he dies in his own way
     * @returns False if no rock has killed him, or if nothing is left to wait for
     */
    take(casualty: Casualty, takeOver: () => boolean): boolean {
        const { circumstances, vehicle } = casualty;
        if (circumstances.way !== DeathType.Crush || vehicle) {
            return false;
        }
        const hold = this.events.map((event) => findHold(event, casualty)).find(Boolean);
        if (!hold) {
            return false;
        }
        casualty.isRockFall = true;
        if (hold.sunk > 0) {
            Object.assign(casualty, { y: hold.y, height: hold.sunk, dirX: hold.outX, dirZ: hold.outZ });
            casualty.circumstances = { ...circumstances, way: DeathType.Normal, cause: InfDeathType.None, place: Place.Air };
            return false;
        }
        const [least, most] = STRUCK;
        // The first of a group is hit first, and so on.
        this.struck.push({ casualty, isOwnWay: takeOver(), wait: least + (most - least) * ((this.struck.length * 0.37) % 1) });
        return true;
    }
    update(dt: number, die: (casualty: Casualty, isOwnWay: boolean) => void): void {
        this.events.length = 0;
        for (let i = this.struck.length - 1; i >= 0; i--) {
            const one = this.struck[i], { casualty, isOwnWay } = one;
            casualty.doll?.hold();
            if ((one.wait -= dt) <= 0) {
                this.struck.splice(i, 1);
                die(casualty, isOwnWay);
            }
        }
    }
}
