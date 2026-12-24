import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { getBeamColors, type BeamColors } from '@/engine/vfx/energy/beamColors';
import { BoltShape } from '@/engine/vfx/energy/BoltShape';
import { MAX_BOLT_STROKES, strokeBolt } from '@/engine/vfx/energy/beams';
import type { PixelStrokes } from '@/engine/vfx/energy/PixelStrokes';
import type { Point } from '@/engine/vfx/energy/ScreenLine';
import { StrokeFx } from '@/engine/vfx/energy/StrokeFx';
const JUMPS_PER_SECOND = 15;
/** Electric discharge that jumps to a new way many times a second. */
export class TeslaFx extends StrokeFx {
    private colors: BeamColors;
    private random = new VfxRandom();
    private shape = new BoltShape();
    private jump = -1;
    private bend = this.random.spread(0.8);
    /**
     * @param color 0xRRGGBB
     * @param power 1 = soldier, 2 = tank, 3 = coil, 4 = overpowered coil
     */
    constructor(private sourcePos: Point, private targetPos: Point, color: number, private durationSeconds: number, private power: number = 2) {
        super('fx_tesla', MAX_BOLT_STROKES);
        this.colors = getBeamColors(color);
    }
    protected draw(strokes: PixelStrokes, seconds: number): boolean {
        const progress = seconds / this.durationSeconds;
        if (!(progress < 1)) {
            return false;
        }
        const jump = Math.floor(seconds * JUMPS_PER_SECOND);
        if (jump !== this.jump) {
            this.jump = jump;
            this.shape.build(this.random, this.sourcePos, this.targetPos, {
                forks: this.power, strands: this.power > 2 ? 1 : 0, twigs: this.power > 1 ? 1 : 0, bend: this.bend,
            });
        }
        const width = Math.max(1, Math.round((this.power * 0.75 + 0.5) * (progress < 0.6 ? 1 : 0.5)));
        strokeBolt(strokes, this.shape, this.colors, width, progress < 0.75 ? 1 : progress < 0.9 ? 0.6 : 0.3);
        return true;
    }
}
