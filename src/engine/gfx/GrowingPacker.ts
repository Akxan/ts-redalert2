export interface GrowingPackerBlock {
    w: number;
    h: number;
    fit?: GrowingPackerNode;
}
export interface GrowingPackerNode {
    x: number;
    y: number;
    w: number;
    h: number;
}
/** A place that is still free, and the one that is tried after it. */
interface FreePlace extends GrowingPackerNode {
    next?: FreePlace;
}
/**
 * Puts blocks into a rectangle that grows with them. A block takes the first free place that is large enough. What is left
 * to the right of it and below it takes that place in the row, in this order.
 */
export class GrowingPacker {
    root!: GrowingPackerNode;
    /** Stands before the first free place. */
    private start!: FreePlace;
    private last!: FreePlace;
    /** Stands before the place that was taken last. For a block of the same size there is nothing in front of it. */
    private before!: FreePlace;
    fit(blocks: GrowingPackerBlock[]): void {
        const width = blocks.length > 0 ? blocks[0].w : 0;
        const height = blocks.length > 0 ? blocks[0].h : 0;
        this.root = { x: 0, y: 0, w: width, h: height };
        this.last = { ...this.root };
        this.start = this.before = { x: 0, y: 0, w: -1, h: -1, next: this.last };
        let previous: GrowingPackerBlock | undefined;
        for (const block of blocks) {
            if (block.w !== previous?.w || block.h !== previous.h) {
                this.before = this.start;
            }
            block.fit = this.findPlace(block.w, block.h) || this.grow(block.w, block.h) ? this.take(block.w, block.h) : undefined;
            previous = block;
        }
    }
    /** Goes on until `before` stands in front of a place that is large enough. */
    private findPlace(width: number, height: number): boolean {
        let { before } = this;
        for (let place = before.next; place; place = place.next) {
            if (width <= place.w && height <= place.h) {
                this.before = before;
                return true;
            }
            before = place;
        }
        return false;
    }
    private take(width: number, height: number): GrowingPackerNode {
        const { before } = this, place = before.next!, { x, y, w, h, next } = place;
        const below: FreePlace = { x, y: y + height, w, h: h - height, next };
        before.next = { x: x + width, y, w: w - width, h: height, next: below };
        if (place === this.last) {
            this.last = below;
        }
        return place;
    }
    /** @returns False if the block is both wider and higher than all that is there. */
    private grow(width: number, height: number): boolean {
        const { w, h } = this.root;
        const canGrowDown = width <= w;
        const canGrowRight = height <= h;
        if (canGrowRight && (h >= w + width || !(canGrowDown && w >= h + height))) {
            this.root = { x: 0, y: 0, w: w + width, h };
            this.before = this.start;
            this.start.next = { x: w, y: 0, w: width, h, next: this.start.next };
            return true;
        }
        if (canGrowDown) {
            this.root = { x: 0, y: 0, w, h: h + height };
            this.before = this.last;
            this.last = this.last.next = { x: 0, y: h, w, h: height };
            return true;
        }
        return false;
    }
}
