import type { ModelPlaces } from "../ModelPlaces";
import type { VfxPalette } from "../VfxPalette";
import type { VfxRandom } from "../VfxRandom";
import { LoosePiece, type PieceLook, type PieceModel } from "./LoosePiece";
/** Gives loose things their models as long as the 3D view is shown. */
export class PieceMaker {
    constructor(private readonly models: ModelPlaces, private readonly palette: VfxPalette, readonly random: VfxRandom) { }
    /** Another number than before: all models that were made are gone. */
    get version(): number {
        return this.models.version;
    }
    /** One of several models that all show the same kind of thing. Undefined in the classic view. */
    pick(models: readonly PieceModel[], row = -1): LoosePiece | undefined {
        const model = this.random.pick(models);
        return this.models.isShown ? LoosePiece.create(this.models, typeof model === "string" ? { model } : model, this.random, this.palette.ownerOf(row)) : undefined;
    }
    /**
     * @param row Of the palette, tells whose it is
     * @returns Undefined in the classic view and for things that have no model
     */
    make({ looks, sprite: { variants } }: { looks?: readonly PieceLook[]; sprite: { variants: number } }, variant: number, row: number): LoosePiece | undefined {
        if (!looks?.length || !this.models.isShown) {
            return undefined;
        }
        const first = variant % Math.min(variants, looks.length), more = Math.floor((looks.length - 1 - first) / variants);
        return LoosePiece.create(this.models, looks[first + variants * this.random.int(0, more)], this.random, this.palette.ownerOf(row));
    }
}
