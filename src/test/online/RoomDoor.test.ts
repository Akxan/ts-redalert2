import { describe, expect, test } from 'bun:test';
import { RoomDesk } from '../../../server/RoomDesk';
import { LanError } from '@/network/lan/LanError';
import { cleanRoomCode, createRoomCode, showRoomCode } from '@/network/lan/roomCode';
import { RoomDoor } from '@/network/lan/RoomDoor';
import { nameAddress } from '@/network/lan/SdpCandidateDiagnostics';
import { EventDispatcher } from '@/util/event';
const CODE = 'ABCD2345', HOST = '192.168.0.10', GUEST = '192.168.0.20';
const sleep = (millis: number) => new Promise((resolve) => setTimeout(resolve, millis));
/** Stands for the lines between browsers: an answer that comes back to the invitation it belongs to makes a line. */
class Mesh {
    readonly heard: [string, string | undefined][] = [];
    readonly onSnapshotChange = new EventDispatcher<any, any>();
    lines = 0;
    invitations = 0;
    isDeaf = false;
    private code?: { kind: 'invite' | 'join-response'; text: string };
    constructor(readonly name: string, private readonly others: Map<string, Mesh>) { others.set(name, this); }
    getSnapshot(): any {
        return { activeCodeKind: this.code?.kind, activeCodeText: this.code?.text ?? '', directPeerCount: this.lines };
    }
    async createRoomInvite(): Promise<void> {
        this.code = { kind: 'invite', text: `invite ${this.name} ${++this.invitations}` };
    }
    async importPayload(text: string, address?: string): Promise<void> {
        this.heard.push([text, address]);
        const [kind, from, number] = text.split(' ');
        if (kind === 'invite') {
            this.code = { kind: 'join-response', text: `answer ${this.name} ${number}` };
        }
        else if (Number(number) === this.invitations && !this.isDeaf) {
            for (const mesh of [this, this.others.get(from)!]) {
                mesh.lines++;
                mesh.onSnapshotChange.dispatch(mesh, mesh.getSnapshot());
            }
        }
    }
    reset(): void {
        this.code = undefined;
    }
}
function createPlace(patience = 200) {
    const desk = new RoomDesk(Date.now, patience, { home: HOST, page: `http://${HOST}:4001/` }), others = new Map<string, Mesh>();
    const come = (name: string, address: string) => {
        const mesh = new Mesh(name, others);
        return { mesh, door: new RoomDoor(mesh as any, () => { }, (question, signal) => desk.ask(address, question, signal)) };
    };
    return { desk, come };
}
describe('codes of rooms', () => {
    test('have eight letters and digits that nobody mixes up', () => {
        const codes = Array.from({ length: 300 }, () => createRoomCode());
        for (const code of codes) {
            expect(code).toMatch(/^(?=.*\d)(?=.*[A-Z])[2-9A-HJKMNP-Z]{8}$/);
        }
        expect(new Set(codes).size).toBe(300);
    });
    test('are understood however somebody writes them', () => {
        expect(cleanRoomCode(' abcd-2345 ')).toBe(CODE);
        expect(cleanRoomCode('ＡＢＣＤ２３４５')).toBe(CODE);
        expect(cleanRoomCode('abcd23456789')).toHaveLength(8);
        expect(cleanRoomCode(showRoomCode(CODE))).toBe(CODE);
        expect(showRoomCode('AB')).toBe('AB');
    });
});
describe('door of a room', () => {
    test('a guest comes in by the code alone, and both learn where the other one is', async () => {
        const { come } = createPlace(), host = come('host', '127.0.0.1'), guest = come('guest', `::ffff:${GUEST}`);
        host.door.keep(CODE);
        await sleep(20);
        expect(host.door.isOpen).toBe(true);
        expect(host.door.page).toBe(`http://${HOST}:4001/`);
        await guest.door.enter(CODE);
        expect([host.mesh.lines, guest.mesh.lines]).toEqual([1, 1]);
        expect(guest.mesh.heard).toEqual([['invite host 1', HOST]]);
        expect(host.mesh.heard).toEqual([['answer guest 1', GUEST]]);
        host.door.keep(undefined);
    });
    test('several come at once, one after the other gets an invitation of his own', async () => {
        const { come } = createPlace(), host = come('host', HOST), guests = ['a', 'b', 'c', 'd'].map((name, i) => come(name, `192.168.0.${i + 2}`));
        host.door.keep(CODE);
        await sleep(20);
        await Promise.all(guests.map(({ door }) => door.enter(CODE)));
        expect(host.mesh.lines).toBe(4);
        expect(host.mesh.invitations).toBe(4);
        host.door.keep(undefined);
    });
    test('a wrong code, a closed room and too many attempts are told apart', async () => {
        const { come } = createPlace(), host = come('host', HOST), guest = come('guest', GUEST);
        const reason = () => guest.door.enter(CODE).then(() => 'in', (error) => (error as LanError).code);
        expect(await reason()).toBe('no-room');
        host.door.keep(CODE);
        await sleep(20);
        host.door.keep(undefined);
        await sleep(20);
        expect(await reason()).toBe('no-room');
        for (let i = 0; i < 20; i++) {
            await reason();
        }
        expect(await reason()).toBe('too-many');
    });
    test('without a desk the guest is told so, and the host tries again', async () => {
        const others = new Map<string, Mesh>(), door = new RoomDoor(new Mesh('guest', others) as any, () => { }, async () => { throw new TypeError('offline'); });
        const { warn } = console;
        console.warn = () => { };
        await expect(door.enter(CODE)).rejects.toMatchObject({ code: 'no-desk' });
        door.keep(CODE);
        await sleep(20);
        expect(door.isOpen).toBe(false);
        door.keep(undefined);
        console.warn = warn;
    });
    test('who goes back while he waits leaves nothing behind', async () => {
        const { come } = createPlace(), host = come('host', HOST), guest = come('guest', GUEST);
        host.mesh.isDeaf = true;
        host.door.keep(CODE);
        await sleep(20);
        const entry = guest.door.enter(CODE).then(() => 'in', (error) => error.name);
        await sleep(60);
        guest.door.leave();
        expect(await entry).toBe('AbortError');
        host.mesh.isDeaf = false;
        await guest.door.enter(CODE);
        expect(guest.mesh.lines).toBe(1);
        host.door.keep(undefined);
    });
    test('nobody takes the room of somebody else', async () => {
        const { desk } = createPlace();
        expect((await desk.ask(HOST, { do: 'open', code: CODE, key: 'key-of-host' })).status).toBe(200);
        expect((await desk.ask(GUEST, { do: 'open', code: CODE, key: 'another-key' })).status).toBe(409);
        expect((await desk.ask(GUEST, { do: 'close', code: CODE, key: 'another-key' })).status).toBe(409);
        for (const bad of [undefined, 'x', { do: 'open' }, { do: 'open', code: 'abc', key: 'key-of-host' }, { do: 'dance', code: CODE, key: 'key-of-host' }, { do: 'knock', code: CODE }]) {
            expect((await desk.ask(GUEST, bad)).status).toBe(400);
        }
        expect(desk.roomCount).toBe(1);
    });
    test('one visitor alone cannot take all rooms', async () => {
        const desk = new RoomDesk(), signs = '23456789ABCDEFGH', codeOf = (i: number) => `XXXXX${signs[i >> 8]}${signs[i >> 4 & 15]}${signs[i & 15]}`;
        const open = (address: string, i: number) => desk.ask(address, { do: 'open', code: codeOf(i), key: 'greedy-key' });
        let opened = 0;
        while (opened < 2500 && (await open('203.0.113.1', opened)).status === 200) {
            opened++;
        }
        expect(opened).toBeLessThan(100);
        expect((await desk.ask('203.0.113.2', { do: 'open', code: CODE, key: 'another-key' })).status).toBe(200);
        // Who has rooms already still keeps them.
        expect((await open('203.0.113.1', 0)).status).toBe(200);
    });
    test('a room whose host is gone is forgotten', async () => {
        let now = 0;
        const desk = new RoomDesk(() => now, 10);
        await desk.ask(HOST, { do: 'open', code: CODE, key: 'key-of-host' });
        now = 61000;
        expect((await desk.ask(GUEST, { do: 'knock', code: CODE, guest: 'guest-number-1' })).status).toBe(404);
        expect(desk.roomCount).toBe(0);
    });
});
describe('address of the other computer', () => {
    const hidden = 'v=0\r\na=candidate:1 1 udp 2113937151 0b1c.local 54321 typ host generation 0\r\na=end-of-candidates\r\n';
    test('is written beside the random name that hides it', () => {
        const lines = nameAddress(hidden, GUEST).split('\r\n');
        expect(lines).toEqual(['v=0', `a=candidate:19 1 udp 2113937151 ${GUEST} 54321 typ host generation 0`, 'a=candidate:1 1 udp 2113937151 0b1c.local 54321 typ host generation 0',
            'a=end-of-candidates', '']);
    });
    test('nothing else than an address gets in', () => {
        for (const address of [undefined, '', '1.2.3.4 9 typ host\r\na=x', 'evil.example']) {
            expect(nameAddress(hidden, address)).toBe(hidden);
        }
    });
});
