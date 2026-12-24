import { isForInputMethod } from '@/gui/component/inputMethod';
import { nearest, type Direction, type Rect } from './nearest';
/** Something that can have the focus. */
export interface FocusTarget {
    readonly rect: Rect;
    readonly hasFocus: boolean;
    focus(): void;
}
/** What the keys work on. */
export interface KeyScope {
    /** Whether a question or an open list lies over the page. It gets the keys then. */
    isCovered(): boolean;
    /** Closes what lies over the page, unless it does so itself. */
    closeCover(): void;
    /** Everything that can have the focus: of what lies on top, otherwise of the page. */
    targets(): FocusTarget[];
    /** Whether the arrows move something inside of the thing that has the focus, for example the cursor in a text. */
    needsArrow(direction: Direction): boolean;
    /** Whether something is being written, where a key that is held repeats its letter. */
    isWriting(): boolean;
    /** Whether another page is on its way. Nothing can be pressed on the present one then. */
    isBusy(): boolean;
    /** One step back in the menu. */
    goBack(): void;
    /** Enter, while nothing has the focus. */
    confirm(): void;
}
export type MenuKey = Pick<KeyboardEvent, 'key' | 'defaultPrevented' | 'isComposing' | 'keyCode' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'repeat' | 'preventDefault'>;
const DIRECTIONS: Record<string, Direction> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
/** The keyboard on all pages of the menu: arrows go to what lies next in their direction, Esc closes what is open or goes exactly one step back. */
export class MenuKeys {
    /** Whoever closes something with the key may do so before the key gets here. */
    private wasCovered = false;
    constructor(private readonly scope: KeyScope) { }
    /** To be called before anybody else gets the key. */
    readonly note = (event?: MenuKey): void => {
        const { scope } = this;
        this.wasCovered = scope.isCovered();
        // Held down it would press the first thing of every page that comes.
        if ((event?.key === 'Enter' || event?.key === ' ') && (event.repeat ? !scope.isWriting() : !this.wasCovered && scope.isBusy())) {
            event.preventDefault();
        }
    };
    /** To be called last. */
    readonly handle = (event: MenuKey): void => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isForInputMethod(event)) {
            return;
        }
        const direction = DIRECTIONS[event.key];
        if (event.key === 'Escape') {
            event.preventDefault();
            // Holding it leaves the full screen, and shall not leave the page as well.
            if (!event.repeat) {
                this.escape();
            }
        }
        else if (direction) {
            if (!this.scope.needsArrow(direction)) {
                event.preventDefault();
                this.move(direction);
            }
        }
        else if (event.key === 'Tab') {
            this.tab(event);
        }
        else if (event.key === 'Enter' && !this.scope.targets().some(({ hasFocus }) => hasFocus) && !this.scope.isCovered()) {
            event.preventDefault();
            this.scope.confirm();
        }
    };
    escape(): void {
        if (this.scope.isCovered()) {
            this.scope.closeCover();
        }
        else if (!this.wasCovered) {
            this.scope.goBack();
        }
        this.wasCovered = false;
    }
    move(direction: Direction): void {
        const targets = this.scope.targets(), now = targets.find(({ hasFocus }) => hasFocus);
        if (!now) {
            targets[0]?.focus();
            return;
        }
        const others = targets.filter((target) => target !== now);
        others[nearest(now.rect, others.map(({ rect }) => rect), direction)]?.focus();
    }
    /** Behind a question nothing can be reached, and at the end of the page it goes on at the beginning. */
    private tab(event: MenuKey): void {
        const targets = this.scope.targets(), at = targets.findIndex(({ hasFocus }) => hasFocus);
        const isEnd = event.shiftKey ? at <= 0 : at < 0 || at === targets.length - 1;
        if (targets.length && isEnd) {
            event.preventDefault();
            targets[event.shiftKey ? targets.length - 1 : 0].focus();
        }
    }
}
