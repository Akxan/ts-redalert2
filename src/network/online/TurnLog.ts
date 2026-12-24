import { decodeTurns, encodeTurns, MAX_TURNS_PER_MESSAGE, type Turn } from './matchMessages';

const DEFAULT_MAX_BYTES = 8 * 1024 * 1024;
/** So many turns are packed at a time. The newest ones, which everybody still asks for, stay as they are. */
const PACK_TURNS = 256;

/**
 * All turns of a match so far, for players who come back. Older ones are kept as the bytes of a message,
 * which take a twentieth of the memory. Beyond its size limit the log forgets the oldest ones.
 */
export class TurnLog {
    private readonly packs: Uint8Array[] = [];
    private readonly recent: Turn[] = [];
    private forgottenPacks = 0;
    private packedBytes = 0;

    constructor(private readonly maxBytes = DEFAULT_MAX_BYTES) { }

    /** Number of turns ever added, which is also the number of the next one. */
    get length(): number {
        return this.firstRecent + this.recent.length;
    }

    get firstKept(): number {
        return this.forgottenPacks * PACK_TURNS;
    }

    append(turn: Turn): void {
        this.recent.push(turn);
        if (this.recent.length === PACK_TURNS * 2) {
            this.pack();
        }
    }

    /** Turns from the given one on, at most as many as fit into one message. */
    read(from: number, maxBytes: number): Turn[] {
        if (from < this.firstKept) {
            throw new RangeError(`Turn ${from} is no longer kept`);
        }
        const turns: Turn[] = [];
        let bytes = 0;
        for (const turn of this.entries(from)) {
            bytes += turnBytes(turn);
            if (turns.length && (bytes > maxBytes || turns.length === MAX_TURNS_PER_MESSAGE)) {
                break;
            }
            turns.push(turn);
        }
        return turns;
    }

    *entries(from = this.firstKept): Iterable<Turn> {
        for (let at = from; at < this.firstRecent; at += PACK_TURNS - at % PACK_TURNS) {
            yield* decodeTurns(this.packs[Math.floor(at / PACK_TURNS) - this.forgottenPacks]).slice(at % PACK_TURNS);
        }
        yield* this.recent.slice(Math.max(0, from - this.firstRecent));
    }

    private get firstRecent(): number {
        return (this.forgottenPacks + this.packs.length) * PACK_TURNS;
    }

    private pack(): void {
        const pack = encodeTurns(this.recent.splice(0, PACK_TURNS));
        this.packs.push(pack);
        this.packedBytes += pack.length;
        while (this.packedBytes > this.maxBytes) {
            this.packedBytes -= this.packs.shift()!.length;
            this.forgottenPacks++;
        }
    }
}

/** At most so many bytes of a message. */
function turnBytes(turn: Turn): number {
    return turn.reduce((sum, order) => sum + order.payload.length + 4, 3);
}
