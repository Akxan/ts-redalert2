/**
 * The open states of a search, by their numbers, with the least score on top.
 *
 * Which of two states with the same score comes first decides about the way that a unit takes, and has to be the same for all players of a
 * match: the order of the steps here must not change. Infinity minus Infinity is no number, and then the one that came later goes up.
 */
export class NodeHeap {
    private states = new Int32Array(0);
    private scores = new Float64Array(0);
    /** Where in the heap a state is. */
    private places = new Int32Array(0);
    public length = 0;
    reserve(count: number): void {
        this.states = new Int32Array(count);
        this.scores = new Float64Array(count);
        this.places = new Int32Array(count);
    }
    clear(): void {
        this.length = 0;
    }
    push(state: number, score: number): void {
        this.up(this.length++, state, score);
    }
    /** The number of the first state, which leaves the heap. */
    pop(): number {
        const { states, scores } = this;
        const first = states[0];
        const last = --this.length;
        if (last > 0) {
            this.down(0, states[last], scores[last]);
        }
        return first;
    }
    /** For a state in the heap whose score has changed. */
    update(state: number, score: number): void {
        const index = this.places[state];
        if (this.down(index, state, score) === index) {
            this.up(index, state, score);
        }
    }
    /** Those that are still in it, in no order. */
    getStates(): Int32Array {
        return this.states.subarray(0, this.length);
    }
    private up(index: number, state: number, score: number): void {
        const { states, scores, places } = this;
        while (index > 0) {
            const parent = (index - 1) >> 1;
            const parentScore = scores[parent];
            if (score - parentScore >= 0) {
                break;
            }
            const parentState = states[parent];
            states[index] = parentState;
            scores[index] = parentScore;
            places[parentState] = index;
            index = parent;
        }
        states[index] = state;
        scores[index] = score;
        places[state] = index;
    }
    /** Returns where it has ended up. */
    private down(index: number, state: number, score: number): number {
        const { states, scores, places, length } = this;
        const half = length >> 1;
        while (index < half) {
            let child = 1 + (index << 1);
            let childScore = scores[child];
            if (child + 1 < length) {
                const otherScore = scores[child + 1];
                if (otherScore - childScore <= 0) {
                    child++;
                    childScore = otherScore;
                }
            }
            if (childScore - score >= 0) {
                break;
            }
            const childState = states[child];
            states[index] = childState;
            scores[index] = childScore;
            places[childState] = index;
            index = child;
        }
        states[index] = state;
        scores[index] = score;
        places[state] = index;
        return index;
    }
}
