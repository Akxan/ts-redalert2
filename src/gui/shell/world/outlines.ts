import { clamp, MAX_LAT, toU, toV } from './geo';
import type { NationId } from './nations';
/** Rings of points in fiftieths of a degree: the first one from the middle of the map, every other from the one before. */
export type Shape = readonly (readonly number[])[];
export interface Outlines {
    readonly land: Shape;
    readonly nations: Readonly<Record<NationId, Shape>>;
}
const STEPS_PER_DEGREE = 50;
let loading: Promise<Outlines> | undefined;
/** The file only comes when a map is wanted, and stays. */
export function loadOutlines(): Promise<Outlines> {
    loading ??= import('./data/outlines.json').then((file) => file.default as unknown as Outlines);
    loading.catch(() => { loading = undefined; });
    return loading;
}
/** Calls back for every point of a shape, in the Mercator square. */
export function trace(shape: Shape, point: (u: number, v: number, isFirst: boolean) => void): void {
    for (const ring of shape) {
        let lon = 0, lat = 0;
        for (let i = 0; i < ring.length; i += 2) {
            lon += ring[i];
            lat += ring[i + 1];
            point(toU(lon / STEPS_PER_DEGREE), toV(clamp(lat / STEPS_PER_DEGREE, -MAX_LAT, MAX_LAT)), i === 0);
        }
    }
}
