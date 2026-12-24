import { onCanvasEmptied } from "@/engine/gfx/recovery/onCanvasEmptied";
import type { WeatherKind } from "@/engine/vfx/WeatherInfo";
import { getVisualQuality } from "@/performance/quality/QualityManager";
import type { DayTime } from "./Atmosphere";
import { BattlefieldScene } from "./BattlefieldScene";
import { BAYER8 } from "./Palette";
/** One scene pixel covers this many CSS pixels. */
export const PIXEL_SCALE = 2;
const BUILD_BUDGET = 5;
const REVEAL_SECONDS = 0.55;
/** Slower than this share of the main thread and the scene lowers its frame rate. */
const MAX_SHARE = 0.17;
const RATES = [30, 20, 15, 10, 6] as const;
const JUDGE_FRAMES = 48;
export interface PlayerSettings {
    gore: boolean;
    shake: boolean;
    weather: WeatherKind | undefined;
}
interface SceneChoice {
    readonly seed?: number;
    readonly weather?: WeatherKind;
    readonly time?: DayTime;
}
/** Turns the scene into sound. */
export interface SceneListener {
    /** Called after every step of the scene. */
    hear(scene: BattlefieldScene, seconds: number): void;
    /** False while the scene is out of sight. */
    setAudible(isAudible: boolean): void;
    dispose(): void;
}
/** Milliseconds between the steps of a battle that nobody sees moving, but somebody hears. */
const UNSEEN_STEP = 100;
/**
 * Runs the battlefield on a canvas: builds it in small slices, keeps the frame rate of the quality level,
 * stands still while nobody can see it and gives up quietly if anything goes wrong.
 */
