import { describe, expect, test } from 'bun:test';
import { PathFinder } from '@/game/map/pathFinder/PathFinder';
import { Graph, GraphNode } from '@/util/Graph';

interface Place {
    x: number;
    y: number;
}
type Node = GraphNode<Place>;
interface Options {
    bestEffort?: boolean;
    maxExpandedNodes?: number;
    excludedNodes?: (place: Place) => boolean;
}
/** A source of numbers of its own, so that a run can be repeated. */
function createRandom(seed: number) {
    return (count: number) => {
        seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
        return (seed >> 8) % count;
    };
}
function getDistance(a: Node, b: Node) {
    const dx = Math.abs(a.data.x - b.data.x);
    const dy = Math.abs(a.data.y - b.data.y);
    return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
}
const getDirection = (a: Node, b: Node) => (a.data.x - b.data.x) * 4096 + a.data.y - b.data.y;

/** The search as it was written before, with an object for every node and a question about every neighbour. All players have to agree with it. */
function searchPlainly(graph: Graph<Place>, fromId: string, toId: string, { bestEffort, maxExpandedNodes, excludedNodes }: Options): Node[] {
    const fromNode = graph.getNode(fromId)!;
    const toNode = graph.getNode(toId)!;
    const heap: any[] = [];
    const put = (state: any, index: number) => {
        heap[index] = state;
        state.index = index;
    };
    const up = (index: number) => {
        const state = heap[index];
        while (index > 0) {
            const parent = (index - 1) >> 1;
            if (state.score - heap[parent].score >= 0) {
                break;
            }
            put(heap[parent], index);
            index = parent;
        }
        put(state, index);
    };
    const down = (index: number) => {
        const state = heap[index];
        while (index < heap.length >> 1) {
            let child = 1 + (index << 1);
            if (child + 1 < heap.length && heap[child + 1].score - heap[child].score < 0) {
                child++;
            }
            if (heap[child].score - state.score >= 0) {
                break;
            }
            put(heap[child], index);
            index = child;
        }
        put(state, index);
    };
    const createState = (node: Node) => ({ node, parent: undefined, score: Infinity, distance: Infinity, isClosed: false, index: -1, direction: undefined } as any);
    const getPath = (state: any) => {
        const path: Node[] = [];
        for (let current = state; current; current = current.parent) {
            path.push(current.node);
        }
        return path;
    };
    const isExcluded = (node: Node) => !!excludedNodes?.(node.data);
    if (fromNode === toNode || (isExcluded(toNode) && [...fromNode.neighbors].includes(toNode))) {
        return [];
    }
    const start = createState(fromNode);
    const states = new Map([[fromNode, start]]);
    start.score = isExcluded(toNode) ? Infinity : getDistance(fromNode, toNode);
    start.distance = 0;
    put(start, 0);
    let best = start;
    let count = 0;
    while (heap.length) {
        const current = heap[0];
        const last = heap.pop();
        if (heap.length) {
            put(last, 0);
            down(0);
        }
        if (current.node === toNode) {
            return getPath(current);
        }
        if (++count > (maxExpandedNodes || Infinity)) {
            break;
        }
        current.isClosed = true;
        for (const node of current.node.neighbors) {
            let state = states.get(node);
            if (!state) {
                states.set(node, state = createState(node));
                heap.push(state);
                up(heap.length - 1);
            }
            const distance = isExcluded(node) ? Infinity : current.distance + getDistance(current.node, node);
            if (state.isClosed || distance >= state.distance) {
                continue;
            }
            state.parent = current;
            state.distance = distance;
            state.direction = getDirection(current.node, node);
            const estimate = getDistance(node, toNode) + (state.direction === current.direction ? 0 : 0.2);
            state.score = isExcluded(toNode) ? Infinity : distance + estimate;
            if (state.score - state.distance < best.score - best.distance) {
                best = state;
            }
            const { index } = state;
            down(index);
            up(index);
        }
    }
    return bestEffort ? getPath(best) : [];
}
function createField(size: number, walls: number, random: (count: number) => number) {
    const graph = new Graph<Place>();
    for (let x = 0; x < size; x++) {
        for (let y = 0; y < size; y++) {
            if (random(100) >= walls) {
                graph.addNode(x + '_' + y, { x, y });
            }
        }
    }
    const steps = [[1, 0], [1, 1], [0, 1], [-1, 1]];
    for (let i = random(4); steps.length; i = random(4)) {
        const [step] = steps.splice(i % steps.length, 1);
        graph.forEachNode((node) => {
            const other = graph.getNode(node.data.x + step[0] + '_' + (node.data.y + step[1]));
            if (other) {
                node.addLink(other);
            }
        });
    }
    return graph;
}
const getIds = (path: Node[]) => path.length < 2 ? '' : path.map(({ id }) => id).join(' ');

