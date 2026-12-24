/** Levels in which the places are counted. */
const RANKS = 1024;
/** From how soon to in which order: that way the shader changes exactly the share of a surface that it wants to. */
export class WearOrder {
    private readonly ranks = new Uint32Array(RANKS + 1);
    /** @param wear 0 to 1 for every place, 0 is one that never changes */
    count(wear: Float32Array, size: number): void {
        const { ranks } = this;
        ranks.fill(0);
        for (let i = 0; i < size; i++) {
            if (wear[i]) {
                ranks[toRank(wear[i])]++;
            }
        }
        for (let rank = 1; rank <= RANKS; rank++) {
            ranks[rank] += ranks[rank - 1];
        }
    }
    /** @returns 255 for the place that changes first, 1 for the last one, 0 for one that never does */
    of(wear: number): number {
        return wear ? Math.max(1, Math.round((255 * this.ranks[toRank(wear)]) / Math.max(1, this.ranks[RANKS]))) : 0;
    }
}
function toRank(wear: number): number {
    return Math.max(1, Math.min(RANKS, Math.round(wear * RANKS)));
}
