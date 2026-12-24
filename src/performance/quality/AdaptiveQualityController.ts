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
/** Between the two limits nothing changes, so the level cannot flicker around one of them. */
const GOOD_INTERVAL = 18.5, SLOW_INTERVAL = 22;
/** Browsers and phones limit pages to 30, 25 or 20 frames per second, never to less while they are visible. */
const LONGEST_CAP = 53;
/** A longer pause is a hidden tab, a debugger or a blocking load, not a slow picture. */
const GAP_MS = 400;
const SETTLE_AFTER_GAP_MS = 500, SETTLE_AFTER_CHANGE_MS = 700, SETTLE_AFTER_START_MS = 2500;
/** Good seconds needed before trying the next level, multiplied by 4 after every failed try. */
const RAISE_AFTER_WINDOWS = 15, MAX_FAILURES = 2, TRIAL_WINDOWS = 5;
/** Ultra is a choice of the player. */
const HIGHEST_AUTO_TIER = EffectsQuality.High;
/** Work per frame, as a share of a good interval, below which a slow picture is the fault of other programs. */
const INNOCENT = 0.5;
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
    addFrame({ timestamp, simulationMs, visualMs, gpuMs }: FrameTiming, playing: boolean): void {
        const interval = this.lastTimestamp === undefined ? 0 : timestamp - this.lastTimestamp;
        this.lastTimestamp = timestamp;
        if (!(interval > 0)) {
            return;
        }
        // Several long frames in a row are no gaps: this machine really is that slow.
        this.gaps = interval > GAP_MS ? this.gaps + 1 : 0;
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
        const isSteady = this.steadyFrames >= 0.9 * this.frames;
        this.lastMean = interval;
        this.clearWindow();
        if (interval < 0.8 * this.floor) {
            this.floor = 0;
        }
        const isGood = interval <= Math.max(GOOD_INTERVAL, 1.1 * this.floor);
        const isSlow = interval > Math.max(SLOW_INTERVAL, 1.25 * this.floor);
        // Menus share the thread with loading and video; only blame the picture when drawing dominates.
        const isDrawingToBlame = (playing ? simulation < 0.6 * interval : visual > 0.5 * interval) &&
            Math.max(gpu, simulation + visual) > INNOCENT * GOOD_INTERVAL;
        if (!isSlow || !isDrawingToBlame) {
            this.descent = undefined;
        }
        if (isGood) {
            this.unevenWindows = 0;
            this.recover(playing && simulation + visual < 0.55 * GOOD_INTERVAL);
        }
        else {
            this.goodWindows = this.calmWindows = 0;
            if (isSlow && isDrawingToBlame) {
                this.cut(interval, isSteady && interval < LONGEST_CAP && simulation + visual < 0.5 * interval);
            }
            // A few late frames every second stutter; a steady 20 ms is just a 50 Hz screen.
            else if (isDrawingToBlame && !isSteady && ++this.unevenWindows >= 3) {
                this.unevenWindows = 0;
                this.becomeCautious();
                this.targetLoad = Math.max(MIN_LOAD, this.targetLoad - 0.1);
            }
        }
        this.trialWindows = Math.max(0, this.trialWindows - 1);
    }
    private cut(interval: number, looksCapped: boolean): void {
        if (this.trialWindows > 0) {
            this.leaveTier();
            return;
        }
        if (!this.descent) {
            this.becomeCautious();
            this.descent = this.createDescent(interval);
        }
        if (this.targetLoad > MIN_LOAD) {
            this.targetLoad = interval > 2.5 * SLOW_INTERVAL
                ? MIN_LOAD
                : Math.max(MIN_LOAD, this.targetLoad * clamp(GOOD_INTERVAL / interval, 0.6, 0.9));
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
        const canStep = this.changesTier && this.currentTier > EffectsQuality.Minimal;
        if (looksCapped && this.descent.uselessCuts >= (canStep ? 3 : 1)) {
            this.giveBack(this.descent);
        }
        else if (canStep) {
            this.leaveTier();
            this.descent.isCutPending = true;
        }
    }
    private becomeCautious(): void {
        this.patience = Math.min(16, this.patience * 2);
    }
    private createDescent(interval: number): Descent {
        return { tier: this.currentTier, load: this.targetLoad, interval, uselessCuts: 0, isCutPending: false };
    }
    private leaveTier(): void {
        this.failures[this.currentTier] = (this.failures[this.currentTier] ?? 0) + 1;
        this.currentTier--;
        this.trialWindows = 0;
        this.settle(SETTLE_AFTER_CHANGE_MS);
    }
    /** Everything was cut and not a millisecond gained: something else limits the frame rate. */
    private giveBack({ tier, load, interval }: Descent): void {
        while (this.currentTier < tier) {
            this.currentTier++;
            this.failures[this.currentTier]--;
        }
        this.targetLoad = load;
        this.floor = interval;
        this.descent = undefined;
        this.settle(SETTLE_AFTER_CHANGE_MS);
    }
    private recover(hasHeadroom: boolean): void {
        this.patience = Math.max(1, this.patience - 0.1);
        if (this.targetLoad < 1) {
            this.goodWindows = 0;
            if (++this.calmWindows >= this.patience) {
                this.calmWindows = 0;
                this.targetLoad = Math.min(1, this.targetLoad + 0.1);
            }
            return;
        }
        if (!hasHeadroom || !this.changesTier || this.currentTier >= this.highestTier) {
            this.goodWindows = 0;
            return;
        }
        this.goodWindows++;
        const failures = this.failures[this.currentTier + 1] ?? 0;
        if (failures <= MAX_FAILURES && this.goodWindows >= RAISE_AFTER_WINDOWS * 4 ** failures) {
            this.currentTier++;
            this.goodWindows = 0;
            this.trialWindows = TRIAL_WINDOWS;
            this.settle(SETTLE_AFTER_CHANGE_MS);
        }
    }
}
