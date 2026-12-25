import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { coverLand, type LandGeometry } from '../../engine/view3d/ground/groundMesh';
import { ShroudPicture, type ShroudSource } from '../../engine/view3d/ground/ShroudPicture';
import { ShroudType } from '../../game/map/MapShroud';
const SIZE = 24;
const tiles = Array.from({ length: SIZE * SIZE }, (_, i) => ({ rx: i % SIZE, ry: Math.floor(i / SIZE), z: 0 }));
function createShroud(isSeen: (rx: number, ry: number) => boolean) {
    const listeners = new Set<() => void>(), source = {
        isSeen, tell: () => listeners.forEach((listener) => listener()),
        getShroudType: ({ rx, ry }: { rx: number; ry: number }) => source.isSeen(rx, ry) ? ShroudType.Explored : ShroudType.Unexplored,
        onChange: { subscribe: (listener: () => void) => void listeners.add(listener), unsubscribe: (listener: () => void) => void listeners.delete(listener) },
    };
    return source as ShroudSource & typeof source;
}
function createLand(cells: number): LandGeometry {
    const triangles: number[] = [], spans = new Map<number, readonly [number, number]>();
    for (let cell = 0; cell < cells; cell++) {
        // Every third cell has a ragged edge and more triangles.
        const start = triangles.length, count = cell % 3 ? 6 : 9;
        for (let i = 0; i < count; i++) {
            triangles.push(cell * 10 + i);
        }
        spans.set(cell, [start, count]);
    }
    const geometry = new THREE.BufferGeometry(), covered = new THREE.BufferGeometry();
    geometry.setIndex([...triangles]);
    covered.setIndex(geometry.index);
    return { geometry, covered, triangles, spans, hidden: new Set(), corners: new Map() };
}
function listCells({ index, drawRange }: THREE.BufferGeometry): number[] {
    const part = Array.from(index!.array).slice(drawRange.start, drawRange.start + drawRange.count);
    return [...new Set(part.map((vertex) => Math.floor(vertex / 10)))].sort((a, b) => a - b);
}
describe('land below the shroud', () => {
    test('counts the cells to the next seen one in all directions', () => {
        const picture = new ShroudPicture(SIZE, SIZE, tiles, createShroud((rx, ry) => (rx === 5 && ry === 7) || (rx === 20 && ry === 20)));
        for (const { rx, ry } of tiles) {
            const expected = Math.min(Math.max(Math.abs(rx - 5), Math.abs(ry - 7)), Math.max(Math.abs(rx - 20), Math.abs(ry - 20)));
            expect(picture.unseen[rx + ry * SIZE]).toBe(expected);
        }
    });
    test('nothing is dark on an open map, everything on a covered one', () => {
        expect(Math.max(...new ShroudPicture(SIZE, SIZE, tiles).unseen)).toBe(0);
        const picture = new ShroudPicture(SIZE, SIZE, tiles, createShroud(() => false));
        expect(Math.min(...picture.unseen)).toBeGreaterThan(20);
        expect(picture.isDark(300, 300, 1000)).toBe(true);
        expect(picture.isDark(-300, 300, 10)).toBe(false);
    });
    test('a large thing counts as seen earlier than a small one', () => {
        const picture = new ShroudPicture(SIZE, SIZE, tiles, createShroud((rx) => rx < 10));
        const x = 15.5 * 256, z = 10.5 * 256;
        expect(picture.isDark(x, z, 200)).toBe(true);
        expect(picture.isDark(x, z, 1200)).toBe(false);
        expect(picture.isDark(11.5 * 256, z, 10)).toBe(false);
    });
    test('uncovered ground is painted at once, covered ground until it has become dark', () => {
        const shroud = createShroud((rx) => rx < 4), picture = new ShroudPicture(SIZE, SIZE, tiles, shroud);
        let news = 0;
        picture.onChange = () => news++;
        shroud.isSeen = (rx) => rx < 12;
        shroud.tell();
        picture.update(0.1);
        expect(news).toBe(1);
        expect(picture.unseen[11]).toBe(0);
        for (let i = 0; i < 20; i++) {
            picture.update(0.1);
        }
        expect(news).toBe(1);
        shroud.isSeen = (rx) => rx < 4;
        shroud.tell();
        picture.update(0.1);
        expect(picture.unseen[11]).toBe(0);
        for (let i = 0; i < 20; i++) {
            picture.update(0.1);
        }
        expect(picture.unseen[11]).toBe(8);
    });
    test('land and curtain share all triangles without a gap', () => {
        const land = createLand(20), all = [...land.spans.keys()];
        for (const isHidden of [(i: number) => i % 4 === 1, () => true, (i: number) => i > 13, () => false]) {
            coverLand(land, isHidden);
            expect(listCells(land.geometry)).toEqual(all.filter((i) => !isHidden(i)));
            expect(listCells(land.covered)).toEqual(all.filter(isHidden));
            expect(Array.from(land.geometry.index!.array).sort((a, b) => a - b)).toEqual([...(land.triangles as number[])].sort((a, b) => a - b));
        }
    });
    test('nothing is sent while nothing changes', () => {
        const land = createLand(20);
        coverLand(land, (i) => i > 3);
        const { version } = land.geometry.index!;
        coverLand(land, (i) => i > 3);
        expect(land.geometry.index!.version).toBe(version);
    });
});
