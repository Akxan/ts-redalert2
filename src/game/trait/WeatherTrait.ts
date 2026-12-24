import type { WeatherPlan } from '../weather/WeatherPlan';
import { NotifyTick } from './interface/NotifyTick';
/**
 * The weather of a match, the same for everybody in it: wet ground carries electric current. A match only has this trait when
 * its options name a weather. Older recordings do not, there every display still makes a weather of its own.
 */
export class WeatherTrait {
    constructor(readonly plan: WeatherPlan) { }
    [NotifyTick.onTick](game: { currentTick: number }): void {
        this.plan.advance(game.currentTick);
    }
    getHash(): number {
        return this.plan.getHash();
    }
    debugGetState(): object {
        return this.plan.debugGetState();
    }
}
