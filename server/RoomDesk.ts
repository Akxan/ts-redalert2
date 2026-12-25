import type { IncomingMessage, ServerResponse } from 'node:http';
/** Path at which rooms without a server find each other. */
export const DESK_PATH = '/lan-rooms';
/** No letter or digit that looks like another one. */
const CODE = /^[2-9A-HJKMNP-Z]{8}$/, ID = /^[\w-]{8,64}$/;
/** A question of a host or a guest waits so long for an answer, and nobody is taken for gone before the next one may have come. */
const PATIENCE_MILLIS = 20000, ROOM_MILLIS = 60000, GUEST_MILLIS = 60000;
/** Nobody can take all rooms alone: a house, a school or a server before this one has one address for all. */
const MAX_ROOMS_PER_ADDRESS = 50;
const MAX_ROOMS = 2000, MAX_GUESTS = 16, MAX_TEXT = 64 * 1024, MAX_BODY = MAX_TEXT + 2048;
/** Codes that a visitor may get wrong per minute: nobody finds a room by trying. */
const MAX_WRONG = 20, MINUTE = 60000;
/** Browsers hide the address of a computer from the page, but the desk sees it: with it two of them find each other at once. */
const LOOPBACK = /^(::1|127\.|::ffff:127\.)/;
interface Guest {
    address?: string;
    seen: number;
    isKnown: boolean;
    invitation?: string;
    answer?: string;
    wake?: () => void;
}
interface DeskRoom {
    readonly key: string;
    address?: string;
    seen: number;
    readonly guests: Map<string, Guest>;
    wake?: () => void;
}
export interface DeskAnswer {
    readonly status: number;
    readonly body: Record<string, unknown>;
}
const ok = (body: Record<string, unknown> = {}): DeskAnswer => ({ status: 200, body });
const no = (status: number, error: string): DeskAnswer => ({ status, body: { error } });
/**
 * Where the computers of a room without a server find each other: the host leaves a code of eight letters and digits, a guest names
 * it, and the desk passes on the two texts with which browsers connect directly. It hears nothing of the match and keeps nothing.
 * Written so that Node.js can run it as it is: no enums, no properties in the brackets of a constructor.
 */
