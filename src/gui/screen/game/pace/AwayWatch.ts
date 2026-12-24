/** These come along with the switch between two windows. */
const SWITCHING_KEYS = new Set(["Alt", "Control", "Meta", "Shift", "Tab", "CapsLock"]);
const PRESSES = ["mousedown", "touchstart"], RELEASES = ["mouseup", "touchend", "touchcancel"];
interface Handlers {
    /** The player has gone to another window or tab. */
    onLeave(): void;
    /** The player is back and has clicked or pressed a key. The game does not get to know of that. */
    onReturn(): void;
}
/** Notices when nobody looks after the match any more. */
export class AwayWatch {
    private isAway = false;
    private isPressed = false;
    /** @param isAsked Whether the player can leave now, false while the match stands still anyway */
    constructor(private readonly page: Window, private readonly handlers: Handlers, private readonly isAsked: () => boolean) { }
    init(): void {
        const { page } = this;
        page.addEventListener("blur", this.leave);
        page.document.addEventListener("visibilitychange", this.handleVisibility);
        for (const type of [...PRESSES, ...RELEASES]) {
            // A touch may not be scrolled away by the browser, and nobody else hears of it.
            page.addEventListener(type, this.handlePointer, { capture: true, passive: false });
        }
        page.addEventListener("keydown", this.handleKey, true);
        this.handleVisibility();
    }
    dispose(): void {
        const { page } = this;
        page.removeEventListener("blur", this.leave);
        page.document.removeEventListener("visibilitychange", this.handleVisibility);
        for (const type of [...PRESSES, ...RELEASES]) {
            page.removeEventListener(type, this.handlePointer, true);
        }
        page.removeEventListener("keydown", this.handleKey, true);
    }
    private readonly leave = (): void => {
        if (!this.isAway && this.isAsked()) {
            this.isAway = true;
            this.isPressed = false;
            this.handlers.onLeave();
        }
    };
    private readonly handleVisibility = (): void => {
        if (this.page.document.hidden) {
            this.leave();
        }
    };
    /** The click that comes after these is not kept back, the browser needs it to give the mouse to the game. */
    private readonly handlePointer = (event: Event): void => {
        if (!this.isAway) {
            return;
        }
        event.stopImmediatePropagation();
        if (PRESSES.includes(event.type)) {
            this.isPressed = true;
        }
        else if (this.isPressed) {
            this.goOn();
        }
    };
    private readonly handleKey = (event: KeyboardEvent): void => {
        if (this.isAway && !SWITCHING_KEYS.has(event.key)) {
            event.stopImmediatePropagation();
            event.preventDefault();
            this.goOn();
        }
    };
    private goOn(): void {
        this.isAway = false;
        this.handlers.onReturn();
    }
}
