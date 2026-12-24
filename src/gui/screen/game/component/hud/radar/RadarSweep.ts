import { CanvasLayer, cropRectGeometry } from "@/engine/gfx/pixel/CanvasLayer";
import { fillDithered } from "@/engine/gfx/pixel/PixelPainter";
import type { HudTheme } from "@/gui/screen/game/component/hud/HudTheme";
const TRAIL_LEVELS = [1, 1, 2, 2, 3, 4, 6];
const CELL = 2;
const BAND = 4;
const SPEED = 0.11;
const REST = 7000;
const TRAIL_WIDTH = TRAIL_LEVELS.length * BAND + CELL;
/** Position of the bright edge at a moment, quantized to whole art pixels, or -1 while the line rests. */
export function getSweepPosition(elapsed: number, width: number): number {
    const travel = width + TRAIL_WIDTH;
    const position = (elapsed % (travel / SPEED + REST)) * SPEED;
    return position < travel ? Math.floor(position / CELL) * CELL : -1;
}
/** Bright line with a dithered trail that crosses the radar every few seconds. */
export class RadarSweep {
    readonly layer: CanvasLayer;
    private position = -1;
    private start?: number;
    constructor(private readonly width: number, height: number, theme: HudTheme) {
        this.layer = new CanvasLayer(TRAIL_WIDTH, height);
        const { ctx } = this.layer;
        TRAIL_LEVELS.forEach((level, index) => fillDithered(ctx, index * BAND, 0, BAND, height, theme.digits[3], level, CELL));
        ctx.fillStyle = theme.digits[1];
        ctx.fillRect(TRAIL_WIDTH - CELL, 0, CELL, height);
        this.layer.commit();
        const { mesh } = this.layer;
        mesh.matrixAutoUpdate = false;
        mesh.visible = false;
    }
    /** The next pass comes only after a full rest. */
    rest(now: number): void {
        this.start = now - (this.width + TRAIL_WIDTH) / SPEED;
    }
    update(now: number, active: boolean): void {
        this.start ??= now;
        this.show(active ? getSweepPosition(now - this.start, this.width) : -1);
    }
    /** `edge` is the x of the bright line. */
    show(edge: number): void {
        if (edge === this.position) {
            return;
        }
        this.position = edge;
        const { mesh } = this.layer;
        mesh.visible = edge >= 0;
        if (mesh.visible) {
            const left = edge + CELL - TRAIL_WIDTH;
            cropRectGeometry(mesh.geometry, TRAIL_WIDTH, Math.max(0, -left), Math.max(0, Math.min(TRAIL_WIDTH, this.width - left)));
            mesh.position.x = left;
            mesh.updateMatrix();
        }
    }
    dispose(): void {
        this.layer.dispose();
    }
}
