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
const FIXED_WORK = 0.12, THINGS_WORK = 0.41, LAND_WORK = 0.47;
/** Frames that are judged together, and those after a change that do not count. */
const WINDOW = 45;
const SETTLE = 20;
/** A gap that is longer than this many usual ones has lost a picture. */
const LOST = 1.45;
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
    /** @param screen Has watched the menus already, where the graphics card has little to do */
    constructor(private readonly screen: ScreenRate = new ScreenRate()) { }
    /**
     * Once per frame.
     * @param pixelScale Canvas pixels per game pixel
     * @param gpuTime Milliseconds of the graphics card per frame, undefined if nobody knows
     * @param now Milliseconds of a clock
     * @param isCareful The card has given up before: nothing is tried, and nothing is drawn finer than the pixels of the game
     */
    find(tier: QualityTier, pixelScale: number, gpuTime: number | undefined, now: number, isCareful = false): PixelSizes {
        const gap = this.watchScreen(now, gpuTime);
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
            this.at = findUsualStep(this.steps, tier, pixelScale);
            this.isMeasured = gpuTime !== undefined;
            this.settle();
        }
        this.tier = tier;
        if (gpuTime !== undefined) {
            this.judge(gpuTime, gap, findCoarsestStep(this.steps, tier, pixelScale));
        }
        return this.steps[this.at];
    }
    /** @returns Milliseconds since the last frame, 0 if the match has stood still */
    private watchScreen(now: number, gpuTime?: number): number {
        const { screen } = this, gap = now - (this.lastTime ?? now);
        this.lastTime = now;
        screen.addFrame(now, gpuTime !== undefined && gpuTime > BUSY_SHARE * gap);
        this.usualGap = Math.max(FASTEST_SCREEN, screen.gap ?? this.usualGap);
        return gap <= 0 || gap > 250 ? 0 : gap;
    }
    /** The most time a step may need before the next coarser one takes over. */
    private limitOf(step: number): number {
        const { steps, usualGap } = this, fast = usualGap * LIMIT_SHARE;
        return steps[Math.min(step + 1, steps.length - 1)].things > steps[step].things ? Math.max(STEADY, fast) : fast;
    }
    /** @param last The coarsest step that is allowed */
    private judge(gpuTime: number, gap: number, last: number): void {
        if (this.at > last) {
            this.at = last;
            this.settle();
        }
        if (this.rest > 0) {
            this.rest--;
            return;
        }
        this.sum += gpuTime;
        this.lost += gap > this.usualGap * LOST ? 1 : 0;
        this.calm += gap;
        if (++this.frames < WINDOW) {
            return;
        }
        const { steps, at, failures } = this, time = this.sum / this.frames, lost = this.lost / this.frames, limit = this.limitOf(at);
        this.sum = this.frames = this.lost = 0;
        if (time > limit && lost > MANY_LOST) {
            this.calm = 0;
            if (at < last) {
                failures[at]++;
                this.at++;
                this.settle();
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
            const expected = time * rateWork(steps[at - 1]) / rateWork(steps[at]) / this.limitOf(at - 1), failed = failures[at - 1];
            const patience = expected > HOPELESS ? Infinity : expected < SAFE && !failed ? CALM : Math.min(LONGEST_CALM, DOUBTFUL_CALM * 2 ** failed);
            if (this.calm >= patience) {
                this.at--;
                this.settle();
            }
        }
    }
    private settle(): void {
        this.sum = this.frames = this.lost = this.calm = 0;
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
function findUsualStep(steps: readonly PixelSizes[], tier: QualityTier, pixelScale: number): number {
    const things = tier <= EffectsQuality.Low ? 2 * pixelScale : tier === EffectsQuality.Medium ? pixelScale : Math.max(1, Math.floor(pixelScale / 2));
    return findNearest(steps, { things, land: tier === EffectsQuality.High ? Math.min(2 * things, pixelScale) : things });
}
/** Coarser than that it never gets at a level of quality. Where a card is too slow for good, the level falls. */
function findCoarsestStep(steps: readonly PixelSizes[], tier: QualityTier, pixelScale: number): number {
    const most = 2 * pixelScale;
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
    const work = Math.log(rateWork(wanted)), distances = steps.map((step) => Math.abs(Math.log(rateWork(step)) - work));
    return distances.indexOf(Math.min(...distances));
}
