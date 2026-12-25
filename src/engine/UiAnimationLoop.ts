import { FramePacer } from './gfx/FramePacer';
import { Renderer } from './gfx/Renderer';
import { getScreenRate } from './gfx/ScreenRate';
import { getGraphicsHealth } from './gfx/recovery/GraphicsHealth';
import { recordUiPerformanceFrame } from '@/performance/PerformanceRuntime';
import { getVisualQuality } from '@/performance/quality/QualityManager';
export class UiAnimationLoop {
    private renderer: Renderer;
    private isStarted: boolean = false;
    private paused: boolean = false;
    private rafId?: number;
    private backgroundIntervalId?: number;
    private readonly pacer = new FramePacer();
    private readonly frameTiming = { timestamp: 0, simulationMs: 0, visualMs: 0 };
    constructor(renderer: Renderer) {
        this.renderer = renderer;
    }
    private doBackgroundFrame = (timestamp: number): void => {
        if (this.isStarted && this.paused) {
            this.renderer.update(timestamp);
        }
    };
    private doFrame = (timestamp: number): void => {
        if (this.isStarted && !this.paused) {
            getScreenRate().addFrame(timestamp, false);
            // Whoever waits for a match to load wants it to go as fast as it can.
            if (!this.pacer.take(timestamp) && !this.renderer.isRehearsing) {
                this.rafId = requestAnimationFrame(this.doFrame);
                return;
            }
            recordUiPerformanceFrame(timestamp);
            const frameStart = performance.now();
            const stats = this.renderer.getStats();
            if (stats) {
                stats.begin();
            }
            this.renderer.update(timestamp);
            this.renderer.render();
            if (stats) {
                stats.end();
            }
            this.frameTiming.timestamp = timestamp;
            this.frameTiming.visualMs = performance.now() - frameStart;
            if (!getGraphicsHealth().isBroken && !this.renderer.isRehearsing) {
                getVisualQuality().recordFrame(this.frameTiming, false);
            }
            this.rafId = requestAnimationFrame(this.doFrame);
        }
    };
    private handleVisibilityChange = (): void => {
        const isHidden = document.hidden;
        if (this.paused !== isHidden) {
            this.paused = isHidden;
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
        }
    };
    start(): void {
        if (!this.isStarted) {
            this.isStarted = true;
            this.paused = false;
            getVisualQuality().restart();
            if (document.hidden) {
                this.handleVisibilityChange();
            }
            else {
                this.rafId = requestAnimationFrame(this.doFrame);
            }
            document.addEventListener('visibilitychange', this.handleVisibilityChange);
        }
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
            document.removeEventListener('visibilitychange', this.handleVisibilityChange);
        }
    }
    destroy(): void {
        this.stop();
        this.renderer.flush();
    }
}
