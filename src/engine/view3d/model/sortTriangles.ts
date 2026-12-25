import { POSITION_STEP, type Levels, type ModelDef, type Range } from './ModelPack';
import type { PackData } from './readPack';
/** Triangles per slice, and the least and the most slices that a model is cut into. */
const PER_SLICE = 120, FEWEST = 4, MOST = 32;
/**
 * Puts the triangles of every model in order from its top to its foot. The camera and the sun always look down on it, so what hides the
 * rest is drawn first, and the graphics card leaves out what is behind it instead of painting it twice. In slices, within which
 * the old order stays: neighbours share corners that are worked out only once. The two halves of a rectangle never part.
 */
export function sortTriangles({ index: { models }, position, part, indices }: PackData): void {
    const defs = Object.values(models), sorted = new Set<number>();
    // Levels and states share triangles: every piece between two borders keeps its place.
    const borders = [...new Set(defs.flatMap(listRanges).flatMap(([first, count]) => [first, first + count]))].sort((a, b) => a - b);
    for (const def of defs) {
        const heights = findHeights(def);
        for (const [first, count] of listRanges(def)) {
            for (let i = borders.indexOf(first); borders[i] < first + count; i++) {
                if (!sorted.has(borders[i])) {
                    sorted.add(borders[i]);
                    sortSlices(indices, borders[i], borders[i + 1], (corner) => position[corner * 4 + 1] * POSITION_STEP + heights[part[corner * 4]]);
                }
            }
        }
    }
}
function sortSlices(indices: Uint16Array | Uint32Array, first: number, end: number, heightOf: (corner: number) => number): void {
    const count = (end - first) / 3, slices = Math.min(MOST, Math.max(FEWEST, Math.round(count / PER_SLICE)));
    const heights = new Float32Array(count), starts = new Uint32Array(slices + 1), old = indices.slice(first, end);
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < count; i++) {
        heights[i] = heightOf(old[i * 3]) + heightOf(old[i * 3 + 1]) + heightOf(old[i * 3 + 2]);
    }
    for (let i = 0; i < count; i++) {
        const other = i + 1 < count && isRectangle(old, i * 3) ? i + 1 : i, height = (heights[i] + heights[other]) / 2;
        heights[i] = heights[other] = height;
        low = Math.min(low, height);
        high = Math.max(high, height);
        i = other;
    }
    const scale = slices / Math.max(high - low, 0.001), sliceOf = (i: number): number => Math.min(slices - 1, Math.floor((high - heights[i]) * scale));
    for (let i = 0; i < count; i++) {
        starts[sliceOf(i) + 1]++;
    }
    for (let i = 1; i < slices; i++) {
        starts[i] += starts[i - 1];
    }
    for (let i = 0; i < count; i++) {
        const to = first + starts[sliceOf(i)]++ * 3;
        indices[to] = old[i * 3];
        indices[to + 1] = old[i * 3 + 1];
        indices[to + 2] = old[i * 3 + 2];
    }
}
/** Do this triangle and the next one share an edge? */
function isRectangle(list: Uint16Array | Uint32Array, at: number): boolean {
    let shared = 0;
    for (let i = at; i < at + 3; i++) {
        shared += list[i] === list[at + 3] || list[i] === list[at + 4] || list[i] === list[at + 5] ? 1 : 0;
    }
    return shared === 2;
}
/**
 * Has nothing that throws the shadow of a model a hole in its picture? Then nobody has to look at the picture for its shadow.
 * A triangle counts as torn if there is a hole anywhere in the box around it.
 */
export function isClosed(def: ModelDef, { index: { atlas }, picture: { width, height, levels: [paint] }, indices, texel }: PackData): boolean {
    const shrink = width / atlas[0];
    for (const [first, count] of listCores(def)) {
        for (let i = first; i < first + count; i += 3) {
            const [a, b, c] = [indices[i] * 2, indices[i + 1] * 2, indices[i + 2] * 2];
            const left = Math.max(0, Math.floor(Math.min(texel[a], texel[b], texel[c]) * shrink)), right = Math.min(width, Math.ceil(Math.max(texel[a], texel[b], texel[c]) * shrink));
            const top = Math.max(0, Math.floor(Math.min(texel[a + 1], texel[b + 1], texel[c + 1]) * shrink)), bottom = Math.min(height, Math.ceil(Math.max(texel[a + 1], texel[b + 1], texel[c + 1]) * shrink));
            for (let y = top; y < bottom; y++) {
                for (let at = (y * width + left) * 2, end = (y * width + right) * 2; at < end; at += 2) {
                    if (!paint[at]) {
                        return false;
                    }
                }
            }
        }
    }
    return true;
}
/** Height of the pivot of every part above the origin, at rest. */
function findHeights({ parts }: ModelDef): number[] {
    const heights: number[] = [];
    for (const { parent, pivot } of parts) {
        heights.push(pivot[1] + (parent < 0 ? 0 : heights[parent]));
    }
    return heights;
}
function listLevels({ range, core, levels, states }: ModelDef): (Range | Levels)[] {
    return [levels ?? (core ? { core: [range[0], core], detail: range } : range), ...Object.values(states ?? {})];
}
function listRanges(def: ModelDef): Range[] {
    return listLevels(def).flatMap((list) => Array.isArray(list) ? [list] : [list.core, list.detail, ...list.fine ? [list.fine] : []]).filter(([, count]) => count > 0);
}
function listCores(def: ModelDef): Range[] {
    return listLevels(def).map((list) => Array.isArray(list) ? list : list.core);
}
