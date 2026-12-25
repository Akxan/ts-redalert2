import { describe, expect, test } from 'bun:test';
import { MinimapModel } from '@/engine/renderable/entity/map/MinimapModel';
import { EventType } from '@/game/event/EventType';
import { at, bomb, type Place, tileAt } from './breachKit';
import { hasGameFiles, type HeadlessMatch, startMatch } from './headlessMatch';

const MIDDLE = 48, RUBBLE = '#524a42', GRAVEL = '#73634a', CLEARED = '#947f5a', EDGE = '#312c29', BOULDER = '#000000';
/** A cliff from one side of the map to the other, and a boulder in front of it. */
const LAND = { size: MIDDLE, level: (x: number) => Number(x >= MIDDLE) * 4, overlays: [{ name: 'TROCK01', rx: 38, ry: MIDDLE }] };

/** The small map of the first player as the radar keeps it: what the match tells it, and nothing else, is painted again. */
function watch(match: HeadlessMatch): (place: Place) => string {
    const { game } = match, { tiles, tileOccupation } = game.map as any, player = game.getCombatants()[0];
    const model = new MinimapModel(tiles, tileOccupation, game.mapShroudTrait.getPlayerShroud(player), player, game.alliances, (game.rules.general as any).paradrop);
    model.computeAllColors();
    tileOccupation.onChange.subscribe(({ tiles: changed }: any) => model.updateColors(changed));
    game.events.subscribe((event: any) => event.type === EventType.TerrainBreach && model.updateColors(event.cells.flatMap(({ tile }: any) => [tile, ...tiles.getAllNeighbourTiles(tile)])));
    return (place) => model.getTileColor(tileAt(match, place));
}

describe.skipIf(!hasGameFiles)('small map of broken ground', () => {
    test('shows the slope, the way that comes of it and the walls beside it', async () => {
        const match = await startMatch('mp03t4.map', { breakableTerrain: true }, {}, LAND);
        match.reveal(0);
        const colorAt = watch(match), slope = at(MIDDLE, MIDDLE), before = [colorAt(at(40, MIDDLE)), colorAt(at(MIDDLE, MIDDLE - 6))];
        bomb(match, slope);
        match.step(1);
        expect(colorAt(slope)).toBe(RUBBLE);
        expect(colorAt(at(40, MIDDLE))).toBe(before[0]);
        [500, 500, 1000, 1000, 1000].forEach((power) => {
            bomb(match, slope, power);
            match.step(1);
        });
        expect(colorAt(slope)).toBe(CLEARED);
        expect(colorAt(at(MIDDLE + 4, MIDDLE))).toBe(GRAVEL);
        // Way in the middle, a dark side on the right and on the left.
        const across = Array.from({ length: 9 }, (_, i) => colorAt(at(MIDDLE, MIDDLE - 4 + i)));
        expect(across.slice(1, 8)).toEqual([EDGE, ...Array(5).fill(CLEARED), EDGE]);
        expect(colorAt(at(MIDDLE, MIDDLE - 6))).toBe(before[1]);
    }, 60000);
    test('loses its boulders, and says nothing about ground that nobody has seen', async () => {
        const match = await startMatch('mp03t4.map', { breakableTerrain: true }, {}, LAND), colorAt = watch(match), rock = at(38, MIDDLE);
        match.step(1);
        bomb(match, rock, 2000);
        bomb(match, at(MIDDLE, MIDDLE));
        match.step(1);
        expect(colorAt(at(MIDDLE, MIDDLE))).toBe('#000000');
        match.reveal(0);
        expect(colorAt(at(MIDDLE, MIDDLE))).toBe(RUBBLE);
        expect(colorAt(rock)).not.toBe(BOULDER);
    }, 60000);
});
