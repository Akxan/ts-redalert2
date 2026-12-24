import { idleUnits } from "@/engine/renderable/entity/pip/idleUnits";
import { HarvesterStatus } from "@/game/gameobject/trait/HarvesterTrait";
import { RunningClock } from "@/gui/screen/game/alarm/RunningClock";
import type { UnitRoster } from "@/gui/screen/game/component/hud/roster/UnitRoster";
/** Milliseconds of doing nothing after which a miner has been forgotten and not only stopped for a moment. */
const IDLE_TIME = 10000;
const CHECK_INTERVAL = 250;
/** Not on the way to ore or to a refinery, or in vain. */
const IDLE_STATES = [HarvesterStatus.Idle, HarvesterStatus.LookingForOreSite, HarvesterStatus.LookingForRefinery];
function doesNothing({ harvesterTrait, unitOrderTrait }: any): boolean {
    return IDLE_STATES.includes(harvesterTrait?.status) && unitOrderTrait.isIdle();
}
/** Finds the miners of the player that have been standing around for a while. It only reads the match. */
export class IdleMiners {
    private readonly clock: RunningClock;
    /** When they stopped. The longest wait comes first. */
    private readonly since = new Map<any, number>();
    private checkedAt = -Infinity;
    /** @param roster Knows all units that can be selected */
    constructor(game: any, private readonly roster: Pick<UnitRoster, "kinds">) {
        this.clock = new RunningClock(game);
    }
    /** For every picture. */
    update(now: number): void {
        const { clock, since } = this;
        clock.update(now);
        if (clock.time - this.checkedAt < CHECK_INTERVAL) {
            return;
        }
        this.checkedAt = clock.time;
        const resting = new Set(this.roster.kinds.filter(({ rules }) => rules.harvester).flatMap(({ units }) => units.filter(doesNothing)));
        for (const unit of [...since.keys()]) {
            if (!resting.has(unit)) {
                since.delete(unit);
                idleUnits.delete(unit);
            }
        }
        for (const unit of resting) {
            const start = since.get(unit);
            if (start === undefined) {
                since.set(unit, clock.time);
            }
            else if (clock.time - start >= IDLE_TIME) {
                idleUnits.add(unit);
            }
        }
    }
    /** @param last The one after which it goes on, if that is one of them */
    getNext(last?: any): any {
        const idle = [...this.since.keys()].filter((unit) => idleUnits.has(unit));
        return idle[(idle.indexOf(last) + 1) % idle.length];
    }
    dispose(): void {
        this.since.clear();
        idleUnits.clear();
    }
}
