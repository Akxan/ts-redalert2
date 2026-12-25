import { getBeamColors, getPoisonColors, type BeamColors } from '@/engine/vfx/energy/beamColors';
import { MAX_RAY_STROKES, strokeChrono, strokeRadiation } from '@/engine/vfx/energy/beams';
import type { PixelStrokes } from '@/engine/vfx/energy/PixelStrokes';
import type { Point } from '@/engine/vfx/energy/ScreenLine';
import { StrokeFx } from '@/engine/vfx/energy/StrokeFx';
/** Ray of a desolator or of a weapon that removes things from time. */
export class RadBeamFx extends StrokeFx {
    private colors: BeamColors;
    /** @param color 0xRRGGBB */
    constructor(private sourcePos: Point, private targetPos: Point, color: number, private durationSeconds: number, private temporal: boolean) {
        super('fx_radbeam', MAX_RAY_STROKES);
        this.colors = temporal ? getBeamColors(color) : getPoisonColors(color);
    }
    protected draw(strokes: PixelStrokes, seconds: number): boolean {
        const progress = seconds / this.durationSeconds;
        if (!(progress < 1)) {
            return false;
        }
        const strokeRay = this.temporal ? strokeChrono : strokeRadiation;
        strokeRay(strokes, this.sourcePos, this.targetPos, this.colors, seconds, progress);
        return true;
    }
}
