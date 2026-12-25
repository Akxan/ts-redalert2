import type { Figure } from "@/engine/view3d/model/Figure";
import type { VfxContext } from "../../core/VfxContext";
/** Units of its model from its origin, the feet of a man, up to the harness where all cords meet, and up to the middle of the cloth. */
export const HARNESS = 104;
export const MIDDLE = 232;
/** Units from the harness to the top of the cloth. */
export const LENGTH = 182;
/** Seconds in which it swings once around its harness, and by how much: its model does that. */
const PLAYING = "sway";
/** The model of a parachute: cloth and cords in one piece that is opened, folded and blown flat here. */
export class Canopy {
    private constructor(private readonly ctx: VfxContext, readonly figure: Figure, private readonly version: number) { }
    /** Undefined in the classic view, and as long as the model is on its way. @param scale World units for one unit of the model */
    static open(ctx: VfxContext, color: number | undefined, scale: number): Canopy | undefined {
        const { models } = ctx, figure = models.make("PARACH", color);
        if (figure) {
            figure.scale = scale;
        }
        return figure && new Canopy(ctx, figure, models.version);
    }
    /** False when the view has changed: the model is gone then. */
    get isThere(): boolean {
        return this.version === this.ctx.models.version;
    }
    remove(): void {
        this.ctx.models.remove(this.figure, this.version);
    }
    /**
     * Stretches the cloth away from its harness.
     * @param tall Along the cords
     * @param (dirX, dirZ) Direction in the model of unit length in which it is `deep`, `wide` is across it
     */
    shape(tall: number, deep: number, wide: number, dirX: number, dirZ: number, time: number, isPlaying: boolean): void {
        const { pose } = this.figure, { matrices } = pose;
        pose.reset();
        if (isPlaying) {
            pose.animate({ time, way: 0 }, (name) => name === PLAYING);
        }
        pose.compute();
        const xx = wide + (deep - wide) * dirX * dirX, xz = (deep - wide) * dirX * dirZ, zz = wide + (deep - wide) * dirZ * dirZ, up = HARNESS * (1 - tall);
        // Only the first part: it is the whole parachute.
        for (let i = 0; i < 4; i++) {
            const x = matrices[i], z = matrices[8 + i];
            matrices[i] = xx * x + xz * z;
            matrices[4 + i] = matrices[4 + i] * tall + (i === 3 ? up : 0);
            matrices[8 + i] = xz * x + zz * z;
        }
        pose.needsUpload = true;
    }
}
