import type { Anchor } from "./electricity";
import type { Act, Stage } from "./Stage";
import { getSurfaceY } from "./surface";
import { RingWave } from "./timeEffects";
import type { BeamColors } from "./beamColors";
import type { Point } from "./ScreenLine";
/** Light and shadow of a wave in the air or on water. */
export const SOUND: BeamColors = { core: 0xffffff, light: 0xa9def7, bright: 0x5cabe6, dark: 0x0f2a52 };
const SECONDS_BETWEEN = 0.07;
/** What a wall of sound leaves behind: ripples on water, spray out of puddles, dust on dry ground. */
export class SonicWake implements Act {
    private due = 0;
    private last?: Point;
    constructor(private wave: Anchor) { }
    play(stage: Stage, dt: number): boolean {
        const place = this.wave();
        const { ctx } = stage;
        const { ground, kit, particles, random, weather } = ctx;
        if (!place) {
            if (this.last && !stage.beams.isOn) {
                stage.add(new RingWave(this.last, 40, 260, 0.4, SOUND, 1, 0.3));
            }
            return false;
        }
        const { x, z } = place;
        const y = getSurfaceY(ctx, x, z, place.y);
        this.last = { x, y, z };
        this.due += dt;
        for (; this.due >= SECONDS_BETWEEN; this.due -= SECONDS_BETWEEN) {
            const sideX = x + random.spread(110);
            const sideZ = z + random.spread(110);
            if (ground.isWater(sideX, sideZ, y)) {
                particles.spawn(kit.ripple, sideX, y, sideZ);
                kit.burst(kit.droplet, ctx.amount(1.5), sideX, y + 4, sideZ, 60, 240);
            }
            else if (ground.poolDepth(sideX, sideZ, y) > 1 || weather.wetness > 0.4) {
                kit.burst(kit.droplet, ctx.amount(2), sideX, y + 4, sideZ, 60, 220);
            }
            else {
                kit.burst(kit.dust, ctx.amount(1), sideX, y + 6, sideZ, 60, 50, 1, kit.surfaceRow(ground.surfaceAt(sideX, sideZ, y)));
            }
        }
        return true;
    }
}
