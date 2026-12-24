import { CompositeDisposable } from '../util/disposable/CompositeDisposable';
import { getOutputScale } from '../engine/gfx/OutputScale';
/** Converts positions on the page into game pixels. */
export class CanvasMetrics {
    public x: number;
    public y: number;
    public width: number;
    public height: number;
    public displayWidth: number;
    public displayHeight: number;
    private layoutWidth: number;
    private layoutHeight: number;
    private canvas: HTMLCanvasElement;
    private window: Window;
    private disposables: CompositeDisposable;
    private updateCanvasBoxMetrics: () => void;
    constructor(canvas: HTMLCanvasElement, window: Window) {
        this.canvas = canvas;
        this.window = window;
        this.x = 0;
        this.y = 0;
        this.width = 0;
        this.height = 0;
        this.displayWidth = 0;
        this.displayHeight = 0;
        this.layoutWidth = 0;
        this.layoutHeight = 0;
        this.disposables = new CompositeDisposable();
        this.updateCanvasBoxMetrics = () => {
            const rect = this.canvas.getBoundingClientRect();
            this.x = rect.left + this.window.scrollX;
            this.y = rect.top + this.window.scrollY;
            this.width = this.canvas.width / getOutputScale();
            this.height = this.canvas.height / getOutputScale();
            this.layoutWidth = this.canvas.clientWidth || this.width;
            this.layoutHeight = this.canvas.clientHeight || this.height;
            this.displayWidth = rect.width || this.layoutWidth;
            this.displayHeight = rect.height || this.layoutHeight;
        };
    }
    init(): void {
        this.updateCanvasBoxMetrics();
        this.window.addEventListener('resize', this.updateCanvasBoxMetrics);
        this.window.visualViewport?.addEventListener('resize', this.updateCanvasBoxMetrics);
        this.disposables.add(() => this.window.removeEventListener('resize', this.updateCanvasBoxMetrics));
        this.disposables.add(() => this.window.visualViewport?.removeEventListener('resize', this.updateCanvasBoxMetrics));
    }
    notifyViewportChange(): void {
        this.updateCanvasBoxMetrics();
    }
    toCanvasPosition(pageX: number, pageY: number): { x: number; y: number; } {
        return this.scalePosition(pageX - this.x, pageY - this.y, this.displayWidth, this.displayHeight);
    }
    /** For the offsets of mouse events. They ignore the scale of the page, so the size on the screen does not matter. */
    toCanvasOffset(offsetX: number, offsetY: number): { x: number; y: number; } {
        return this.scalePosition(offsetX, offsetY, this.layoutWidth, this.layoutHeight);
    }
    private scalePosition(x: number, y: number, width: number, height: number): { x: number; y: number; } {
        return {
            x: width > 0 ? (x * this.width) / width : x,
            y: height > 0 ? (y * this.height) / height : y,
        };
    }
    dispose(): void {
        this.disposables.dispose();
    }
}
