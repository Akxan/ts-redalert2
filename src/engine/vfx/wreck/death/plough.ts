import type { WreckTools } from "../WreckTools";
/** Whatever comes down slower than this stays where it hits the ground, in world units per second. */
const SLIDE_SPEED = 260;
const MAX_WAY = 420;
interface Slide {
    x: number;
    z: number;
    vx?: number;
    vz?: number;
    /** 1 = a tank. */
    size: number;
}
/** Whatever comes down fast ploughs on through the ground and spills burning fuel on its way. */
export function plough({ ctx, fires }: WreckTools, { x, z, vx = 0, vz = 0, size }: Slide, floor: number): void {
    const speed = Math.hypot(vx, vz);
    if (speed < SLIDE_SPEED) {
        return;
    }
    const dirX = vx / speed;
    const dirZ = vz / speed;
    const way = Math.min(MAX_WAY, speed * 0.6);
    ctx.terrain.press(x + dirX * way * 0.4, z + dirZ * way * 0.4, dirX, dirZ, way * 0.5, 40 * size, 1);
    for (let share = 0.45; share <= 1; share += 0.5) {
        fires.add({
            x: x + dirX * way * share, y: floor + 6, z: z + dirZ * way * share, size: 0.6 - share * 0.25,
            seconds: ctx.random.range(4, 8), isOily: true,
        });
    }
}
