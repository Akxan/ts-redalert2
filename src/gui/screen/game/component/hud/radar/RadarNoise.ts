import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import type { HudTheme } from "@/gui/screen/game/component/hud/HudTheme";
const FRAME_INTERVAL = 65;
const CELL = 2;
const LONGEST_STREAK = 5;
/** Static on the radar tube while it tunes in or loses its signal. Painted only while it is on. */
export class RadarNoise {
    readonly layer: CanvasLayer;
    private readonly shades: readonly (string | undefined)[];
    private frame = -1;
    private end = -Infinity;
    constructor(width: number, height: number, theme: HudTheme) {
        this.layer = new CanvasLayer(width, height);
        const { accent, digits } = theme;
        this.shades = [undefined, undefined, undefined, accent[1], accent[1], accent[2], accent[3], digits[3]];
    }
    isPlaying(now: number): boolean {
        return now < this.end;
    }
    play(now: number, duration: number): void {
        this.end = now + duration;
    }
    update(now: number): void {
        const isPlaying = this.isPlaying(now);
        this.layer.mesh.visible = isPlaying;
        const frame = Math.floor(now / FRAME_INTERVAL);
        if (isPlaying && frame !== this.frame) {
            this.frame = frame;
            this.paint();
        }
    }
    private paint(): void {
        const { ctx, width, height } = this.layer;
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, width, height);
        const brightRow = CELL * Math.floor((Math.random() * height) / CELL);
        for (let y = 0; y < height; y += CELL) {
            const bright = y >= brightRow && y < brightRow + 4 * CELL ? 2 : 0;
            for (let x = 0; x < width;) {
                const streak = CELL * (1 + Math.floor(Math.random() * LONGEST_STREAK));
                const shade = this.shades[Math.min(this.shades.length - 1, bright + Math.floor(Math.random() * this.shades.length))];
                if (shade) {
                    ctx.fillStyle = shade;
                    ctx.fillRect(x, y, Math.min(streak, width - x), CELL);
                }
                x += streak;
            }
        }
        this.layer.commit();
    }
    dispose(): void {
        this.layer.dispose();
    }
}
