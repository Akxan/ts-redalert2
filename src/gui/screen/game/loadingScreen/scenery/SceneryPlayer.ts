import { Gauge } from './Gauge';
import type { Layer } from './Layer';
import { getPicture, type PictureName } from './pictures';
import { readSheet } from './readSheet';
import { Stage } from './Stage';
type Canvas = HTMLCanvasElement | OffscreenCanvas;
type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export interface PlayerSettings {
    picture: PictureName;
    file: ArrayBuffer;
    /** One canvas per plane of the scene. */
    planes: Record<string, Canvas>;
    gauge: Canvas;
    gaugeWidth: number;
    percent: number;
    /** Milliseconds since 1970 at which the scene begins, so that the motions of the page and the painter agree. */
    begin: number;
    moving: boolean;
    density: number;
}
/** Seconds between two pictures. A slow device gets half as many. */
const PACE = 1 / 60, SLOW_PACE = 1 / 30;
/** Milliseconds per picture that a device may need before it counts as slow. */
const MOST_COST = 9;
const JUDGE_AFTER = 40;
const scope = globalThis as unknown as { requestAnimationFrame?(callback: () => void): number; cancelAnimationFrame?(id: number): void };
/** A layer and the canvas that shows it. */
class Board {
    private readonly context: Context;
    private readonly image: ImageData;
    constructor(readonly layer: Layer, canvas: Canvas) {
        canvas.width = layer.width;
        canvas.height = layer.height;
        this.context = canvas.getContext('2d') as Context;
        this.image = new ImageData(new Uint8ClampedArray(layer.pixels.buffer as ArrayBuffer), layer.width, layer.height);
    }
    show(): void {
        this.layer.end((x, y, width, height) => this.context.putImageData(this.image, 0, 0, x, y, width, height));
    }
}
/** Paints a scene and the gauge, in a worker if the browser can do that, otherwise beside everything else. */
export class SceneryPlayer {
    private boards: Board[] = [];
    private stage?: Stage;
    private gauge?: Gauge;
    private gaugeBoard?: Board;
    private request?: number;
    private last = -Infinity;
    private pace = PACE;
    private cost = 0;
    private judged = 0;
    private disposed = false;
    constructor(private readonly settings: PlayerSettings) { }
    /** Shows the first picture. */
    async open(): Promise<void> {
        const { picture, file, planes, density } = this.settings, { scene, info } = getPicture(picture), sheet = await readSheet(file);
        if (this.disposed) {
            return;
        }
        this.stage = new Stage(scene, info, sheet, density);
        this.boards = scene.groups.flatMap((group) => group.planes).map((name) => new Board(this.stage!.layer(name), planes[name]));
        this.gauge = new Gauge(this.settings.gaugeWidth, scene.colors, sheet, info.planes, scene.flies);
        this.gauge.setProgress(this.settings.percent);
        this.gaugeBoard = new Board(this.gauge.layer, this.settings.gauge);
        this.paint(this.settings.moving ? this.now() : scene.still);
        if (this.settings.moving) {
            this.next();
        }
    }
    setProgress(percent: number): void {
        this.settings.percent = percent;
        this.gauge?.setProgress(percent);
        this.showStill();
    }
    setGaugeWidth(width: number): void {
        this.settings.gaugeWidth = width;
        if (this.gauge && this.gauge.layer.width !== width) {
            this.gauge.resize(width);
            this.gaugeBoard = new Board(this.gauge.layer, this.settings.gauge);
            this.showStill();
        }
    }
    dispose(): void {
        this.disposed = true;
        if (this.request !== undefined) {
            scope.cancelAnimationFrame?.(this.request);
            clearTimeout(this.request);
        }
    }
    private now(): number {
        return Math.max(0, (performance.timeOrigin + performance.now() - this.settings.begin) / 1000);
    }
    private next(): void {
        this.request = scope.requestAnimationFrame ? scope.requestAnimationFrame(this.tick) : setTimeout(this.tick, 16) as unknown as number;
    }
    private readonly tick = (): void => {
        if (this.disposed) {
            return;
        }
        const time = this.now();
        // Screens with 120 pictures per second show every second one.
        if (time - this.last > this.pace * 0.75 || time < this.last) {
            this.last = time;
            const before = performance.now();
            this.paint(time);
            this.judge(performance.now() - before);
        }
        this.next();
    };
    private paint(time: number): void {
        this.stage!.draw(time);
        this.boards.forEach((board) => board.show());
        this.paintGauge(time, !this.settings.moving);
    }
    private paintGauge(time: number, still: boolean): void {
        this.gauge!.draw(time, still);
        this.gaugeBoard!.show();
    }
    /** Without motion only the gauge changes, and only when there is news. */
    private showStill(): void {
        if (!this.settings.moving && this.gauge) {
            this.paintGauge(0, true);
        }
    }
    private judge(cost: number): void {
        this.cost += cost;
        if (++this.judged === JUDGE_AFTER) {
            this.pace = this.cost / JUDGE_AFTER > MOST_COST ? SLOW_PACE : PACE;
            this.cost = 0;
            this.judged = 0;
        }
    }
}
