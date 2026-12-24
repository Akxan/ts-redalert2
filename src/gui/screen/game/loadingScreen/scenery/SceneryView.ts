import { supportsModuleWorkers } from '@/platform/moduleWorkers';
import { fitPicture, GAUGE_HEIGHT, type PictureFit } from './fitPicture';
import { getPicture, loadPicture, type PictureName } from './pictures';
import type { Motion } from './Scene';
import { SceneryPlayer, type PlayerSettings } from './SceneryPlayer';
import type { SceneryAnswer, SceneryRequest } from './sceneryWorker';
import { paintShade, shadeHeight } from './shade';
/** Milliseconds between the first look at the picture and its first event. */
const LEAD = 300;
interface Mover {
    element: HTMLElement;
    motion: Motion;
    animation?: Animation;
}
export interface SceneryViewOptions {
    picture: PictureName;
    /** Where the picture and the gauge go. */
    host: HTMLElement;
    gaugeHost: HTMLElement;
    /** The plate with the players, if there are several: the picture moves up a little for it. */
    roomHost?: HTMLElement;
    moving: boolean;
    density: number;
    percent: number;
    /** Something changed that the texts need: screen pixels per pixel of the picture. */
    onFit(fit: PictureFit, unit: number): void;
}
/**
 * The picture on the page: one canvas per plane. The planes are moved by the browser and painted by a worker, because the
 * main thread is busy with the match and would let both stutter.
 */
export class SceneryView {
    /** Resolves when the picture can be seen, or when it is clear that there will be none. */
    readonly shown: Promise<void>;
    private readonly canvases: Record<string, HTMLCanvasElement> = {};
    private readonly movers: Mover[] = [];
    private readonly gauge = document.createElement('canvas');
    private readonly shade = document.createElement('canvas');
    private readonly begin = performance.now() + LEAD;
    private worker?: Worker;
    private player?: SceneryPlayer;
    private unit = 1;
    private percent: number;
    private disposed = false;
    constructor(private readonly options: SceneryViewOptions) {
        const { host, gaugeHost, picture, percent, moving } = options, { scene } = getPicture(picture);
        this.percent = percent;
        const all = this.box(host, scene.shake);
        for (const { planes, motion, own } of scene.groups) {
            const group = this.box(all, motion);
            for (const name of planes) {
                const canvas = this.canvases[name] = document.createElement('canvas');
                (own?.[name] ? this.box(group, own[name]) : group).append(canvas);
            }
        }
        host.append(this.shade);
        gaugeHost.append(this.gauge);
        this.fit();
        if (moving) {
            this.move();
        }
        this.shown = this.open().catch((error) => console.warn('No loading picture', error));
    }
    setProgress(percent: number): void {
        if (percent === this.percent) {
            return;
        }
        this.percent = percent;
        this.player?.setProgress(percent);
        this.worker?.postMessage({ percent } satisfies SceneryRequest);
    }
    /** To be called when the size of the host has changed. */
    resize(): void {
        const before = this.unit, width = this.fit();
        this.player?.setGaugeWidth(width);
        this.worker?.postMessage({ gaugeWidth: width } satisfies SceneryRequest);
        if (this.options.moving && before !== this.unit) {
            this.move();
        }
    }
    dispose(): void {
        this.disposed = true;
        this.worker?.terminate();
        this.player?.dispose();
        this.movers.forEach(({ animation }) => animation?.cancel());
        this.options.host.replaceChildren();
        this.options.gaugeHost.replaceChildren();
    }
    private async open(): Promise<void> {
        const { picture, moving, density, host } = this.options, canHandOver = typeof this.gauge.transferControlToOffscreen === 'function';
        // Once handed over, a canvas cannot be painted here any more.
        const [file, hasPainter] = await Promise.all([loadPicture(picture), canHandOver && supportsModuleWorkers()]);
        if (this.disposed) {
            return;
        }
        const settings: PlayerSettings = {
            picture, file, planes: this.canvases, gauge: this.gauge, gaugeWidth: this.fit(), percent: this.percent, begin: performance.timeOrigin + this.begin, moving, density,
        };
        if (hasPainter) {
            await this.openWorker(settings);
        }
        else {
            this.player = new SceneryPlayer(settings);
            await this.player.open();
        }
        if (!this.disposed) {
            host.classList.add('shown');
        }
    }
    private openWorker(settings: PlayerSettings): Promise<void> {
        return new Promise((resolve, reject) => {
            const worker = this.worker = new Worker(new URL('./sceneryWorker.ts', import.meta.url), { type: 'module' });
            worker.onmessage = ({ data }: MessageEvent<SceneryAnswer>) => ('error' in data ? reject(new Error(data.error)) : resolve());
            worker.onerror = (event) => {
                event.preventDefault();
                reject(new Error(event.message || 'The painter did not start'));
            };
            const planes: Record<string, OffscreenCanvas> = {};
            for (const [name, canvas] of Object.entries(this.canvases)) {
                planes[name] = canvas.transferControlToOffscreen();
            }
            const gauge = this.gauge.transferControlToOffscreen();
            worker.postMessage({ open: { ...settings, planes, gauge } } satisfies SceneryRequest, [...Object.values(planes), gauge]);
        });
    }
    private box(parent: HTMLElement, motion?: Motion): HTMLElement {
        const element = document.createElement('div');
        parent.append(element);
        if (motion) {
            this.movers.push({ element, motion });
        }
        return element;
    }
    /** Puts every canvas into its place. Returns the width of the gauge in pixels of the picture. */
    private fit(): number {
        const { host, gaugeHost, roomHost, picture, onFit } = this.options, { scene, info } = getPicture(picture);
        const width = host.offsetWidth, height = host.offsetHeight, whole = host.getBoundingClientRect(), ratio = window.devicePixelRatio * (width ? whole.width / width : 1);
        const line = gaugeHost.getBoundingClientRect(), text = (whole.bottom - line.bottom) * window.devicePixelRatio, cover = roomHost ? (line.top - roomHost.getBoundingClientRect().top) * window.devicePixelRatio : 0;
        const fit = fitPicture(scene, info.size, width * ratio, height * ratio, text, cover), unit = this.unit = fit.pixel / ratio;
        const place = (canvas: HTMLCanvasElement, x: number, y: number, across: number, down: number): void => {
            Object.assign(canvas.style, { left: `${x * unit}px`, top: `${y * unit}px`, width: `${across * unit}px`, height: `${down * unit}px` });
        };
        for (const [name, canvas] of Object.entries(this.canvases)) {
            const [x, y, across, down] = scene.rooms?.[name] ?? info.planes[name];
            place(canvas, x - fit.x, y - fit.y, across, down);
        }
        paintShade(this.shade, fit, scene.colors.ink);
        place(this.shade, 0, fit.height - shadeHeight(fit), fit.width, shadeHeight(fit));
        onFit(fit, unit);
        const room = Math.max(120, Math.floor(gaugeHost.clientWidth / unit));
        place(this.gauge, 0, 0, room, GAUGE_HEIGHT);
        return room;
    }
    private move(): void {
        for (const mover of this.movers) {
            const { element, motion: { period, ahead = 0, path } } = mover;
            mover.animation?.cancel();
            const frames = path.map(([offset, right, down, easing]) => ({ offset, easing: easing ?? 'linear', transform: `translate3d(${right * this.unit}px, ${down * this.unit}px, 0)` }));
            mover.animation = element.animate?.(frames, { duration: period * 1000, iterations: Infinity });
            if (mover.animation) {
                mover.animation.startTime = this.begin - ahead * 1000;
            }
        }
    }
}
