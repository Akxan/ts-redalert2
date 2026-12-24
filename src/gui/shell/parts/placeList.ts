export interface Rect {
    left: number;
    top: number;
    width: number;
    height: number;
}
interface Size {
    width: number;
    height: number;
}
/** Between the button and its list. */
const GAP = 3;
/** To the edge of the page. */
const MARGIN = 8;
/** Where the open list of a select stands: below its button, or above it if it does not fit there and has more room above. */
export function placeList(button: Rect, list: Size, page: Size): { left: number; top: number; maxHeight: number } {
    const below = page.height - button.top - button.height - GAP - MARGIN, above = button.top - GAP - MARGIN;
    const isAbove = below < list.height && above > below, maxHeight = Math.max(40, isAbove ? above : below);
    return {
        left: Math.max(MARGIN, Math.min(button.left, page.width - list.width - MARGIN)),
        top: isAbove ? button.top - GAP - Math.min(list.height, maxHeight) : button.top + button.height + GAP,
        maxHeight,
    };
}
