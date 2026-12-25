interface Node {
    fScore: number;
    heapIndex: number;
}
export class NodeHeap {
    private data: Node[];
    public length: number;
    constructor(initialData: Node[] = []) {
        this.data = initialData;
        this.length = initialData.length;
        if (this.length > 0) {
            for (let i = this.length >> 1; i >= 0; i--) {
                this.down(i);
            }
        }
        for (let i = 0; i < this.length; ++i) {
            this.setNodeId(this.data[i], i);
        }
    }
    // Half of the work of a long search happens in `up` and `down`, so they compare and number without calls. Scores can be infinite: the
    // difference of two such ones is no number and every comparison with it false, which is why nobody may turn `!(a - b >= 0)` into `a < b`.
    private setNodeId(node: Node, index: number): void {
        node.heapIndex = index;
    }
    push(node: Node): void {
        this.data.push(node);
        this.setNodeId(node, this.length);
        this.length++;
        this.up(this.length - 1);
    }
    pop(): Node | undefined {
        if (this.length === 0) {
            return undefined;
        }
        const result = this.data[0];
        this.length--;
        if (this.length > 0) {
            this.data[0] = this.data[this.length];
            this.setNodeId(this.data[0], 0);
            this.down(0);
        }
        this.data.pop();
        return result;
    }
    peek(): Node | undefined {
        return this.data[0];
    }
    updateItem(index: number): void {
        this.down(index);
        this.up(index);
    }
    private up(index: number): void {
        const data = this.data;
        const item = data[index], score = item.fScore;
        while (index > 0) {
            const parentIndex = (index - 1) >> 1;
            const parent = data[parentIndex];
            if (score - parent.fScore >= 0) {
                break;
            }
            data[index] = parent;
            parent.heapIndex = index;
            index = parentIndex;
        }
        data[index] = item;
        this.setNodeId(item, index);
    }
    private down(index: number): void {
        const data = this.data;
        const { length } = this, halfLength = length >> 1;
        const item = data[index], score = item.fScore;
        while (index < halfLength) {
            let childIndex = 1 + (index << 1);
            const rightChildIndex = childIndex + 1;
            let child = data[childIndex], least = child.fScore;
            if (rightChildIndex < length) {
                const right = data[rightChildIndex], other = right.fScore;
                if (other - least < 0) {
                    childIndex = rightChildIndex;
                    child = right;
                    least = other;
                }
            }
            if (least - score >= 0) {
                break;
            }
            data[index] = child;
            child.heapIndex = index;
            index = childIndex;
        }
        data[index] = item;
        this.setNodeId(item, index);
    }
}
