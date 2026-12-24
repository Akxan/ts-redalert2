/** Milliseconds for which the picture of the loading page is waited for, and for which it comes in (loading-screen.css). */
const PICTURE_WAIT = 1800, PICTURE_FADE = 340;
interface LoadingPageEvents {
    /** Its words are there. */
    onPage(): void;
    /** Its picture covers the whole window. */
    onCovered(): void;
}
/**
 * A match takes a moment until it shows something, and its loading page brings its picture in slowly. Tells when nothing behind it can be seen any more.
 * @param place Where the page appears
 * @returns Ends it
 */
export function watchLoadingPage(place: HTMLElement, { onPage, onCovered }: LoadingPageEvents): () => void {
    let timer: number | undefined, isThere = false;
    const look = (): void => {
        const page = place.querySelector('.loading-screen');
        if (page && !isThere) {
            isThere = true;
            onPage();
            timer = window.setTimeout(end, PICTURE_WAIT);
        }
        if (page?.querySelector('.loading-picture.shown')) {
            end();
        }
        else if (isThere && !page) {
            // The match has begun already.
            stop();
            onCovered();
        }
    };
    const observer = new MutationObserver(look);
    const stop = (): void => {
        observer.disconnect();
        clearTimeout(timer);
    };
    const end = (): void => {
        stop();
        timer = window.setTimeout(onCovered, PICTURE_FADE);
    };
    observer.observe(place, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    look();
    return stop;
}
