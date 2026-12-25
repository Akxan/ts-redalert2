import type { LampBatches } from '@/engine/vfx/core/LampLight';

/** How bright a place on level ground is, 1 = without any lamp, as the shader of the lamps works it out. */
export function brightnessAt(batches: LampBatches, x: number, y: number, z: number): number {
    let sum = 1;
    const add = (lampX: number, lampY: number, lampZ: number, reach: number, _color: number, strength: number) => {
        const way = Math.hypot(lampX - x, lampY - y, lampZ - z), far = way / reach;
        if (far < 1 && strength > 0.02) {
            sum += (1 - far) ** 2 * strength * Math.min(1, Math.max(0, (lampY - y) / Math.max(way, 1) * 1.1 + 0.3));
        }
    };
    for (const batch of batches) {
        batch.light({ add });
    }
    return sum;
}
/** The greatest change from one frame to the next, how many of them most eyes would notice, and the mean. */
export function judgeLight(seen: readonly number[], least = 0.02) {
    const steps = seen.slice(1).map((now, i) => Math.abs(now / seen[i] - 1));
    return { worst: Math.max(...steps), jumps: steps.filter((step) => step > least).length, mean: seen.reduce((sum, one) => sum + one, 0) / seen.length };
}
