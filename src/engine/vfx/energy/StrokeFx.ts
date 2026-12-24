import { GuardedFx } from "./GuardedFx";
import { PixelStrokes } from "./PixelStrokes";
/** After smoke and light, before health bars and the shroud. */
export const STROKE_ORDER = 9;
/** Base of the effects of projectiles that are made of lines. */
export abstract class StrokeFx extends GuardedFx<PixelStrokes> {
    /** @param maxStrokes Highest number of strokes `draw()` adds */
    constructor(name: string, private maxStrokes: number) {
        super(name);
    }
    protected createBatch(): PixelStrokes {
        return new PixelStrokes(this.maxStrokes, STROKE_ORDER);
    }
}
