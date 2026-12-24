const SCROLLABLE = /auto|scroll/;
/** True if something below the pointer still has a way to go in the direction of the wheel. */
function hasScrollableContent(event: WheelEvent): boolean {
    const isSideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    const delta = isSideways ? event.deltaX : event.deltaY;
    for (let element = event.target as Element | null; element instanceof Element; element = element.parentElement) {
        if (element === document.body || element === document.documentElement) {
            return false;
        }
        const style = getComputedStyle(element);
        if (SCROLLABLE.test(isSideways ? style.overflowX : style.overflowY)) {
            const position = isSideways ? element.scrollLeft : element.scrollTop;
            const range = isSideways ? element.scrollWidth - element.clientWidth : element.scrollHeight - element.clientHeight;
            // Positions are fractions of a pixel when the page is enlarged.
            if (delta < 0 ? position > 0 : position < range - 1) {
                return true;
            }
        }
    }
    return false;
}
/**
 * Keeps the wheel for the game and its lists. Otherwise the browser bounces the page, goes back in the history
 * on a sideways swipe or enlarges the page on a pinch.
 * @returns Ends it
 */
export function keepPageStill(): () => void {
    const handleWheel = (event: WheelEvent): void => {
        const isZoomOfPage = event.ctrlKey && !(event.target instanceof HTMLCanvasElement);
        if (event.cancelable && !isZoomOfPage && !hasScrollableContent(event)) {
            event.preventDefault();
        }
    };
    const options = { capture: true, passive: false };
    window.addEventListener('wheel', handleWheel, options);
    return () => window.removeEventListener('wheel', handleWheel, options);
}
