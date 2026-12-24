/** Share of the power of all loops together below which one of them cannot be heard, 22 dB. */
const LEAST = 0.0063;
/** One that plays goes on until it is 2 dB below what would start it, or it would come and go. */
const PATIENCE = 0.63;
/**
 * What is loud hides what is quiet. Loops that drown in the others are not played, each of them takes up to nine megabytes.
 * Only for the surroundings: tracks and fires tell the player something.
 */
export class Masking {
    /** Loops that are heard at the same time. */
    limit = 8;
    private powers: number[] = [];
    private least = Infinity;
    /** Begins the next frame. What was wanted in the last one is what the ear is full of now. */
    update(): void {
        const { powers, limit } = this;
        const total = powers.sort((a, b) => b - a).reduce((sum, power) => sum + power, 0);
        this.least = total > 0 ? Math.max(total * LEAST, powers[limit] ?? 0) : Infinity;
        powers.length = 0;
    }
    /** To be asked once per frame for every loop that is wanted. @param loudness As a factor, see `toFactor` */
    isHeard(loudness: number, isPlaying: boolean): boolean {
        const power = loudness * loudness;
        this.powers.push(power);
        return power > this.least * (isPlaying ? PATIENCE : 1);
    }
}
