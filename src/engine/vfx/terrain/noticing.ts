/**
 * How much of a change it takes until somebody notices it. Whatever happens on the ground is counted in such steps:
 * 1 = two hundredths lighter or darker, what an eye can just tell on even ground if it sees both one after the other.
 * `landShader.ts` decides what the fields of a page do to the picture.
 */
/** Steps per world unit of height, and per unit of every shade. */
export const LEVEL_SEEN = 2;
export const SOOT_SEEN = 50;
export const STAIN_SEEN = 40;
export const SOIL_SEEN = 25;
export const MUD_SEEN = 12;
export const COVER_SEEN = 40;
export const DAMP_SEEN = 6;
export const PACKED_SEEN = 10;
/** Tracks close below no snow as well: nothing to see, but not the same any more. */
export const UNSEEN = 1e-6;
/** Water stands between the clods from the first depth on, and covers them from the second one on. */
const SHALLOW = 0.6;
const CLOSED = 2;
/** So many cells have to differ by a step until one sees it, or fewer of them by more. */
const LEAST_CELLS = 6;
/** Share of the picture of a cell that is water. */
function getPool(water: number): number {
    return water < SHALLOW ? 0 : water < CLOSED ? (water - SHALLOW) / (CLOSED - SHALLOW) : 1;
}
/** How much one still sees of the shades of the ground through the water on it. */
export function getVeil(water: number): number {
    return water < SHALLOW ? 1 : 1 - getPool(water) * Math.min(1, 0.5 + 0.03 * water);
}
/**
 * What one sees of a liquid, counted in the same steps. The film of water that runs down a wall is not seen, blood hides
 * the ground as soon as it is a little thick, and in water a little of it goes a long way.
 * @param fluid Water, blood, oil or red snow, in the order of `TerrainPage.fluids`
 * @param water Depth of the water in the same place
 */
export function look(fluid: number, amount: number, water: number): number {
    if (fluid === 0) {
        return amount < 0.4 ? amount * 1e-3 : 4 * Math.min(CLOSED - 0.4, amount - 0.4) + 0.3 * amount;
    }
    if (fluid === 1 && water > SHALLOW) {
        const red = (2.4 * amount) / (0.12 + water * 0.022);
        return 24 * getPool(water) * red / (1 + red) + UNSEEN * amount;
    }
    if (fluid === 3) {
        return water > SHALLOW ? UNSEEN * amount : (100 * amount) / (1 + 5 * amount) + 6 * Math.min(0.6, amount);
    }
    return 130 * Math.min(0.12, amount) + 20 * Math.max(0, Math.min(0.7, amount - 0.12)) + 0.1 * amount;
}
/** The same for how fresh a hit is: a few splinters glow until they have cooled down, and water is brown until the silt has settled. */
export function lookFresh(stir: number, water: number): number {
    return water > SHALLOW ? 12 * getPool(water) * Math.min(0.5, stir) + UNSEEN * stir : 8 * Math.max(0.25, stir) + UNSEEN * stir;
}
/**
 * What one notices of several changes at the same time, from their squares: they are hardly ever in the same direction.
 * @param largest That of the cell that has changed most @param sum That of all cells
 */
export function sumUp(largest: number, sum: number): number {
    return Math.sqrt(Math.min(largest, sum / LEAST_CELLS));
}
