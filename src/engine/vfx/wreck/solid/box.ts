/** The box around the points on which something heavy can lie, in its own space. */
export interface Box {
    /** Its middle. */
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** Half its size along the three axes. */
    readonly halfX: number;
    readonly halfY: number;
    readonly halfZ: number;
}
const known = new WeakMap<Float32Array, Box>();
/** @param support x, y, z of each point. A piece that loses something gets new ones, so every list is measured once. */
export function measureBox(support: Float32Array): Box {
    let box = known.get(support);
    if (!box) {
        const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < support.length; i++) {
            low[i % 3] = Math.min(low[i % 3], support[i]);
            high[i % 3] = Math.max(high[i % 3], support[i]);
        }
        const [x, y, z] = low.map((from, axis) => (from + high[axis]) / 2), [halfX, halfY, halfZ] = low.map((from, axis) => Math.max(1, (high[axis] - from) / 2));
        known.set(support, (box = { x, y, z, halfX, halfY, halfZ }));
    }
    return box;
}
