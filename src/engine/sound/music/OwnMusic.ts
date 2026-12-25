import type { MusicDeck } from "./MusicDeck";
import { getTitle, type MusicPiece, type MusicUse } from "./MusicPieces";
/** Uses whose music is over when the piece is over. */
const ONCE: ReadonlySet<MusicUse> = new Set<MusicUse>(["victory", "defeat"]);
/** Milliseconds after which a file that did not come is asked for again, each time twice as long as before. */
const FIRST_PAUSE = 5_000;
const LONGEST_PAUSE = 300_000;
/** A piece in the list of the player. */
export interface OwnItem {
    readonly name: string;
    readonly label: string;
    readonly seconds: number;
}
interface OwnMusicOptions {
    loadPieces(): Promise<MusicPiece[]>;
    /** Resolves when music can be heard. Before that nothing big is loaded. */
    untilAudible(): Promise<void>;
    getLanguage(): string;
    random?(): number;
    wait?(millis: number): Promise<void>;
}
/** Our own pieces, for players without the original ones: one for every page, and in a battle all of them in turn. */
export class OwnMusic {
    /** Battles go through the list in random order, or else as it stands there. */
    isShuffled = true;
    /** Plays the same battle piece again and again. */
    isRepeating = false;
    /** The battle piece that is played last, for the next time. */
    repeatedName?: string;
    private pieces: MusicPiece[] = [];
    private list: OwnItem[] = [];
    /** Whether there is a list now. */
    private loading?: Promise<boolean>;
    private hasTold = false;
    private pause = FIRST_PAUSE;
    private current?: MusicPiece;
    /** What was not played yet in this round of the battle pieces. */
    private rest: MusicPiece[] = [];
    private wish = 0;
    constructor(private deck: MusicDeck, private options: OwnMusicOptions) { }
    /** All pieces, empty until they are known. */
    get items(): readonly OwnItem[] {
        return this.list;
    }
    get currentItem(): OwnItem | undefined {
        return this.current && this.list[this.pieces.indexOf(this.current)];
    }
    /** Never throws, without a piece for the use it gets silent. */
    async playFor(use: MusicUse): Promise<void> {
        this.pause = FIRST_PAUSE;
        await this.playNext(use, ++this.wish);
    }
    async playItem(item: OwnItem): Promise<void> {
        this.pause = FIRST_PAUSE;
        await this.start(this.pieces[this.list.indexOf(item)], "battle", ++this.wish);
    }
    stop(): void {
        this.wish++;
        this.current = undefined;
        this.deck.stop();
    }
    /**
     * Finds out which pieces there are.
     * @returns False if that has failed. The next call tries again.
     */
    prepare(): Promise<boolean> {
        return (this.loading ??= this.loadPieces());
    }
    private async loadPieces(): Promise<boolean> {
        try {
            this.pieces = await this.options.loadPieces();
            const language = this.options.getLanguage();
            this.list = this.pieces.map((piece) => ({ name: `own:${piece.id}`, label: getTitle(piece, language), seconds: piece.seconds }));
            return true;
        }
        catch (error) {
            this.loading = undefined;
            if (!this.hasTold) {
                this.hasTold = true;
                console.warn("There is no music of our own yet", error);
            }
            return false;
        }
    }
    private async playNext(use: MusicUse, wish: number): Promise<void> {
        const hasList = await this.prepare();
        if (wish !== this.wish) {
            return;
        }
        if (hasList) {
            await this.start(this.choose(use), use, wish);
        }
        else {
            this.tryAgain(use, wish);
        }
    }
    /** A network that is away for a moment does not make the game silent until the page is loaded again. */
    private tryAgain(use: MusicUse, wish: number): void {
        const { pause, options: { wait = (millis) => new Promise((resolve) => setTimeout(resolve, millis)) } } = this;
        this.pause = Math.min(2 * pause, LONGEST_PAUSE);
        void wait(pause).then(() => {
            if (wish === this.wish) {
                void this.playNext(use, wish);
            }
        });
    }
    /** @param failed How many pieces before this one could not be played */
    private async start(piece: MusicPiece | undefined, use: MusicUse, wish: number, failed = 0): Promise<void> {
        this.current = piece;
        if (!piece) {
            this.deck.stop();
            return;
        }
        const isBattle = use === "battle";
        if (isBattle) {
            this.repeatedName = this.currentItem?.name;
        }
        await this.options.untilAudible();
        if (wish === this.wish) {
            const canPlay = await this.deck.play(piece, !isBattle && !ONCE.has(use), () => {
                this.pause = FIRST_PAUSE;
                if (!ONCE.has(use)) {
                    void this.playNext(use, wish);
                }
            }, () => this.tryAgain(use, wish));
            if (canPlay || wish !== this.wish) {
                return;
            }
            if (isBattle && failed + 1 < this.pieces.length) {
                // One missing file must not end the music of a whole battle.
                this.repeatedName = undefined;
                await this.start(this.choose(use), use, wish, failed + 1);
            }
            else {
                this.tryAgain(use, wish);
            }
        }
    }
    private choose(use: MusicUse): MusicPiece | undefined {
        const fitting = this.pieces.filter((piece) => piece.use.includes(use));
        if (use !== "battle") {
            return this.pick(fitting);
        }
        const repeated = this.pieces[this.list.findIndex(({ name }) => name === this.repeatedName)];
        if (this.isRepeating && repeated) {
            return repeated;
        }
        if (!this.isShuffled) {
            return fitting[(fitting.indexOf(this.current!) + 1) % fitting.length];
        }
        this.rest = this.rest.filter((piece) => fitting.includes(piece));
        if (!this.rest.length) {
            this.rest = fitting;
        }
        const piece = this.pick(this.rest);
        this.rest = this.rest.filter((other) => other !== piece);
        return piece;
    }
    /** Any of them, but not the one that was just heard if there is a choice. */
    private pick(pieces: MusicPiece[]): MusicPiece | undefined {
        const others = pieces.filter((piece) => piece !== this.current);
        const { random = Math.random } = this.options;
        const choice = others.length ? others : pieces;
        return choice[Math.floor(random() * choice.length)];
    }
}
