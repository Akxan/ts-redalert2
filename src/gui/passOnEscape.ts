interface Lock {
    readonly onTakenAway: { subscribe(listener: () => void): void; unsubscribe(listener: () => void): void; };
}
/** Time in which a browser that does tell the page about the key would have done so. */
const PATIENCE = 100;
/**
 * While a page holds the mouse, browsers keep the first Esc for themselves: they let go of the mouse and
 * the page hears nothing of the key. In a match it took a second Esc to get to the menu.
 */
export function passOnEscape(lock: Lock, document: Document): () => void {
    let lastEscape = -Infinity, lastBlur = -Infinity;
    const noteBlur = () => {
        lastBlur = performance.now();
    };
    const noteEscape = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
            lastEscape = performance.now();
        }
    };
    const handleTakenAway = () => {
        const takenAt = performance.now();
        setTimeout(() => {
            // The player has gone to another window, that is not a wish for the menu. He may be back already: timers of a hidden page are late.
            if (!document.hasFocus() || Math.max(lastEscape, lastBlur) > takenAt - PATIENCE) {
                return;
            }
            for (const type of ['keydown', 'keyup']) {
                const event = new KeyboardEvent(type, { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true });
                (document.activeElement ?? document.body).dispatchEvent(event);
            }
        }, PATIENCE);
    };
    document.addEventListener('keydown', noteEscape, true);
    document.defaultView?.addEventListener('blur', noteBlur);
    lock.onTakenAway.subscribe(handleTakenAway);
    return () => {
        document.removeEventListener('keydown', noteEscape, true);
        document.defaultView?.removeEventListener('blur', noteBlur);
        lock.onTakenAway.unsubscribe(handleTakenAway);
    };
}
