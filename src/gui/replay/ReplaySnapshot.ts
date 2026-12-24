import { Replay } from '@/network/gamestate/Replay';
interface Archive {
    saveReplay(replay: Replay): Promise<string>;
    loadList(): Promise<{ id: string }[]>;
    deleteReplay(entry: { id: string }): Promise<void>;
}
/** Stores what a match has recorded so far, for the case that nobody will see its end. */
export class ReplaySnapshot {
    private id?: string;
    private isOver = false;
    private work: Promise<void> = Promise.resolve();
    /** @param archive Where all recordings are */
    constructor(private readonly archive: Archive) { }
    /**
     * Takes the place of the last one of this match. The match and its own recording go on as if nothing had happened.
     * @param name What the player finds it under
     * @param tick The last turn that has been played
     */
    save(replay: Replay, name: string, tick: number): Promise<void> {
        if (this.isOver) {
            return Promise.resolve();
        }
        const copy = Object.assign(new Replay(), replay, {
            name: Replay.sanitizeFileName(name), actionRecords: [...replay.actionRecords], eventRecords: [...replay.eventRecords], hashCheckpoints: [...replay.hashCheckpoints],
        });
        copy.finish(tick);
        return this.next(async () => {
            const id = await this.archive.saveReplay(copy);
            await this.remove();
            this.id = id;
        });
    }
    /** The whole match is stored now. */
    drop(): Promise<void> {
        this.isOver = true;
        return this.next(() => this.remove());
    }
    private async remove(): Promise<void> {
        const { id } = this, entry = id && (await this.archive.loadList()).find((other) => other.id === id);
        this.id = undefined;
        if (entry) {
            await this.archive.deleteReplay(entry);
        }
    }
    /** One after the other: the list of the recordings is one file. */
    private next(action: () => Promise<void>): Promise<void> {
        const result = this.work.then(action);
        this.work = result.catch(() => { });
        return result;
    }
}
