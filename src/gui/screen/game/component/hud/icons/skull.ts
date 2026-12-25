import { drawPixelIcon } from "@/engine/gfx/pixel/PixelPainter";
import { PixelIcons } from "@/engine/gfx/pixel/PixelIcons";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
const { ink, olive, steel } = PixelRamps;
const SCALE = 3;
/** Stands for the dead where units have the picture of their build icon. */
export function paintSkull(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const { skull } = PixelIcons, x = Math.round((width - skull[0].length * SCALE) / 2), y = Math.round((height - skull.length * SCALE) / 2), sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, olive[2]);
    sky.addColorStop(1, ink[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    drawPixelIcon(ctx, skull, x + SCALE, y + SCALE, SCALE, [ink[0]]);
    drawPixelIcon(ctx, skull, x, y, SCALE, [steel[4], steel[2]]);
}
