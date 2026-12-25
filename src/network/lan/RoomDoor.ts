import { createUuid } from '@/util/uuid';
import { LanError, type LanErrorCode } from './LanError';
import type { LanMeshSession } from './LanMeshSession';
const DESK = '/lan-rooms';
/** After a failure the host asks again so much later, and a guest is given up when he has not come in after that. */
const AGAIN_MILLIS = 3000, ANSWER_MILLIS = 15000;
/** A guest waits so long for his invitation and for the line after it. */
const WAIT_MILLIS = 25000, LINE_MILLIS = 15000;
type DoorMesh = Pick<LanMeshSession, 'createRoomInvite' | 'importPayload' | 'getSnapshot' | 'onSnapshotChange' | 'reset'>;
type Ask = (question: Record<string, unknown>, signal: AbortSignal) => Promise<{ status: number; body: any }>;
const ask: Ask = async (question, signal) => {
    const response = await fetch(DESK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(question), signal });
    return { status: response.status, body: await response.json().catch(() => ({})) };
};
const FAULTS: Record<string, LanErrorCode> = { 'no-room': 'no-room', 'no-guest': 'no-answer', full: 'room-full', 'too-many': 'too-many' };
/**
 * The way into a room by its code. Whoever serves the page keeps a desk (see server/RoomDesk.ts) where host and guest leave
 * the two descriptions with which browsers connect directly. After that the desk is not needed any more.
 */
export class RoomDoor {
    /** The desk knows the room: others can come in. */
    isOpen = false;
    /** Where others open the game, if the address in this browser is of no use to them. */
    page?: string;
    private readonly key = createUuid();
    private code?: string;
    private watch?: AbortController;
    private entry?: AbortController;
    constructor(private readonly mesh: DoorMesh, private readonly onChange: () => void, private readonly askDesk: Ask = ask) { }
    /** Lets guests in by this code, or nobody without one. */
    keep(code: string | undefined): void {
        if (code === this.code) {
            return;
        }
        const { code: before } = this;
        this.watch?.abort();
        this.watch = undefined;
        this.code = code;
        this.isOpen = false;
        if (before) {
            void this.askDesk({ do: 'close', code: before, key: this.key }, AbortSignal.timeout(5000)).catch(() => undefined);
        }
        if (code) {
            this.watch = new AbortController();
            void this.serve(code, this.watch.signal);
        }
    }
    /** Goes into the room with this code. Done when there is a line to the host. */
    async enter(code: string): Promise<void> {
        this.leave();
        const entry = this.entry = new AbortController(), { signal } = entry, guest = createUuid();
        try {
            await this.demand({ do: 'knock', code, guest }, signal);
            let invitation: string | undefined, address: string | undefined;
            for (const end = Date.now() + WAIT_MILLIS; !invitation;) {
                if (Date.now() > end) {
                    throw new LanError('no-answer');
                }
                ({ text: invitation, address } = await this.demand({ do: 'wait', code, guest }, signal));
            }
            await this.mesh.importPayload(invitation, address);
            signal.throwIfAborted();
            const { activeQrPayloadKind: kind, activeQrPayloadText: text } = this.mesh.getSnapshot();
            if (kind !== 'join-response') {
                throw new LanError('no-answer');
            }
            await this.demand({ do: 'answer', code, guest, text }, signal);
            await this.waitFor(() => this.mesh.getSnapshot().directPeerCount > 0, LINE_MILLIS, signal);
        }
        catch (error) {
            if (!signal.aborted) {
                this.mesh.reset();
            }
            throw error;
        }
        finally {
            if (this.entry === entry) {
                this.entry = undefined;
            }
        }
    }
    /** The guest has changed his mind. */
    leave(): void {
        this.entry?.abort();
        this.entry = undefined;
    }
    private async demand(question: Record<string, unknown>, signal: AbortSignal): Promise<any> {
        let answer;
        try {
            answer = await this.askDesk(question, signal);
        }
        catch (error) {
            signal.throwIfAborted();
            console.warn('[RoomDoor] Nobody at the desk', error);
            throw new LanError('no-desk');
        }
        if (answer.status !== 200) {
            throw new LanError(FAULTS[answer.body?.error] ?? 'no-desk');
        }
        return answer.body;
    }
    private async serve(code: string, signal: AbortSignal): Promise<void> {
        /** Guests that have knocked, the first one is let in. */
        const waiting: string[] = [];
        let current: { guest: string; since: number } | undefined;
        while (!signal.aborted) {
            try {
                ({ page: this.page } = await this.demand({ do: 'open', code, key: this.key }, signal));
                this.tell(true);
                while (!signal.aborted) {
                    const { knocks = [], answers = [] } = await this.demand({ do: 'news', code, key: this.key }, signal);
                    waiting.push(...knocks.filter((guest: string) => !waiting.includes(guest)));
                    for (const { guest, text, address } of answers) {
                        if (guest === current?.guest) {
                            current = undefined;
                            await this.mesh.importPayload(text, address).catch((error) => console.warn('[RoomDoor] Guest not let in', error));
                        }
                    }
                    if (current && (waiting.includes(current.guest) || Date.now() - current.since > ANSWER_MILLIS)) {
                        current = undefined;
                    }
                    if (!current && waiting.length) {
                        const guest = waiting.shift()!;
                        await this.mesh.createRoomInvite();
                        signal.throwIfAborted();
                        const { activeQrPayloadKind: kind, activeQrPayloadText: invitation } = this.mesh.getSnapshot();
                        if (kind === 'invite') {
                            current = { guest, since: Date.now() };
                            // Who has gone in the meantime does not keep the next one waiting.
                            await this.demand({ do: 'invite', code, key: this.key, guest, text: invitation }, signal).catch((error) => {
                                current = undefined;
                                if (!(error instanceof LanError) || error.code !== 'no-answer') {
                                    throw error;
                                }
                            });
                        }
                    }
                }
            }
            catch (error) {
                if (signal.aborted) {
                    return;
                }
                this.tell(false);
                await new Promise((resolve) => setTimeout(resolve, AGAIN_MILLIS));
            }
        }
    }
    private tell(isOpen: boolean): void {
        if (this.isOpen !== isOpen) {
            this.isOpen = isOpen;
            this.onChange();
        }
    }
    private waitFor(isDone: () => boolean, millis: number, signal: AbortSignal): Promise<void> {
        return new Promise((resolve, reject) => {
            const check = (): void => {
                if (isDone()) {
                    end();
                    resolve();
                }
            }, stop = (): void => {
                end();
                reject(signal.reason);
            }, end = (): void => {
                clearTimeout(timer);
                this.mesh.onSnapshotChange.unsubscribe(check);
                signal.removeEventListener('abort', stop);
            };
            const timer = setTimeout(() => {
                end();
                reject(new LanError('no-answer'));
            }, millis);
            this.mesh.onSnapshotChange.subscribe(check);
            signal.addEventListener('abort', stop);
            check();
        });
    }
}
