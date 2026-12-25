interface LoadingPageEvents {
    /** Its words are there. */
    onPage(): void;
    /** Its picture covers the whole window. */
    onCovered(): void;
}
/**
 * A match takes a moment until it shows something, and its loading page brings its picture in slowly. Tells when nothing behind it can be seen any more.
 * However long that takes on a slow computer: without what is behind it the page would stand on black.
 * @param place Where the page appears
 * @returns Ends it
 */
export function watchLoadingPage(place: HTMLElement, { onPage, onCovered }: LoadingPageEvents): () => void {
    let frame: number | undefined, isThere = false;
    const look = (): void => {
        const page = place.querySelector('.loading-screen');
        if (page && !isThere) {
            isThere = true;
            onPage();
        }
        const picture = page?.querySelector('.loading-picture.shown');
        if (picture) {
            // Loading takes the time of the browser: the picture may begin to come in much later than it was told to. Only what is painted counts.
            frame ??= requestAnimationFrame(() => {
                frame = undefined;
                if (Number(getComputedStyle(picture).opacity) < 1) {
                    look();
                }
                else {
                    end();
                }
            });
        }
        else if (isThere && !page) {
            // The match has begun already.
            end();
        }
    };
    const observer = new MutationObserver(look);
    const stop = (): void => {
        observer.disconnect();
        if (frame !== undefined) {
            cancelAnimationFrame(frame);
            frame = undefined;
        }
    };
    const end = (): void => {
        stop();
        onCovered();
    };
    observer.observe(place, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    look();
    return stop;
}
