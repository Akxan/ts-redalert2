import { EventDispatcher } from '@/util/event';
import type { RoomOptions } from './gameOptions';
import { decodeMapChunk, encodeMapChunk, MapReceiver, nextMapOffset } from './MapTransfer';
import type { ClientMessage } from './protocol';

const MAX_WAITING_BYTES = 256 * 1024;
const WAIT_MILLIS = 50;

/** Maps on this computer. */
export interface MapLibrary {
    /** The map with this name, if it is here and the same file. */
    find(name: string, digest: string): Promise<Uint8Array | undefined>;
    /** Keeps a map that came from another player, so that it is there the next time. */
    keep(name: string, bytes: Uint8Array): Promise<void>;
}

/** The way a map takes to somebody else. */
export interface MapLine {
    readonly bufferedBytes: number;
    send(message: Uint8Array): void;
}

export type RoomMapState = 'none' | 'checking' | 'missing' | 'loading' | 'ready';

/**
 * The map of the room on this computer. Original maps must be there already; a custom map comes from
 * somebody who has it, usually the host.
 */
export class RoomMap {
    readonly onChange = new EventDispatcher<this, RoomMapState>();
    private options?: RoomOptions;
    private bytes?: Uint8Array;
    private receiver?: MapReceiver;
    private _state: RoomMapState = 'none';
    private waiting: { resolve(bytes: Uint8Array): void; reject(error: Error): void }[] = [];
    /** The transfer that is under way on each line, by its number. */
    private uploads = new WeakMap<MapLine, number>();
    private uploadCount = 0;

    constructor(private readonly library: MapLibrary, private readonly tell: (message: ClientMessage) => void) { }

    get state(): RoomMapState {
        return this._state;
    }

    /** How much of a custom map has arrived. */
    get percent(): number {
        return this._state === 'ready' ? 100 : this.receiver?.percent ?? 0;
    }

    /** Follows the choice of the host. Without a room there is no map. */
    use(options: RoomOptions | undefined): void {
        if (options?.mapDigest === this.options?.mapDigest) {
            return;
        }
        this.options = options;
        this.bytes = undefined;
        this.receiver = undefined;
        this.waiting.splice(0).forEach(({ reject }) => reject(new Error('The room uses another map now')));
        this.setState(options ? 'checking' : 'none');
        if (options) {
            void this.lookUp(options);
        }
    }

    /** After a break, or with a new host, nobody knows any more that this computer waits for the map. */
    askAgain(): void {
        if (this._state === 'loading') {
            this.receiver = new MapReceiver(this.options!.mapDigest, this.options!.mapSizeBytes);
            this.report(false);
        }
    }

    /** The bytes of the map as soon as they are here. */
    load(): Promise<Uint8Array> {
        return new Promise((resolve, reject) => {
            if (this.bytes) {
                resolve(this.bytes);
            }
            else if (this._state === 'missing' || this._state === 'none') {
                reject(new Error('This computer does not have the map'));
            }
            else {
                this.waiting.push({ resolve, reject });
            }
        });
    }

    receive(message: Uint8Array): void {
        const chunk = decodeMapChunk(message);
        if (!this.receiver || chunk.digest !== this.receiver.digest) {
            // Of a map the host has replaced meanwhile.
            return;
        }
        const map = this.receiver.add(chunk);
        if (map) {
            this.library.keep(this.options!.mapName, map).catch((error) => console.error('[RoomMap] Map not kept', error));
            this.finish(map);
        }
        else {
            this.onChange.dispatch(this, this._state);
        }
    }

    /** Sends the map piece by piece. A new request on the same line replaces the one before. */
    async upload(digest: string, line: MapLine): Promise<void> {
        const upload = ++this.uploadCount;
        this.uploads.set(line, upload);
        const map = await this.load();
        for (let offset = 0; offset < map.length; offset = nextMapOffset(offset)) {
            while (line.bufferedBytes > MAX_WAITING_BYTES) {
                await new Promise((resolve) => setTimeout(resolve, WAIT_MILLIS));
            }
            if (upload !== this.uploads.get(line) || this.options?.mapDigest !== digest) {
                return;
            }
            line.send(encodeMapChunk(map, digest, offset));
        }
    }

    /** A line broke: the rest of the map alone would be worth nothing on the next one. */
    stopUploads(): void {
        this.uploads = new WeakMap();
    }

    private async lookUp(options: RoomOptions): Promise<void> {
        const bytes = await this.library.find(options.mapName, options.mapDigest).catch(() => undefined);
        if (this.options !== options) {
            return;
        }
        if (bytes) {
            this.finish(bytes);
            return;
        }
        if (options.mapOfficial) {
            this.setState('missing');
            this.waiting.splice(0).forEach(({ reject }) => reject(new Error(`${options.mapName} is not on this computer`)));
        }
        else {
            this.receiver = new MapReceiver(options.mapDigest, options.mapSizeBytes);
            this.setState('loading');
        }
        this.report(false);
    }

    private finish(bytes: Uint8Array): void {
        this.bytes = bytes;
        this.receiver = undefined;
        this.setState('ready');
        this.report(true);
        this.waiting.splice(0).forEach(({ resolve }) => resolve(bytes));
    }

    private report(present: boolean): void {
        this.tell({ type: 'map-status', digest: this.options!.mapDigest, present });
    }

    private setState(state: RoomMapState): void {
        this._state = state;
        this.onChange.dispatch(this, state);
    }
}
