import { hasSelectedSince } from "../engine/renderable/entity/pip/selectionClock";
import { PointerType } from "../engine/type/PointerType";
import { ClickMark, ClickMarkKind, getClickMarkKind } from "./ClickMark";
interface Position {
    x: number;
    y: number;
}
export interface Click {
    /** Pointer before the button went down. */
    type: PointerType;
    isLeft: boolean;
    isTouch: boolean;
    isLong: boolean;
}
interface PendingClick extends Click, Position {
    since?: number;
    frames: number;
}
/** Same limits as in `WorldInteraction`. */
const CLICK_RANGE = 7;
const LONG_PRESS_TIME = 500;
/** So often the world looks at what is below the pointer. */
const HOVER_INTERVAL = 1000 / 15;
/** The world scene may show a selection one slow frame before the pointer is updated. */
const SELECTION_LEAD = 50;
/** Pointers of a mode such as selling or a super weapon: a left click does what they show and often ends them. */
const modeTypes = new Set([
    PointerType.Beacon,
    PointerType.Chrono,
    PointerType.Iron,
    PointerType.Nuke,
    PointerType.Para,
    PointerType.Storm,
    PointerType.Sell,
    PointerType.SellMini,
    PointerType.NoSell,
    PointerType.SideRepair,
    PointerType.NoRepair,
]);
/** The pointer says for sure what this click does. */
export function isAnsweredAtOnce({ type, isLeft, isTouch }: Click): boolean {
    return isLeft && !isTouch && (type === PointerType.Select || modeTypes.has(type));
}
function getOrderKind(type: PointerType): ClickMarkKind | undefined {
    const kind = getClickMarkKind(type);
    return kind === ClickMarkKind.Select ? undefined : kind;
}
/**
 * Answer after the world has looked again at what is below the pointer. Depending on the mouse settings a click only
 * cancels the selection, then the pointer shows no order any more. A finger has no pointer before it touches the place.
 */
export function getLateAnswer(click: Click, typeNow: PointerType): ClickMarkKind | undefined {
    const kindNow = getOrderKind(typeNow);
    if (!click.isTouch) {
        return kindNow === undefined ? undefined : getOrderKind(click.type);
    }
    // A long touch is a forced attack, whatever the pointer says about the place.
    return modeTypes.has(typeNow) || (click.isLong && kindNow !== ClickMarkKind.Attack) ? undefined : kindNow;
}
interface PointerState {
    getPosition(): Position;
    getPointerType(): PointerType;
    toCanvasPosition(pageX: number, pageY: number): Position;
    /** Element of the mark. */
    getParent(): HTMLElement | null | undefined;
}
/** Answers clicks on the battlefield with a short mark. */
export class ClickFeedback {
    private press?: Position & {
        type: PointerType;
        time: number;
    };
    private pending?: PendingClick;
    private mark?: ClickMark;
    constructor(private readonly pointer: PointerState, private readonly zIndex: number) { }
    /** Listens on the document to be there before the world, which already changes the pointer when a button goes down. */
    listen(document: Document, canvas: HTMLCanvasElement): () => void {
        const startMouse = ({ target, timeStamp }: MouseEvent): void => {
            this.start(target === canvas ? this.pointer.getPosition() : undefined, timeStamp);
        };
        const endMouse = ({ button, timeStamp }: MouseEvent): void => this.end(this.pointer.getPosition(), button, timeStamp, false);
        const startTouch = ({ target, touches, timeStamp }: TouchEvent): void => {
            this.start(target === canvas && touches.length === 1 ? this.getTouchPosition(touches[0]) : undefined, timeStamp);
        };
        const endTouch = ({ changedTouches, timeStamp }: TouchEvent): void => this.end(this.getTouchPosition(changedTouches[0]), 0, timeStamp, true);
        const touchOptions = { capture: true, passive: true };
        document.addEventListener("mousedown", startMouse, true);
        document.addEventListener("mouseup", endMouse, true);
        document.addEventListener("touchstart", startTouch, touchOptions);
        document.addEventListener("touchend", endTouch, touchOptions);
        return () => {
            document.removeEventListener("mousedown", startMouse, true);
            document.removeEventListener("mouseup", endMouse, true);
            document.removeEventListener("touchstart", startTouch, true);
            document.removeEventListener("touchend", endTouch, true);
        };
    }
    private getTouchPosition({ pageX, pageY }: Touch): Position {
        return this.pointer.toCanvasPosition(pageX, pageY);
    }
    private start(position: Position | undefined, time: number): void {
        this.press = position && { x: position.x, y: position.y, type: this.pointer.getPointerType(), time };
    }
    private end({ x, y }: Position, button: number, time: number, isTouch: boolean): void {
        const { press } = this;
        this.press = undefined;
        this.pending = undefined;
        if (!press || (button !== 0 && button !== 2) || Math.max(Math.abs(press.x - x), Math.abs(press.y - y)) > CLICK_RANGE) {
            return;
        }
        const click = { x, y, type: press.type, isLeft: button === 0, isTouch, isLong: time - press.time >= LONG_PRESS_TIME, frames: 0 };
        if (isAnsweredAtOnce(click)) {
            this.show(click, getClickMarkKind(click.type));
        }
        else {
            this.pending = click;
        }
    }
    update(now: number): void {
        const { pending } = this;
        if (pending) {
            const type = this.pointer.getPointerType();
            const delay = pending.isTouch || type === PointerType.Pan ? HOVER_INTERVAL : 0;
            pending.since ??= now;
            // The world looks after the scenes have been updated, so one more frame has to pass.
            if (now - pending.since >= delay && ++pending.frames > 1) {
                this.pending = undefined;
                // The pointer now shows what the tapped object could do with itself, but the tap only selected it.
                const isSelection = pending.isTouch && hasSelectedSince(pending.since - SELECTION_LEAD);
                this.show(pending, isSelection ? undefined : getLateAnswer(pending, type));
            }
        }
        this.mark?.update(now);
    }
    private show({ x, y }: Position, kind: ClickMarkKind | undefined): void {
        const parent = kind === undefined ? undefined : this.pointer.getParent();
        if (kind !== undefined && parent) {
            this.mark ??= new ClickMark(parent, this.zIndex);
            this.mark.play(x, y, kind);
        }
    }
    dispose(): void {
        this.press = undefined;
        this.pending = undefined;
        this.mark?.dispose();
        this.mark = undefined;
    }
}
