import * as THREE from "three";
import { UiObject } from "@/gui/UiObject";
import { HtmlContainer } from "@/gui/HtmlContainer";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import { controlLessons, Lesson } from "@/gui/screen/game/ControlLessons";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { PixelIcons, type PixelIcon } from "@/engine/gfx/pixel/PixelIcons";
import { isAppleKeyboard } from "@/util/keyboard";
import { drawPixelIcon, drawPixelPanel, drawPixelText, fillNotched, HUD_FONT, strokeNotched } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
type ControlHintsProps = UiComponentProps & {
    x: number;
    /** Lower edge. */
    bottom: number;
    zIndex?: number;
    /** What the key is called that shows and hides the hints. */
    toggleKey: string;
    strings: {
        get: (key: string) => string;
    };
};
/** What the mouse does, while a key is held or on a tile of the unit bar. */
enum Gesture {
    Wheel = 0,
    Move = 1,
    Click = 2
}
interface Hint {
    label: string;
    /** Any one of these keys. */
    keys: readonly string[];
    gesture?: Gesture;
}
const WIDTH = 330;
const TITLE_HEIGHT = 24;
const ROW_HEIGHT = 26;
const PADDING = 10;
const CAP_HEIGHT = 18;
const MOST_ROWS = Object.values(Lesson).filter(Number.isInteger).length;
/** Milliseconds until the hints fold up by themselves, and after the last one has been tried. */
const OPEN_TIME = 45000;
const FINISHED_TIME = 3000;
/** Width of the drawn mouse, row by row. */
const MOUSE_ROWS = [7, 9, 11, 11, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 11, 11, 9, 7];
/** The upper ones are the buttons. */
const BUTTON_ROWS = 8;
const TILE_WIDTH = 28;
const { ink, steel, olive } = PixelRamps;
const checkIcon: PixelIcon = [
    "......a",
    ".....aa",
    "a...aa.",
    "aa.aa..",
    ".aaa...",
    "..a....",
];
function getHints(): Record<Lesson, Hint> {
    const isApple = isAppleKeyboard();
    return {
        [Lesson.Zoom]: { label: "TS:HintZoom", keys: [], gesture: Gesture.Wheel },
        [Lesson.Turn]: { label: "TS:HintTurn", keys: isApple ? ["fn", "⌘", "⌥"] : ["Alt"], gesture: Gesture.Move },
        [Lesson.Reset]: { label: "TS:HintReset", keys: isApple ? ["⌫"] : ["Delete", "⌫"] },
        [Lesson.Roster]: { label: "TS:HintRoster", keys: [], gesture: Gesture.Click },
    };
}
/** Teaches the special controls at the edge of the battlefield. What the player has tried gets a tick. */
export class ControlHints extends HudPart<ControlHintsProps> {
    declare private layer: CanvasLayer;
    declare private panel: UiObject;
    private readonly hints = getHints();
    private version = -1;
    private match = -1;
    private closesAt = Infinity;
    private wasFinished = false;
    createUiObject(): UiObject {
        const { x, bottom, zIndex = 0 } = this.props;
        const height = TITLE_HEIGHT + ROW_HEIGHT * MOST_ROWS + PADDING;
        const root = new UiObject(new THREE.Object3D(), new HtmlContainer());
        root.setPosition(x, bottom - height);
        root.setZIndex(zIndex);
        this.layer = new CanvasLayer(WIDTH, height);
        this.panel = new UiObject(this.layer.mesh);
        this.panel.setVisible(false);
        root.add(this.panel);
        return root;
    }
    defineChildren() {
        return [];
    }
    /** Moves up or down when something else needs the corner. */
    setBottom(bottom: number): void {
        const root = this.getUiObject();
        root.setPosition(root.getPosition().x, bottom - this.layer.height);
    }
    protected animate(now: number): void {
        if (this.match !== controlLessons.match) {
            this.match = controlLessons.match;
            this.closesAt = now + OPEN_TIME;
            this.wasFinished = false;
        }
        if (controlLessons.isFinished && !this.wasFinished) {
            this.wasFinished = true;
            this.closesAt = Math.min(this.closesAt, now + FINISHED_TIME);
        }
        if (now >= this.closesAt) {
            this.closesAt = Infinity;
            controlLessons.close();
        }
        if (this.version !== controlLessons.version) {
            this.version = controlLessons.version;
            this.panel.setVisible(controlLessons.lessons.length > 0);
            this.paint();
        }
    }
    private paint(): void {
        const { layer: { ctx }, props: { strings, toggleKey } } = this, { lessons, isOpen } = controlLessons;
        const theme = getActiveHudTheme();
        this.layer.clear();
        ctx.textBaseline = "middle";
        ctx.font = `500 12px ${HUD_FONT}`;
        const title = strings.get("TS:HintTitle"), action = strings.get(isOpen ? "TS:HintHide" : "TS:HintShow");
        const height = TITLE_HEIGHT + (isOpen ? lessons.length * ROW_HEIGHT + 4 : 0), top = this.layer.height - height;
        const capWidth = this.measureCap(toggleKey);
        const width = isOpen ? WIDTH : Math.ceil(PADDING * 2 + capWidth + 6 + ctx.measureText(title).width);
        drawPixelPanel(ctx, 0, top, width, height, theme.panel);
        const middle = top + TITLE_HEIGHT / 2 + 1;
        if (!isOpen) {
            this.paintCap(toggleKey, PADDING, middle);
            this.write(title, PADDING + capWidth + 6, middle, theme.textDim);
            this.layer.commit();
            return;
        }
        this.write(title, PADDING, middle, theme.text);
        const actionWidth = ctx.measureText(action).width;
        this.write(action, width - PADDING - actionWidth, middle, theme.textDim);
        this.paintCap(toggleKey, width - PADDING - actionWidth - 6 - capWidth, middle);
        lessons.forEach((lesson, i) => this.paintRow(lesson, top + TITLE_HEIGHT + ROW_HEIGHT * i + ROW_HEIGHT / 2));
        this.layer.commit();
    }
    private paintRow(lesson: Lesson, middle: number): void {
        const { ctx } = this.layer, { keys, gesture, label } = this.hints[lesson];
        const theme = getActiveHudTheme(), isKnown = controlLessons.knows(lesson);
        strokeNotched(ctx, PADDING, middle - 7, 14, 14, 2, isKnown ? olive[4] : steel[1]);
        if (isKnown) {
            drawPixelIcon(ctx, checkIcon, PADDING + 3, middle - 4, 1.2, [olive[5]]);
        }
        let x = PADDING + 22;
        keys.forEach((key, i) => {
            if (i) {
                this.write("/", x, middle, theme.textDim);
                x += 8;
            }
            x += this.paintCap(key, x, middle) + 4;
        });
        if (gesture === Gesture.Click) {
            this.paintTile(x, middle);
            this.paintMouse(gesture, x + TILE_WIDTH + 8, middle - 9, theme.accent[4]);
        }
        else if (gesture !== undefined && !keys.length) {
            this.paintMouse(gesture, x, middle - 9, theme.accent[4]);
        }
        else if (gesture !== undefined) {
            this.write("+", x + 1, middle, theme.textDim);
            this.paintMouse(gesture, x + 19, middle - 9, theme.accent[4]);
        }
        this.write(this.props.strings.get(label), 172, middle, isKnown ? theme.textDim : theme.text);
    }
    /** Small copy of a tile of the unit bar. */
    private paintTile(x: number, middle: number): void {
        const { ctx } = this.layer, { metal, digits } = getActiveHudTheme(), top = middle - CAP_HEIGHT / 2;
        fillNotched(ctx, x, top, TILE_WIDTH, CAP_HEIGHT, 1, ink[0]);
        strokeNotched(ctx, x + 1, top + 1, TILE_WIDTH - 2, CAP_HEIGHT - 2, 1, metal[4]);
        drawPixelIcon(ctx, PixelIcons.soldier, x + 4, top + 3, 2, [steel[4]]);
        drawPixelText(ctx, "5", x + TILE_WIDTH - 4, top + 4, { align: "right", color: digits[3] });
    }
    /** A mouse seen from above, with a lit button or small arrows for the way it or its wheel goes. */
    private paintMouse(gesture: Gesture, x: number, top: number, accent: string): void {
        const { ctx } = this.layer, middle = x + 6.5, isWheel = gesture === Gesture.Wheel, isClick = gesture === Gesture.Click;
        MOUSE_ROWS.forEach((width, row) => {
            ctx.fillStyle = steel[4];
            ctx.fillRect(middle - width / 2, top + row, width, 1);
            if (isClick && row < BUTTON_ROWS) {
                ctx.fillStyle = accent;
                ctx.fillRect(middle - width / 2, top + row, width / 2, 1);
            }
            ctx.fillStyle = steel[2];
            ctx.fillRect(middle + width / 2 - 2, top + row, 2, 1);
        });
        // Two buttons above the palm, and the wheel between them.
        ctx.fillStyle = ink[1];
        ctx.fillRect(x, top + BUTTON_ROWS, 13, 1);
        ctx.fillRect(middle - 0.5, top, 1, BUTTON_ROWS);
        ctx.fillRect(middle - 2.5, top + 1, 5, 6);
        ctx.fillStyle = isWheel ? accent : steel[3];
        ctx.fillRect(middle - 1.5, top + 2, 3, 4);
        ctx.fillStyle = accent;
        for (const way of isClick ? [] : [-1, 1]) {
            for (let i = 0; i < 3; i++) {
                if (isWheel) {
                    ctx.fillRect(x + 16 + i, top + 9 + way * (5 - i) - 0.5, 5 - 2 * i, 1);
                }
                else {
                    ctx.fillRect(middle + way * (9 + i) - 0.5, top + 9.5 - (2.5 - i), 1, 5 - 2 * i);
                }
            }
        }
    }
    private write(text: string, x: number, y: number, color: string): void {
        const { ctx } = this.layer;
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
    }
    private measureCap(key: string): number {
        return Math.max(CAP_HEIGHT, 2 * Math.ceil((this.layer.ctx.measureText(key).width + 12) / 2));
    }
    /** @returns Its width */
    private paintCap(key: string, x: number, middle: number): number {
        const { ctx } = this.layer, width = this.measureCap(key), top = middle - CAP_HEIGHT / 2;
        fillNotched(ctx, x, top, width, CAP_HEIGHT, 2, ink[0]);
        fillNotched(ctx, x + 1, top + 1, width - 2, CAP_HEIGHT - 5, 1, steel[3]);
        fillNotched(ctx, x + 2, top + 2, width - 4, CAP_HEIGHT - 8, 1, steel[4]);
        ctx.fillStyle = steel[1];
        ctx.fillRect(x + 2, top + CAP_HEIGHT - 4, width - 4, 2);
        this.write(key, x + (width - ctx.measureText(key).width) / 2, middle - 1, ink[0]);
        return width;
    }
    onDispose(): void {
        this.layer.dispose();
    }
}
