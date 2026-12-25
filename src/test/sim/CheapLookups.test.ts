import { describe, expect, test } from 'bun:test';
import { Box2, Vector2 } from 'three';
import { ObjectArt } from '@/game/art/ObjectArt';
import { MapBounds } from '@/game/map/MapBounds';
import { rectContainsPoint } from '@/util/geometry';

/** The way it was written before: three's box. */
function boxContains(rect: { x: number; y: number; width: number; height: number }, point: { x: number; y: number }) {
    return new Box2(new Vector2(rect.x, rect.y), new Vector2(rect.x + rect.width, rect.y + rect.height)).containsPoint(new Vector2(point.x, point.y));
}

describe('what the rules look up for every tile and building', () => {
    test('a point is within a rectangle exactly when three\'s box says so', () => {
        const values = [-3, -1, -0.5, 0, 0.1, 0.2, 0.30000000000000004, 1, 2, 2.5, 7, Number.NaN];
        let different = 0;
        for (const x of values) {
            for (const width of values) {
                const rect = { x, y: 0.1, width, height: 0.2 };
                for (const pointX of values) {
                    for (const pointY of values) {
                        const point = { x: pointX, y: pointY };
                        different += Number(rectContainsPoint(rect, point) !== boxContains(rect, point));
                    }
                }
            }
        }
        expect(different).toBe(0);
    });
    test('a tile is within the bounds of the map up to and including the last one, a raised one further up', () => {
        const bounds = Object.create(MapBounds.prototype) as any;
        bounds.mapBuildableSize = { x: 4, y: 10, width: 6, height: 8 };
        let different = 0;
        for (let dx = 0; dx < 14; dx++) {
            for (let dy = 0; dy < 26; dy++) {
                for (let z = 0; z < 5; z++) {
                    different += Number(bounds.isWithinBounds({ dx, dy, z }) !== boxContains(bounds.mapBuildableSize, { x: dx, y: dy - z }));
                }
            }
        }
        expect(different).toBe(0);
    });
    test('the size of a foundation is read from its text once, and again when there is another text', () => {
        let text = '3x2';
        const art = Object.create(ObjectArt.prototype) as any;
        art.art = { getString: () => text };
        let parsed = 0;
        const parseInt = globalThis.parseInt;
        globalThis.parseInt = ((value: string, radix?: number) => (parsed++, parseInt(value, radix))) as typeof parseInt;
        try {
            const first = art.foundation;
            for (let i = 0; i < 50; i++) {
                expect(art.foundation).toEqual({ width: 3, height: 2 });
            }
            expect(parsed).toBe(2);
            // Everybody gets a size of their own, as before: writing into one changes no other
            first.width = 9;
            expect(art.foundation.width).toBe(3);
            text = '5x4';
            expect(art.foundation).toEqual({ width: 5, height: 4 });
        }
        finally {
            globalThis.parseInt = parseInt;
        }
    });
});
