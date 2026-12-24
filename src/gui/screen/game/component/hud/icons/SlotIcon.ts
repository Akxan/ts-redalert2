import type { SheetPicture } from "@/engine/gfx/pixel/PictureSheet";
import { HUD_FONT } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { fitCaption, type Caption } from "./IconCaption";
import { getSidebarIcons, type SidebarIcon } from "./SidebarIcons";
const { ink, amber } = PixelRamps;
const NAME_COLOR = "#f6f0df";
const DISABLED_NAME_COLOR = "#a9a89f";
const SIDE_MARGIN = 2;
const FADE = 6;
const LINE_HEIGHT = 0.98;
const CORNER = 2;
/** What a slot of the build list shows apart from the state of the construction. */
export interface SlotContent {
    /** Name of the build icon of the game. */
    cameo: string;
    name: string;
    /** Only given if the player wants to see it all the time. */
    cost?: number;
    disabled: boolean;
}
/** One of our own icons in the build list, with name, rank and price, as sharp as the screen. */
export class SlotIcon {
    private painted?: SlotContent;
    private paintedRevision = 0;
    private bandTop = 0;
    constructor(readonly picture: SheetPicture) {
        this.hide();
    }
    /** Where the band with the name begins, undefined while the icon of the game is shown. */
    get captionTop(): number | undefined {
        return this.picture.mesh.visible ? this.bandTop : undefined;
    }
    /** Returns whether there is an icon of ours. If not, the one of the game has to be shown. */
    show(content: SlotContent): boolean {
        const icons = getSidebarIcons();
        const icon = icons.find(content.cameo);
        this.picture.mesh.visible = !!icon;
        if (icon && (this.paintedRevision !== icons.revision || !isSameContent(content, this.painted))) {
            this.painted = { ...content };
            this.paintedRevision = icons.revision;
            this.picture.paint((ctx) => this.paint(ctx, icon, content));
        }
        return !!icon;
    }
    hide(): void {
        this.picture.mesh.visible = false;
    }
    private paint(ctx: CanvasRenderingContext2D, icon: SidebarIcon, { name, cost, disabled }: SlotContent): void {
        const { width, height } = this.picture;
        ctx.save();
        traceRounded(ctx, 0, 0, width, height, CORNER);
        ctx.clip();
        getSidebarIcons().draw(ctx, icon, width, height);
        if (disabled) {
            fadeOut(ctx, width, height);
        }
        ctx.font = getFont(10);
        const caption = fitCaption((text, size) => (ctx.measureText(text).width * size) / 10, name, width - 2 * SIDE_MARGIN);
        this.bandTop = paintCaption(ctx, width, height, caption, disabled ? DISABLED_NAME_COLOR : NAME_COLOR);
        if (icon.veteran) {
            paintRank(ctx, SIDE_MARGIN + 1, this.bandTop - 12);
        }
        if (cost !== undefined) {
            paintCost(ctx, width, this.bandTop, "$" + cost);
        }
        ctx.restore();
        paintRim(ctx, width, height);
    }
}
function isSameContent(a: SlotContent, b: SlotContent | undefined): boolean {
    return !!b && a.cameo === b.cameo && a.name === b.name && a.cost === b.cost && a.disabled === b.disabled;
}
function getFont(size: number): string {
    return `700 ${size}px ${HUD_FONT}`;
}
function traceRounded(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
}
/** What cannot be built is dark and pale. All other icons of a list are in this state while one is being built, so they keep some colour. */
function fadeOut(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    ctx.globalCompositeOperation = "saturation";
    ctx.fillStyle = "rgba(128, 128, 128, 0.4)";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(8, 10, 14, 0.5)";
    ctx.fillRect(0, 0, width, height);
}
/** Name on a dark band at the foot of the picture. Returns where the band begins. */
function paintCaption(ctx: CanvasRenderingContext2D, width: number, height: number, { lines, size }: Caption, color: string): number {
    const lineHeight = size * LINE_HEIGHT;
    const top = height - lines.length * lineHeight - 2;
    const shade = ctx.createLinearGradient(0, top - FADE, 0, height);
    shade.addColorStop(0, "rgba(5, 6, 8, 0)");
    shade.addColorStop(FADE / (height - top + FADE), "rgba(5, 6, 8, 0.66)");
    shade.addColorStop(1, "rgba(5, 6, 8, 0.86)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, top - FADE, width, height - top + FADE);
    ctx.font = getFont(size);
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    lines.forEach((line, index) => {
        const y = top + (index + 0.84) * lineHeight;
        writeOutlined(ctx, line, width / 2, y, color, width - 2 * SIDE_MARGIN);
    });
    return top;
}
function writeOutlined(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, maxWidth?: number): void {
    ctx.lineJoin = "round";
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "rgba(5, 6, 8, 0.75)";
    ctx.strokeText(text, x, y, maxWidth);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, maxWidth);
}
/** Two golden chevrons: this unit leaves the factory as a veteran. */
function paintRank(ctx: CanvasRenderingContext2D, left: number, top: number): void {
    const width = 9;
    ctx.lineJoin = "miter";
    ctx.lineCap = "butt";
    for (const [style, thickness] of [[ink[0], 4.2], [amber[3], 2.2], [amber[5], 0.8]] as const) {
        ctx.strokeStyle = style;
        ctx.lineWidth = thickness;
        for (const y of [top, top + 4]) {
            ctx.beginPath();
            ctx.moveTo(left, y + 4.5);
            ctx.lineTo(left + width / 2, y + 1);
            ctx.lineTo(left + width, y + 4.5);
            ctx.stroke();
        }
    }
}
function paintCost(ctx: CanvasRenderingContext2D, width: number, bandTop: number, text: string): void {
    ctx.font = getFont(9.5);
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    writeOutlined(ctx, text, width - SIDE_MARGIN - 0.5, bandTop - 1, amber[4]);
}
/** Light from above on the edge of the picture. */
function paintRim(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const rim = ctx.createLinearGradient(0, 0, 0, height);
    rim.addColorStop(0, "rgba(255, 255, 255, 0.42)");
    rim.addColorStop(0.4, "rgba(255, 255, 255, 0.12)");
    rim.addColorStop(1, "rgba(0, 0, 0, 0.5)");
    ctx.strokeStyle = rim;
    ctx.lineWidth = 0.8;
    traceRounded(ctx, 0.4, 0.4, width - 0.8, height - 0.8, CORNER - 0.4);
    ctx.stroke();
}
