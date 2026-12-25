import { PixelIcons, type PixelIcon } from "@/engine/gfx/pixel/PixelIcons";
import { drawBrackets, drawPixelIcon, drawPixelText, fillNotched, strokeNotched } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
/** What the mouse does. */
export enum Gesture {
    Wheel = 0,
    /** Moves while the right button is held. */
    Turn = 1,
    Click = 2,
    /** Moves while the left button is held. */
    Drag = 3,
    /** The wheel is a button as well. */
    Middle = 4
}
const CAP_HEIGHT = 18;
const MOUSE_WIDTH = 13;
/** Width of the drawn mouse, row by row. */
const MOUSE_ROWS = [7, 9, 11, 11, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 11, 11, 9, 7];
/** The upper ones are the buttons. */
const BUTTON_ROWS = 8;
const TILE_WIDTH = 28;
const BOX_SIZE = 14;
const { ink, steel, olive, blue, green } = PixelRamps;
const checkIcon: PixelIcon = [
    "......a",
    ".....aa",
    "a...aa.",
    "aa.aa..",
    ".aaa...",
    "..a....",
];
/** Paints keys, mice and tiles into a line of text. All methods get the left edge and return the right one. */
export class HintPainter {
    /** @param middle Of the line */
    constructor(private readonly ctx: CanvasRenderingContext2D, private readonly middle: number, readonly getKeyName: (command: string) => string | undefined) { }
    write(text: string, x: number, color = getActiveHudTheme().textDim): number {
        const { ctx } = this;
        ctx.fillStyle = color;
        ctx.fillText(text, x, this.middle);
        return x + ctx.measureText(text).width;
    }
    measure(text: string): number {
        return this.ctx.measureText(text).width;
    }
    measureCap(key: string): number {
        return Math.max(CAP_HEIGHT, 2 * Math.ceil((this.measure(key) + 12) / 2));
    }
    paintCap(key: string, x: number): number {
        const { ctx, middle } = this, width = this.measureCap(key), top = middle - CAP_HEIGHT / 2;
        fillNotched(ctx, x, top, width, CAP_HEIGHT, 2, ink[0]);
        fillNotched(ctx, x + 1, top + 1, width - 2, CAP_HEIGHT - 5, 1, steel[3]);
        fillNotched(ctx, x + 2, top + 2, width - 4, CAP_HEIGHT - 8, 1, steel[4]);
        ctx.fillStyle = steel[1];
        ctx.fillRect(x + 2, top + CAP_HEIGHT - 4, width - 4, 2);
        ctx.fillStyle = ink[0];
        ctx.fillText(key, x + (width - this.measure(key)) / 2, middle - 1);
        return x + width;
    }
    /** Small copy of a tile of the unit bar. */
    paintTile(x: number): number {
        const { ctx } = this, { metal, digits } = getActiveHudTheme(), top = this.middle - CAP_HEIGHT / 2;
        fillNotched(ctx, x, top, TILE_WIDTH, CAP_HEIGHT, 1, ink[0]);
        strokeNotched(ctx, x + 1, top + 1, TILE_WIDTH - 2, CAP_HEIGHT - 2, 1, metal[4]);
        drawPixelIcon(ctx, PixelIcons.soldier, x + 4, top + 3, 2, [steel[4]]);
        drawPixelText(ctx, "5", x + TILE_WIDTH - 4, top + 4, { align: "right", color: digits[3] });
        return x + TILE_WIDTH;
    }
    /** Small copy of an icon of the sidebar with the sign of the repetition. */
    paintRepeat(x: number): number {
        const { ctx } = this, { metal } = getActiveHudTheme(), top = this.middle - CAP_HEIGHT / 2;
        fillNotched(ctx, x, top, TILE_WIDTH, CAP_HEIGHT, 1, ink[0]);
        strokeNotched(ctx, x + 1, top + 1, TILE_WIDTH - 2, CAP_HEIGHT - 2, 1, metal[4]);
        drawPixelIcon(ctx, PixelIcons.repeat, x + Math.round((TILE_WIDTH - PixelIcons.repeat[0].length) / 2), top + Math.round((CAP_HEIGHT - PixelIcons.repeat.length) / 2), 1, [green[4]]);
        return x + TILE_WIDTH;
    }
    /** Small copy of the minimap: land, a river, and the marks of the view. */
    paintMap(x: number): number {
        const { ctx } = this, { digits } = getActiveHudTheme(), top = this.middle - CAP_HEIGHT / 2;
        fillNotched(ctx, x, top, TILE_WIDTH, CAP_HEIGHT, 1, ink[0]);
        ctx.fillStyle = olive[2];
        ctx.fillRect(x + 2, top + 2, TILE_WIDTH - 4, CAP_HEIGHT - 4);
        ctx.fillStyle = blue[2];
        for (let i = 0; i < TILE_WIDTH - 4; i++) {
            ctx.fillRect(x + 2 + i, top + 10 - Math.round(2.5 * Math.sin(i / 4)), 1, 3);
        }
        drawBrackets(ctx, x + 9, top + 4, 11, 9, 3, 1, digits[0]);
        return x + TILE_WIDTH;
    }
    /** A mouse seen from above, with a lit button or small arrows for the way it or its wheel goes. */
    paintMouse(gesture: Gesture, left: number): number {
        const { ctx } = this, top = this.middle - 9, accent = getActiveHudTheme().accent[4];
        const isWheel = gesture === Gesture.Wheel, isTurn = gesture === Gesture.Turn, isMoved = isTurn || gesture === Gesture.Drag, isPressed = isMoved || gesture === Gesture.Click, x = isMoved ? left + 6 : left, middle = x + MOUSE_WIDTH / 2;
        MOUSE_ROWS.forEach((width, row) => {
            ctx.fillStyle = steel[4];
            ctx.fillRect(middle - width / 2, top + row, width, 1);
            ctx.fillStyle = steel[2];
            ctx.fillRect(middle + width / 2 - 2, top + row, 2, 1);
            if (isPressed && row < BUTTON_ROWS) {
                ctx.fillStyle = accent;
                ctx.fillRect(isTurn ? middle : middle - width / 2, top + row, width / 2, 1);
            }
        });
        // Two buttons above the palm, and the wheel between them.
        ctx.fillStyle = ink[1];
        ctx.fillRect(x, top + BUTTON_ROWS, MOUSE_WIDTH, 1);
        ctx.fillRect(middle - 0.5, top, 1, BUTTON_ROWS);
        ctx.fillRect(middle - 2.5, top + 1, 5, 6);
        ctx.fillStyle = isWheel || gesture === Gesture.Middle ? accent : steel[3];
        ctx.fillRect(middle - 1.5, top + 2, 3, 4);
        ctx.fillStyle = accent;
        for (const way of isWheel || isMoved ? [-1, 1] : []) {
            for (let i = 0; i < 3; i++) {
                if (isWheel) {
                    ctx.fillRect(x + 16 + i, top + 9 + way * (5 - i) - 0.5, 5 - 2 * i, 1);
                }
                else {
                    ctx.fillRect(middle + way * (9 + i) - 0.5, top + 9.5 - (2.5 - i), 1, 5 - 2 * i);
                }
            }
        }
        return x + MOUSE_WIDTH + (isWheel || isMoved ? 6 : 0);
    }
    paintBox(isTicked: boolean, x: number): number {
        const { ctx, middle } = this;
        strokeNotched(ctx, x, middle - BOX_SIZE / 2, BOX_SIZE, BOX_SIZE, 2, isTicked ? olive[4] : steel[1]);
        if (isTicked) {
            drawPixelIcon(ctx, checkIcon, x + 3, middle - 4, 1.2, [olive[5]]);
        }
        return x + BOX_SIZE;
    }
}
