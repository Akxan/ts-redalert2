import type { Figure } from '../Figure';
import { FINE } from './looseShader';
/** What hangs on a post goes along with it: adds the way that the wind has moved it, at this height above its foot. */
export function addLean({ model: { def: { airy } }, scale, sway }: Figure, height: number, target: { x: number; y: number; z: number }): void {
    if (airy?.stand && sway && sway.w < 0) {
        const first = Math.floor(sway.z / (FINE + 1)), x = (first / FINE) * 2 - 1, z = ((sway.z - first * (FINE + 1)) / FINE) * 2 - 1;
        const way = airy.mast * scale * Math.min(1, Math.max(0, height / (airy.mast * scale))) ** 1.25;
        target.x += x * way;
        target.y -= 0.5 * (x * x + z * z) * way;
        target.z += z * way;
    }
}
