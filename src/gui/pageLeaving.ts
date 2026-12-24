/**
 * Makes the browser ask before the page is closed or loaded again.
 * @param isBusy Would something be lost now?
 * @returns Ends it
 */
export function askBeforeLeaving(window: Window, isBusy: () => boolean): () => void {
    const handleLeaving = (event: BeforeUnloadEvent) => {
        if (isBusy()) {
            event.preventDefault();
            // Browsers before 2024 only look at this.
            event.returnValue = true;
        }
    };
    window.addEventListener('beforeunload', handleLeaving);
    return () => window.removeEventListener('beforeunload', handleLeaving);
}
/**
 * The last moment to save something: the page is closed, loaded again or covered by another one.
 * Phones end a covered page without another word.
 * @returns Ends it
 */
export function whenPageIsLeft(window: Window, save: () => void): () => void {
    const { document } = window;
    const handleChange = () => {
        if (document.visibilityState === 'hidden') {
            save();
        }
    };
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', handleChange);
    return () => {
        window.removeEventListener('pagehide', save);
        document.removeEventListener('visibilitychange', handleChange);
    };
}
