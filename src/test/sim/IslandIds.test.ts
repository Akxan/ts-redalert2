import { describe, expect, test } from 'bun:test';
import { Terrain } from '@/game/map/Terrain';

/** A field of tiles that are linked with their eight neighbours. "#" is blocked. */
function createGraph(...rows: string[]) {
    const nodes = new Map<string, { data: { islandId?: number }; neighbors: any[] }>();
    rows.forEach((row, y) => [...row].forEach((tile, x) => tile !== '#' && nodes.set(`${x},${y}`, { data: { islandId: 99 }, neighbors: [] })));
    nodes.forEach((node, key) => {
        const [x, y] = key.split(',').map(Number);
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const neighbor = (dx || dy) && nodes.get(`${x + dx},${y + dy}`);
                neighbor && node.neighbors.push(neighbor);
            }
        }
    });
    return nodes;
}

describe('Terrain islands', () => {
    test('numbers islands in the order of their first tile and looks at every tile once', () => {
        const rows = ['aaa##bb', 'aaa##b#', '##a####', '####ccc', 'dd##ccc'];
        const nodes = createGraph(...rows);
        let looks = 0;
        nodes.forEach((node) => {
            const { neighbors } = node;
            Object.defineProperty(node, 'neighbors', { get: () => (looks++, neighbors) });
        });
        Object.assign(Object.create(Terrain.prototype), { islands: new Map() }).computeIslandIds({ forEachNode: (visit: (node: unknown) => void) => nodes.forEach(visit) });
        const numbers = rows.map((row, y) => [...row].map((_, x) => nodes.get(`${x},${y}`)?.data.islandId ?? 0).join(''));
        expect(numbers).toEqual(['1110022', '1110020', '0010000', '0000333', '4400333']);
        expect(looks).toBe(nodes.size);
    });
});
