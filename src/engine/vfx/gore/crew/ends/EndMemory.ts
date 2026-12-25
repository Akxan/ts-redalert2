import type { VfxRandom } from "../../../core/VfxRandom";
import { Cause, END_OPTIONS, type EndOption } from "./endOptions";
import type { Stage } from "./Stage";
/** The last ones do not come again at all, and those before them hardly. */
const FRESH = 4;
const REMEMBERED = 11;
const FADED = 0.22;
/** Seconds between two of the rare ones. */
const RARE_PAUSE = 80;
/** Chooses an end that suits the moment and that nobody has seen a moment ago. */
export class EndMemory {
    private readonly last: string[] = [];
    private sinceRare = RARE_PAUSE * 0.7;
    constructor(private readonly random: VfxRandom) { }
    /** The names of the last ones, the newest at the end. */
    get names(): readonly string[] {
        return this.last;
    }
    update(dt: number): void {
        this.sinceRare += dt;
    }
    /** @param isLasting Whether somebody can stay in his hatch, @returns Undefined if nothing suits */
    choose(cause: Cause, stage: Stage, isLasting: boolean): EndOption | undefined {
        const { last, random } = this, options = END_OPTIONS[cause];
        const chances = options.map(({ name, weight, fits, isInHatch, isRare }) => {
            const ago = last.length - last.lastIndexOf(name), isKnown = last.includes(name);
            const memory = !isKnown ? 1 : ago <= Math.min(FRESH, options.length - 1) ? 0 : FADED;
            return (isInHatch && !isLasting) || (isRare && this.sinceRare < RARE_PAUSE) ? 0 : weight * memory * (fits?.(stage) ?? 1);
        });
        let rest = random.next() * chances.reduce((sum, chance) => sum + chance, 0);
        // Better the same once more than nothing at all.
        const index = rest > 0 ? chances.findIndex((chance) => (rest -= chance) <= 0 && chance > 0) : options.findIndex(({ isInHatch, isRare }) => !isRare && (!isInHatch || isLasting));
        const option = options[index];
        if (option) {
            last.push(option.name);
            this.sinceRare = option.isRare ? 0 : this.sinceRare;
            if (last.length > REMEMBERED) {
                last.shift();
            }
        }
        return option;
    }
}
