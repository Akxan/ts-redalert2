import { drawPixelIcon, drawPixelText, fillNotched, type RectPainter } from "../engine/gfx/pixel/PixelPainter";
import type { PixelIcon } from "../engine/gfx/pixel/PixelIcons";
import { PixelRamps } from "../engine/gfx/pixel/PixelRamps";
import { onCanvasEmptied } from "../engine/gfx/recovery/onCanvasEmptied";
import { getActiveHudTheme, type HudTheme } from "./screen/game/component/hud/HudTheme";
interface Match {
    /** The HUD on screen. A new one is built before the old one is gone. */
    owner: object;
    barHeight: number;
    isCovered: boolean;
}
const LEFT_BUTTON = 0;
const RIGHT_BUTTON = 2;
/** Size of one half in art pixels. The halves share the line between them. */
const HALF_WIDTH = 28;
const HEIGHT = 28;
const WIDTH = 2 * HALF_WIDTH - 1;
/** What a finger needs, in pixels of the real screen. */
const MIN_TOUCH_SIZE = 44;
const MIN_CELL = 2;
/** Colours: a = outline, b = left button, c = right button, d = wheel, e = body. */
const mouseIcon: PixelIcon = [
    "....aaaaa....",
    "..aabbaccaa..",
    ".abbbbacccca.",
    ".abbbbdcccca.",
    "abbbbbdccccca",
    "abbbbbdccccca",
    "abbbbbaccccca",
    "aaaaaaaaaaaaa",
    "aeeeeeeeeeeea",
    "aeeeeeeeeeeea",
    "aeeeeeeeeeeea",
    "aeeeeeeeeeeea",
    "aeeeeeeeeeeea",
    ".aeeeeeeeeea.",
    ".aeeeeeeeeea.",
    "..aaeeeeeaa..",
    "....aaaaa....",
];
const { amber, ink, steel } = PixelRamps;
let activeButton = LEFT_BUTTON;
let match: Match | undefined;
let controls: TouchControls | undefined;
export function getMobileTouchButton(): number {
    return activeButton;
}
export function setMobileTouchButton(button: number): void {
    activeButton = button;
    controls?.update();
}
/** Shows the switch while a match has its HUD on screen. */
export function showMobileTouchControls(owner: object, barHeight: number): void {
    match = { owner, barHeight, isCovered: false };
    controls?.update();
}
/** Something new stands in the corner below the switch. */
export function raiseMobileTouchControls(owner: object, barHeight: number): void {
    if (match?.owner === owner) {
        match.barHeight = barHeight;
        controls?.update();
    }
}
/** The in-match menu lies on top and only knows the left button. */
export function coverMobileTouchControls(owner: object, isCovered: boolean): void {
    if (match?.owner === owner) {
        match.isCovered = isCovered;
        controls?.update();
    }
}
/** Without the switch on screen nobody could get back to the left button. */
export function hideMobileTouchControls(owner: object): void {
    if (match?.owner === owner) {
        match = undefined;
        setMobileTouchButton(LEFT_BUTTON);
    }
}
/** Whole screen pixels per art pixel, so that both halves are big enough for a finger on the scaled app. */
export function getTouchCell(scale: number): number {
    return Math.max(MIN_CELL, Math.ceil(MIN_TOUCH_SIZE / (scale || 1) / HEIGHT));
}
export function paintTouchSwitch(ctx: RectPainter, isRight: boolean, { accent }: Pick<HudTheme, "accent">): void {
    fillNotched(ctx, 0, 0, WIDTH, HEIGHT, 1, ink[0]);
    for (const half of [0, 1]) {
        const isActive = half === Number(isRight);
        const x = half * (HALF_WIDTH - 1) + 1;
        const width = HALF_WIDTH - 2;
        const light = isActive ? accent[1] : ink[4];
        const dark = isActive ? accent[3] : ink[1];
        ctx.fillStyle = isActive ? accent[2] : ink[2];
        ctx.fillRect(x, 1, width, HEIGHT - 2);
        ctx.fillStyle = light;
        ctx.fillRect(x, 1, width, 1);
        ctx.fillRect(x, 1, 1, HEIGHT - 2);
        ctx.fillStyle = dark;
        ctx.fillRect(x, HEIGHT - 2, width, 1);
        ctx.fillRect(x + width - 1, 2, 1, HEIGHT - 3);
        const outline = isActive ? steel[4] : steel[1];
        const lit = isActive ? amber[3] : steel[0];
        const body = isActive ? accent[1] : ink[1];
        drawPixelIcon(ctx, mouseIcon, x + (width - mouseIcon[0].length) / 2 + 1, 4, 1, [outline, half ? body : lit, half ? lit : body, outline, body]);
        drawPixelText(ctx, half ? "R" : "L", x + 3, 3, { font: "small", scale: 1, color: isActive ? steel[4] : steel[2] });
        ctx.fillStyle = ink[0];
        ctx.fillRect(x + (width - 10) / 2, HEIGHT - 5, 10, 2);
        if (isActive) {
            ctx.fillStyle = amber[4];
            ctx.fillRect(x + (width - 10) / 2, HEIGHT - 5, 10, 1);
            ctx.fillStyle = amber[3];
            ctx.fillRect(x + (width - 10) / 2, HEIGHT - 4, 10, 1);
        }
    }
}
/** Two-part switch: which mouse button a finger stands for. */
class TouchControls {
    private readonly element = document.createElement("div");
    private readonly canvas = document.createElement("canvas");
    private readonly ctx: CanvasRenderingContext2D | null;
    private readonly halves: HTMLButtonElement[];
    private measureRequest?: number;
    private paintedState?: string;
    constructor(private readonly container: HTMLElement) {
        this.canvas.width = WIDTH;
        this.canvas.height = HEIGHT;
        this.ctx = this.canvas.getContext("2d");
        onCanvasEmptied(this.canvas, () => {
            this.paintedState = undefined;
            this.update();
        });
        this.element.className = "hud-touch-switch";
        this.element.appendChild(this.canvas);
        this.halves = [this.createHalf("L", LEFT_BUTTON), this.createHalf("R", RIGHT_BUTTON)];
        container.appendChild(this.element);
        this.update();
    }
    private createHalf(label: string, button: number): HTMLButtonElement {
        const half = document.createElement("button");
        const select = (event: Event): void => {
            event.preventDefault();
            event.stopPropagation();
            setMobileTouchButton(button);
        };
        half.type = "button";
        half.setAttribute("aria-label", label);
        half.addEventListener("touchstart", select, { passive: false });
        half.addEventListener("mousedown", select);
        this.element.appendChild(half);
        return half;
    }
    update(): void {
        const isShown = !!match && !match.isCovered;
        this.element.classList.toggle("is-shown", isShown);
        this.halves.forEach((half, i) => half.setAttribute("aria-pressed", String((activeButton === RIGHT_BUTTON) === !!i)));
        if (!isShown) {
            return;
        }
        this.paint();
        // A new HUD is built right before the new layout is applied.
        this.measureRequest ??= requestAnimationFrame(() => {
            this.measureRequest = undefined;
            this.place();
        });
    }
    private paint(): void {
        const theme = getActiveHudTheme();
        const state = `${theme.name}_${activeButton}`;
        if (this.ctx && state !== this.paintedState) {
            this.paintedState = state;
            paintTouchSwitch(this.ctx, activeButton === RIGHT_BUTTON, theme);
        }
    }
    private place(): void {
        const { container, element } = this;
        const cell = getTouchCell(container.getBoundingClientRect().width / container.offsetWidth);
        element.style.width = `${WIDTH * cell}px`;
        element.style.height = `${HEIGHT * cell}px`;
        element.style.bottom = `${(match?.barHeight ?? 0) + 8}px`;
    }
    dispose(): void {
        if (this.measureRequest !== undefined) {
            cancelAnimationFrame(this.measureRequest);
        }
        this.element.remove();
    }
}
export function createMobileTouchControls(container: HTMLElement): () => void {
    const own = new TouchControls(container);
    controls = own;
    return () => {
        own.dispose();
        if (controls === own) {
            controls = undefined;
        }
    };
}