export class BackdropPlayer {
    private readonly context: CanvasRenderingContext2D;
    private readonly image: ImageData;
    private readonly words: Uint32Array;
    private scene: BattlefieldScene | undefined;
    private active = false;
    private failed = false;
    private disposed = false;
    private frameRequest = 0;
    private timer = 0;
    private last = 0;
    private shown = 0;
    private rateLimit = Infinity;
    private cost = 0;
    private judged = 0;
    private stillDone = false;
    private stillClock = 0;
    private listener: SceneListener | undefined;
    private readonly stopWaiting: () => void;
    private readonly quietMotion: MediaQueryList | undefined;
    private readonly quality = getVisualQuality();
    constructor(private readonly canvas: HTMLCanvasElement, private settings: PlayerSettings, private readonly onFailure: () => void, private readonly onShown: () => void = () => { }, choice: SceneChoice = {}) {
        const context = canvas.getContext("2d");
        if (!context) {
            throw new Error("2d canvas is not available");
        }
        this.context = context;
        this.image = context.createImageData(canvas.width, canvas.height);
        this.words = new Uint32Array(this.image.data.buffer);
        this.stopWaiting = onCanvasEmptied(canvas, () => context.putImageData(this.image, 0, 0));
        this.quietMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
        document.addEventListener("visibilitychange", this.wake);
        this.quality.profile.onChange.subscribe(this.handleQuality);
        this.start(choice);
    }
    /** Begins a new battle. Without a seed it is a random one. */
    start(choice: SceneChoice = {}): void {
        const rate = this.frameRate;
        const { weather } = this.settings;
        this.scene = new BattlefieldScene({
            width: this.canvas.width,
            height: this.canvas.height,
            seed: choice.seed ?? Math.floor(Math.random() * 0xffffffff),
            weather: choice.weather ?? weather,
            time: choice.time,
            pinned: weather !== undefined,
            detail: this.detailFor(rate),
            precipitation: rate === 0 ? 0.6 : Math.min(1, this.quality.profile.value.weatherDensity),
            maxParticles: this.quality.profile.value.maxParticles,
            gore: this.settings.gore,
            shake: this.settings.shake,
        });
        this.shown = 0;
        this.stillDone = false;
        this.stillClock = 0;
        this.wake();
    }
    /** Pictures per second right now, 0 = one still picture. */
    get frameRate(): number {
        const root = document.getElementById("ra2web-root");
        if (this.quietMotion?.matches || root?.dataset.uiMotion === "off" || document.documentElement.dataset.uiMotion === "off") {
            return 0;
        }
        return Math.min(this.quality.profile.value.menuSceneFps, this.rateLimit);
    }
    private detailFor(rate: number): number {
        return rate === 0 ? 0.75 : Math.min(1, 0.25 + rate / 40) * (0.6 + 0.4 * this.quality.load);
    }
    setActive(active: boolean): void {
        if (this.active !== active) {
            this.active = active;
            this.wake();
        }
    }
    apply(settings: PlayerSettings): void {
        const weatherChanged = settings.weather !== this.settings.weather;
        this.settings = settings;
        this.scene?.adjust({ gore: settings.gore, shake: settings.shake, detail: this.detailFor(this.frameRate) });
        if (weatherChanged) {
            this.scene?.pin(settings.weather);
        }
    }
    /** @param column 0..1 across the picture */
    lookAt(column: number): void {
        this.scene?.lookAt(column * 2 - 1);
    }
    strike(column: number): void {
        if (this.frameRate > 0) {
            this.scene?.strike(column * this.canvas.width);
        }
    }
    /** Whether there is a picture yet. */
    get isShown(): boolean {
        return this.shown > 0;
    }
    /** Lets somebody hear the battle from now on. The player ends that, too. */
    listen(listener: SceneListener): void {
        this.listener?.dispose();
        this.listener = listener;
        this.wake();
    }
    /** Draws the scene after a number of seconds and holds it there. Only for screenshots and tests. */
    freeze(choice: SceneChoice, seconds: number): void {
        this.sleep();
        this.start(choice);
        this.sleep();
        const { scene } = this;
        if (scene) {
            while (!scene.build(100, () => performance.now())) {
                // Keep going until everything is painted.
            }
            for (let t = 0; t < seconds - 1e-6; t += 0.1) {
                scene.advance(Math.min(0.1, seconds - t));
            }
            this.present(scene, REVEAL_SECONDS);
            this.stillDone = true;
        }
    }
    dispose(): void {
        this.disposed = true;
        this.stopWaiting();
        this.sleep();
        document.removeEventListener("visibilitychange", this.wake);
        this.quality.profile.onChange.unsubscribe(this.handleQuality);
        this.scene = undefined;
        this.tell((listener) => listener.dispose());
        this.listener = undefined;
    }
    private readonly handleQuality = (): void => {
        this.rateLimit = Infinity;
        this.judged = 0;
        this.cost = 0;
        this.wake();
    };
    private sleep(): void {
        cancelAnimationFrame(this.frameRequest);
        window.clearTimeout(this.timer);
        this.frameRequest = 0;
        this.timer = 0;
    }
    private readonly wake = (): void => {
        this.sleep();
        const isSeen = this.active && !this.disposed && !this.failed && !document.hidden;
        this.tell((listener) => listener.setAudible(isSeen));
        if (isSeen) {
            this.last = 0;
            this.frameRequest = requestAnimationFrame(this.step);
        }
    };
    /** @param now Only counts while the picture moves */
    private readonly step = (now: number = 0): void => {
        this.frameRequest = 0;
        try {
            const { scene } = this;
            if (!scene) {
                return;
            }
            if (!scene.build(BUILD_BUDGET, () => performance.now())) {
                this.frameRequest = requestAnimationFrame(this.step);
                return;
            }
            const rate = this.frameRate;
            if (rate === 0) {
                this.findStill(scene);
                return;
            }
            const interval = 1000 / rate;
            const passed = this.last === 0 ? interval : now - this.last;
            // A little slack, because the browser wakes up on its own grid.
            if (passed >= interval - 3) {
                this.last = now;
                const seconds = Math.min(0.2, Math.max(1, Math.round((passed * 60) / 1000)) / 60);
                const before = performance.now();
                scene.advance(seconds);
                this.tell((listener) => listener.hear(scene, seconds));
                this.present(scene, this.shown + seconds);
                this.judge(performance.now() - before, interval);
            }
            this.schedule(interval);
        }
        catch (error) {
            this.failed = true;
            this.sleep();
            console.error("The menu backdrop has been switched off", error);
            this.onFailure();
        }
    };
    /** Sleeps through most of the pause on slow rates instead of waking up for every screen refresh. */
    private schedule(interval: number): void {
        const wait = interval - (performance.now() - this.last) - 20;
        if (wait > 4) {
            this.timer = window.setTimeout(() => {
                this.timer = 0;
                this.frameRequest = requestAnimationFrame(this.step);
            }, wait);
        }
        else {
            this.frameRequest = requestAnimationFrame(this.step);
        }
    }
    /** For devices without motion: let the battle run unseen until something worth looking at happens. */
    private findStill(scene: BattlefieldScene): void {
        if (this.stillDone) {
            if (this.listener) {
                // The picture stands still, but the battle goes on for those who listen.
                scene.advance(UNSEEN_STEP / 1000);
                this.tell((listener) => listener.hear(scene, UNSEEN_STEP / 1000));
                this.timer = window.setTimeout(this.step, UNSEEN_STEP);
            }
            return;
        }
        const end = performance.now() + BUILD_BUDGET;
        while (performance.now() < end) {
            scene.advance(1 / 20);
            this.stillClock += 1 / 20;
            if (scene.drama > 0.75 || this.stillClock > 40) {
                scene.advance(0.1);
                this.stillDone = true;
                this.present(scene, REVEAL_SECONDS);
                break;
            }
        }
        this.frameRequest = requestAnimationFrame(this.step);
    }
    /** Whatever happens to the sound, the picture goes on. */
    private tell(message: (listener: SceneListener) => void): void {
        const { listener } = this;
        try {
            if (listener) {
                message(listener);
            }
        }
        catch (error) {
            this.listener = undefined;
            console.error("The menu backdrop has fallen silent", error);
            try {
                listener!.dispose();
            }
            catch {
                // It is broken and has been reported.
            }
        }
    }
    /** @param shown Seconds for which the scene has been seen by now */
    private present(scene: BattlefieldScene, shown: number): void {
        const { words, canvas, isShown } = this;
        this.shown = shown;
        scene.render(words);
        if (this.shown < REVEAL_SECONDS) {
            // The scene dissolves in over the menu picture, dot by dot.
            const threshold = (this.shown / REVEAL_SECONDS) * 64;
            for (let y = 0, at = 0; y < canvas.height; y++) {
                for (let x = 0; x < canvas.width; x++, at++) {
                    if (BAYER8[((y & 7) << 3) | (x & 7)] >= threshold) {
                        words[at] = 0;
                    }
                }
            }
        }
        this.context.putImageData(this.image, 0, 0);
        if (!isShown) {
            this.onShown();
        }
    }
    /** Watches the real cost and steps down before the menu starts to feel slow. */
    private judge(cost: number, interval: number): void {
        this.cost += cost;
        this.judged++;
        if (this.judged < JUDGE_FRAMES) {
            return;
        }
        const share = this.cost / this.judged / interval;
        this.cost = 0;
        this.judged = 0;
        if (share > MAX_SHARE) {
            const rate = 1000 / interval;
            this.rateLimit = RATES.find((candidate) => candidate < rate - 0.5) ?? 0;
            this.stillDone = this.rateLimit === 0;
            this.scene?.adjust({ gore: this.settings.gore, shake: this.settings.shake, detail: this.detailFor(this.rateLimit) });
        }
    }
}
