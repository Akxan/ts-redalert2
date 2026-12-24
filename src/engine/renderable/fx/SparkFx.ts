import { hash } from '@/engine/vfx/energy/beams';
import type { PixelStrokes } from '@/engine/vfx/energy/PixelStrokes';
import type { Point } from '@/engine/vfx/energy/ScreenLine';
import { StrokeFx } from '@/engine/vfx/energy/StrokeFx';
import { RAMPS } from '@/engine/vfx/core/VfxPalette';
import { GRAVITY, PACE } from '@/engine/view3d/things/proportions';
const SPARKS = 42;
const LIFE_SECONDS = 0.55 / PACE;
/** Seconds that a spark is seen as a streak. */
const STREAK_SECONDS = 0.035 / PACE;
/** White hot at first, then it cools down. */
const COLORS = [RAMPS.fire[6], RAMPS.fire[5], RAMPS.fire[4], RAMPS.fire[3], RAMPS.fire[2]];
/** Sparks of metal that is being cut or welded. */
export class SparkFx extends StrokeFx {
    private salt = Math.random() * 1000;
    constructor(private pos: Point, private spawnSeconds: number) {
        super('fx_spark', SPARKS);
    }
    protected draw(strokes: PixelStrokes, seconds: number): boolean {
        for (let spark = 0; spark < SPARKS; spark++) {
            const age = seconds - hash(spark, this.salt) * this.spawnSeconds;
            const life = LIFE_SECONDS * (0.4 + 0.6 * hash(spark, this.salt + 1));
            if (age > 0 && age < life) {
                const color = COLORS[Math.floor((age / life) * COLORS.length)];
                const head = this.at(spark, age);
                const tail = this.at(spark, Math.max(0, age - STREAK_SECONDS));
                strokes.add(tail.x, tail.y, tail.z, head.x, head.y, head.z, 1, color, 1, 12);
            }
        }
        return seconds < this.spawnSeconds + LIFE_SECONDS;
    }
    private at(spark: number, age: number): Point {
        const angle = hash(spark, this.salt + 2) * Math.PI * 2;
        const speed = PACE * (90 + hash(spark, this.salt + 3) * 260);
        const rise = PACE * (180 + hash(spark, this.salt + 4) * 420);
        const { x, y, z } = this.pos;
        return { x: x + Math.cos(angle) * speed * age, y: y + rise * age - (GRAVITY * age * age) / 2, z: z + Math.sin(angle) * speed * age };
    }
}
