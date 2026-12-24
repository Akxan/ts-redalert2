import { Surface } from "../../core/GroundModel";
/** World units a place that is shelled again and again ends up below the map: 0.7 of a cell. */
export const MAX_DEPTH = 180;
/** Least origin of earth that a hit has moved, as a share of that. What wheels press down or mud lets sink has none. */
export const LEAST_GRIT = 0.02;
/** What the ground is made of, from the top down. */
export enum Layer {
    Turf = 0,
    Topsoil,
    Clay,
    Gravel,
    Bedrock,
    Asphalt,
    Hardcore,
    Sand,
    WetSand,
    FrozenEarth,
    FrozenClay
}
interface Material {
    /** Rise per world unit up to which a wall of it stands. Everything steeper breaks off. */
    stands: number;
    /** The same for what lies on a heap. */
    rests: number;
    /** Share of the usual hole that a shell digs into it. */
    gives: number;
}
export const MATERIALS: Record<Layer, Material> = {
    [Layer.Turf]: { stands: 1.3, rests: 0.75, gives: 1 },
    [Layer.Topsoil]: { stands: 0.95, rests: 0.72, gives: 1 },
    [Layer.Clay]: { stands: 1.05, rests: 0.74, gives: 0.95 },
    [Layer.Gravel]: { stands: 0.78, rests: 0.68, gives: 0.9 },
    [Layer.Bedrock]: { stands: 1.7, rests: 0.8, gives: 0.7 },
    [Layer.Asphalt]: { stands: 2.4, rests: 0.85, gives: 0.7 },
    [Layer.Hardcore]: { stands: 1.1, rests: 0.78, gives: 0.85 },
    [Layer.Sand]: { stands: 0.62, rests: 0.58, gives: 1.05 },
    [Layer.WetSand]: { stands: 0.72, rests: 0.56, gives: 1 },
    [Layer.FrozenEarth]: { stands: 1.5, rests: 0.78, gives: 0.8 },
    [Layer.FrozenClay]: { stands: 1.2, rests: 0.76, gives: 0.85 },
};
/** A layer and the depth in world units at which the next one begins. */
export type Strata = readonly (readonly [layer: Layer, until: number])[];
const MEADOW: Strata = [[Layer.Turf, 7], [Layer.Topsoil, 34], [Layer.Clay, 84], [Layer.Gravel, 124], [Layer.Bedrock, Infinity]];
const DIRT: Strata = [[Layer.Topsoil, 28], [Layer.Clay, 84], [Layer.Gravel, 124], [Layer.Bedrock, Infinity]];
const ROAD: Strata = [[Layer.Asphalt, 10], [Layer.Hardcore, 30], [Layer.Topsoil, 48], [Layer.Clay, 92], [Layer.Gravel, 128], [Layer.Bedrock, Infinity]];
const BEACH: Strata = [[Layer.Sand, 42], [Layer.WetSand, 118], [Layer.Clay, Infinity]];
const WINTER: Strata = [[Layer.FrozenEarth, 46], [Layer.FrozenClay, 88], [Layer.Gravel, 126], [Layer.Bedrock, Infinity]];
/** What lies below each kind of ground. */
export const STRATA: Record<Surface, Strata> = {
    [Surface.Soil]: DIRT,
    [Surface.Grass]: MEADOW,
    [Surface.Hard]: ROAD,
    [Surface.Rock]: [[Layer.Bedrock, Infinity]],
    [Surface.Sand]: BEACH,
    [Surface.Snow]: WINTER,
    [Surface.Water]: BEACH,
};
/** @param depth World units below the untouched ground */
export function layerAt(surface: Surface, depth: number): Layer {
    const strata = STRATA[surface];
    let n = 0;
    while (depth >= strata[n][1]) {
        n++;
    }
    return strata[n][0];
}
