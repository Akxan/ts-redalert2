import { describe, expect, test } from "bun:test";
import { RosterLayout, TILE_GAP } from "@/gui/screen/game/component/hud/roster/RosterLayout";
import { fitCount, getHealthWidth } from "@/gui/screen/game/component/hud/roster/RosterTile";
/** A third of the battlefield on screens that are 1512 and 1280 wide. */
const WIDE = 448, NARROW = 370;
const getPlaces = (layout: RosterLayout): { x: number; y: number }[] => Array.from({ length: layout.count }, (_, index) => layout.getPlace(index));
describe("RosterLayout", () => {
    test("the tiles get smaller only when there are too many kinds", () => {
        const describeSize = (count: number, maxWidth: number): number[] => {
            const { size, columns, rows } = new RosterLayout(count, maxWidth);
            return [size.width, columns, rows];
        };
        expect([1, 6, 7, 12, 13, 24, 25, 60].map((count) => describeSize(count, WIDE))).toEqual([
            [62, 6, 1], [62, 6, 1], [62, 6, 2], [62, 6, 2], [52, 8, 2], [52, 8, 3], [42, 10, 3], [42, 10, 6],
        ]);
        expect(describeSize(11, NARROW)).toEqual([52, 6, 2]);
        expect(describeSize(4, 10)).toEqual([42, 1, 4]);
    });
    test("every tile has its own place above the corner, within the width", () => {
        for (const count of [1, 6, 7, 13, 25, 60]) {
            const layout = new RosterLayout(count, WIDE), { size: { width, height } } = layout, places = getPlaces(layout);
            expect(new Set(places.map(({ x, y }) => `${x} ${y}`)).size).toBe(count);
            expect(places[0]).toEqual({ x: 0, y: -height });
            expect(places.every(({ x, y }) => x >= 0 && x + width <= WIDE && y >= -layout.height && y + height <= 0)).toBe(true);
            expect(Math.min(...places.map(({ y }) => y))).toBe(-layout.height);
        }
    });
    test("another kind moves none of the others as long as the size stays", () => {
        expect(getPlaces(new RosterLayout(7, WIDE)).slice(0, 6)).toEqual(getPlaces(new RosterLayout(6, WIDE)));
    });
    test("covers the battlefield below the tiles and around them, and nothing else", () => {
        const layout = new RosterLayout(8, WIDE), { size: { width, height } } = layout, step = width + TILE_GAP;
        for (const { x, y } of getPlaces(layout)) {
            expect(layout.covers(x + width / 2, y + height / 2)).toBe(true);
        }
        // The narrow strips between the tiles, the command bar and the edge of the screen.
        expect([[-4, -10], [step - 1, -10], [10, -height - 1], [10, 4]].every(([x, y]) => layout.covers(x, y))).toBe(true);
        expect([[2 * step + 1, -height - 10], [6 * step + 1, -10], [10, -layout.height - TILE_GAP - 1]].some(([x, y]) => layout.covers(x, y))).toBe(false);
        expect(new RosterLayout(0, WIDE).covers(1, -1)).toBe(false);
    });
});
describe("numbers on a tile", () => {
    const getFonts = (texts: readonly [string, string], room: number): string[] => fitCount(texts, room).map(({ lettering: { font, scale } }) => font + scale);
    test("are as big as the room allows and never wider", () => {
        expect(getFonts(["", "12"], 52)).toEqual(["regular2", "regular2"]);
        const widths = (["1", "12", "120", "999"] as const).flatMap((count) => [52, 42, 32].map((room) => {
            const [, { x, width }] = fitCount([count, "/" + count], room);
            return x + width - room;
        }));
        expect(Math.max(...widths)).toBeLessThanOrEqual(0);
    });
    test("the bar is full only if nobody is hurt, and never empty", () => {
        const size = { width: 62, height: 50 };
        expect([1, 0.999, 0.5, 0.001].map((health) => getHealthWidth(size, health))).toEqual([54, 53, 27, 1]);
    });
});
