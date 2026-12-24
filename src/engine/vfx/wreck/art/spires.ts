import type { SourceImage } from "../cut/imageCut";
/** Pixels, shorter ones are not worth it. */
const LEAST_HEIGHT = 11;
/** Height compared to its width. */
const LEAST_SHAPE = 0.95;
/** Added to its width, or a single pixel would make a better spire than a chimney. */
const HANDICAP = 3;
/** Share of the picture, and never more than so many pixels. */
const WIDEST = 0.4;
const MOST_WIDTH = 60;
/** Share of the picture below its tip that is part of it at most, or it would be a wing of the building. */
const MOST_HEIGHT = 0.7;
/** It has a body when it gets hardly wider in the lowest part of it. */
const BODY_START = 0.7;
const BODY_GROWTH = 1.15;
const MAX_SPIRES = 4;
const MAX_TRIES = 60;
/** A narrow part of a picture that sticks out of the outline of a building: a chimney, a mast, a steeple, a statue. In pixels. */
export interface Spire {
    /** First and last column. */
    left: number;
    right: number;
    /** Row of its tip, and the last row before it goes over into the rest. */
    top: number;
    foot: number;
}
export function findSpires({ width, height, imageData }: SourceImage): Spire[] {
    const tops = Array.from({ length: width }, (_, column) => {
        let row = 0;
        while (row < height && !imageData[column + row * width]) {
            row++;
        }
        return row;
    });
    /** The same, but without all columns that have been looked at. */
    const rest = tops.slice();
    const spires: Spire[] = [];
    for (let n = 0; n < MAX_TRIES && spires.length < MAX_SPIRES; n++) {
        const tip = rest.indexOf(Math.min(...rest));
        const spire = measureSpire(tops, tip, height);
        const { left, right, top, foot } = spire;
        rest.fill(height, left, right + 1);
        if (foot - top + 1 >= LEAST_HEIGHT && foot - top < (height - top) * MOST_HEIGHT && getShape(spire) >= LEAST_SHAPE) {
            spires.push(spire);
            // Others are measured in the outline without it.
            tops.fill(foot + 1, left, right + 1);
        }
    }
    return spires;
}
/** Goes down from a tip to the end of the last slender body, and on as long as that makes it more slender. */
function measureSpire(tops: readonly number[], tip: number, height: number): Spire {
    const top = tops[tip];
    const widest = Math.min(MOST_WIDTH, tops.length * WIDEST);
    const widths: number[] = [];
    let left = tip;
    let right = tip;
    let best = { left, right, top, foot: top };
    for (let foot = top; foot < height; foot++) {
        while (left > 0 && tops[left - 1] <= foot) {
            left--;
        }
        while (right < tops.length - 1 && tops[right + 1] <= foot) {
            right++;
        }
        const spire = { left, right, top, foot };
        const width = right - left + 1;
        widths.push(width);
        if (width > widest) {
            break;
        }
        const isBody = getShape(spire) >= LEAST_SHAPE && width <= widths[Math.floor((foot - top) * BODY_START)] * BODY_GROWTH;
        if (isBody || getShape(spire) >= getShape(best)) {
            best = spire;
        }
    }
    return best;
}
function getShape({ left, right, top, foot }: Spire): number {
    return (foot - top + 1) / (right - left + 1 + HANDICAP);
}
