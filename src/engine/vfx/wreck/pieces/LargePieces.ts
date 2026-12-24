import { BatchMode, SpriteBatch } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
const CAPACITY = 320;
/** Things that need more than a body of the core can do: they lean, roll or turn in steps. */
export interface PieceGroup {
    update(dt: number): void;
    draw(batch: SpriteBatch): void;
}
/** Moves and draws all large pieces with one draw call. */
export class LargePieces {
    private batch: SpriteBatch;
    constructor(private ctx: VfxContext, private groups: readonly PieceGroup[]) {
        this.batch = new SpriteBatch(CAPACITY, ctx.sprites, ctx.palette, BatchMode.Solid, 3);
        ctx.root.add(this.batch.mesh);
    }
    update(dt: number): void {
        this.batch.begin();
        for (const group of this.groups) {
            if (dt > 0) {
                group.update(dt);
            }
            group.draw(this.batch);
        }
        this.batch.end();
    }
    dispose(): void {
        this.ctx.root.remove(this.batch.mesh);
        this.batch.dispose();
    }
}
