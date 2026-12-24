interface Point {
    x: number;
    y: number;
}
/** Tiles between the two bases at least, so that there is room for a battle. */
const LEAST_WAY = 26;
/** One of them has to lie clearly above the other in the picture: viewers choose their side with the words for up and down. */
const LEAST_SLOPE = 0.5;
/** Rows of tiles between them at most, or only one of them would be in view. */
const MOST_RISE = 78;
/** How far a place on the map lies to the right and down in the picture. A tile is twice as wide as high. */
const toPicture = ({ x, y }: Point): Point => ({ x: 2 * (x - y), y: x + y });
/**
 * Where the bases stand: at the nearest two starting places of a map that lie well above each other in the picture, or a bit
 * closer together.
 * @returns The upper one first, undefined if the map has only one
 */
export function findHomes(places: readonly Point[]): [Point, Point] | undefined {
    const pairs = places.flatMap((a, i) => places.slice(i + 1).map((b) => {
        const [from, to] = [a, b].map(toPicture), way = Math.hypot(a.x - b.x, a.y - b.y), rise = Math.abs(from.y - to.y);
        return { pair: from.y <= to.y ? [a, b] as [Point, Point] : [b, a] as [Point, Point], way, rise, isGood: way >= LEAST_WAY && rise >= LEAST_SLOPE * Math.abs(from.x - to.x) };
    }));
    const good = pairs.filter(({ isGood }) => isGood).sort((a, b) => a.way - b.way);
    const best = good[0] ?? pairs.sort((a, b) => b.rise - a.rise)[0];
    if (!best) {
        return undefined;
    }
    const { pair: [upper, lower], rise } = best, step = Math.max(0, 1 - MOST_RISE / rise) / 2;
    const approach = (from: Point, to: Point): Point => ({ x: Math.round(from.x + (to.x - from.x) * step), y: Math.round(from.y + (to.y - from.y) * step) });
    return [approach(upper, lower), approach(lower, upper)];
}
