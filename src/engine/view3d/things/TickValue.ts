import type { Moment } from './Skin';
/** A value the match sets once per tick. On the screen it takes the whole tick to get there, like the positions of the units. */
export class TickValue {
    private from = 0;
    private to = 0;
    private tick = -Infinity;
    /** @param circle After so much the value is the same again, 0 = never. Then it goes the short way round. */
    constructor(private readonly circle = 0) { }
    at(value: number, { tick, progress }: Moment): number {
        if (tick !== this.tick) {
            // After a gap there is nothing to come from.
            this.from = tick === this.tick + 1 ? this.to : value;
            this.tick = tick;
        }
        this.to = value;
        return this.from + this.findWay(value - this.from) * progress;
    }
    private findWay(way: number): number {
        return this.circle ? way - Math.round(way / this.circle) * this.circle : way;
    }
}
