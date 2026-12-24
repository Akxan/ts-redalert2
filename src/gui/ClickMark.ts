import { PointerType } from "../engine/type/PointerType";
import { fillNotched, type RectPainter } from "../engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "../engine/gfx/pixel/PixelRamps";
export enum ClickMarkKind {
    Select = 0,
    Order = 1,
    Attack = 2,
    Refused = 3,
    /** The place itself is blocked, the units go as close to it as they can. */
    Nearby = 4
}
const CELL = 2;
/** Room for the widest mark and its outline. */
const SIZE = 52;
const FRAME_TIME = 40;
const { amber, green, ink, red, steel } = PixelRamps;
const colors: Record<ClickMarkKind, string> = {
    [ClickMarkKind.Select]: steel[4],
    [ClickMarkKind.Order]: green[4],
    [ClickMarkKind.Attack]: red[4],
    [ClickMarkKind.Refused]: amber[3],
    [ClickMarkKind.Nearby]: amber[3],
};
/** A selection is short, the brackets around the object snap on at the same time. */
const frameCounts: Record<ClickMarkKind, number> = {
    [ClickMarkKind.Select]: 3,
    [ClickMarkKind.Order]: 5,
    [ClickMarkKind.Attack]: 5,
    [ClickMarkKind.Refused]: 5,
    [ClickMarkKind.Nearby]: 5,
};
const attackTypes = new Set([
    PointerType.AttackRange,
    PointerType.AttackNoRange,
    PointerType.AttackMini,
    PointerType.AttackMove,
    PointerType.Dynamite,
    PointerType.C4,
    PointerType.EngineerDamage,
    PointerType.Nuke,
    PointerType.Storm,
]);
const refusedTypes = new Set([
    PointerType.NoAction,
    PointerType.NoActionMini,
    PointerType.NoDeploy,
    PointerType.NoOccupy,
    PointerType.NoRepair,
    PointerType.NoSell,
]);
const silentTypes = new Set([
    PointerType.Default,
    PointerType.Mini,
    PointerType.Scroll,
    PointerType.NoScroll,
    PointerType.Pan,
]);
/** What a click with this pointer means to the player, undefined where a click needs no answer. */
export function getClickMarkKind(type: PointerType): ClickMarkKind | undefined {
    if (silentTypes.has(type)) {
        return undefined;
    }
    if (type === PointerType.Select) {
        return ClickMarkKind.Select;
    }
    if (type === PointerType.NoMove) {
        return ClickMarkKind.Nearby;
    }
    if (refusedTypes.has(type)) {
        return ClickMarkKind.Refused;
    }
    return attackTypes.has(type) ? ClickMarkKind.Attack : ClickMarkKind.Order;
}
/** Distance of the mark from the clicked point in art pixels. Orders close in, a selection opens up. */
export function getClickMarkRadius(kind: ClickMarkKind, frame: number): number {
    return kind === ClickMarkKind.Select ? 3 + frame * 2 : Math.max(4, 11 - frame * 3);
}
/** Paints one frame around the middle of a square of `SIZE` pixels. */
export function paintClickMark(ctx: RectPainter, kind: ClickMarkKind, frame: number): void {
    const cell = (x: number, y: number): void => {
        ctx.fillRect(SIZE / 2 + x * CELL - CELL / 2, SIZE / 2 + y * CELL - CELL / 2, CELL, CELL);
    };
    const paint = (dx: number, dy: number): void => {
        if (kind === ClickMarkKind.Refused) {
            for (let i = -4; i <= 4; i++) {
                cell(i + dx, i + dy);
                cell(i + dx, -i + dy);
            }
            return;
        }
        const radius = getClickMarkRadius(kind, frame);
        for (let i = 0; i < 3; i++) {
            for (const sideX of [-1, 1]) {
                for (const sideY of [-1, 1]) {
                    if (kind === ClickMarkKind.Attack) {
                        cell(sideX * radius + dx, sideY * (radius - i) + dy);
                        cell(sideX * (radius - i) + dx, sideY * radius + dy);
                    }
                    else {
                        cell(sideX * (radius - i) + dx, sideY * (i + 1) + dy);
                    }
                }
            }
        }
        if (kind !== ClickMarkKind.Attack) {
            cell(-radius + dx, dy);
            cell(radius + dx, dy);
        }
    };
    ctx.fillStyle = ink[0];
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        paint(dx, dy);
    }
    ctx.fillStyle = colors[kind];
    paint(0, 0);
    if (kind === ClickMarkKind.Attack && frame >= 2) {
        fillNotched(ctx, SIZE / 2 - 2, SIZE / 2 - 2, 4, 4, 1, colors[kind]);
    }
}
/** Short pixel answer to a click on the battlefield. One small canvas that is only painted while a mark is running. */
export class ClickMark {
    private readonly canvas = document.createElement("canvas");
    private readonly ctx: CanvasRenderingContext2D | null;
    private kind = ClickMarkKind.Order;
    private startTime?: number;
    private frame = -1;
    private isRunning = false;
    constructor(parent: HTMLElement, zIndex: number) {
        this.canvas.width = SIZE;
        this.canvas.height = SIZE;
        this.canvas.className = "hud-click-mark";
        this.canvas.style.cssText = `position:absolute;left:0;top:0;pointer-events:none;display:none;z-index:${zIndex}`;
        this.ctx = this.canvas.getContext("2d");
        parent.appendChild(this.canvas);
    }
    play(x: number, y: number, kind: ClickMarkKind): void {
        this.kind = kind;
        this.startTime = undefined;
        this.frame = -1;
        this.isRunning = true;
        this.canvas.style.transform = `translate(${Math.round(x - SIZE / 2)}px, ${Math.round(y - SIZE / 2)}px)`;
    }
    update(now: number): void {
        if (!this.isRunning) {
            return;
        }
        this.startTime ??= now;
        const frame = Math.floor((now - this.startTime) / FRAME_TIME);
        if (frame === this.frame) {
            return;
        }
        this.frame = frame;
        if (frame >= frameCounts[this.kind]) {
            this.isRunning = false;
            this.canvas.style.display = "none";
            return;
        }
        this.ctx?.clearRect(0, 0, SIZE, SIZE);
        if (this.ctx && !(this.kind === ClickMarkKind.Refused && frame % 2)) {
            paintClickMark(this.ctx, this.kind, frame);
        }
        this.canvas.style.display = "block";
    }
    dispose(): void {
        this.canvas.remove();
    }
}
