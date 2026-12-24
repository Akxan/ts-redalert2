import { randomBytes } from 'node:crypto';
import { CLOSE_REFUSED, type Fingerprint, type OnlineErrorCode, type RoomLeftReason, type ServerMessage } from '@/network/online/protocol';
import type { RoomHost } from './RoomHost';
import type { WebSocketConnection } from './ws/WebSocketConnection';

/** While more than this waits in the line, new turns and pieces of a map stay where they are. */
const WRITABLE_BYTES = 128 * 1024;

/** Somebody who introduced himself. He outlives his line for a while and is known again by his token. */
export class Session {
    readonly id = randomBytes(6).toString('hex');
    readonly token = randomBytes(24).toString('hex');
    room?: RoomHost;
    /** Why he lost his room while he was away; he learns it when he comes back. */
    roomLoss?: RoomLeftReason;
    /** Since when the line is broken. */
    awaySince?: number;
    /** Where the line comes from; counts the tries of a password. */
    address = '';
    private connection?: WebSocketConnection;

    constructor(public name: string, public fingerprint: Fingerprint) { }

    get isOnline(): boolean {
        return this.connection !== undefined;
    }

    isConnectedBy(connection: WebSocketConnection): boolean {
        return this.connection === connection;
    }

    /** There and back; rounded, because small changes interest nobody. */
    get delayMillis(): number | undefined {
        const delay = this.connection?.roundTripMillis;
        return delay === undefined ? undefined : Math.max(10, Math.ceil(delay / 10) * 10);
    }

    get writable(): boolean {
        return this.connection !== undefined && this.connection.bufferedBytes < WRITABLE_BYTES;
    }

    /** Takes over a new line. An older one of the same player is closed and does not come back by itself. */
    connect(connection: WebSocketConnection, address: string): void {
        this.refuse('replaced');
        this.connection = connection;
        this.address = address;
        this.awaySince = undefined;
    }

    disconnect(now: number): void {
        this.connection = undefined;
        this.awaySince = now;
    }

    send(message: ServerMessage): void {
        this.connection?.send(JSON.stringify(message));
    }

    sendBytes(bytes: Uint8Array): void {
        this.connection?.send(bytes);
    }

    refuse(code: OnlineErrorCode): void {
        this.connection?.close(CLOSE_REFUSED, code);
        this.connection = undefined;
    }

    close(code: number, reason: string): void {
        this.connection?.close(code, reason);
        this.connection = undefined;
    }
}
