/**
 * Escape leads out of a page like the key in its corner, unless somebody is typing or the page itself has a use for it.
 * @returns Lets go of the key again
 */
export function onEscape(leave: () => void, source: EventTarget = window): () => void {
    const handle = (event: Event): void => {
        const { key, repeat, isComposing } = event as KeyboardEvent, field = event.target as Partial<Element> | null;
        if (key !== 'Escape' || repeat || isComposing || field?.matches?.('input, select, textarea')) {
            return;
        }
        // The page may hear of the key after this.
        setTimeout(() => event.defaultPrevented || leave());
    };
    source.addEventListener('keydown', handle);
    return () => source.removeEventListener('keydown', handle);
}
