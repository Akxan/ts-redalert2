import type { Figure } from '../model/Figure';
/** How fast mud that a unit has got is seen on it: share of the rest per second. */
const SPREADING = 2.6;
/** The shader sees no finer steps than these. */
const STEPS = 255;
/** Earth on the lower part of a unit. The effects look at every unit only now and then, and it must not grow in steps. */
export class Grime {
    private amount?: number;
    /** Lets what `figure.mud` has been set to come and go softly. */
    soften(figure: Figure, dt: number): void {
        const { mud } = figure, rest = mud - (this.amount ??= mud);
        this.amount = Math.abs(rest) < 0.002 ? mud : this.amount + rest * (1 - Math.exp(-dt * SPREADING));
        figure.mud = Math.round(this.amount * STEPS) / STEPS;
    }
}
