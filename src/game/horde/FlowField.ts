import type { Tile } from '@/game/map/TileCollection';
import { SpeedType } from '@/game/type/SpeedType';
import type { GraphNode } from '@/util/Graph';
/** Length of a step over the side and over the corner of a cell. */
const STRAIGHT = 5, ACROSS = 7;
/** Steps are counted like this, so ten cells straight on are 50. */
export const CELL = STRAIGHT;
/** Bringing down a piece of a wall takes as long as walking this much further, so they look for a gap first. */
const WALL = 14 * STRAIGHT;
type Node = GraphNode<{ tile: Tile; onBridge?: unknown }>;
/** A piece of a wall on the way. The net of ways does not know its cell. */
interface WallNode {
    readonly data: { readonly tile: Tile; readonly onBridge?: undefined };
    readonly wall: any;
    readonly neighbors: Step[];
}
type Step = Node | WallNode;
export interface Stop {
    readonly tile: Tile;
    readonly onBridge: boolean;
    /** The way goes on through this wall, and behind it there. */
    readonly wall?: any;
    readonly behind?: Tile;
}
/** Something the dead want to reach, and how much further away it seems than it is. */
export interface Goal {
    readonly object: any;
    readonly handicap: number;
}
interface Ways {
    readonly length: Map<Step, number>;
    readonly goal: Map<Step, any>;
    /** Walls beside a cell. */
    readonly walls: Map<Step, WallNode[]>;
}
/**
 * The way to the nearest goal from every cell of the map, worked out once for all who walk on foot: some hundred of them
 * together cost less than ten that look for a way of their own.
 */
export class FlowField {
    private ways: Ways = { length: new Map(), goal: new Map(), walls: new Map() };
    constructor(private readonly map: any) { }
    get isEmpty(): boolean {
        return !this.ways.length.size;
    }
    /**
     * All at once: the net of ways may be another one in the next tick.
     * @param barriers Pieces of walls, which they can bring down
     */
    update(goals: readonly Goal[], barriers: readonly any[] = []): void {
        const { map } = this, graph = map.terrain.computePassabilityGraph(SpeedType.Foot, true), length = new Map<Step, number>(), goal = new Map<Step, any>(), walls = this.placeWalls(barriers, graph);
        // Lists of cells by the length of their way, which grows by five or seven at a time.
        const rows: Step[][] = [];
        const reach = (node: Step, way: number, object: any): void => {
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
                for (const next of node.neighbors as Iterable<Step>) {
                    const { tile } = next.data;
                    reach(next, way + (tile.rx === rx || tile.ry === ry ? STRAIGHT : ACROSS) + ('wall' in next ? WALL : 0), object);
                }
                walls.get(node)?.forEach((next) => reach(next, way + STRAIGHT + WALL, object));
            }
        }
        this.ways = { length, goal, walls };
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
        let node: Step | undefined = this.find(tile, onBridge);
        if (!node || !length.has(node)) {
            return undefined;
        }
        for (let i = 0; i < steps; i++) {
            const way: number = length.get(node!)!;
            const best = this.findNext(node!, way);
            if (!best) {
                break;
            }
            if ('wall' in best) {
                const behind = this.findNext(best, length.get(best)!);
                return { tile: node!.data.tile, onBridge: !!node!.data.onBridge, wall: best.wall, behind: behind && !('wall' in behind) ? behind.data.tile : undefined };
            }
            node = best;
        }
        return { tile: node!.data.tile, onBridge: !!node!.data.onBridge };
    }
    private findNext(node: Step, way: number): Step | undefined {
        const { length, walls } = this.ways;
        let best: Step | undefined, least = way;
        for (const steps of [node.neighbors as Iterable<Step>, walls.get(node) ?? []]) {
            for (const next of steps) {
                const other = length.get(next) ?? Infinity;
                if (other < way && (!best || isNearer(next, best, other, least))) {
                    best = next;
                    least = other;
                }
            }
        }
        return best;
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
    /** Puts the walls between the cells beside them. */
    private placeWalls(barriers: readonly any[], graph: any): Map<Step, WallNode[]> {
        const walls = new Map<Step, WallNode[]>(), known = new Map<Tile, WallNode>();
        for (const wall of barriers) {
            // Somebody has made a hole, or it stands where nobody can walk anyway.
            graph.getNode(wall.tile.id) || known.set(wall.tile, { data: { tile: wall.tile }, wall, neighbors: [] });
        }
        for (const node of known.values()) {
            const { rx, ry } = node.data.tile;
            for (const [x, y] of BESIDE) {
                const tile = this.map.tiles.getByMapCoords(rx + x, ry + y), beside: Step | undefined = tile && (known.get(tile) ?? graph.getNode(tile.id));
                if (beside && Math.abs(tile.z - node.data.tile.z) < 2) {
                    node.neighbors.push(beside);
                    'wall' in beside || walls.set(beside, [...walls.get(beside) ?? [], node]);
                }
            }
        }
        return walls;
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
const BESIDE = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
/** Of two that are equally near to the goal the one further up and to the left, so that it does not matter who is asked first. */
function isNearer({ data: { tile: a } }: Step, { data: { tile: b } }: Step, wayA: number, wayB: number): boolean {
    return wayA < wayB || wayA === wayB && (a.ry - b.ry || a.rx - b.rx) < 0;
}
