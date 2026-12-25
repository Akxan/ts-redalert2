import type { Look } from "../gore/SoldierArt";
import type { VfxContext } from "../core/VfxContext";
import { Surface } from "../core/GroundModel";
import { Demise } from "../core/Terrain";
/** World units from the middle at which the dust begins, for a power of 1. */
const RIM = 55;
/**
 * Something very heavy hits the ground: a ring of dust runs outwards, crumbs jump up, the land trembles.
 * @param power 1 = the fist of a brute, 0.3 = one of its steps
 */
export function stomp(ctx: VfxContext, x: number, y: number, z: number, power: number): void {
    const { ground, kit, particles, random, signals, terrain } = ctx;
    signals.tremor.emit({ x, y, z, strength: 0.32 * power, seconds: 0.18 + 0.2 * power });
    if (ground.isAwash(x, z, y) || ground.poolDepth(x, z, y) > 2) {
        kit.splash(x, ground.floorY(x, z, y) + ground.poolDepth(x, z, y), z, 1 + power);
        return;
    }
    const surface = terrain.snowAt(x, z) > 0.3 ? Surface.Snow : ground.surfaceAt(x, z, y), row = kit.surfaceRow(surface), floor = ground.floorY(x, z, y);
    signals.clatter.emit({ x, y: floor, z, speed: 260 + 320 * power, material: "stone", surface });
    for (let i = ctx.amount(13 * power); i > 0; i--) {
        const angle = random.next() * Math.PI * 2, dirX = Math.cos(angle), dirZ = Math.sin(angle), speed = power * random.range(170, 420), from = RIM * (0.4 + 0.6 * power);
        particles.spawn(kit.dust, x + dirX * from, floor + 5, z + dirZ * from, dirX * speed, random.range(15, 70), dirZ * speed, 1, row);
    }
    kit.burst(kit.chip, ctx.amount(9 * power), x, floor + 6, z, 260 * power, 200 + 260 * power, 1, row);
    if (power >= 0.8 && surface === Surface.Grass) {
        terrain.killTurf(x, z, 60 * power, 0.7, Demise.Torn);
    }
}
/** The big ones among the dead shake the land when they fall. */
export function fallHard(ctx: VfxContext, { x, y, z, look: { heft } }: { x: number; y: number; z: number; look: Pick<Look, "heft"> }, strength: number): void {
    if (heft) {
        stomp(ctx, x, y, z, Math.min(1.7, strength * (0.5 + 0.25 * heft)));
    }
}
