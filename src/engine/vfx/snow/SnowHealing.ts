import type { VfxContext } from "../core/VfxContext";
import { Channel, EVEN, type SnowField } from "./SnowField";
import type { SnowPack } from "./SnowPack";
/** Snow comes back from the sky: seconds of the heaviest snowfall until a bare place is as white as all around it, and until a pile is lost in it. */
const CLOSING_SECONDS = 75;
const LEVELLING_SECONDS = 260;
/** Wind that carries loose snow into the holes, and seconds until it has filled the windward edge of one. */
const FILLING_WIND = 480;
const FILLING_SECONDS = 4.5;
/** Seconds until a melted place has frozen, until it has dried where it does not freeze, and until its crust is lost. */
const FREEZING_SECONDS = 16;
const DRYING_SECONDS = 60;
const CRUST_SECONDS = 420;
/** What is left of the water when it is dry. */
const DRY = 136;
/** Seconds between two looks at what heals, and blocks in a frame at most. */
const STEP_SECONDS = 0.5;
const BUDGET = 3;
/** Snow falls into the holes, the wind blows some into their windward edge, and what has melted freezes. */
export class SnowHealing {
    private clock = 0;
    private block = 0;
    private step = 0;
    private isAnythingLeft = false;
    private closing = 0;
    private filling = 0;
    private isCold = true;
    /** Way to the cell from which the wind comes. */
    private windward = 0;
    constructor(private readonly ctx: VfxContext, private readonly field: SnowField) { }
    update(dt: number, pack: SnowPack): void {
        const { field, ctx: { weather: { snowfall, wetness }, wind } } = this;
        if (!field.isUsed || !dt) {
            return;
        }
        const force = Math.hypot(wind.x, wind.z), stepX = Math.abs(wind.x) > 0.38 * force ? Math.sign(wind.x) : 0, stepZ = Math.abs(wind.z) > 0.38 * force ? Math.sign(wind.z) : 0;
        this.windward = -stepX - stepZ * field.width;
        this.filling = Math.min(1, Math.max(0, force - FILLING_WIND) / 500) * pack.powder;
        this.closing = snowfall > 0.02 ? snowfall : 0;
        // Where all snow has gone nobody can tell any more where it has been moved.
        this.closing = pack.cover < 0.03 ? 4 : this.closing;
        this.isCold = pack.isCold && wetness < 0.3;
        this.clock += dt;
        const count = field.columns * field.rows;
        // Goes around the map, and looks at each block that holds something twice a second.
        for (let looked = 0, budget = BUDGET; looked < count && budget > 0; looked++) {
            if (this.block === 0) {
                if (this.clock < STEP_SECONDS) {
                    return;
                }
                this.step = Math.min(2, this.clock);
                this.clock = 0;
            }
            const { block } = this;
            this.block = (block + 1) % count;
            if (field.isMarked(block)) {
                budget--;
                this.isAnythingLeft = false;
                field.forBlock(block, this.mend);
                if (!this.isAnythingLeft) {
                    field.release(block);
                }
            }
        }
    }
    private readonly mend = (cell: number): void => {
        const { field, field: { data, width, height }, step, closing, filling } = this, i = cell * 4, level = data[i], melted = data[i + Channel.Melted];
        if (level === EVEN && !melted) {
            return;
        }
        this.isAnythingLeft = true;
        let next = level;
        if (closing) {
            next += (EVEN - level) * (1 - Math.exp(-closing * step / (level < EVEN ? CLOSING_SECONDS : LEVELLING_SECONDS)));
        }
        if (filling > 0) {
            // What lies higher on the side of the wind is blown into this cell, and out of it when it is lower.
            const from = cell + this.windward, before = from >= 0 && from < width * height ? data[from * 4] : EVEN;
            next += (before - next) * (before > next ? 1 : 0.3) * (1 - Math.exp(-filling * step / FILLING_SECONDS));
        }
        next = Math.abs(next - EVEN) < 1.5 ? EVEN : next;
        if (next !== level) {
            field.nudge(cell, Channel.Level, next);
        }
        if (melted) {
            let left = melted;
            if (melted > 126) {
                left -= 129 * step / (this.isCold ? FREEZING_SECONDS : DRYING_SECONDS);
                left = this.isCold ? Math.max(126, left) : left < DRY ? 0 : left;
            }
            else {
                left = Math.max(0, left - 126 * step * (1 / CRUST_SECONDS + closing / CLOSING_SECONDS));
            }
            field.nudge(cell, Channel.Melted, left);
        }
    };
}
