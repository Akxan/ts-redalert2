import type { Tile } from '@/game/map/TileCollection';
import { SpeedType } from '@/game/type/SpeedType';
import type { GraphNode } from '@/util/Graph';
/** Length of a step over the side and over the corner of a cell. */
const STRAIGHT = 5, ACROSS = 7;
/** Steps are counted like this, so ten cells straight on are 50. */
export const CELL = STRAIGHT;
type Node = GraphNode<{ tile: Tile; onBridge?: unknown }>;
export interface Stop {
    readonly tile: Tile;
    readonly onBridge: boolean;
}
/** Something the dead want to reach, and how much further away it seems than it is. */
export interface Goal {
    readonly object: any;
    readonly handicap: number;
}
interface Ways {
    readonly length: Map<Node, number>;
    readonly goal: Map<Node, any>;
}
/**
 * The way to the nearest goal from every cell of the map, worked out once for all who walk on foot: some hundred of them
 * together cost less than ten that look for a way of their own.
 */
export class FlowField {
    private ways: Ways = { length: new Map(), goal: new Map() };
    constructor(private readonly map: any) { }
    get isEmpty(): boolean {
        return !this.ways.length.size;
    }
    /** All at once: the net of ways may be another one in the next tick. */
    update(goals: readonly Goal[]): void {
        const { map } = this, graph = map.terrain.computePassabilityGraph(SpeedType.Foot, true), length = new Map<Node, number>(), goal = new Map<Node, any>();
        // Lists of cells by the length of their way, which grows by five or seven at a time.
        const rows: Node[][] = [];
        const reach = (node: Node, way: number, object: any): void => {
            const known = length.get(node);
            // Of two goals at the same distance the older one counts, in whatever order the cells are looked at.
            if (known === undefined || way < known || way === known && object.id < goal.get(node).id) {
                length.set(node, way);
                goal.set(node, object);
                (rows[way] ??= []).push(node);
            }
        };
        for (const { object, handicap } of goals) {
            for (const node of this.findFeet(object, graph)) {
                reach(node, handicap, object);
            }
        }
        for (let way = 0; way < rows.length; way++) {
            for (const node of rows[way] ?? []) {
                if (length.get(node) !== way) {
                    continue;
                }
                const object = goal.get(node), { rx, ry } = node.data.tile;
                for (const next of node.neighbors as Iterable<Node>) {
                    const { tile } = next.data;
                    reach(next, way + (tile.rx === rx || tile.ry === ry ? STRAIGHT : ACROSS), object);
                }
            }
        }
        this.ways = { length, goal };
    }
    /** Cells to the nearest goal, nothing where there is no way to any. */
    measure(tile: Tile, onBridge: boolean): number | undefined {
        const node = this.find(tile, onBridge), way = node && this.ways.length.get(node);
        return way === undefined ? undefined : way / CELL;
    }
    /** What the way from here leads to. */
    findGoal(tile: Tile, onBridge: boolean): any {
        const node = this.find(tile, onBridge);
        return node && this.ways.goal.get(node);
    }
    /** The cell on the way that is so many steps ahead. */
    follow(tile: Tile, onBridge: boolean, steps: number): Stop | undefined {
        const { length } = this.ways;
        let node = this.find(tile, onBridge);
        if (!node || !length.has(node)) {
            return undefined;
        }
        for (let i = 0; i < steps; i++) {
            const way: number = length.get(node!)!;
            let best: Node | undefined, least = way;
            for (const next of node!.neighbors as Iterable<Node>) {
                const other = length.get(next) ?? Infinity;
                if (other < way && (!best || isNearer(next, best, other, least))) {
                    best = next;
                    least = other;
                }
            }
            if (!best) {
                break;
            }
            node = best;
        }
        return { tile: node!.data.tile, onBridge: !!node!.data.onBridge };
    }
    /** All cells from which there is a way, in the order of the map, with the length of it in cells. */
    *cells(): Iterable<{ tile: Tile; way: number }> {
        const graph = this.map.terrain.computePassabilityGraph(SpeedType.Foot, true);
        for (const tile of this.map.tiles.getAll()) {
            const way = this.ways.length.get(graph.getNode(tile.id));
            if (way !== undefined) {
                yield { tile, way: way / CELL };
            }
        }
    }
    private find(tile: Tile, onBridge: boolean): Node | undefined {
        const { map } = this, graph = map.terrain.computePassabilityGraph(SpeedType.Foot, true);
        return (onBridge ? graph.getNode(`${tile.id}_bridge`) : undefined) ?? graph.getNode(tile.id) ?? graph.getNode(`${tile.id}_bridge`);
    }
    /** Cells from which somebody can lay hands on it. */
    private findFeet(object: any, graph: any): Node[] {
        const { map } = this, { rx, ry } = object.tile;
        if (!object.isBuilding()) {
            const node = this.find(object.tile, !!object.onBridge);
            return node ? [node] : [];
        }
        const { width, height } = object.getFoundation(), feet: Node[] = [];
        for (let x = rx - 1; x <= rx + width; x++) {
            for (let y = ry - 1; y <= ry + height; y++) {
                const tile = x < rx || y < ry || x === rx + width || y === ry + height ? map.tiles.getByMapCoords(x, y) : undefined, node = tile && graph.getNode(tile.id);
                node && feet.push(node);
            }
        }
        return feet;
    }
}
/** Of two that are equally near to the goal the one further up and to the left, so that it does not matter who is asked first. */
function isNearer({ data: { tile: a } }: Node, { data: { tile: b } }: Node, wayA: number, wayB: number): boolean {
    return wayA < wayB || wayA === wayB && (a.ry - b.ry || a.rx - b.rx) < 0;
}