describe('the search for a way', () => {
    test('finds the same ways as with an object for every node', () => {
        let different = 0;
        const kinds = { none: 0, short: 0, long: 0 };
        for (let seed = 1; seed <= 60; seed++) {
            const random = createRandom(seed);
            const size = 6 + random(30);
            const graph = createField(size, random(45), random);
            const ids: string[] = [];
            graph.forEachNode(({ id }) => ids.push(id));
            for (let i = 0; i < 40; i++) {
                const from = ids[random(ids.length)];
                const to = ids[random(ids.length)];
                const blocked = new Set(Array.from({ length: random(3) * random(size * size) >> 1 }, () => ids[random(ids.length)]));
                if (random(3) > 0) {
                    blocked.delete(to);
                }
                // A closed ring around the target
                if (random(6) === 0) {
                    graph.getNode(to)!.neighbors.forEach(({ id }) => blocked.add(id));
                }
                const questions = new Map<Place, number>();
                const options: Options = {
                    bestEffort: [true, false, undefined][random(3)],
                    maxExpandedNodes: [undefined, 15, 300, 500][random(4)],
                };
                const isBlocked = ({ x, y }: Place) => blocked.has(x + '_' + y);
                const excludedNodes = blocked.size ? isBlocked : undefined;
                const way = getIds(new PathFinder(graph as any, {
                    ...options,
                    distance: getDistance,
                    direction: getDirection,
                    turnPenalty: 0.2,
                    excludedNodes: excludedNodes && ((place) => (questions.set(place, (questions.get(place) ?? 0) + 1), isBlocked(place))),
                }).find(from, to));
                different += Number(way !== getIds(searchPlainly(graph, from, to, { ...options, excludedNodes })));
                kinds[way ? (way.split(' ').length > 12 ? 'long' : 'short') : 'none']++;
                // The target is asked about once more, before the first step
                expect(Math.max(0, ...questions.values())).toBeLessThanOrEqual(2);
            }
        }
        expect(different).toBe(0);
        expect(Math.min(kinds.none, kinds.short, kinds.long)).toBeGreaterThan(100);
    });
    test('does not take a step towards an excluded node, nor through a closed ring', () => {
        const graph = createField(60, 0, createRandom(1));
        let steps = 0;
        const find = (excludedNodes: (place: Place) => boolean) => {
            steps = 0;
            return new PathFinder(graph as any, {
                bestEffort: true,
                distance: (from, to) => (steps++, getDistance(from, to)),
                direction: getDirection,
                excludedNodes,
            }).find('1_1', '50_50');
        };
        expect(find(({ x, y }) => x === 50 && y === 50)).toEqual([]);
        expect(steps).toBe(0);
        // Whoever stands in the ring keeps all others out, and the rest of the field is not searched for a gap
        const isInRing = ({ x, y }: Place) => Math.max(Math.abs(x - 1), Math.abs(y - 1)) === 3;
        expect(find(isInRing).length).toBeLessThan(2);
        expect(steps).toBeLessThan(400);
    });
    test('forgets a link that was cut and lists a new one last', () => {
        const graph = new Graph<Place>();
        const [a, b, c] = ['a', 'b', 'c'].map((id, x) => graph.addNode(id, { x, y: 0 }));
        a.addLink(b);
        a.addLink(c);
        a.addLink(b);
        expect(a.neighbors).toEqual([b, c]);
        a.removeLink(b);
        expect(b.neighbors).toEqual([]);
        a.addLink(b);
        expect(a.neighbors).toEqual([c, b]);
        b.addLink(b);
        graph.removeNode('b');
        expect(a.neighbors).toEqual([c]);
        expect(b.neighbors).toEqual([]);
        expect(graph.getNodeCount()).toBe(2);
    });
});
