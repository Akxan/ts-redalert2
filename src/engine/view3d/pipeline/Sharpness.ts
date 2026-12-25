import { ScreenRate } from '@/engine/gfx/ScreenRate';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
/** Sizes of the pixels that the battlefield is painted with, in pixels of the canvas. */
export interface PixelSizes {
    /** Of everything that stands on the ground. */
    readonly things: number;
    /** Of the land. Its plants cost more than all the rest, and hide best that they are drawn coarser. */
    readonly land: number;
}
/** Share of the time between two pictures of the screen that the graphics card may need. */
const LIMIT_SHARE = 0.96;
/** Milliseconds between two pictures of the fastest screen that counts: sharpness is worth more than the 144th picture. */
const FASTEST_SCREEN = 8.3;
/**
 * Milliseconds per frame up to which the things stay sharp on a fast screen. They are what the player looks at, but who has bought
 * such a screen sees at once when a match runs at 60. The land gives way before.
 */
const STEADY = 10;
/** Work of the graphics card per frame that does not depend on the sizes, and that of the things and of the land in the finest picture. */
const FIXED_WORK = 0.15, THINGS_WORK = 0.52, LAND_WORK = 0.33;
/** Frames that are judged together, and those after a change that do not count. A slow machine must not wait for so many. */
const WINDOW = 45, SHORT_WINDOW = 14, WINDOW_MILLIS = 750;
const SETTLE = 20, SHORT_SETTLE = 8, SETTLE_MILLIS = 330;
/** A card that needs so many times its limit goes at once to the picture that it can draw in time, a little coarser than calculated. */
const FAR_TOO_SLOW = 1.4, RESERVE = 0.9;
/** Of the time between two pictures, where frames count more than anything else, and where only every second one is drawn. */
const SWIFT_SHARE = 0.7, HALF_SHARE = 0.8;
/** Work per pixel of a level as a share of the one above it. Measured with the software renderer, see `guides/performance.md`. */
const NEXT_LEVEL: Record<QualityTier, number> = { 1: 1.4, 2: 1.1, 3: 1.2, 4: 1.4, 5: 1 };
/** A gap that is longer than this many usual ones has lost a picture. */
const LOST = 1.45;
/** Milliseconds between two pictures that are too many on every screen that can show 60 of them in a second. */
const SLOW_GAP = 19.5;
/** Share of lost pictures that shows that the card does not keep up, and that shows that it does. */
const MANY_LOST = 0.05, FEW_LOST = 0.03;
/** Share of a gap between two frames from which the graphics card counts as its reason. */
const BUSY_SHARE = 0.7;
/** Milliseconds that everything has to run well before a finer picture is tried, before one that seems to be too much or was it once, and at most. */
const CALM = 700, DOUBTFUL_CALM = 10000, LONGEST_CALM = 160000;
/** What a finer picture seems to need, as a share of the limit, before it counts as doubtful and before it is not even tried. */
const SAFE = 0.9, HOPELESS = 2.5;
/** After so many milliseconds a step has proved to be possible after all. */
const PROVED = 60000;
/** What the player and the machine want, see `QualityManager`. */
export interface Wish {
    /** Milliseconds that a frame may take where not every picture of the screen is a new one. */
    readonly frameBudget: number;
    /** Frames count more than a fine picture. */
    readonly isSwift: boolean;
}
/** What a picture has cost, to compare it with the next one. */
interface Cost {
    readonly tier: QualityTier;
    /** Milliseconds of the graphics card. */
    readonly time: number;
    /** As `rateWork` thinks, for all of the canvas. */
    readonly work: number;
}
const NO_WISH: Wish = { frameBudget: 0, isSwift: false };
/**
 * How finely the battlefield is drawn: as sharp as the screen can show it, as long as the graphics card keeps up.
 * Browsers that do not tell how long it works get what fits the level of quality.
 *
 * A card that has little to do works slowly to save power, and other programs keep it waiting. Its time alone tells neither that it
 * is too slow nor that a finer picture would be too much. So a picture is only too fine if frames get lost with it, and whether a
 * finer one is possible is found out by trying, more and more seldom if it was not.
 */
