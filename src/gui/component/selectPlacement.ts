export interface Span {
    top: number;
    bottom: number;
}
export interface LayerPlacement {
    up: boolean;
    maxHeight: number;
}
const LAYER_MAX_HEIGHT = 264;
const LAYER_MIN_HEIGHT = 80;
/** Opens the option layer downwards, or upwards when it does not fit and there is more room above. */
export function placeLayer(field: Span, bounds: Span, contentHeight: number): LayerPlacement {
    const wanted = Math.min(contentHeight, LAYER_MAX_HEIGHT);
    const below = bounds.bottom - field.bottom;
    const above = field.top - bounds.top;
    const up = wanted > below && above > below;
    const room = Math.floor(up ? above : below);
    return { up, maxHeight: Math.min(wanted, Math.max(room, LAYER_MIN_HEIGHT)) };
}
/** The part of the page in which a child of this element stays visible, in client coordinates. */
export function getVisibleSpan(element: Element): Span {
    let top = 0;
    let bottom = document.documentElement.clientHeight;
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        if (getComputedStyle(parent).overflowY !== 'visible') {
            const rect = parent.getBoundingClientRect();
            top = Math.max(top, rect.top);
            bottom = Math.min(bottom, rect.bottom);
        }
    }
    return { top, bottom };
}
