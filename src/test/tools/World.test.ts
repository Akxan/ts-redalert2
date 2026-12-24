import { expect, test } from 'bun:test';
import { LandType } from '@/game/type/LandType';
import { findNamedIndex } from '@/tools/world/createMatch';
import { findSight, type SightTile } from '@/tools/world/sights';
/** A meadow without anything on it. */
function createMeadow(size: number): SightTile[] {
    return Array.from({ length: size * size }, (_, i) => ({ rx: i % size, ry: Math.floor(i / size), z: 0, landType: LandType.Clear }));
}
const isNear = (place: { rx: number; ry: number } | undefined, rx: number, ry: number, reach: number) => !!place && Math.abs(place.rx - rx) <= reach && Math.abs(place.ry - ry) <= reach;
test('the first country or colour that the rules know counts, whatever its spelling', () => {
    const colors = ['Gold', 'DarkBlue', 'Red'];
    expect(findNamedIndex(colors, ['darkblue', 'Red'])).toBe(1);
    expect(findNamedIndex(colors, ['Pink', 'RED'])).toBe(2);
    expect(findNamedIndex(colors, ['Pink'])).toBe(0);
});
test('the first look goes to where most different things stand close together', () => {
    const tiles = createMeadow(60), at = (rx: number, ry: number) => tiles[ry * 60 + rx];
    // A river in the west, a wood in the north, and a village at a bridge over the river.
    tiles.filter(({ rx }) => rx >= 20 && rx < 24).forEach((tile) => tile.landType = LandType.Water);
    const wood = Array.from({ length: 80 }, (_, i) => at(40 + i % 10, 6 + Math.floor(i / 10))), village = [at(27, 40), at(28, 43), at(18, 41)];
    const place = findSight({ tiles, isInside: () => true, hasBridge: ({ rx, ry }) => rx >= 20 && rx < 24 && ry === 41, trees: wood, buildings: village });
    expect(isNear(place, 22, 41, 9)).toBe(true);
});
test('the edge of the map is no sight, and a map without room for one has none', () => {
    const tiles = createMeadow(60), isInside = ({ rx, ry }: SightTile) => rx > 11 && ry > 11, nothing = { hasBridge: () => false, buildings: [] };
    const place = findSight({ tiles, isInside, trees: [tiles[0], tiles[1]], ...nothing })!;
    expect(Math.min(place.rx, place.ry)).toBeGreaterThan(17);
    expect(findSight({ tiles: createMeadow(10), isInside: () => true, trees: [], ...nothing })).toBeUndefined();
});
