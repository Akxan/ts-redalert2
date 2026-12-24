import type { IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
/** Stores cut pictures in the atlas all effects share, up to a fixed number of pixels. */
export class AtlasShare {
    private left: number;
    constructor(private sprites: SpriteBank, pixels: number) {
        this.left = pixels;
    }
    /** Undefined when there is no room or nothing to store. */
    store(name: string, images: IndexedCanvas[], frames: number = images.length): SpriteRef | undefined {
        const pixels = images.reduce((sum, image) => sum + image.width * image.height, 0);
        if (!images.length || pixels > this.left) {
            return undefined;
        }
        this.left -= pixels;
        return this.sprites.capture(name, images, frames);
    }
}
