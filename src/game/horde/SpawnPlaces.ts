import type { Tile } from '@/game/map/TileCollection';
import type { FlowField } from './FlowField';
/** The dead begin their way so many cells from the nearest house, if the map is large enough. */
const NEAREST = 38, FURTHEST = 85;
/** Of a smaller map this share of the longest way. */
const SMALL = 0.72;
/** They never come out of the ground nearer to a house than that, as the crow flies, unless there is no other place. */
const AWAY = 24;
/** Cells between two places of the same wave. */
const APART = 32;
const TRIES = 40;
type Random = (min: number, max: number) => number;
/** Picks the places where a wave comes out of the ground: far enough from all houses, each on another side of the map if there is one. */
export function findPlaces(flow: FlowField, houses: readonly { tile: Tile }[], count: number, isFree: (tile: Tile) => boolean, random: Random): Tile[] {
    const cells = [...flow.cells()], longest = cells.reduce((most, { way }) => Math.max(most, way), 0);
    const from = Math.min(NEAREST, longest * SMALL), to = Math.max(from + 1, Math.min(FURTHEST, longest));
    const possible = cells.filter(({ way }) => way >= from && way <= to).map(({ tile }) => tile), places: Tile[] = [];
    for (let i = 0; i < count && possible.length; i++) {
        let best: Tile | undefined, most = -Infinity;
        for (let k = 0; k < TRIES; k++) {
            const tile = possible[random(0, possible.length - 1)];
            const room = Math.min(AWAY, ...houses.map((house) => distance(house.tile, tile))) * 3 + Math.min(APART, ...places.map((place) => distance(place, tile))) + Number(isFree(tile));
            if (room > most) {
                most = room;
                best = tile;
            }
        }
        places.push(best!);
    }
    return places;
}
export const distance = (a: { rx: number; ry: number }, b: { rx: number; ry: number }): number => Math.sqrt((a.rx - b.rx) ** 2 + (a.ry - b.ry) ** 2);
