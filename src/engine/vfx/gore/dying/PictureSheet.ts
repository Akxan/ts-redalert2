import { IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
const CELL_WIDTH = 40;
const CELL_HEIGHT = 36;
/** Four rows of the atlas. */
const CELLS = 204;
interface Cell {
    /** The last frame in which it was needed. */
    heldIn: number;
    onLost?: () => void;
}
/**
 * A fixed part of the atlas for pictures that are needed for moments only.
 * A new one takes the place of the one that nobody has shown for the longest time.
 */
export class PictureSheet {
    readonly sprite?: SpriteRef;
    private cells: Cell[] = [];
    private frame = 1;
    /** There may be no room for it, then nothing fits in. */
    constructor(private bank: SpriteBank) {
        const blank = new IndexedCanvas(CELL_WIDTH, CELL_HEIGHT);
        // An empty border would be cut off.
        blank.map(() => 1);
        this.sprite = bank.capture("figures", new Array<IndexedCanvas>(CELLS).fill(blank));
        if (this.sprite) {
            this.cells = Array.from({ length: CELLS }, () => ({ heldIn: -1 }));
        }
    }
    /** What is not held again from now on can be replaced. */
    nextFrame(): void {
        this.frame++;
    }
    /** Keeps an image for this frame and the next one. */
    hold(image: number): void {
        this.cells[image].heldIn = this.frame;
    }
    /**
     * @param onLost Called when another picture takes its place
     * @returns Number of its image, undefined if there is no room for it
     */
    put(picture: IndexedCanvas, onLost: () => void): number | undefined {
        const { bank, cells, frame, sprite } = this;
        if (!sprite || picture.width > CELL_WIDTH || picture.height > CELL_HEIGHT) {
            return undefined;
        }
        let image = 0;
        for (let i = 1; i < cells.length; i++) {
            if (cells[i].heldIn < cells[image].heldIn) {
                image = i;
            }
        }
        if (cells[image].heldIn >= frame - 1) {
            return undefined;
        }
        cells[image].onLost?.();
        cells[image] = { heldIn: frame, onLost };
        bank.replace(sprite, image, picture);
        return image;
    }
}
