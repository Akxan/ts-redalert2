import { expect, test } from 'bun:test';
import { NodeHeap } from '@/game/map/pathFinder/NodeHeap';

interface Scored {
    id: number;
    fScore: number;
    heapIndex: number;
}
/** How the heap has always compared. Two infinite scores are neither less nor more than each other nor the same: whoever is asked first moves. */
const compare = (a: Scored, b: Scored) => a.fScore - b.fScore;
class PlainHeap {
    readonly data: Scored[] = [];
    push(node: Scored): void {
        this.data.push(node);
        node.heapIndex = this.data.length - 1;
        this.up(node.heapIndex);
    }
    pop(): Scored | undefined {
        const first = this.data[0], last = this.data.pop();
        if (last && this.data.length) {
            this.data[0] = last;
            this.down(0);
        }
        return first;
    }
    updateItem(index: number): void {
        this.down(index);
        this.up(index);
    }
    private put(node: Scored, index: number): void {
        this.data[index] = node;
        node.heapIndex = index;
    }
    private up(index: number): void {
        const item = this.data[index];
        for (; index > 0; index = (index - 1) >> 1) {
            const parent = this.data[(index - 1) >> 1];
            if (compare(item, parent) >= 0) {
                break;
            }
            this.put(parent, index);
        }
        this.put(item, index);
    }
    private down(index: number): void {
        const { data } = this, item = data[index];
        while (index < data.length >> 1) {
            let next = index * 2 + 1;
            if (next + 1 < data.length && compare(data[next + 1], data[next]) < 0) {
                next++;
            }
            if (compare(data[next], item) >= 0) {
                break;
            }
            this.put(data[next], index);
            index = next;
        }
        this.put(item, index);
    }
}
test('the open nodes of a search leave the heap in the order in which they always did, also where a goal cannot be reached', () => {
    let seed = 7;
    const next = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (const unreachable of [0, 0.3, 1]) {
        const heap = new NodeHeap(), plain = new PlainHeap(), score = () => (next() < unreachable ? Infinity : Math.floor(next() * 40) / 4);
        const orders: number[][] = [[], []];
        for (let i = 0; i < 3000; i++) {
            const kind = next();
            if (kind < 0.5 || !plain.data.length) {
                const fScore = score();
                heap.push({ id: i, fScore, heapIndex: -1 } as Scored);
                plain.push({ id: i, fScore, heapIndex: -1 });
            }
            else if (kind < 0.75) {
                const index = Math.floor(next() * plain.data.length), fScore = score(), mine = (heap as any).data[index] as Scored;
                expect(mine.id).toBe(plain.data[index].id);
                mine.fScore = plain.data[index].fScore = fScore;
                heap.updateItem(index);
                plain.updateItem(index);
            }
            else {
                orders[0].push((heap.pop() as Scored).id);
                orders[1].push(plain.pop()!.id);
            }
        }
        expect(orders[0]).toEqual(orders[1]);
        expect((heap as any).data.map(({ heapIndex }: Scored) => heapIndex)).toEqual(plain.data.map((_, i) => i));
    }
});
