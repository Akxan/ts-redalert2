export class GraphNode<T> {
    id: string;
    data: T;
    /** In the order in which they were linked. There are about eight: a list is gone through in a fraction of the time that a set takes. */
    neighbors: GraphNode<T>[];
    /** Where the search with this number keeps its notes about the node, see PathFinder. */
    search = 0;
    searchIndex = 0;
    constructor(id: string, data: T) {
        this.id = id;
        this.data = data;
        this.neighbors = [];
    }
    addLink(node: GraphNode<T>): void {
        addTo(this.neighbors, node);
        if (node !== this) {
            addTo(node.neighbors, this);
        }
    }
    removeLink(node: GraphNode<T>): void {
        removeFrom(this.neighbors, node);
        removeFrom(node.neighbors, this);
    }
    deleteLinks(): void {
        const { neighbors } = this;
        this.neighbors = [];
        for (const node of neighbors) {
            removeFrom(node.neighbors, this);
        }
    }
}
function addTo<T>(nodes: GraphNode<T>[], node: GraphNode<T>): void {
    if (!nodes.includes(node)) {
        nodes.push(node);
    }
}
function removeFrom<T>(nodes: GraphNode<T>[], node: GraphNode<T>): void {
    const index = nodes.indexOf(node);
    if (index !== -1) {
        nodes.splice(index, 1);
    }
}
export class Graph<T> {
    private nodes: Map<string, GraphNode<T>>;
    constructor() {
        this.nodes = new Map();
    }
    addNode(id: string, data: T): GraphNode<T> {
        let node = this.getNode(id);
        if (node) {
            node.data = data;
        }
        else {
            node = new GraphNode(id, data);
        }
        this.nodes.set(id, node);
        return node;
    }
    removeNode(id: string): boolean {
        const node = this.getNode(id);
        if (!node) {
            return false;
        }
        node.deleteLinks();
        this.nodes.delete(id);
        return true;
    }
    hasNode(id: string): boolean {
        return this.nodes.has(id);
    }
    getNode(id: string): GraphNode<T> | undefined {
        return this.nodes.get(id);
    }
    getNodeCount(): number {
        return this.nodes.size;
    }
    forEachNode(callback: (node: GraphNode<T>) => void): void {
        for (const node of this.nodes.values()) {
            callback(node);
        }
    }
    clear(): void {
        for (const node of this.nodes.values()) {
            node.deleteLinks();
        }
        this.nodes.clear();
    }
}
