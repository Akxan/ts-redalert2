import { decodeMapChunk, encodeMapChunk, MapReceiver, nextMapOffset } from '@/network/online/MapTransfer';
import { RoomError } from '@/network/online/Room';
import type { Session } from './Session';

/** Sections without which no map can be played. Anything else is not stored or passed on. */
const MAP_MARKS = ['[Map]', '[IsoMapPack5]', '[Basic]'];

/**
 * The custom map of one room: comes once from a member who has it and goes to those who lack it. It lives in
 * memory as long as the room uses it. Original maps are never asked for; everybody has his own.
 */
export class MapStore {
    /** Only there while somebody sends the map. */
    private receiver?: MapReceiver;
    private map?: Uint8Array;
    /** Who still gets the map, and how far he is. */
    private readonly receivers = new Map<Session, number>();

    constructor(readonly digest: string, private readonly size: number) { }

    /** Somebody waits for it, and it is not here yet. */
    get isWanted(): boolean {
        return !this.map && this.receivers.size > 0;
    }

    /** How far the map has come on its way to somebody who waits for it: half of the way is that to this server. */
    percentOf(session: Session): number | undefined {
        const offset = this.receivers.get(session);
        const arrived = this.map ? 100 : this.receiver?.percent;
        return offset === undefined || arrived === undefined ? undefined : Math.floor(arrived / 2 + offset / this.size * 50);
    }

    request(session: Session): void {
        this.receivers.set(session, 0);
        this.pump(session);
    }

    /** Somebody has been asked for the map and sends it from its beginning. */
    expect(): void {
        this.receiver = new MapReceiver(this.digest, this.size);
    }

    /** Whoever sent it is gone. */
    interrupt(): void {
        this.receiver = undefined;
    }

    receive(bytes: Uint8Array): void {
        const chunk = decodeMapChunk(bytes);
        if (!this.receiver || chunk.digest !== this.digest) {
            // Was still under way when the host changed the map.
            return;
        }
        const map = this.receiver.add(chunk);
        if (!map) {
            return;
        }
        this.receiver = undefined;
        const text = Buffer.from(map).toString('latin1');
        if (!MAP_MARKS.every((mark) => text.includes(mark))) {
            this.receivers.clear();
            throw new RoomError('map-rejected');
        }
        this.map = map;
        this.receivers.forEach((_, session) => this.pump(session));
    }

    /** Sends as much as the line takes now; called again when it has room. */
    pump(session: Session): void {
        let offset = this.receivers.get(session);
        if (offset === undefined || !this.map) {
            return;
        }
        while (offset < this.map.length && session.writable) {
            session.sendBytes(encodeMapChunk(this.map, this.digest, offset));
            offset = nextMapOffset(offset);
        }
        if (offset < this.map.length) {
            this.receivers.set(session, offset);
        }
        else {
            this.receivers.delete(session);
        }
    }

    forget(session: Session): void {
        this.receivers.delete(session);
    }
}
