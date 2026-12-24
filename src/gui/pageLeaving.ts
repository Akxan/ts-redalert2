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
