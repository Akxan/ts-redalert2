import { getBeamColors, type BeamColors } from '@/engine/vfx/energy/beamColors';
import { strokeLaser } from '@/engine/vfx/energy/beams';
import type { PixelStrokes } from '@/engine/vfx/energy/PixelStrokes';
import type { Point } from '@/engine/vfx/energy/ScreenLine';
import { StrokeFx } from '@/engine/vfx/energy/StrokeFx';
/** Beam of a prism tower, a prism tank or a laser. */
export class LaserFx extends StrokeFx {
    private colors: BeamColors;
    /**
     * @param color 0xRRGGBB
     * @param power 1 = a single weapon, up to 4 when other towers feed it
     */
    constructor(private sourcePos: Point, private targetPos: Point, color: number, private durationSeconds: number, private power: number) {
        super('fx_laser', 64);
        this.colors = getBeamColors(color);
    }
    protected draw(strokes: PixelStrokes, seconds: number): boolean {
        const progress = seconds / this.durationSeconds;
        if (!(progress < 1)) {
            return false;
        }
        strokeLaser(strokes, this.sourcePos, this.targetPos, this.colors, this.power, progress);
        return true;
    }
}
