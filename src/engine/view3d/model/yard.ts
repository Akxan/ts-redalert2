import type { LoadedModel } from './ModelLibrary';
import { POSITION_STEP } from './ModelPack';
/** World units: a higher one is a roof or a ramp. */
const HIGHEST = 30;
/** Share of the ground below a building that a yard covers at least. */
const SMALLEST = 0.2;
const yards = new WeakMap<LoadedModel, number>();
/** World units from the ground up to the paved yard that the walls of a building stand on, 0 if there is none. */
export function yardOf(model: LoadedModel): number {
    let yard = yards.get(model);
    if (yard === undefined) {
        yards.set(model, yard = findYard(model));
    }
    return yard;
}
function findYard({ def: { bounds: [minX, , minZ, maxX, , maxZ] }, source: { index: { array: corners }, attributes: { position: { array: p } } }, range }: LoadedModel): number {
    // Of all that lies flat and low, the height at which there is most of it.
    const areas = new Float32Array(HIGHEST + 1), [first, count] = range('', 'core');
    for (let i = first; i < first + count; i += 3) {
        const a = corners[i] * 4, b = corners[i + 1] * 4, c = corners[i + 2] * 4, height = p[a + 1];
        if (height !== p[b + 1] || height !== p[c + 1]) {
            continue;
        }
        const size = ((p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2])) / 2, level = Math.round(height * POSITION_STEP);
        if (size > 0 && level > 0 && level <= HIGHEST) {
            areas[level] += size * POSITION_STEP * POSITION_STEP;
        }
    }
    const yard = areas.reduce((best, size, level) => size > areas[best] ? level : best, 0);
    return areas[yard] > (maxX - minX) * (maxZ - minZ) * SMALLEST ? yard : 0;
}
