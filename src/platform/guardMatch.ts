import { isAppleKeyboard } from '@/util/keyboard';
/** Help, search, address line, writing mark and menu bar. F5 is a key of the game, F11 and F12 belong to the player. */
const FUNCTION_KEYS = /^F([13467]|10)$/;
/** With Ctrl or Alt they go through the history of the page. */
const HISTORY_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'Home']);
/** Firefox opens its search with them. */
const SEARCH_KEYS = new Set(['/', "'"]);
/** Makes the page larger and smaller. Nobody does that by mistake. */
const ZOOM_KEYS = new Set(['+', '-', '=']);
/** The buttons at the side of a mouse lead back and forth in the history. */
const FIRST_SIDE_BUTTON = 3;
/** Esc leaves the full screen. The others close the page or cover it together with Ctrl, and only in full screen a browser gives them away. */
export const KEPT_KEYS = ['Escape', 'KeyW', 'KeyT', 'KeyN'] as const;
type Key = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>;
/** Would the browser do something with this key that disturbs a match? */
export function isForBrowser({ key, ctrlKey, metaKey, altKey }: Key, isApple = isAppleKeyboard()): boolean {
    if (FUNCTION_KEYS.test(key)) {
        return true;
    }
    // Option writes other letters on a Mac. Elsewhere Alt opens the menus.
    if (ctrlKey || metaKey || altKey && !isApple) {
        return key.length === 1 && !ZOOM_KEYS.has(key) || HISTORY_KEYS.has(key);
    }
    return SEARCH_KEYS.has(key);
}
function isText(target: EventTarget | null): boolean {
    return !!(target as Partial<Element> | null)?.matches?.('input, textarea, [contenteditable]');
}
export interface GuardedMatch {
    /** The keys and the mouse belong to the game. */
    isShown(): boolean;
    /** It would be lost with the page. */
    isAtStake(): boolean;
}
/**
 * Keeps the browser from ending a match by mistake. Ctrl forces fire and Command turns the view: with them, R would load the
 * page anew, W close it, and D or P cover the battlefield. The game itself still gets every key.
 * @returns Ends it
 */
export function guardMatch({ isShown, isAtStake }: GuardedMatch, page: Window = window): () => void {
    const prevent = (event: Event): void => {
        if (event.cancelable && isShown()) {
            event.preventDefault();
        }
    };
    const { document } = page;
    const handlers: [EventTarget, string, (event: any) => void][] = [
        [page, 'keydown', (event: KeyboardEvent) => isForBrowser(event) && !isText(event.target) && prevent(event)],
        [page, 'mousedown', (event: MouseEvent) => event.button >= FIRST_SIDE_BUTTON && prevent(event)],
        [page, 'mouseup', (event: MouseEvent) => event.button >= FIRST_SIDE_BUTTON && prevent(event)],
        // On Windows the menu comes when the button is let go, wherever the mouse is by then.
        [page, 'contextmenu', (event: MouseEvent) => !isText(event.target) && prevent(event)],
        [page, 'wheel', (event: WheelEvent) => event.ctrlKey && prevent(event)],
        [page, 'beforeunload', (event: BeforeUnloadEvent) => {
            if (isAtStake()) {
                event.preventDefault();
                // Chrome before 119 and Safari only ask then.
                event.returnValue = true;
            }
        }],
        [document, 'fullscreenchange', () => {
            if (document.fullscreenElement) {
                // After whoever asked for the full screen: the last list counts.
                setTimeout(() => void (page.navigator as any).keyboard?.lock?.(KEPT_KEYS).catch(() => { }));
            }
        }],
    ];
    const options = { capture: true, passive: false };
    handlers.forEach(([target, type, handler]) => target.addEventListener(type, handler, options));
    return () => handlers.forEach(([target, type, handler]) => target.removeEventListener(type, handler, options));
}
