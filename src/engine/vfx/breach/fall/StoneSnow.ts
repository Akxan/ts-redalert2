import type { StoneBody } from './StoneBody';
import { type FallingStone, State } from './StoneFall';
/** Counts the snow that one thing would have by now, see `Cover`. */
export interface SnowGauge {
    readonly snow: number;
    update(dt: number): void;
}
/** Seconds from one look at the sky to the next, and steps of snow that one can tell apart. */
const LOOK = 0.7, STEPS = 63;
/** What holds still, so that snow stays on it. */
const RESTS: ReadonlySet<State> = new Set([State.Lying, State.Burying, State.Settled]);
/** Snow that falls on broken stones once they have come to rest. Fresh rock is bare, whatever lies around it, and whatever is moved again shakes its snow off. */
export class StoneSnow {
    /** One for all stones that broke off together, and what it said at the last look. */
    private readonly gauges = new Map<object, { gauge?: SnowGauge; last: number }>();
    private clock = 0;
    /** @param create Undefined where no snow is shown */
    constructor(private readonly create: () => SnowGauge | undefined) { }
    /**
     * @param groupOf Tells which stones broke off together
     * @param show Is called for every stone at rest that looks different now
     */
    update(dt: number, stones: readonly FallingStone[], groupOf: (stone: FallingStone) => object | undefined, show: (body: StoneBody) => void): void {
        if ((this.clock += dt) < LOOK) {
            return;
        }
        const step = this.clock, risen = new Map<object, number>();
        this.clock = 0;
        for (const stone of stones) {
            const group = groupOf(stone), { body } = stone;
            if (!group) {
                continue;
            }
            const rests = RESTS.has(stone.state), more = risen.get(group) ?? this.look(group, step), snow = rests ? Math.min(1, Math.max(0, body.snow + more)) : 0;
            risen.set(group, more);
            const isNew = Math.round(snow * STEPS) !== Math.round(body.snow * STEPS);
            body.snow = snow;
            rests && isNew && show(body);
        }
        for (const group of this.gauges.keys()) {
            risen.has(group) || this.gauges.delete(group);
        }
    }
    clear(): void {
        this.gauges.clear();
    }
    /** @returns How much more there is than at the last look, below 0 while it melts */
    private look(group: object, step: number): number {
        let own = this.gauges.get(group);
        if (!own) {
            own = { gauge: this.create(), last: 0 };
            this.gauges.set(group, own);
        }
        const { gauge, last } = own;
        gauge?.update(step);
        own.last = gauge?.snow ?? 0;
        return own.last - last;
    }
}
