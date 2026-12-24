import { CLOSED, EXCLUDED, SearchStatePool } from './SearchStatePool';
interface PathFinderOptions {
    bestEffort?: boolean;
    maxExpandedNodes?: number;
    /** From one node to another, on a free field: how far a step is, and how far the target is at least. */
    distance?: (from: any, to: any) => number;
    /** A number for the direction of a step. */
    direction?: (from: any, to: any) => number;
    /** What a step in another direction than the last one adds to the estimate. */
    turnPenalty?: number;
    /** Asked at most once per node. */
    excludedNodes?: (data: any) => boolean;
}
interface Graph {
    getNode(id: string): any;
    getNodeCount(): number;
}
const NO_DIRECTION = 0x7fffffff;
const NONE = -1;
const states = new SearchStatePool();
let searchCount = 0;
export class PathFinder {
    private readonly bestEffort: boolean | undefined;
    private readonly maxExpandedNodes: number;
    private readonly distance: (from: any, to: any) => number;
    private readonly direction: (from: any, to: any) => number;
    private readonly turnPenalty: number;
    private readonly excludedNodes?: (data: any) => boolean;
    private readonly graph: Graph;
    constructor(graph: Graph, options: PathFinderOptions = {}) {
        // 完善模拟层逻辑：bestEffort has no default; maxExpandedNodes uses || (not ??).
        this.bestEffort = options.bestEffort;
        this.maxExpandedNodes = options.maxExpandedNodes || Number.POSITIVE_INFINITY;
        this.distance = options.distance ?? (() => 1);
        this.direction = options.direction ?? (() => 0);
        this.turnPenalty = options.turnPenalty ?? 0;
        this.excludedNodes = options.excludedNodes;
        this.graph = graph;
    }
    private reconstructPath(state: number): any[] {
        const { nodes, parents } = states;
        const path = [];
        for (let i = state; i !== NONE; i = parents[i]) {
            path.push(nodes[i]);
        }
        return path;
    }
    /** The nodes of the way, the last one first. Less than two of them mean that there is none. */
    find(fromId: string, toId: string): any[] {
        const fromNode = this.graph.getNode(fromId);
        if (!fromNode) {
            throw new Error(`fromId is not defined in this graph: ${fromId}`);
        }
        const toNode = this.graph.getNode(toId);
        if (!toNode) {
            throw new Error(`toId is not defined in this graph: ${toId}`);
        }
        const { bestEffort, maxExpandedNodes, distance: getDistance, direction: getDirection, turnPenalty, excludedNodes } = this;
        // No way leads to an excluded node, and what is found while looking for one is no way either
        if (fromNode === toNode || excludedNodes?.(toNode.data)) {
            return [];
        }
        const { nodes, parents, distances, scores, directions, marks, openStates } = states.reserve(this.graph.getNodeCount());
        const search = ++searchCount;
        let count = 1;
        fromNode.search = search;
        fromNode.searchIndex = 0;
        nodes[0] = fromNode;
        parents[0] = NONE;
        distances[0] = 0;
        scores[0] = getDistance(fromNode, toNode);
        directions[0] = NO_DIRECTION;
        openStates.push(0, scores[0]);
        let bestState = 0;
        let result = NONE;
        let expandedCount = 0;
        while (openStates.length > 0) {
            const current = openStates.pop();
            const currentNode = nodes[current];
            if (currentNode === toNode) {
                bestState = NONE;
                result = current;
                break;
            }
            if (++expandedCount > maxExpandedNodes) {
                break;
            }
            const distance = distances[current];
            const isExcluded = distance === Number.POSITIVE_INFINITY;
            // From here on there is nothing but excluded nodes and what lies behind them, and nobody gets any further. Only whether the
            // target is there as well has to be found out, or whether it is met before too many nodes were looked at
            if (isExcluded && (!bestEffort || maxExpandedNodes === Number.POSITIVE_INFINITY)) {
                if (!bestEffort || this.isBehind(currentNode, toNode, search)) {
                    bestState = NONE;
                }
                break;
            }
            marks[current] = CLOSED;
            const currentDirection = directions[current];
            const { neighbors } = currentNode;
            for (let i = 0; i < neighbors.length; i++) {
                const neighbor = neighbors[i];
                const isNew = neighbor.search !== search;
                let state = neighbor.searchIndex;
                if (isNew) {
                    state = count++;
                    neighbor.search = search;
                    neighbor.searchIndex = state;
                    nodes[state] = neighbor;
                    if (isExcluded || excludedNodes?.(neighbor.data)) {
                        marks[state] = EXCLUDED;
                        parents[state] = NONE;
                        distances[state] = Number.POSITIVE_INFINITY;
                        openStates.push(state, Number.POSITIVE_INFINITY);
                        continue;
                    }
                    marks[state] = 0;
                }
                else if (marks[state] !== 0) {
                    continue;
                }
                const newDistance = distance + getDistance(currentNode, neighbor);
                if (!isNew && newDistance >= distances[state]) {
                    continue;
                }
                const direction = getDirection(currentNode, neighbor);
                let estimate = getDistance(neighbor, toNode);
                if (direction !== currentDirection) {
                    estimate += turnPenalty;
                }
                const score = newDistance + estimate;
                parents[state] = current;
                distances[state] = newDistance;
                scores[state] = score;
                directions[state] = direction;
                if (score - newDistance < scores[bestState] - distances[bestState]) {
                    bestState = state;
                }
                if (isNew) {
                    openStates.push(state, score);
                }
                else {
                    openStates.update(state, score);
                }
            }
        }
        if (result === NONE && bestEffort) {
            result = bestState;
        }
        const path = this.reconstructPath(result);
        states.release(count);
        return path;
    }
    /** Whether the target is one of the nodes that are left, or linked to them. */
    private isBehind(node: any, toNode: any, search: number): boolean {
        const waiting = [node];
        for (const state of states.openStates.getStates()) {
            waiting.push(states.nodes[state]);
        }
        while (waiting.length) {
            const current = waiting.pop();
            if (current === toNode) {
                return true;
            }
            for (const neighbor of current.neighbors) {
                if (neighbor.search !== search) {
                    neighbor.search = search;
                    waiting.push(neighbor);
                }
            }
        }
        return false;
    }
}
