import type { Point } from './alarmPlaces';
interface Tile {
    readonly rx: number;
    readonly ry: number;
}
interface Strings {
    get(key: string, ...args: any[]): string;
}
/** Sides of the map as it lies on the radar, clockwise from the top. */
const NAMES = ['TS:Side:0', 'TS:Side:1', 'TS:Side:2', 'TS:Side:3', 'TS:Side:4', 'TS:Side:5', 'TS:Side:6', 'TS:Side:7'], SIDES = NAMES.length;
/** From so many sides on they come from everywhere. */
const ALL = 4;
/** Where the tiles stand on the radar, which shows them as wide as they are and half as high. */
const lay = ({ rx, ry }: Tile): Point => ({ x: rx - ry, y: (rx + ry) / 2 });
/** The side on which a place lies, seen from another one: 0 is the top of the radar, 2 the right. */
export function getSide(from: Tile, place: Tile): number {
    const a = lay(from), b = lay(place);
    return (Math.round(Math.atan2(b.x - a.x, a.y - b.y) / (2 * Math.PI) * SIDES) + SIDES) % SIDES;
}
/**
 * Where the player is at home: in the middle of his buildings, otherwise of his troops.
 * Whoever has lost everything, or only watches, looks at the match from where the others are.
 */
export function findHome(game: any, player?: any): Tile | undefined {
    const players = player?.isCombatant() ? [player] : game.getCombatants().filter(({ isHorde }: any) => !isHorde), buildings = players.flatMap((player) => [...player.buildings]).filter(({ wallTrait }: any) => !wallTrait), all = buildings.length ? buildings : players.flatMap((player) => player.getOwnedObjects());
    const middle = (key: 'rx' | 'ry') => all.reduce((sum: number, { tile }: any) => sum + tile[key], 0) / all.length;
    return all.length ? { rx: middle('rx'), ry: middle('ry') } : undefined;
}
/** "from the north and east" */
export function describeSides(strings: Strings, home: Tile, places: readonly Tile[]): string {
    const sides = [...new Set(places.map((place) => getSide(home, place)))].sort((a, b) => a - b), names = sides.map((side) => strings.get(NAMES[side]));
    if (sides.length >= ALL) {
        return strings.get('TS:FromAllSides');
    }
    const last = names.pop()!;
    return strings.get('TS:FromSide', names.length ? strings.get('TS:SideAnd', names.join(strings.get('TS:ListSeparator')), last) : last);
}
