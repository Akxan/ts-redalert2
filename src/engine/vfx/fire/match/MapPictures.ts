type Part = "main" | "shadow";
/** The part of the map view that draws all trees. */
export interface TreeLayer {
    setPartVisible(tree: object, part: Part, visible: boolean): void;
}
/** Takes the game's own pictures of trees away while the fire draws them. */
export class MapPictures {
    private hidden = new Map<object, Set<Part>>();
    constructor(private layer: TreeLayer | undefined) { }
    hide(tree: object, part: Part): void {
        const parts = this.hidden.get(tree) ?? new Set();
        if (!parts.has(part)) {
            this.hidden.set(tree, parts.add(part));
            this.layer?.setPartVisible(tree, part, false);
        }
    }
    /** The match has removed the tree and with it all its pictures. */
    forget(tree: object): void {
        this.hidden.delete(tree);
    }
    /** Brings back every tree that still stands. */
    restore(): void {
        for (const [tree, parts] of this.hidden) {
            for (const part of parts) {
                this.layer?.setPartVisible(tree, part, true);
            }
        }
        this.hidden.clear();
    }
}
