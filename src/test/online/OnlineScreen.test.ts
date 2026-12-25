import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { openPage } from '../shell/smallPage';
// The program looks for a page as soon as it is loaded.
const page = openPage();
const { OnlineScreen } = await import('@/gui/screen/mainMenu/online/OnlineScreen');
const { PregameController } = await import('@/gui/screen/mainMenu/lobby/PregameController');
const { Engine } = await import('@/engine/Engine');
const { MainMenuScreenType } = await import('@/gui/screen/ScreenType');
const { EventDispatcher } = await import('@/util/event');
const { gameModes, listOf, smallFile, smallMap, smallPrefs, smallRules, strings } = await import('../lobby/smallLobby');
import type { MenuPage } from '@/gui/shell/MenuPage';
import type { RoomState, RoomSummary } from '@/network/online/protocol';
const opened: InstanceType<typeof OnlineScreen>[] = [];
afterAll(() => {
    // What a room still waits for would come after the end of the tests.
    opened.forEach((screen) => screen.onLeave());
    page.close();
});
const room = (id: string, change: Partial<RoomSummary> = {}): RoomSummary => ({ id, title: id, hostName: 'Tanya', mapTitle: 'Map a.map (2-8)', players: 1, seats: 4, phase: 'lobby', locked: false, ...change });
/** Nothing can be painted here. */
const noPictures = { load: () => new Promise<never>(() => undefined) };
/** The screen with a server that only says what the test lets it say. */
function open(rooms: RoomSummary[]) {
    const pages: MenuPage[] = [], ways: string[] = [], told: string[] = [], joined: unknown[][] = [], went: number[] = [], answers = [true];
    const client: any = { status: 'online', rooms, room: undefined, delayMillis: 5, onError: new EventDispatcher(), map: { state: 'missing' }, sent: [], send: (message: unknown) => client.sent.push(message) };
    const lobby: any = {
        client, name: 'Me', isNameMadeUp: false, messages: [], onChange: new EventDispatcher(), takeLoss: () => undefined, connect: () => undefined, disconnect: () => (client.status = 'offline'), createLink: (id: string) => `http://x/?room=${id}`,
        joinRoom: (...what: unknown[]) => joined.push(what.filter((part) => part !== undefined)), createRoom: (...what: unknown[]) => joined.push(['new', ...what.slice(0, 2)]),
    };
    const maps = listOf([smallMap('a.map', 8)]), loader = { load: async (name: string) => smallFile(name) };
    Object.assign(Engine, { getMapList: () => maps });
    const makePregame = () => new PregameController(strings, smallRules, loader, maps as never, gameModes as never, smallPrefs() as never, 'Me');
    const boxes = { show: (text: string) => told.push(text), confirm: async (text: string) => { told.push(text); return answers.shift() ?? false; } };
    const screen = new OnlineScreen(lobby, strings, gameModes as never, boxes, makePregame, noPictures);
    const world = { ring: () => undefined, points: () => undefined, flags: () => undefined, light: () => undefined };
    screen.setController({ setPage: (next: MenuPage) => pages.push(next), world, turnPage: (way: string) => ways.push(way), goToScreen: (type: number) => went.push(type), pushScreen: () => undefined });
    opened.push(screen);
    screen.onEnter();
    /** Something was heard from the server. */
    const hear = async (change: Record<string, unknown>): Promise<void> => { Object.assign(client, change); lobby.onChange.dispatch(lobby, undefined); await turn(); };
    return { screen, client, lobby, pages, ways, told, joined, went, answers, hear, last: () => pages[pages.length - 1], asks: () => (screen as any).question?.kind };
}
/** Two pictures of the browser: a page is made in the first, and what it owes in the next. */
const turn = async (): Promise<void> => { for (let i = 0; i < 4; i++) await new Promise<void>((done) => requestAnimationFrame(() => done())); };
const own = (id: string, change: Partial<RoomState> = {}): RoomState => ({
    id, title: id, hostId: 'me', phase: 'lobby', seats: Array.from({ length: 8 }, (_, i) => ({ kind: i ? 'open' : 'player', spare: false, memberId: i ? undefined : 'me', countryId: 1, colorId: 1, startPos: -2, teamId: -2 })),
    members: [{ id: 'me', name: 'Me', ready: true, online: true, playing: false, differences: [] }], options: { gameMode: 1, mapTitle: 'Map a.map (2-8)', mapName: 'a.map', mapDigest: 'd', mapOfficial: true, maxSlots: 8, credits: 10000, gameSpeed: 6, unitCount: 0 } as never, ...change,
});
let menu: ReturnType<typeof open>;
describe('the list', () => {
    beforeEach(() => { menu = open([room('full', { players: 4 }), room('open'), room('secret', { locked: true })]); });
    test('has already chosen the first room one can join: one key is enough', () => {
        expect(menu.last().primary).toMatchObject({ label: 'TS:LanJoin', disabled: false });
        menu.last().primary!.onClick();
        expect(menu.joined).toEqual([['open']]);
    });
    test('does not put another room under the finger when the chosen one goes away', async () => {
        await menu.hear({ rooms: [room('secret', { locked: true })] });
        expect(menu.last().primary).toMatchObject({ disabled: true, why: 'TS:OnlineChooseRoom' });
    });
    test('with no room at all offers to make one', async () => {
        await menu.hear({ rooms: [] });
        expect(menu.last().primary!.label).toBe('TS:LanCreate');
        expect(menu.last().second).toBeUndefined();
    });
    test('asks for the password of a room, and no longer when the line has broken', async () => {
        (menu.screen as any).join('secret');
        await turn();
        expect([menu.asks(), menu.joined]).toEqual(['password', []]);
        await menu.hear({ status: 'reconnecting' });
        expect(menu.asks()).toBeUndefined();
    });
    test('its way back leads to the main menu and gives up the line', () => {
        menu.last().back!.onClick();
        expect([menu.went, menu.client.status]).toEqual([[MainMenuScreenType.Home], 'offline']);
    });
});
describe('into a room and out of it', () => {
    test('turns the page only when the question on it has gone', async () => {
        menu = open([]);
        (menu.screen as any).ask({ kind: 'create', draft: { title: 'x', password: '' }, mapLabel: '' });
        await turn();
        const before = menu.pages.length;
        await menu.hear({ room: own('mine'), member: own('mine').members[0], isHost: true });
        const made = menu.pages.slice(before);
        expect(menu.ways).toEqual(['in']);
        // The list once more without its question, then the room.
        expect(made.slice(0, 2).map((next) => next.back!.label)).toEqual(['GUI:MainMenu', 'TS:LanLeave']);
    });
    test('is asked before he leaves others, and nobody is asked who is alone', async () => {
        const guest = { id: 'you', name: 'You', ready: false, online: true, playing: false, differences: [] }, full = own('mine');
        menu = open([]);
        await menu.hear({ room: { ...full, members: [...full.members, guest] }, member: full.members[0], isHost: true });
        menu.answers.splice(0, 1, false);
        menu.last().back!.onClick();
        await turn();
        expect([menu.told, menu.client.sent.filter(({ type }: { type: string }) => type === 'leave-room')]).toEqual([['TS:RoomLeaveConfirm'], []]);
        await menu.hear({ room: full });
        menu.last().back!.onClick();
        await turn();
        expect([menu.told.length, menu.client.sent.filter(({ type }: { type: string }) => type === 'leave-room').length]).toEqual([1, 1]);
        await menu.hear({ room: undefined, member: undefined });
        expect(menu.ways).toEqual(['in', 'back']);
    });
    test('the host cannot start alone and reads why, a guest says whether he is ready', async () => {
        menu = open([]);
        const full = own('mine');
        await menu.hear({ room: full, member: full.members[0], isHost: true });
        expect(menu.last().primary).toMatchObject({ label: 'GUI:StartGame', disabled: true });
        expect(menu.last().primary!.why).toMatch(/^TS:NetStart:/);
        expect(menu.last().second!.label).toBe('TS:LanChangeMap');
        await menu.hear({ member: { ...full.members[0], ready: false }, isHost: false });
        expect(menu.last().primary).toMatchObject({ label: 'TS:LanSetReady', disabled: false });
        menu.last().primary!.onClick();
        expect(menu.last().second).toBeUndefined();
    });
    test('wishes for a team where nobody may be without one', async () => {
        menu = open([]);
        const free = own('mine');
        await menu.hear({ room: free, member: free.members[0], isHost: true });
        expect(menu.client.sent.filter(({ choice }: any) => choice?.teamId >= 0)).toEqual([]);
        await menu.hear({ room: { ...free, options: { ...free.options, gameMode: 3 } } });
        expect(menu.client.sent).toContainEqual(expect.objectContaining({ type: 'set-choice', seat: 0, choice: expect.objectContaining({ teamId: 0 }) }));
    });
});
