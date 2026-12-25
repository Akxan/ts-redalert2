import { clamp } from '@/util/math';
import { EffectsQuality, type QualityTier } from './VisualQuality';
/** One drawn frame as the main thread saw it, in milliseconds. */
export interface FrameTiming {
    /** Timestamp handed out by requestAnimationFrame. */
    readonly timestamp: number;
    /** Time spent on game turns. */
    readonly simulationMs: number;
    /** Time spent on scene updates and draw calls. */
    readonly visualMs: number;
    /** Time the graphics card worked, undefined if the browser does not tell. */
    readonly gpuMs?: number;
}
export const MIN_LOAD = 0.35;
const WINDOW_MS = 1000;
/** Milliseconds between two frames that a match should have on every machine. */
export const USUAL_GOAL = 1000 / 60;
/** What is good and what is slow, as multiples of the goal. Between the two limits nothing changes, so the level cannot flicker around one of them. */
const GOOD = 1.11, SLOW = 1.32;
/** Far too slow: whoever waits for one small step after the other sees a slide show for ten seconds. */
const HOPELESS = 2.4, LOAD_AFTER_JUMP = 0.6;
/** Load at which a picture that still loses some frames in every second is too much for good. */
const UNEVEN_LOAD = 0.5;
/**
 * Work per frame of each level as a share of that of Ultra, for the graphics card (a battle in the rain) and for the main thread (the same
 * battle under clouds; rain changes these shares by two hundredths at most). See the table in `guides/performance.md`. They only have to tell
 * how far to go at once.
 */
const CARD_WORK: Record<QualityTier, number> = { 1: 0.14, 2: 0.2, 3: 0.6, 4: 0.7, 5: 1 };
const THREAD_WORK: Record<QualityTier, number> = { 1: 0.26, 2: 0.42, 3: 0.57, 4: 0.83, 5: 1 };
/** Browsers and phones limit pages to 30, 25 or 20 frames per second, never to less while they are visible. */
const LONGEST_CAP = 53;
/** A longer pause is a hidden tab, a debugger or a blocking load, not a slow picture. */
const GAP_MS = 400;
const SETTLE_AFTER_GAP_MS = 500, SETTLE_AFTER_CHANGE_MS = 700, SETTLE_AFTER_START_MS = 2500;
/** Good seconds needed before trying the next level, and before the first try of a machine that is hardly busy, multiplied by 4 after every failed try. */
const RAISE_AFTER_WINDOWS = 15, RAISE_EARLY = 6, MAX_FAILURES = 2, TRIAL_WINDOWS = 5;
/** Ultra is a choice of the player. */
const HIGHEST_AUTO_TIER = EffectsQuality.High;
/** Work per frame, as a share of a good interval, below which a slow picture is the fault of other programs. */
const INNOCENT = 0.5;
/** Seconds in which a coarser picture may do what a lower level would do otherwise. */
const PICTURE_WINDOWS = 3;
/** Slow seconds with nothing left to cut before the match shows every second picture, and good ones before it tries all of them again. */
const HALVE_AFTER_WINDOWS = 3, WHOLE_AFTER_WINDOWS = 30;
/** Milliseconds between two frames above which half as many steady ones look better, as a multiple of the goal. */
const UNSTEADY = 1.45;
/** What may still help the graphics card besides a lower level, as whoever draws the battlefield knows it. */
export interface PictureRoom {
    /** The picture can be drawn coarser, and will be if the graphics card stays too slow. */
    readonly canGiveWay: boolean;
    /** Milliseconds that the card would need for the coarsest picture of the next level, undefined if nobody knows. */
    readonly nextGpuMs?: number;
}
/** The last state that was faster than the one before it, and what became of the cuts since then. */
interface Descent {
    readonly tier: QualityTier;
    readonly load: number;
    readonly interval: number;
    uselessCuts: number;
    isCutPending: boolean;
}
/**
 * Turns frame times into a quality level and a load factor.
 * Load reacts within a second or two and scales how much is spawned. The level follows only when load is
 * exhausted, and goes up again after a long calm stretch. Both return more reluctantly after every failed try.
 */
