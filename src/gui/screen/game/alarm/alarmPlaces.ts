export interface Point {
    x: number;
    y: number;
}
export interface Size {
    width: number;
    height: number;
}
export interface Rect extends Point, Size {
}
/** No place needs more steps aside. */
const MOST_STEPS = 6;
export function overlap(a: Rect, b: Rect): boolean {
    return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}
export function shrink({ x, y, width, height }: Rect, by: number): Rect {
    return { x: x + by, y: y + by, width: Math.max(0, width - 2 * by), height: Math.max(0, height - 2 * by) };
}
export function contains({ x, y, width, height }: Rect, point: Point): boolean {
    return point.x >= x && point.y >= y && point.x < x + width && point.y < y + height;
}
const isInside = (inner: Rect, outer: Rect): boolean =>
    inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;
/**
 * Upper left corner of a sign at the edge of the view that lies on the way to a place out of sight.
 * @param obstacles What the sign must not cover. It goes around them if there is room.
 */
export function placeAtEdge(target: Point, view: Rect, size: Size, obstacles: readonly Rect[]): Point {
    const middle = { x: view.x + view.width / 2, y: view.y + view.height / 2 };
    const reachX = Math.max(0, (view.width - size.width) / 2), reachY = Math.max(0, (view.height - size.height) / 2);
    const wayX = target.x - middle.x, wayY = target.y - middle.y;
    const share = Math.min(1, wayX ? reachX / Math.abs(wayX) : 1, wayY ? reachY / Math.abs(wayY) : 1);
    let sign: Rect = { ...size, x: middle.x + wayX * share - size.width / 2, y: middle.y + wayY * share - size.height / 2 };
    const wanted = sign;
    for (let i = 0; i < MOST_STEPS; i++) {
        const obstacle = obstacles.find((other) => overlap(sign, other));
        if (!obstacle) {
            return { x: sign.x, y: sign.y };
        }
        const next = getWaysAround(sign, obstacle)
            .filter((place) => isInside(place, view) && !obstacles.some((other) => overlap(place, other)))
            .sort((a, b) => getDistance(a, wanted) - getDistance(b, wanted))[0] ??
            getWaysAround(sign, obstacle).filter((place) => isInside(place, view)).sort((a, b) => getDistance(a, wanted) - getDistance(b, wanted))[0];
        if (!next) {
            break;
        }
        sign = next;
    }
    return { x: sign.x, y: sign.y };
}
const getDistance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
function getWaysAround(sign: Rect, { x, y, width, height }: Rect): Rect[] {
    return [
        { ...sign, x: x - sign.width },
        { ...sign, x: x + width },
        { ...sign, y: y - sign.height },
        { ...sign, y: y + height },
    ];
}
/** From the middle of a rectangle to its edge in one direction. */
export function getRimDistance({ width, height }: Size, angle: number): number {
    const cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle));
    return Math.min(cos > 1e-6 ? width / 2 / cos : Infinity, sin > 1e-6 ? height / 2 / sin : Infinity);
}
