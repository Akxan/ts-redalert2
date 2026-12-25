import { Fader } from "../Fader";
import { Mp3Frames } from "./Mp3Frames";
import type { MusicPiece } from "./MusicPieces";
import { PieceStream } from "./PieceStream";
/** Seconds in which one piece goes over into the next. */
const CROSS_FADE = 2;
interface Running {
    stream: PieceStream;
    fader: Fader;
}
/** Plays one piece at a time and lets it go over into the next one. */
export class MusicDeck {
    private running?: Running;
    /** Counts the wishes, only the last one is fulfilled. */
    private wish = 0;
    /** Whose failure was told already. */
    private told = new Set<string>();
    /**
     * @param getInput Where the music goes. Undefined while there is no audio.
     * @param read Loads the MP3 file of a piece
     */
    constructor(private getInput: () => AudioNode | undefined, private read: (id: string) => Promise<ArrayBuffer>) { }
    /**
     * Without a file it only gets silent.
     * @param repeats Whether the piece goes on and on, if it has a part for that
     * @param onFailed It has begun, but cannot go on
     * @returns Whether the piece can be played
     */
    async play(piece: MusicPiece, repeats: boolean, onEnded: () => void, onFailed?: () => void): Promise<boolean> {
        const wish = ++this.wish;
        const frames = await this.load(piece.id);
        if (wish !== this.wish) {
            return !!frames;
        }
        this.fadeOut();
        const input = this.getInput();
        if (!frames || !input) {
            return !!frames;
        }
        const fader = new Fader(input.context);
        fader.fade(Math.pow(10, piece.gain / 20), CROSS_FADE);
        fader.node.connect(input);
        const stream = new PieceStream(frames, fader.node, {
            loop: repeats ? piece.loop : null,
            onEnded: () => wish === this.wish && onEnded(),
            onError: (error) => {
                this.report(piece.id, error);
                if (wish === this.wish) {
                    onFailed?.();
                }
            },
        });
        this.running = { stream, fader };
        stream.start();
        return true;
    }
    stop(): void {
        this.wish++;
        this.fadeOut();
    }
    private async load(id: string): Promise<Mp3Frames | undefined> {
        try {
            return new Mp3Frames(new Uint8Array(await this.read(id)));
        }
        catch (error) {
            this.report(id, error);
        }
    }
    private report(id: string, error: unknown): void {
        if (!this.told.has(id)) {
            this.told.add(id);
            console.warn(`The music "${id}" is silent, it could not be played`, error);
        }
    }
    private fadeOut(): void {
        const { running } = this;
        if (running) {
            this.running = undefined;
            running.fader.fade(0, CROSS_FADE);
            running.stream.stop(CROSS_FADE);
        }
    }
}
