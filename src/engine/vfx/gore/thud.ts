import { Surface } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import { getSmokes } from "./bodySmoke";
const WET_GROUND = 0.3;
const DEEP_SNOW = 0.3;
export function isSnowy({ terrain }: VfxContext, x: number, z: number): boolean {
    return terrain.snowAt(x, z) > DEEP_SNOW;
}
/** A body drops to the ground: dust, powder snow or a splash, whatever lies there. `strength` around 1. */
export function thud(ctx: VfxContext, x: number, y: number, z: number, strength: number): void {
    const { ground, kit, particles, random, signals, weather } = ctx;
    const surface = ground.surfaceAt(x, z, y);
    const depth = ground.poolDepth(x, z, y);
    if (ground.isAwash(x, z, y) || depth > 2) {
        const size = 1 + strength * 0.6;
        const level = ground.floorY(x, z, y) + depth;
        kit.splash(x, level, z, size);
        signals.splash.emit({ x, y: level, z, size, isBody: true });
        return;
    }
    signals.clatter.emit({ x, y, z, speed: 100 + 250 * strength, material: "flesh", surface });
    const inSnow = isSnowy(ctx, x, z);
    if (inSnow || surface === Surface.Sand || surface === Surface.Soil && weather.wetness < WET_GROUND) {
        const row = kit.surfaceRow(inSnow ? Surface.Snow : surface);
        // It is blown out from below the body, so none of it starts in the middle.
        for (let i = ctx.amount(4 * Math.min(1, strength * strength)); i > 0; i--) {
            const angle = random.next() * Math.PI * 2;
            const dirX = Math.cos(angle);
            const dirZ = Math.sin(angle);
            const speed = strength * random.range(80, 220);
            particles.spawn(getSmokes(ctx).dust, x + dirX * 65, y + 3, z + dirZ * 65, dirX * speed, 20, dirZ * speed, 1, row);
        }
    }
    else if (surface !== Surface.Hard) {
        kit.burst(kit.chip, ctx.amount(3 * strength), x, y + 6, z, 150 * strength, 190 * strength, 1, kit.surfaceRow(surface));
    }
}
