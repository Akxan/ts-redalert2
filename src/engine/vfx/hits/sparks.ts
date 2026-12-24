import type { Struck } from "./HitSurfaces";
import type { HitRow } from "./hitTable";
import { HitSource } from "./HitSource";
import type { HitTools } from "./HitTools";
import type { Blow } from "./MatchBlows";
/** What can glance off and fly on. Everything else blows up or goes out. */
const SOLID = new Set([HitSource.Rifle, HitSource.MachineGun, HitSource.Sniper, HitSource.Flak, HitSource.Autocannon, HitSource.Shell]);
/** Push from which on a hit is a loud one. */
export const LOUD = 0.8;
/** Way something goes on from the place where it was hit, a unit vector. */
interface Rebound {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
/** Direction in which something bounces off a surface. */
export function rebound({ outX, outY, outZ }: Struck, { dx, dz }: Blow): Rebound {
    const towards = Math.min(0, dx * outX + dz * outZ);
    const x = dx - 2 * towards * outX + outX * 0.4;
    const y = Math.max(0.15, -2 * towards * outY + outY * 0.4);
    const z = dz - 2 * towards * outZ + outZ * 0.4;
    const length = Math.hypot(x, y, z) || 1;
    return { x: x / length, y: y / length, z: z / length };
}
export function throwSparks({ ctx, types }: HitTools, { x, y, z }: Struck, way: Rebound, count: number, force: number, isElectric: boolean): void {
    const { random, particles, kit } = ctx;
    for (let n = ctx.amount(count); n > 0; n--) {
        const speed = random.range(140, 380 + 420 * force);
        particles.spawn(isElectric ? types.crackle : kit.spark, x, y, z, (way.x + random.spread(0.7)) * speed,
            (way.y + random.range(0, 0.9)) * speed, (way.z + random.spread(0.7)) * speed);
    }
}
/** A bullet or shell goes on after it has glanced off. */
export function flyOn({ ctx: { random, particles }, types }: HitTools, { x, y, z }: Struck, way: Rebound, source: HitSource, count: number): void {
    for (let n = SOLID.has(source) ? count : 0; n > 0; n--) {
        const speed = random.range(900, 1700);
        particles.spawn(types.ricochet, x, y, z, (way.x + random.spread(0.35)) * speed, (way.y + random.range(0.1, 0.5)) * speed * 0.6,
            (way.z + random.spread(0.35)) * speed);
    }
}
/** Nothing gives way: the shot flies on or fizzles out. */
export function glance(tools: HitTools, struck: Struck, blow: Blow, { push }: HitRow): void {
    const { ctx: { particles, palette }, types } = tools;
    const { source } = blow;
    if (push <= 0) {
        return;
    }
    const { x, y, z } = struck;
    const isLoud = push >= LOUD;
    const isElectric = source === HitSource.Tesla;
    const way = rebound(struck, blow);
    particles.spawn(types.star[isLoud ? 1 : 0], x, y, z, 0, 0, 0, 1, isElectric ? palette.row("electric") : -1);
    flyOn(tools, struck, way, source, isLoud ? 2 : 1);
    throwSparks(tools, struck, way, isLoud ? 7 : isElectric ? 6 : 2, 1, isElectric);
}