export class AdaptiveQualityController {
    private currentLoad = 1;
    private targetLoad = 1;
    /** Good seconds per step of a rising load. */
    private patience = 1;
    private calmWindows = 0;
    private goodWindows = 0;
    private unevenWindows = 0;
    private trialWindows = 0;
    private pictureWindows = 0;
    private stuckWindows = 0;
    /** Milliseconds between two frames that are wanted. */
    private goal = USUAL_GOAL;
    private canHalve = false;
    private isHalf = false;
    private halvings = 0;
    /** All frames are tried again, and it is the rate that has to give way if that fails. */
    private triesWhole = false;
    /** What the drawing of the battlefield says about itself, if there is one. */
    room?: PictureRoom;
    /** How often each level had to be left. */
    private readonly failures: number[] = [];
    /** Frame time that no cut could improve, e.g. a browser limited to 30 frames per second. */
    private floor = 0;
    private descent?: Descent;
    private lastTimestamp?: number;
    private lastMean = 0;
    private settleMs = 0;
    private gaps = 0;
    private frames = 0;
    private steadyFrames = 0;
    private elapsed = 0;
    private counted = 0;
    private simulation = 0;
    private visual = 0;
    private gpu = 0;
    /**
     * @param changesTier False keeps the level and adapts load only
     * @param failedTries Failed tries of the next level in earlier sessions
     * @param highestTier Never goes higher than that
     */
    constructor(private currentTier: QualityTier, private changesTier = true, failedTries = 0, private readonly highestTier: QualityTier = HIGHEST_AUTO_TIER) {
        this.failures[currentTier + 1] = Math.min(failedTries, MAX_FAILURES);
    }
    get tier(): QualityTier {
        return this.currentTier;
    }
    get load(): number {
        return this.currentLoad;
    }
    get failedTries(): number {
        return this.failures[this.currentTier + 1] ?? 0;
    }
    /** Every second picture is left out, because all of them are too many for this machine and an uneven rate looks worse. */
    get isHalved(): boolean {
        return this.isHalf;
    }
    /**
     * @param goal Milliseconds between two frames that are wanted
     * @param canHalve The match may show half as many steady frames where nothing else helps
     */
    aim(goal: number, canHalve: boolean): void {
        if (goal !== this.goal || canHalve !== this.canHalve) {
            this.goal = goal;
            this.canHalve = canHalve;
            this.isHalf &&= canHalve;
            this.floor = 0;
            this.descent = undefined;
            this.settle(SETTLE_AFTER_CHANGE_MS);
        }
    }
    private get wanted(): number {
        return Math.max(this.isHalf ? 2 * this.goal : this.goal, this.floor);
    }
    /** True when lowering the picture turned out to be pointless. */
    get isCapped(): boolean {
        return this.floor > 0;
    }
    /** A match or menu starts drawing: shaders compile and textures upload, so the first frames say nothing. */
    restart(): void {
        this.lastTimestamp = undefined;
        this.gaps = 0;
        this.trialWindows = 0;
        this.descent = undefined;
        this.settle(SETTLE_AFTER_START_MS);
    }
    /** The level that it has chosen a while ago is to be seen only now. */
    begin(): void {
        this.lastTimestamp = undefined;
        this.gaps = 0;
        this.settle(SETTLE_AFTER_CHANGE_MS);
    }
    addFrame({ timestamp, simulationMs, visualMs, gpuMs }: FrameTiming, playing: boolean): void {
        const interval = this.lastTimestamp === undefined ? 0 : timestamp - this.lastTimestamp;
        this.lastTimestamp = timestamp;
        if (!(interval > 0)) {
            return;
        }
        // Several long frames in a row are no gaps: this machine really is that slow.
        this.gaps = interval > GAP_MS ? this.gaps + 1 : interval > GAP_MS / 3 ? this.gaps : 0;
        if (this.gaps > 0 && this.gaps < 3) {
            this.settle(SETTLE_AFTER_GAP_MS);
            return;
        }
        this.moveLoad(Math.min(interval, 100) / 1000);
        if (this.settleMs > 0) {
            this.settleMs -= interval;
            return;
        }
        this.frames++;
        this.elapsed += interval;
        // One hitch must not look like a slow second.
        this.counted += Math.min(interval, Math.max(100, 3 * this.lastMean));
        this.simulation += simulationMs;
        this.visual += visualMs;
        // An unknown time never proves the innocence of the picture.
        this.gpu += gpuMs ?? Infinity;
        if (Math.abs(interval - this.lastMean) < 0.08 * this.lastMean) {
            this.steadyFrames++;
        }
        if (this.elapsed >= WINDOW_MS && this.frames >= 8 || this.elapsed >= 2.5 * WINDOW_MS) {
            this.closeWindow(playing);
        }
    }
    private moveLoad(seconds: number): void {
        this.currentLoad += clamp(this.targetLoad - this.currentLoad, -0.8 * seconds, 0.3 * seconds);
    }
    private settle(duration: number): void {
        this.settleMs = Math.max(this.settleMs, duration);
        this.clearWindow();
    }
    private clearWindow(): void {
        this.frames = this.steadyFrames = this.elapsed = this.counted = this.simulation = this.visual = this.gpu = 0;
    }
    private closeWindow(playing: boolean): void {
        const interval = this.counted / this.frames;
        const simulation = this.simulation / this.frames;
        const visual = this.visual / this.frames;
        const gpu = this.gpu / this.frames;
        const isSteady = this.steadyFrames >= 0.9 * this.frames, { wanted } = this, good = GOOD * wanted, slow = SLOW * wanted;
        this.lastMean = interval;
        this.clearWindow();
        if (interval < 0.8 * this.floor) {
            this.floor = 0;
        }
        const isGood = interval <= Math.max(good, 1.1 * this.floor);
        const isSlow = interval > Math.max(slow, 1.25 * this.floor);
        // Menus share the thread with loading and video; only blame the picture when drawing dominates.
        const isDrawingToBlame = (playing ? simulation < 0.6 * interval : visual > 0.5 * interval) &&
            Math.max(gpu, simulation + visual) > INNOCENT * good;
        if (!isSlow || !isDrawingToBlame) {
            this.descent = undefined;
        }
        if (!isSlow) {
            this.stuckWindows = this.pictureWindows = 0;
        }
        if (isGood) {
            this.unevenWindows = 0;
            this.recover(playing, simulation, visual, gpu);
        }
        else {
            this.goodWindows = this.calmWindows = 0;
            if (isSlow && isDrawingToBlame) {
                this.cut(interval, isSteady && interval < LONGEST_CAP && simulation + visual < 0.5 * interval, simulation, visual, gpu);
            }
            // A few late frames every second stutter; a steady 20 ms is just a 50 Hz screen.
            else if (isDrawingToBlame && !isSteady && ++this.unevenWindows >= 3) {
                this.unevenWindows = 0;
                this.becomeCautious();
                if (this.targetLoad <= UNEVEN_LOAD && this.changesTier && this.currentTier > EffectsQuality.Minimal && !this.room?.canGiveWay) {
                    this.leaveTier();
                }
                else {
                    this.targetLoad = Math.max(MIN_LOAD, this.targetLoad - 0.15);
                }
            }
        }
        this.trialWindows = Math.max(0, this.trialWindows - 1);
    }
    private cut(interval: number, looksCapped: boolean, simulation: number, visual: number, gpu: number): void {
        if (this.trialWindows > 0) {
            this.triesWhole ? this.halve() : this.leaveTier();
            return;
        }
        const { goal } = this, thread = simulation + visual, isCard = Number.isFinite(gpu) && gpu > 0.9 * goal && gpu > thread;
        // The land in larger pixels saves more than every effect together, and nobody misses anything.
        if (isCard && this.room?.canGiveWay && thread < goal && this.pictureWindows++ < PICTURE_WINDOWS) {
            return;
        }
        if (!this.descent) {
            this.becomeCautious();
            this.descent = this.createDescent(interval);
        }
        const canStep = this.changesTier && this.currentTier > EffectsQuality.Minimal;
        if (canStep && !looksCapped && interval > HOPELESS * this.wanted) {
            this.targetLoad = Math.min(this.targetLoad, LOAD_AFTER_JUMP);
            // The levels differ much for the graphics card, and little for the processor.
            this.leaveTier(thread > 0.6 * interval ? undefined : this.findTier(interval));
            this.descent.isCutPending = true;
            return;
        }
        if (this.targetLoad > MIN_LOAD) {
            this.targetLoad = Math.max(MIN_LOAD, this.targetLoad * clamp(GOOD * this.wanted / interval, 0.6, 0.9));
            this.descent.isCutPending = true;
            return;
        }
        if (this.currentLoad > MIN_LOAD) {
            return;
        }
        if (interval < 0.92 * this.descent.interval) {
            this.descent = this.createDescent(interval);
        }
        else if (this.descent.isCutPending) {
            this.descent.uselessCuts++;
            this.descent.isCutPending = false;
        }
        if (looksCapped && this.descent.uselessCuts >= (canStep ? 3 : 1)) {
            this.giveBack(this.descent);
        }
        else if (canStep) {
            this.leaveTier();
            this.descent.isCutPending = true;
        }
        else if (this.canHalve && !this.isHalf && interval > UNSTEADY * goal && ++this.stuckWindows >= HALVE_AFTER_WINDOWS) {
            this.halve();
        }
    }
    private halve(): void {
        this.isHalf = true;
        this.halvings++;
        this.stuckWindows = this.trialWindows = 0;
        this.descent = undefined;
        this.settle(SETTLE_AFTER_CHANGE_MS);
    }
    /** The highest level that should be fast enough. Every step on the way there would have to build its shaders for nothing. */
    private findTier(interval: number): QualityTier {
        const { currentTier, wanted } = this;
        let tier = currentTier - 1;
        while (tier > EffectsQuality.Minimal && CARD_WORK[tier as QualityTier] / CARD_WORK[currentTier] > 1.15 * wanted / interval) {
            tier--;
        }
        return tier as QualityTier;
    }
    private becomeCautious(): void {
        this.patience = Math.min(16, this.patience * 2);
    }
    private createDescent(interval: number): Descent {
        return { tier: this.currentTier, load: this.targetLoad, interval, uselessCuts: 0, isCutPending: false };
    }
    private leaveTier(to = this.currentTier - 1 as QualityTier): void {
        while (this.currentTier > to) {
            this.failures[this.currentTier] = (this.failures[this.currentTier] ?? 0) + 1;
            this.currentTier--;
        }
        this.trialWindows = 0;
        this.settle(SETTLE_AFTER_CHANGE_MS);
    }
    /** Everything was cut and not a millisecond gained: something else limits the frame rate. */
    private giveBack({ tier, load, interval }: Descent): void {
        while (this.currentTier < tier) {
            this.currentTier++;
            this.failures[this.currentTier] = Math.max(0, (this.failures[this.currentTier] ?? 0) - 1);
        }
        this.targetLoad = load;
        this.floor = interval;
        this.descent = undefined;
        this.settle(SETTLE_AFTER_CHANGE_MS);
    }
    private recover(playing: boolean, simulation: number, visual: number, gpu: number): void {
        this.patience = Math.max(1, this.patience - 0.1);
        if (this.targetLoad < 1) {
            this.goodWindows = 0;
            if (++this.calmWindows >= this.patience) {
                this.calmWindows = 0;
                this.targetLoad = Math.min(1, this.targetLoad + 0.1);
            }
            return;
        }
        // Fewer frames than usual are wanted to save power, and not to fill the time with more work.
        const limit = Math.min(this.goal, USUAL_GOAL), thread = simulation + visual;
        if (this.isHalf) {
            this.goodWindows++;
            const hasRoom = thread < 0.6 * limit && (Number.isFinite(gpu) ? gpu < 0.75 * limit : this.halvings <= MAX_FAILURES);
            if (hasRoom && this.goodWindows >= WHOLE_AFTER_WINDOWS * 4 ** (this.halvings - 1)) {
                this.isHalf = false;
                this.goodWindows = 0;
                this.triesWhole = true;
                this.trialWindows = TRIAL_WINDOWS;
                this.settle(SETTLE_AFTER_CHANGE_MS);
            }
            return;
        }
        const { currentTier, room } = this, next = (currentTier + 1) as QualityTier;
        if (!playing || !this.changesTier || currentTier >= this.highestTier) {
            this.goodWindows = 0;
            return;
        }
        const thought = simulation + visual * THREAD_WORK[next] / THREAD_WORK[currentTier], card = room?.nextGpuMs;
        if (thread >= 0.61 * limit || thought >= 0.75 * limit || card !== undefined && card > 0.9 * limit) {
            this.goodWindows = 0;
            return;
        }
        this.goodWindows++;
        const failures = this.failures[next] ?? 0, isIdle = thought < 0.4 * limit && card !== undefined && card < 0.5 * limit;
        if (failures <= MAX_FAILURES && this.goodWindows >= (isIdle ? RAISE_EARLY : RAISE_AFTER_WINDOWS) * 4 ** failures) {
            this.currentTier++;
            this.goodWindows = 0;
            this.triesWhole = false;
            this.trialWindows = TRIAL_WINDOWS;
            this.settle(SETTLE_AFTER_CHANGE_MS);
        }
    }
}
