import { FramePacer } from "@/engine/gfx/FramePacer";
import { getGraphicsHealth } from "@/engine/gfx/recovery/GraphicsHealth";
import type { SilenceReason } from "@/engine/sound/AudioSystem";
import { getScreenRate } from "@/engine/gfx/ScreenRate";
import { recordGameFrameCost, recordGamePerformanceFrame } from "@/performance/PerformanceRuntime";
import { getVisualQuality } from "@/performance/quality/QualityManager";
import { getMatchRecorder } from "@/performance/report/MatchRecorder";
import type { IEvent } from "@/util/event";
import type { PictureRest } from "./gfx/PictureRest";
interface LocalPlayer {
    isObserver: boolean;
}
interface Renderer {
    getStats(): {
        begin(): void;
        end(): void;
    } | null;
    update(timestamp: number, interpolation: number): void;
    render(): void;
    flush(): void;
    getGpuTime?(): number | undefined;
}
interface Sound {
    audioSystem: {
        setMuted(muted: boolean, reason: SilenceReason): void;
    };
}
/** Ticks that are due in this frame, and how long they may take. */
export interface FrameSchedule {
    ticks: number;
    budgetMillis: number;
}
interface GameTurnManager {
    getTurnMillis(): number;
    doGameTurn(timestamp: number): boolean;
    setErrorState(): void;
    setPassiveMode?(passive: boolean): void;
    /** The three below belong together: in a network match the arriving turns set the pace, not the clock here. */
    scheduleFrame?(timestamp: number): FrameSchedule;
    getTickFraction?(): number;
    readonly onTurnsReady?: IEvent;
}
interface GameAnimationLoopOptions {
    skipFrames?: boolean;
    skipBudgetMillis?: number;
    /** Nobody else takes part: the match stands still as long as the graphics card is gone and nothing can be seen. */
    waitsForPicture?: boolean;
    /** Leaves out pictures while nothing changes in them. */
    rest?: Pick<PictureRest, "wantsPicture" | "isCalm">;
    onError?(error: Error, isRenderError?: boolean): void;
}
/** Share of the time between two pictures of the screen from which the graphics card counts as the reason for a long one. */
const BUSY_SHARE = 0.7;
/** Where a turn is right before the next one, counted from its number. */
const LATEST = 0.49;
export class GameAnimationLoop {
    private localPlayer: LocalPlayer;
    private renderer: Renderer;
    private sound: Sound;
    private gameTurnMgr: GameTurnManager;
    private options: GameAnimationLoopOptions;
    private isStarted: boolean = false;
    private paused: boolean = false;
    private rendererErrorState: boolean = false;
    private turnMgrIsWaiting: boolean = false;
    private startTime: number | undefined;
    /** The last frame was one in which the match stood still. */
    private wasHeld: boolean = false;
    private lastGameFrame: number = 0;
    private lastGameTurnMillis: number | undefined;
    private readonly graphics = getGraphicsHealth();
    private rafId: number | undefined;
    private backgroundIntervalId: number | undefined;
    private readonly screen = getScreenRate();
    private readonly pacer = new FramePacer(this.screen);
    private lastTimestamp?: number;
    /** Time of the turns since the last picture. */
    private turnsMs = 0;
    private readonly frameTiming: { timestamp: number; simulationMs: number; visualMs: number; gpuMs?: number } = { timestamp: 0, simulationMs: 0, visualMs: 0 };
    constructor(localPlayer: LocalPlayer, renderer: Renderer, sound: Sound, gameTurnMgr: GameTurnManager, options: GameAnimationLoopOptions = {}) {
        this.localPlayer = localPlayer;
        this.renderer = renderer;
        this.sound = sound;
        this.gameTurnMgr = gameTurnMgr;
        this.options = options;
    }
    private doBackgroundFrame = (timestamp: number): void => {
        if (this.isStarted && this.paused) {
            if (this.isHeld) {
                this.holdClock(timestamp);
                return;
            }
            const schedule = this.gameTurnMgr.scheduleFrame?.(timestamp);
            if (schedule) {
                this.runTicks(timestamp, schedule);
                return;
            }
            let deltaFrames = this.updateDeltaGameFrames(timestamp);
            if (this.turnMgrIsWaiting) {
                deltaFrames = 1;
            }
            while (deltaFrames > 0) {
                this.turnMgrIsWaiting = !this.tickGame(timestamp);
                deltaFrames--;
            }
        }
    };
    private doFrame = (timestamp: number): void => {
        if (this.isStarted && !this.paused) {
            const frameStart = performance.now(), { isHeld } = this, isShown = this.watchScreen(timestamp);
            isShown && recordGamePerformanceFrame(timestamp);
            // The first picture after the reset takes seconds, and nobody has played in that time either.
            const isClockHeld = isHeld || this.wasHeld;
            this.wasHeld = isHeld;
            const schedule = isHeld ? undefined : this.gameTurnMgr.scheduleFrame?.(timestamp);
            let deltaFrames = isClockHeld ? this.holdClock(timestamp) : schedule ? 0 : this.updateDeltaGameFrames(timestamp);
            if (!schedule && !isClockHeld && (this.turnMgrIsWaiting || (!this.options.skipFrames && deltaFrames > 1))) {
                deltaFrames = 1;
            }
            const stats = isShown ? this.renderer.getStats() : null;
            if (stats) {
                stats.begin();
            }
            if (schedule) {
                this.runTicks(timestamp, schedule);
            }
            else if (this.options.skipBudgetMillis) {
                let budget = this.options.skipBudgetMillis;
                while (deltaFrames > 0) {
                    const startTime = performance.now();
                    this.turnMgrIsWaiting = !this.tickGame(timestamp);
                    deltaFrames--;
                    const elapsed = performance.now() - startTime;
                    budget = Math.max(0, budget - elapsed);
                    if (budget <= 0) {
                        break;
                    }
                }
            }
            else {
                while (deltaFrames > 0) {
                    this.turnMgrIsWaiting = !this.tickGame(timestamp);
                    deltaFrames--;
                }
            }
            const simulationEnd = performance.now(), { rest } = this.options;
            this.turnsMs += simulationEnd - frameStart;
            // The turns come as evenly as with every picture, only nothing is drawn.
            if (!isShown || rest && !rest.wantsPicture()) {
                this.rafId = requestAnimationFrame(this.doFrame);
                return;
            }
            this.updateRenderer(timestamp, this.gameTurnMgr.getTickFraction?.() ?? this.getTurnProgress(timestamp));
            if (this.render()) {
                if (stats) {
                    stats.end();
                }
                if (rest?.isCalm) {
                    this.turnsMs = 0;
                    getMatchRecorder().rest();
                }
                else {
                    this.reportFrame(timestamp, simulationEnd);
                }
                this.rafId = requestAnimationFrame(this.doFrame);
            }
        }
    };
    /** @returns whether this picture of the screen is one that the match draws for */
    private watchScreen(timestamp: number): boolean {
        const gap = timestamp - (this.lastTimestamp ?? timestamp), gpuTime = this.renderer.getGpuTime?.();
        this.lastTimestamp = timestamp;
        this.screen.addFrame(timestamp, gpuTime !== undefined && gpuTime > BUSY_SHARE * gap);
        this.screen.gap && getVisualQuality().setScreenGap(this.screen.gap);
        const { simulationMs, visualMs } = this.frameTiming;
        return this.pacer.take(timestamp, Math.max(simulationMs + visualMs, gpuTime ?? 0));
    }
    private get isHeld(): boolean {
        return !!this.options.waitsForPicture && this.graphics.isBroken;
    }
    /**
     * The turns that do not happen now are not made up for later.
     * @returns The number of turns to play
     */
    private holdClock(timestamp: number): number {
        this.startTime = timestamp;
        this.lastGameFrame = 0;
        return 0;
    }
    private runTicks(timestamp: number, schedule: FrameSchedule): void {
        const end = performance.now() + schedule.budgetMillis;
        for (let ticks = schedule.ticks; ticks > 0; ticks--) {
            if (!this.tickGame(timestamp) || performance.now() >= end) {
                return;
            }
        }
    }
    private readonly handleTurnsReady = (): void => {
        this.doBackgroundFrame(performance.now());
    };
    private reportFrame(timestamp: number, simulationEnd: number): void {
        const { turnsMs } = this;
        this.turnsMs = 0;
        if (this.graphics.isBroken) {
            // A frame in which nothing is drawn is no proof of a fast machine.
            return;
        }
        const timing = this.frameTiming;
        timing.timestamp = timestamp;
        timing.simulationMs = turnsMs;
        timing.visualMs = performance.now() - simulationEnd;
        timing.gpuMs = this.renderer.getGpuTime?.();
        recordGameFrameCost(timing.simulationMs, timing.visualMs);
        getVisualQuality().recordFrame(timing, true);
        getMatchRecorder().addFrame(timing);
    }
    private handleVisibilityChange = (): void => {
        const isHidden = document.hidden;
        if (this.paused !== isHidden) {
            if (this.localPlayer &&
                !this.localPlayer.isObserver &&
                this.paused) {
                this.doBackgroundFrame(performance.now());
            }
            this.paused = isHidden;
            this.lastTimestamp = undefined;
            getMatchRecorder().rest();
            if (!this.paused) {
                this.startTime = undefined;
                this.lastGameFrame = 0;
            }
            if (this.gameTurnMgr.scheduleFrame || (this.localPlayer && !this.localPlayer.isObserver)) {
                this.gameTurnMgr.setPassiveMode?.(this.paused);
            }
            if (this.paused) {
                if (this.rafId) {
                    cancelAnimationFrame(this.rafId);
                    this.rafId = undefined;
                }
                this.backgroundIntervalId = setInterval(() => {
                    const timestamp = performance.now();
                    this.doBackgroundFrame(timestamp);
                }, 1000);
            }
            else {
                if (this.backgroundIntervalId) {
                    clearInterval(this.backgroundIntervalId);
                    this.backgroundIntervalId = undefined;
                }
                this.rafId = requestAnimationFrame(this.doFrame);
            }
            this.sound.audioSystem.setMuted(this.paused, "hidden");
        }
    };
    start(): void {
        if (!this.isStarted) {
            this.isStarted = true;
            this.paused = false;
            this.startTime = undefined;
            this.lastGameFrame = 0;
            getVisualQuality().restart();
            if (document.hidden) {
                this.handleVisibilityChange();
            }
            else {
                this.rafId = requestAnimationFrame(this.doFrame);
            }
            document.addEventListener("visibilitychange", this.handleVisibilityChange);
            this.gameTurnMgr.onTurnsReady?.subscribe(this.handleTurnsReady);
        }
    }
    private updateDeltaGameFrames(timestamp: number): number {
        const turnMillis = this.gameTurnMgr.getTurnMillis(), { startTime, lastGameTurnMillis } = this;
        this.lastGameTurnMillis = turnMillis;
        if (turnMillis !== lastGameTurnMillis) {
            // The turn goes on where it was, otherwise everything that moves would jump at a change of speed and at a pause.
            const turns = startTime && lastGameTurnMillis ? (timestamp - startTime) / lastGameTurnMillis - this.lastGameFrame : 0;
            this.startTime = timestamp - Math.min(LATEST, Math.max(-0.5, turns)) * turnMillis;
            this.lastGameFrame = 0;
        }
        let deltaFrames = 0;
        if (this.startTime) {
            const elapsed = timestamp - this.startTime;
            const currentFrame = Math.round(elapsed / turnMillis);
            deltaFrames = currentFrame - this.lastGameFrame;
            this.lastGameFrame = currentFrame;
        }
        else {
            this.startTime = timestamp;
        }
        return deltaFrames;
    }
    /** Share of the current turn that has passed. Turns begin half a turn before their number is reached. */
    private getTurnProgress(timestamp: number): number {
        // A new length counts from the next frame on.
        const turns = (timestamp - this.startTime!) / (this.lastGameTurnMillis ?? this.gameTurnMgr.getTurnMillis());
        return Math.min(1, Math.max(0, turns - this.lastGameFrame + 0.5));
    }
    private tickGame(timestamp: number): boolean {
        if (!this.options.onError) {
            return this.gameTurnMgr.doGameTurn(timestamp);
        }
        try {
            return this.gameTurnMgr.doGameTurn(timestamp);
        }
        catch (error) {
            this.gameTurnMgr.setErrorState();
            this.options.onError(error as Error);
            return false;
        }
    }
    private updateRenderer(timestamp: number, interpolation: number): void {
        if (this.options.onError) {
            if (!this.rendererErrorState) {
                try {
                    this.renderer.update(timestamp, interpolation);
                }
                catch (error) {
                    this.gameTurnMgr.setErrorState();
                    this.rendererErrorState = true;
                    this.options.onError(error as Error);
                    return;
                }
            }
        }
        else {
            this.renderer.update(timestamp, interpolation);
        }
    }
    private render(): boolean {
        if (this.options.onError) {
            try {
                this.renderer.render();
            }
            catch (error) {
                this.gameTurnMgr.setErrorState();
                this.rendererErrorState = true;
                this.options.onError(error as Error, true);
                return false;
            }
        }
        else {
            this.renderer.render();
        }
        return true;
    }
    stop(): void {
        if (this.isStarted) {
            this.isStarted = false;
            if (this.rafId) {
                cancelAnimationFrame(this.rafId);
                this.rafId = undefined;
            }
            if (this.backgroundIntervalId) {
                clearInterval(this.backgroundIntervalId);
                this.backgroundIntervalId = undefined;
            }
            if (this.paused) {
                this.paused = false;
                this.sound.audioSystem.setMuted(false, "hidden");
            }
            document.removeEventListener("visibilitychange", this.handleVisibilityChange);
            this.gameTurnMgr.onTurnsReady?.unsubscribe(this.handleTurnsReady);
        }
    }
    destroy(): void {
        this.stop();
        this.renderer.flush();
    }
}
