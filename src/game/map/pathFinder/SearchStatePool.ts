import { NodeHeap } from './NodeHeap';
/** A state that is done with, and one that nobody may enter: both are passed over by whoever comes by. */
export const CLOSED = 1;
export const EXCLUDED = 2;
/**
 * What a search notes about the nodes that it comes to, by the number that a node gets when it is seen for the first time. One is enough for
 * all searches, as none begins before the last one has ended: units look for a way several times in every tick, among thousands of nodes.
 */
export class SearchStatePool {
    capacity = 0;
    nodes: any[] = [];
    /** The state that the way comes from, -1 for none. */
    parents = new Int32Array(0);
    distances = new Float64Array(0);
    /** The distance and what is still to go. */
    scores = new Float64Array(0);
    /** Of the last step of the way. */
    directions = new Int32Array(0);
    marks = new Uint8Array(0);
    readonly openStates = new NodeHeap();
    /** Makes room for as many states as there can be. */
    reserve(count: number): this {
        if (count > this.capacity) {
            this.capacity = Math.max(1024, 2 * this.capacity, count);
            this.nodes = new Array(this.capacity).fill(undefined);
            this.parents = new Int32Array(this.capacity);
            this.distances = new Float64Array(this.capacity);
            this.scores = new Float64Array(this.capacity);
            this.directions = new Int32Array(this.capacity);
            this.marks = new Uint8Array(this.capacity);
            this.openStates.reserve(this.capacity);
        }
        this.openStates.clear();
        return this;
    }
    /** Lets go of the nodes, so that they do not outlive their match. */
    release(count: number): void {
        this.nodes.fill(undefined, 0, count);
    }
}
