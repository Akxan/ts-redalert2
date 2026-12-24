/** Scrolls a list until a row can be seen. Nothing around the list moves, as it would with `scrollIntoView`. */
export function showRow(area: HTMLElement, row: HTMLElement, isCentred = false): void {
    const frame = area.getBoundingClientRect(), rect = row.getBoundingClientRect(), scale = frame.height / area.offsetHeight || 1;
    const above = (rect.top - frame.top) / scale, below = (frame.bottom - rect.bottom) / scale;
    if (isCentred) {
        area.scrollTop += (above - below) / 2;
    }
    else if (above < 0) {
        area.scrollTop += above;
    }
    else if (below < 0) {
        area.scrollTop -= below;
    }
}
