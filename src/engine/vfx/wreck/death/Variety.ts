import type { VfxRandom } from "../../core/VfxRandom";
/** How likely each way to end is, 0 or left out = never. */
export type Chances<T extends string> = Partial<Record<T, number>>;
const MAX_TYPES = 80;
/** So many of the last ways a type ended do not come again as long as there are others. */
const REMEMBERED = 4;
/** Chooses how something ends, so that things of the same type hardly ever end the same way twice in a row. */
export class Variety<T extends string> {
    private last = new Map<string, T[]>();
    constructor(private random: VfxRandom) { }
    choose(type: string, chances: Chances<T>): T | undefined {
        const last = this.last.get(type) ?? [];
        const possible = (Object.keys(chances) as T[]).filter((way) => chances[way]! > 0);
        // The oldest memories go first when everything that is possible was seen lately.
        const fresh = possible.filter((way) => !last.includes(way));
        const choice = fresh.length ? this.draw(fresh, chances) : last.find((way) => possible.includes(way));
        if (choice) {
            this.remember(type, last, choice);
        }
        return choice;
    }
    private draw(ways: readonly T[], chances: Chances<T>): T {
        let left = this.random.next() * ways.reduce((sum, way) => sum + chances[way]!, 0);
        return ways.find((way) => (left -= chances[way]!) < 0) ?? ways[ways.length - 1];
    }
    private remember(type: string, last: readonly T[], way: T): void {
        // Put at the end again, so that the types not seen for the longest time are forgotten.
        this.last.delete(type);
        this.last.set(type, [...last.filter((other) => other !== way), way].slice(-REMEMBERED));
        if (this.last.size > MAX_TYPES) {
            this.last.delete(this.last.keys().next().value!);
        }
    }
}
