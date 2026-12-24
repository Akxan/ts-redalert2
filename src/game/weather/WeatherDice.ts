/** Own random numbers: those of the match must not be touched, or every battle would take another course. */
export class WeatherDice {
    constructor(private state: number) { }
    /** @param turn Every phase of the weather has numbers of its own, whoever has asked for later ones already */
    static forPhase(seed: number, turn: number): WeatherDice {
        return new WeatherDice(Math.imul(seed ^ Math.imul(turn + 1, 0x9e3779b1), 0x5bd1e995));
    }
    /** From 0 to 1, without the 1. */
    next(): number {
        const state = (this.state = (this.state + 0x6d2b79f5) | 0);
        let t = Math.imul(state ^ (state >>> 15), state | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    /** Whole number between min and max, both included. */
    int(min: number, max: number): number {
        return min + Math.floor(this.next() * (max - min + 1));
    }
}
/** The same for everybody in a match and in its recording, because both know these two. */
export function createWeatherSeed(gameId: string | number, timestamp: number): number {
    let hash = 0x811c9dc5;
    for (const char of `${gameId}:${timestamp}`) {
        hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193);
    }
    return hash >>> 0;
}
