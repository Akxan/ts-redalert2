/** Which row a key leads to. Undefined if the key has nothing to do with it. */
export function rowAfter(key: string, at: number, count: number, page = 8): number | undefined {
    const steps: Partial<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1, PageUp: -page, PageDown: page, Home: -count, End: count };
    const step = steps[key];
    return step === undefined || !count ? undefined : Math.min(count - 1, Math.max(0, at + step));
}
/** Milliseconds after which typed letters begin a new word. */
const PAUSE = 700;
/** Finds a row by its first letters while they are typed. */
export class TypedWord {
    private word = '';
    private last = -Infinity;
    constructor(private readonly now: () => number = () => performance.now()) { }
    /** @returns Number of the row, undefined if the key is no letter or no row begins like that */
    find(key: string, texts: readonly string[], at: number): number | undefined {
        if ([...key].length !== 1 || key === ' ' && !this.isTyping) {
            return undefined;
        }
        this.word = (this.isTyping ? this.word : '') + key.toLowerCase();
        this.last = this.now();
        // The same letter again goes on to the next row that begins with it.
        const isSame = [...this.word].every((letter) => letter === this.word[0]), word = isSame ? this.word[0] : this.word, from = isSame ? at + 1 : at;
        for (let i = 0; i < texts.length; i++) {
            const row = (from + i + texts.length) % texts.length;
            if (texts[row].trim().toLowerCase().startsWith(word)) {
                return row;
            }
        }
        return undefined;
    }
    private get isTyping(): boolean {
        return this.now() - this.last < PAUSE;
    }
}
