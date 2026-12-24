import { describe, expect, test } from 'bun:test';
import { PieceShape } from '@/engine/vfx/core/pieces/PieceShape';
/** Two triangles for each of the six sides of a box. */
function buildBox(width: number, height: number, depth: number): number[] {
    const corners: number[] = [], size = [width, height, depth];
    for (let axis = 0; axis < 3; axis++) {
        const u = (axis + 1) % 3, v = (axis + 2) % 3;
        for (const end of [-1, 1]) {
            for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
                const corner = [0, 0, 0];
                corner[axis] = end * size[axis] / 2;
                corner[u] = a * size[u] / 2;
                corner[v] = b * size[v] / 2;
                corners.push(...corner);
            }
        }
    }
    return corners;
}
function buildWheel(radius: number, width: number, count = 24): number[] {
    const corners: number[] = [], at = (i: number) => [Math.cos(i / count * Math.PI * 2) * radius, Math.sin(i / count * Math.PI * 2) * radius];
    for (let i = 0; i < count; i++) {
        const [x, y] = at(i), [nextX, nextY] = at(i + 1);
        for (const z of [-width / 2, width / 2]) {
            corners.push(0, 0, z, x, y, z, nextX, nextY, z);
        }
        corners.push(x, y, -width / 2, nextX, nextY, -width / 2, nextX, nextY, width / 2, x, y, -width / 2, nextX, nextY, width / 2, x, y, width / 2);
    }
    return corners;
}
describe('PieceShape', () => {
    test('a box lies on its broad sides', () => {
        const { sides, roll, radius } = new PieceShape(buildBox(40, 10, 24));
        expect(roll).toBeUndefined();
        expect(radius).toBeCloseTo(Math.hypot(20, 5, 12), 3);
        expect(sides.map(({ height }) => Math.round(height))).toEqual([5, 5, 12, 12]);
        expect(Math.abs(sides[0].down.y)).toBeCloseTo(1, 5);
    });
    test('a wheel rolls around its axle and lies on its flat sides', () => {
        const { sides, roll } = new PieceShape(buildWheel(20, 8));
        expect(roll?.isWheel).toBeTrue();
        expect(roll?.axis.z).toBe(1);
        expect(sides.every(({ down }) => Math.abs(down.z) > 0.99)).toBeTrue();
    });
    test('corners that come again change nothing and need not be looked at', () => {
        const corners = buildWheel(17, 30), known = new Set<string>(), points: number[] = [];
        for (let i = 0; i < corners.length; i += 3) {
            const point = corners.slice(i, i + 3);
            if (!known.has(point.join())) {
                known.add(point.join());
                points.push(...point);
            }
        }
        expect(points.length * 4).toBeLessThan(corners.length);
        expect(JSON.stringify(new PieceShape(corners, points))).toBe(JSON.stringify(new PieceShape(corners)));
    });
});
