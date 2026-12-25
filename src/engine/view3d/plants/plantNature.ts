import type { LoadedModel } from '../model/ModelLibrary';
import { METER } from '../things/proportions';
/** What a plant drops when it is shaken. */
export enum Foliage {
    Leaves,
    Needles,
    /** Long narrow leaves of palms. */
    Fronds,
    /** Bare or burnt: only twigs. */
    None
}
/** How a plant takes the wind. */
export interface PlantNature {
    /** Swings per second of its trunk when it is ten metres high. */
    readonly rate: number;
    /** How far a storm of 32 m/s pushes its top aside, as a share of its height. */
    readonly supple: number;
    /** Share of a swing that is left after a whole one. The leaves brake it. */
    readonly ringing: number;
    readonly foliage: Foliage;
}
const FIR: PlantNature = { rate: 0.52, supple: 0.3, ringing: 0.46, foliage: Foliage.Needles };
/** Poplars and cypresses: tall, narrow and whippy. */
const COLUMN: PlantNature = { rate: 0.55, supple: 0.36, ringing: 0.42, foliage: Foliage.Leaves };
const BIRCH: PlantNature = { rate: 0.6, supple: 0.37, ringing: 0.4, foliage: Foliage.Leaves };
const WILLOW: PlantNature = { rate: 0.42, supple: 0.22, ringing: 0.3, foliage: Foliage.Leaves };
/** Oak, maple, cherry: a stout trunk below a broad crown, whose boughs do most of it. */
const BROAD: PlantNature = { rate: 0.55, supple: 0.2, ringing: 0.36, foliage: Foliage.Leaves };
const BUSH: PlantNature = { rate: 0.62, supple: 0.28, ringing: 0.3, foliage: Foliage.Leaves };
/** Without leaves the wind finds little hold, but nothing brakes the swing either. */
const BARE: PlantNature = { rate: 0.72, supple: 0.12, ringing: 0.72, foliage: Foliage.None };
const BURNT: PlantNature = { rate: 0.8, supple: 0.06, ringing: 0.66, foliage: Foliage.None };
const PALM: PlantNature = { rate: 0.42, supple: 0.36, ringing: 0.45, foliage: Foliage.Fronds };
const KINDS: readonly (readonly [PlantNature, RegExp])[] = [
    [FIR, /^TREE(03|04|09|11|15|16|18|20)$/], [COLUMN, /^TREE(06|21|26)$/], [BIRCH, /^TREE(07|27)$/], [WILLOW, /^TREE30$/],
    [BUSH, /^(TREE(12|28)$|BUSH_|HEDGE_)/], [BARE, /^TREE(13|17)$/], [BURNT, /^(TREE19$|BURNT_)/], [PALM, /^PALM_/], [BROAD, /^TREE\d\d$/],
];
/** Thinner than this a plant is counted as this high, or the smallest bush would hum. */
const LEAST = 1.6 * METER;
const known = new WeakMap<LoadedModel, PlantNature | null>();
/** Undefined for everything that does not grow. */
export function natureOf(model: LoadedModel): PlantNature | undefined {
    let nature = known.get(model);
    if (nature === undefined) {
        nature = KINDS.find(([, names]) => names.test(model.name))?.[0] ?? null;
        known.set(model, nature);
    }
    return nature ?? undefined;
}
/** Swings per second. Of two trees that are built alike the smaller one is the faster one. @param tall World units */
export function getRate({ rate }: PlantNature, tall: number): number {
    return rate * ((10 * METER) / Math.max(LEAST, tall)) ** 0.8;
}
