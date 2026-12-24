import type { GameImage } from "../../life/ImageOutline";
interface Spot {
    readonly x: number;
    readonly y: number;
}
/** The lamp is somewhere in this share of the picture, from its top. */
const HEAD = 0.45;
/** Brightness of glass from 0 to 255, and how much darker than the brightest pixel it may be. */
const GLASS = 120;
const RANGE = 45;
/** Pixels between two lamps on one post. */
const APART = 6;
const LEAST_PIXELS = 3;
/** Finds the glass of the lamps in the picture of a street lamp: the brightest spots at its upper end. */
export function findBulbs({ x: left, y: top, width, height, imageData }: GameImage, getColor: (index: number) => number): Spot[] {
    const pixels: { x: number; y: number; light: number }[] = [];
    let first = height;
    for (let row = 0; row < height; row++) {
        for (let column = 0; column < width; column++) {
            const index = imageData[column + row * width];
            if (index) {
                first = Math.min(first, row);
                if (row < first + (height - first) * HEAD) {
                    const color = getColor(index);
                    pixels.push({ x: left + column, y: top + row, light: Math.min(color >> 16, (color >> 8) & 255) });
                }
            }
        }
    }
    const brightest = pixels.reduce((most, { light }) => Math.max(most, light), 0);
    const groups: { x: number; y: number }[][] = [];
    for (const pixel of brightest < GLASS ? [] : pixels.filter(({ light }) => light > brightest - RANGE).sort((a, b) => a.x - b.x)) {
        const group = groups[groups.length - 1];
        if (group && pixel.x - group[group.length - 1].x < APART) {
            group.push(pixel);
        }
        else {
            groups.push([pixel]);
        }
    }
    return groups.filter((group) => group.length >= LEAST_PIXELS).map((group) => ({ x: Math.round(mean(group, "x")), y: Math.round(mean(group, "y")) }));
}
function mean(spots: readonly Spot[], key: keyof Spot): number {
    return spots.reduce((sum, spot) => sum + spot[key], 0) / spots.length;
}