export class Sharpness {
    private steps: PixelSizes[] = [];
    private at = 0;
    private pixelScale = 0;
    private tier?: QualityTier;
    private isMeasured = false;
    private sum = 0;
    private frames = 0;
    private lost = 0;
    private rest = SETTLE;
    private calm = 0;
    /** How often each step was too much. */
    private failures: number[] = [];
    private lastTime?: number;
    private usualGap = 1000 / 60;
    private lastWork = 0;
    /** Of the picture before the last change. */
    private before?: Cost;
    /** Milliseconds per frame in the last window. */
    private mean?: number;
    /** How far the time of this card follows the calculated work: at 1 half the work is half the time. Unknown before the first change. */
    private follows?: number;
    /** Work of a level as a share of the one above it, as this card has shown it. */
    private readonly nextLevel: Partial<Record<QualityTier, number>> = {};
    private since = 0;
    /**
     * @param screen Has watched the menus already, where the graphics card has little to do
     * @param isWatched Somebody else tells it about every picture, also about those that are left out
     */
    constructor(private readonly screen: ScreenRate = new ScreenRate(), private readonly isWatched = false, private readonly wish: Wish = NO_WISH) { }
    /**
     * Once per frame.
     * @param pixelScale Canvas pixels per game pixel
     * @param gpuTime Milliseconds of the graphics card per frame, undefined if nobody knows
     * @param now Milliseconds of a clock
     * @param isCareful The card has given up before: nothing is tried, and nothing is drawn finer than the pixels of the game
     * @param isTurning The view turns or zooms, and all of the land is painted in each frame: those frames tell nothing about the others
     */
    find(tier: QualityTier, pixelScale: number, gpuTime: number | undefined, now: number, isCareful = false, isTurning = false): PixelSizes {
        const gap = this.watchScreen(now, gpuTime);
        this.lastWork = gpuTime ?? 0;
        const hasNewTier = this.tier !== undefined && tier !== this.tier;
        if (hasNewTier || pixelScale !== this.pixelScale) {
            this.remember();
        }
        if (pixelScale !== this.pixelScale) {
            this.pixelScale = pixelScale;
            this.steps = listSteps(pixelScale);
            this.failures = this.steps.map(() => 0);
            this.isMeasured = false;
        }
        if (isCareful) {
            this.isMeasured = false;
            return this.steps[findCarefulStep(this.steps, tier, pixelScale)];
        }
        if (!this.isMeasured || gpuTime === undefined && tier !== this.tier) {
            this.at = findUsualStep(this.steps, tier, pixelScale, this.wish.isSwift);
            this.isMeasured = gpuTime !== undefined;
            this.settle();
        }
        else if (hasNewTier) {
            this.settle();
        }
        this.tier = tier;
        if (gpuTime !== undefined && !isTurning) {
            this.judge(gpuTime, gap, findCoarsestStep(this.steps, tier, pixelScale, this.wish.isSwift));
        }
        return this.steps[this.at];
    }
    /** @returns Milliseconds since the last frame, 0 if the match has stood still */
    private watchScreen(now: number, gpuTime?: number): number {
        const { screen } = this, gap = now - (this.lastTime ?? now);
        this.lastTime = now;
        this.isWatched || screen.addFrame(now, gpuTime !== undefined && gpuTime > BUSY_SHARE * gap);
        this.usualGap = Math.max(FASTEST_SCREEN, screen.gap ?? this.usualGap);
        return gap <= 0 || gap > 250 ? 0 : gap;
    }
    /** The most time a step may need before the next coarser one takes over. */
    private limitOf(step: number): number {
        const { steps, usualGap, screen: { every, isShort }, wish: { frameBudget, isSwift } } = this;
        if (isSwift) {
            return Math.max(usualGap, Math.min(every * usualGap, frameBudget)) * SWIFT_SHARE;
        }
        if (every > 1 && !isShort) {
            return Math.max(usualGap * LIMIT_SHARE, Math.min(every * usualGap, frameBudget) * HALF_SHARE);
        }
        const fast = usualGap * LIMIT_SHARE;
        return steps[Math.min(step + 1, steps.length - 1)].things > steps[step].things ? Math.max(STEADY, fast) : fast;
    }
    /** @param last The coarsest step that is allowed */
    private judge(gpuTime: number, gap: number, last: number): void {
        if (this.at > last) {
            this.move(last);
        }
        if (this.rest > 0) {
            this.rest--;
            this.since += gap;
            if (SETTLE - this.rest >= SHORT_SETTLE && this.since > SETTLE_MILLIS) {
                this.rest = 0;
            }
            if (!this.rest) {
                this.since = 0;
            }
            return;
        }
        this.sum += gpuTime;
        const wanted = this.usualGap * this.screen.every;
        this.lost += gap > wanted * LOST || gap > SLOW_GAP && wanted < SLOW_GAP / 1.15 ? 1 : 0;
        this.calm += gap;
        this.since += gap;
        if (++this.frames < WINDOW && (this.frames < SHORT_WINDOW || this.since < WINDOW_MILLIS)) {
            return;
        }
        this.since = 0;
        const { steps, at, failures } = this, time = this.sum / this.frames, lost = this.lost / this.frames, limit = this.limitOf(at);
        this.sum = this.frames = this.lost = 0;
        this.learn(time);
        if (time > limit && lost > MANY_LOST) {
            this.calm = 0;
            if (at < last) {
                failures[at]++;
                this.move(time > FAR_TOO_SLOW * limit ? this.findStep(limit * RESERVE / time, last) : at + 1);
            }
            return;
        }
        if (lost > FEW_LOST && time > limit * SAFE) {
            this.calm = 0;
        }
        if (this.calm > PROVED) {
            failures[at] = 0;
        }
        if (at > 0) {
            // What the finer picture would need if the card already did its best.
            const expected = time * (rateWork(steps[at - 1]) / rateWork(steps[at])) ** (this.follows ?? 1) / this.limitOf(at - 1), failed = failures[at - 1];
            const patience = expected > HOPELESS ? Infinity : expected < SAFE && !failed ? CALM
                // It has been seen what this one costs. Trying it all the same is only for a card that works slowly because it has little to do.
                : failed && expected > SAFE ? LONGEST_CALM : Math.min(LONGEST_CALM, DOUBTFUL_CALM * 2 ** failed);
            if (this.calm >= patience) {
                this.move(at - 1);
            }
        }
    }
    private move(step: number): void {
        this.remember();
        this.at = step;
        this.settle();
    }
    private get work(): number {
        return rateWork(this.steps[this.at]) * this.pixelScale ** 2;
    }
    private remember(): void {
        const { tier, mean: time } = this;
        // A change right after another one is compared with the last picture that has been measured.
        if (tier && time) {
            this.before = { tier, time, work: this.work };
        }
        this.mean = undefined;
    }
    /** Compares the first time after a change with the last one before it. */
    private learn(time: number): void {
        const { before, tier, work } = this;
        this.mean = time;
        this.before = undefined;
        if (!before || !tier) {
            return;
        }
        const more = Math.log(before.work / work);
        if (before.tier === tier) {
            if (Math.abs(more) > 0.1) {
                this.follows = Math.min(1.2, Math.max(0.3, Math.log(before.time / time) / more));
            }
            return;
        }
        const levels = before.tier - tier, factor = (before.time / time / Math.exp(more * (this.follows ?? 1))) ** (1 / levels);
        for (let level = Math.min(tier, before.tier); level < Math.max(tier, before.tier); level++) {
            this.nextLevel[level as QualityTier] = Math.min(4, Math.max(1, factor));
        }
    }
    /** @param share Of the work of now that the card can do in time */
    private findStep(share: number, last: number): number {
        const { steps, at } = this, most = rateWork(steps[at]) * share ** (1 / (this.follows ?? 1));
        for (let step = at + 1; step < last; step++) {
            if (rateWork(steps[step]) <= most) {
                return step;
            }
        }
        return last;
    }
    /** False if the picture is as coarse as the level allows: only a lower level helps the card then. */
    get canGiveWay(): boolean {
        return this.isMeasured && this.tier !== undefined && this.at < findCoarsestStep(this.steps, this.tier, this.pixelScale, this.wish.isSwift);
    }
    /** Milliseconds that the card would need for the coarsest picture of the next level, undefined if nobody knows. */
    get nextGpuMs(): number | undefined {
        const { tier, lastWork, pixelScale } = this;
        if (!lastWork || !this.isMeasured || !tier || tier >= EffectsQuality.High) {
            return undefined;
        }
        // The next level may fill the canvas with more pixels, but the picture of the battlefield is counted in pixels of the game.
        const next = tier + 1 as QualityTier, scale = next >= EffectsQuality.Medium ? Math.max(1, Math.min(2, Math.ceil(globalThis.devicePixelRatio ?? 1))) : pixelScale;
        const coarsest = listSteps(scale)[findCoarsestStep(listSteps(scale), next, scale, false)];
        return lastWork * (this.nextLevel[tier] ?? NEXT_LEVEL[tier]) * (rateWork(coarsest) * scale ** 2 / this.work) ** (this.follows ?? 1);
    }
    private settle(): void {
        this.sum = this.frames = this.lost = this.calm = this.since = 0;
        this.rest = SETTLE;
    }
}
/** From the finest picture to the coarsest: first the land gives way, then the things on it. */
function listSteps(pixelScale: number): PixelSizes[] {
    const steps: PixelSizes[] = [], most = 2 * pixelScale;
    for (let things = 1; things <= most; things++) {
        steps.push({ things, land: things });
        if (things * 2 <= most) {
            steps.push({ things, land: things * 2 });
        }
    }
    const coarser = steps.sort((a, b) => rateWork(b) - rateWork(a)).filter((step, i, all) => all.slice(0, i).every((other) => step.things >= other.things && step.land >= other.land));
    // From one canvas pixel to two everything looks four times as coarse at once. Screens with 125 or 150 % show no more than this anyway.
    return pixelScale > 1 ? [...coarser, { things: 1.5, land: 1.5 }].sort((a, b) => rateWork(b) - rateWork(a)) : coarser;
}
function rateWork({ things, land }: PixelSizes): number {
    return FIXED_WORK + THINGS_WORK / things ** 2 + LAND_WORK / land ** 2;
}
function findUsualStep(steps: readonly PixelSizes[], tier: QualityTier, pixelScale: number, isSwift: boolean): number {
    if (isSwift) {
        return findNearest(steps, { things: tier <= EffectsQuality.Low ? 2 * pixelScale : pixelScale, land: 2 * pixelScale });
    }
    const things = tier <= EffectsQuality.Low ? 2 * pixelScale : tier === EffectsQuality.Medium ? pixelScale : Math.max(1, Math.floor(pixelScale / 2));
    return findNearest(steps, { things, land: tier === EffectsQuality.High ? Math.min(2 * things, pixelScale) : things });
}
/** Coarser than that it never gets at a level of quality. Where a card is too slow for good, the level falls. */
function findCoarsestStep(steps: readonly PixelSizes[], tier: QualityTier, pixelScale: number, isSwift: boolean): number {
    const most = 2 * pixelScale;
    if (isSwift) {
        return steps.length - 1;
    }
    return findNearest(steps, {
        things: tier <= EffectsQuality.Low ? most : pixelScale,
        land: tier <= EffectsQuality.Medium ? most : Math.max(2, pixelScale),
    });
}
function findCarefulStep(steps: readonly PixelSizes[], tier: QualityTier, pixelScale: number): number {
    const most = 2 * pixelScale;
    return findNearest(steps, { things: tier <= EffectsQuality.Minimal ? most : pixelScale, land: tier <= EffectsQuality.Low ? most : pixelScale });
}
function findNearest(steps: readonly PixelSizes[], wanted: PixelSizes): number {
    const work = Math.log(rateWork(wanted));
    // Between two of them rather the finer one.
    const distances = steps.map((step) => Math.log(rateWork(step)) - work).map((more) => (more < 0 ? -2 * more : more));
    return distances.indexOf(Math.min(...distances));
}