export class RoomDesk {
    private readonly rooms = new Map<string, DeskRoom>();
    private readonly wrong = new Map<string, { since: number; count: number }>();
    private readonly now: () => number;
    private readonly patience: number;
    private readonly home?: string;
    private readonly page?: string;
    /**
     * @param place `home` = address of this computer in its network, for whoever asks from the computer itself.
     * `page` = where the others open the game, if that is not the address in the browser of the host
     */
    constructor(now: () => number = Date.now, patience: number = PATIENCE_MILLIS, place: { home?: string; page?: string } = {}) {
        this.now = now;
        this.patience = patience;
        this.home = place.home;
        this.page = place.page;
    }
    get roomCount(): number {
        return this.rooms.size;
    }
    /** @param signal Tells that the visitor has hung up */
    async ask(address: string, question: unknown, signal?: AbortSignal): Promise<DeskAnswer> {
        const { do: wish, code, key, guest, text } = (question && typeof question === 'object' ? question : {}) as Record<string, unknown>;
        if (typeof code !== 'string' || !CODE.test(code)) {
            return no(400, 'bad-code');
        }
        this.sweep();
        if (wish === 'open' || wish === 'news' || wish === 'invite' || wish === 'close') {
            return typeof key === 'string' && ID.test(key) ? this.serveHost(wish, code, key, guest, text, address, signal) : no(400, 'bad-key');
        }
        if (wish === 'knock' || wish === 'wait' || wish === 'answer') {
            return typeof guest === 'string' && ID.test(guest) ? this.serveGuest(wish, code, guest, text, address, signal) : no(400, 'bad-guest');
        }
        return no(400, 'bad-wish');
    }
    /** A whole request, for whoever serves the page. */
    handle(request: IncomingMessage, response: ServerResponse, address: string): void {
        const answer = ({ status, body }: DeskAnswer): void => {
            if (!response.writableEnded && !response.destroyed) {
                response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }).end(JSON.stringify(body));
            }
        };
        if (request.method !== 'POST' || !/^application\/json\b/.test(request.headers['content-type'] ?? '')) {
            answer(no(405, 'bad-request'));
            request.resume();
            return;
        }
        const gone = new AbortController();
        let text = '';
        response.once('close', () => gone.abort());
        request.setEncoding('utf8');
        request.on('data', (part: string) => {
            text += part;
            if (text.length > MAX_BODY) {
                request.destroy();
            }
        });
        request.on('error', () => gone.abort());
        request.on('end', () => {
            let question: unknown;
            try {
                question = JSON.parse(text);
            }
            catch {
                answer(no(400, 'bad-request'));
                return;
            }
            this.ask(address, question, gone.signal).then(answer, () => answer(no(500, 'broken')));
        });
    }
    private async serveHost(wish: string, code: string, key: string, guestId: unknown, text: unknown, address: string, signal?: AbortSignal): Promise<DeskAnswer> {
        let room = this.rooms.get(code);
        if (room && room.key !== key) {
            return no(409, 'taken');
        }
        if (wish === 'close') {
            room && this.close(code, room);
            return ok();
        }
        if (!room) {
            if (wish !== 'open') {
                return no(404, 'no-room');
            }
            const seen = this.seeAddress(address), isGreedy = [...this.rooms.values()].filter((other) => other.address === seen).length >= MAX_ROOMS_PER_ADDRESS;
            if (isGreedy || this.rooms.size >= MAX_ROOMS) {
                return no(503, 'full');
            }
            this.rooms.set(code, room = { key, seen: this.now(), guests: new Map() });
        }
        room.seen = this.now();
        room.address = this.seeAddress(address);
        if (wish === 'invite') {
            const guest = typeof guestId === 'string' ? room.guests.get(guestId) : undefined;
            if (!guest || typeof text !== 'string' || text.length > MAX_TEXT) {
                return no(guest ? 400 : 404, guest ? 'bad-text' : 'no-guest');
            }
            guest.invitation = text;
            guest.wake?.();
            return ok();
        }
        if (wish === 'news') {
            const hasNews = (): boolean => [...room!.guests.values()].some(({ isKnown, answer }) => !isKnown || answer !== undefined);
            if (!hasNews()) {
                await this.sleep(room, signal);
                room.seen = this.now();
            }
            const knocks: string[] = [], answers: { guest: string; text: string; address?: string }[] = [];
            // Whoever has hung up would never hear of it.
            for (const [id, guest] of signal?.aborted ? [] : room.guests) {
                if (!guest.isKnown) {
                    guest.isKnown = true;
                    knocks.push(id);
                }
                if (guest.answer !== undefined) {
                    answers.push({ guest: id, text: guest.answer, address: guest.address });
                    room.guests.delete(id);
                }
            }
            return ok({ knocks, answers });
        }
        return ok({ page: this.page });
    }
    private seeAddress(address: string): string | undefined {
        return LOOPBACK.test(address) ? this.home : address.replace(/^::ffff:/, '');
    }
    private async serveGuest(wish: string, code: string, id: string, text: unknown, address: string, signal?: AbortSignal): Promise<DeskAnswer> {
        if (this.triesOf(address) >= MAX_WRONG) {
            return no(429, 'too-many');
        }
        const room = this.rooms.get(code);
        if (!room) {
            this.countWrong(address);
            return no(404, 'no-room');
        }
        let guest = room.guests.get(id);
        if (wish === 'knock') {
            if (!guest && room.guests.size >= MAX_GUESTS) {
                return no(503, 'full');
            }
            // Whoever knocks again wants another invitation.
            room.guests.set(id, { seen: this.now(), isKnown: false, address: this.seeAddress(address) });
            guest?.wake?.();
            room.wake?.();
            return ok();
        }
        if (!guest) {
            return no(404, 'no-guest');
        }
        guest.seen = this.now();
        if (wish === 'wait') {
            if (guest.invitation === undefined) {
                await this.sleep(guest, signal);
            }
            return ok({ text: guest.invitation, address: room.address });
        }
        if (typeof text !== 'string' || text.length > MAX_TEXT) {
            return no(400, 'bad-text');
        }
        guest.answer = text;
        room.wake?.();
        return ok();
    }
    /** Until somebody wakes the sleeper, the visitor hangs up or his patience ends. */
    private sleep(sleeper: { wake?: () => void }, signal?: AbortSignal): Promise<void> {
        sleeper.wake?.();
        return new Promise((resolve) => {
            const wake = (): void => {
                clearTimeout(timer);
                signal?.removeEventListener('abort', wake);
                if (sleeper.wake === wake) {
                    sleeper.wake = undefined;
                }
                resolve();
            };
            const timer = setTimeout(wake, this.patience);
            sleeper.wake = wake;
            signal?.addEventListener('abort', wake);
        });
    }
    private close(code: string, room: DeskRoom): void {
        this.rooms.delete(code);
        room.wake?.();
        room.guests.forEach((guest) => guest.wake?.());
    }
    /** Forgets those that have not been heard of for a while. */
    private sweep(): void {
        const now = this.now();
        for (const [code, room] of this.rooms) {
            if (now - room.seen > ROOM_MILLIS && !room.wake) {
                this.close(code, room);
                continue;
            }
            for (const [id, guest] of room.guests) {
                if (now - guest.seen > GUEST_MILLIS && !guest.wake) {
                    room.guests.delete(id);
                }
            }
        }
        for (const [address, { since }] of this.wrong) {
            if (now - since > MINUTE) {
                this.wrong.delete(address);
            }
        }
    }
    private triesOf(address: string): number {
        return this.wrong.get(address)?.count ?? 0;
    }
    private countWrong(address: string): void {
        const tries = this.wrong.get(address) ?? { since: this.now(), count: 0 };
        tries.count++;
        this.wrong.set(address, tries);
    }
}
/** Only pages that come from here may ask, no other one that somebody has open at the same time. */
export function isFromHere({ origin, host }: IncomingMessage['headers']): boolean {
    try {
        return !origin || new URL(origin).host === host;
    }
    catch {
        return false;
    }
}
