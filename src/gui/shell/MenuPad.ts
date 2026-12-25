import type { MenuKeys } from './MenuKeys';
import type { Direction } from './nearest';
import { playPartSound } from './parts/sounds';
export type PadAction = Direction | 'press' | 'back';
type Pad = Pick<Gamepad, 'buttons' | 'axes'>;
/** Buttons of a pad with the standard layout. */
const BUTTONS: readonly [number, PadAction][] = [[0, 'press'], [1, 'back'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']];
/** A stick has to be pushed so far. */
const PUSHED = 0.6;
/** Going on while a direction is held, in ms: first a pause, then steps. */
const PAUSE = 400, STEP = 130;
/** What is held down on a pad. */
export function readPad({ buttons, axes }: Pad): Set<PadAction> {
    const actions = new Set(BUTTONS.filter(([index]) => buttons[index]?.pressed).map(([, action]) => action)), [x = 0, y = 0] = axes;
    if (Math.max(Math.abs(x), Math.abs(y)) > PUSHED) {
        actions.add(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up'));
    }
    return actions;
}
/** Tells what a held button does at a moment: once when it goes down, directions again and again. */
export class PadRepeat {
    private readonly due = new Map<PadAction, number>();
    next(held: ReadonlySet<PadAction>, now: number): PadAction[] {
        for (const action of [...this.due.keys()]) {
            if (!held.has(action)) {
                this.due.delete(action);
            }
        }
        return [...held].filter((action) => {
            const due = this.due.get(action);
            if (due !== undefined && now < due) {
                return false;
            }
            this.due.set(action, action === 'press' || action === 'back' ? Infinity : now + (due === undefined ? PAUSE : STEP));
            return true;
        });
    }
}
/** A gamepad does in the menus what the arrows, Enter and Esc do. It is only looked at while there is one. */
export class MenuPad {
    private readonly repeat = new PadRepeat();
    private request = 0;
    constructor(private readonly keys: Pick<MenuKeys, 'move'>) {
        window.addEventListener('gamepadconnected', this.wake);
        this.wake();
    }
    dispose(): void {
        window.removeEventListener('gamepadconnected', this.wake);
        cancelAnimationFrame(this.request);
    }
    private readonly wake = (): void => {
        cancelAnimationFrame(this.request);
        this.request = requestAnimationFrame(this.look);
    };
    private readonly look = (now: number): void => {
        const pads = (navigator.getGamepads?.() ?? []).filter((pad) => pad !== null);
        if (!pads.length) {
            return;
        }
        this.request = requestAnimationFrame(this.look);
        for (const action of this.repeat.next(new Set(pads.flatMap((pad) => [...readPad(pad)])), now)) {
            if (action === 'press') {
                (document.activeElement as HTMLElement | null)?.click();
            }
            else if (action === 'back') {
                // Lists and questions listen for the key, too.
                (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
            }
            else {
                this.keys.move(action);
                playPartSound('hover');
            }
        }
    };
}
