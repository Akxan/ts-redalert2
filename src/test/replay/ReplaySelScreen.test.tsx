import { afterAll, afterEach, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { Root } from 'react-dom/client';
import type { MenuPage } from '@/gui/shell/MenuPage';
import { openPage, SmallEvent, type SmallElement } from '../shell/smallPage';
// The program looks for a page as soon as it is loaded.
const page = openPage(), { root } = page;
const { createElement: h, Fragment } = await import('react');
const { createRoot } = await import('react-dom/client');
const { Strings } = await import('@/data/Strings');
const { GameOptRandomGen } = await import('@/game/gameopts/GameOptRandomGen');
const { Replay } = await import('@/network/gamestate/Replay');
const { ReplayManager } = await import('@/gui/ReplayManager');
const { ReplaySelScreen } = await import('@/gui/screen/replay/ReplaySelScreen');
const { readPlayers, readReplay } = await import('@/gui/screen/replay/readReplay');
const { ScreenType } = await import('@/gui/screen/ScreenType');
setDefaultTimeout(30_000);
type Meta = Awaited<ReturnType<InstanceType<typeof ReplayManager>['loadList']>>[number];
const rest = (ms = 60): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const texts = new Strings(JSON.parse(readFileSync(new URL('../../../public/res/locale/en-US.json', import.meta.url), 'utf8')));
const colours = new Map(['Gold', 'Red', 'Blue', 'Green', 'Orange', 'Sky', 'Pink', 'Purple'].map((name, i) => [name, { asHexString: () => `#00000${i}` }]));
const rules = { getMultiplayerColors: () => colours, getMultiplayerCountries: () => ['Americans', 'French', 'Germans', 'Russians'].map((name) => ({ name, uiName: `Name:${name}` })) } as never;
const record = (name: string, change: object = {}, opts: object = {}): InstanceType<typeof Replay> => {
    const replay = new Replay();
    Object.assign(replay, { name, timestamp: 1_766_480_123_457, gameId: '77', gameTimestamp: 1_766_480_123_457, engineVersion: '0.85', modHash: '5' }, change);
    replay.gameOpts = {
        gameMode: 1, gameSpeed: 6, credits: 10000, unitCount: 0, shortGame: true, superWeapons: true, buildOffAlly: false, mcvRepacks: true, cratesAppear: false, mapTitle: 'Test map', maxSlots: 4, mapOfficial: true, mapSizeBytes: 1,
        mapName: 'test.map', mapDigest: 'digest', destroyableBridges: true, multiEngineer: false, noDogEngiKills: false,
        humanPlayers: [{ name: 'Ann', countryId: 3, colorId: 1, startPos: 1, teamId: 0 }], aiPlayers: [{ difficulty: 4, countryId: -2, colorId: -2, startPos: -2, teamId: 1 }], ...opts,
    };
    replay.finish(15 * 754);
    return replay;
};
/** Keeps recordings under their names like the folder of the browser. */
class Shelf {
    readonly files = new Map<string, string>();
    list: Meta[] = [];
    private readonly key = ({ keep, name }: Meta): string => `${keep} ${name}`;
    getManifest = async (): Promise<Meta[]> => this.list.map((entry) => ({ ...entry }));
    saveManifest = async (list: Meta[]): Promise<void> => void (this.list = list.map((entry) => ({ ...entry })));
    hasReplayData = async (entry: Meta): Promise<boolean> => this.files.has(this.key(entry));
    getReplayData = async (entry: Meta): Promise<string> => this.files.get(this.key(entry))!;
    saveReplayData = async (entry: Meta, data: string): Promise<void> => void this.files.set(this.key(entry), data);
    deleteReplayData = async (entry: Meta): Promise<void> => void this.files.delete(this.key(entry));
}
let app: Root, place: SmallElement, shown: MenuPage, shelf: Shelf, manager: InstanceType<typeof ReplayManager>, screen: InstanceType<typeof ReplaySelScreen>, answers: unknown[], asked: string[], wrong: string[], gone: unknown[], left: number;
const logs = { warn: console.warn, error: console.error };
const world = { ring: () => undefined, lead: () => undefined, light: () => undefined, points: () => undefined } as never;
const words = (selector: string): string[] => root.querySelectorAll(selector).map((element) => element.textContent.trim());
const press = async (label: string): Promise<void> => {
    root.querySelectorAll('button').find((button) => button.textContent.trim() === label)!.click();
    await rest();
};
beforeEach(async () => {
    console.warn = console.error = () => undefined;
    [shelf, answers, asked, wrong, gone, left] = [new Shelf(), [], [], [], [], 0];
    manager = new ReplayManager(shelf as never);
    const ask = async (text: string): Promise<unknown> => (asked.push(text), answers.shift());
    screen = new ReplaySelScreen({
        strings: texts, engineVersion: '0.85', engineModHash: '5', rules, replayManager: manager, mapFileLoader: { load: async () => { throw new Error('no map here'); } },
        rootController: { goToScreen: (...what) => void gone.push(what) }, errorHandler: { handle: (_error, message) => void wrong.push(message) }, messageBoxApi: { show: (text: string) => void asked.push(text), confirm: ask, prompt: ask, destroy: () => undefined } as never,
    });
    place = page.document.createElement('main');
    root.appendChild(place);
    app = createRoot(place as never);
    screen.setController({ world, say: () => undefined, leaveCurrentScreen: () => void left++, setPage: (next) => {
            shown = next;
            app.render(h('div', { className: 'shell' }, h(Fragment, null, next.work, next.side)));
        } });
});
afterEach(async () => {
    screen.onLeave();
    app.unmount();
    await rest(20);
    place.remove();
    Object.assign(console, logs);
});
afterAll(() => page.close());
describe('the page of the recordings', () => {
    test('shows who played what and how long, for the first recording at once', async () => {
        await manager.saveReplay(record('Second'), true);
        await manager.saveReplay(record('First', { engineVersion: '0.84' }));
        await screen.onEnter();
        await rest(200);
        expect(words('.th-row > b')).toEqual(['First', 'Second']);
        expect(words('.th-row > span')).toEqual(['12:34 · Players: 2', '12:34 · Players: 2']);
        expect(words('.replay-name > b')).toEqual(['Test map']);
        expect(words('.replay-card li').map((text) => text.replace('?', ''))).toEqual(['Ann', texts.get('GUI:AINormal')]);
        // Another version of the game made it. That is why it cannot be played.
        expect(words('.replay-card dd.wrong')).toEqual(['0.84']);
        shown.primary!.onClick();
        await rest();
        expect([asked, gone]).toEqual([[texts.get('GUI:ReplayVersionMismatch', '0.84')], []]);
    });
    test('warns when the storage of the browser is nearly full', async () => {
        const { storage } = navigator, MIB = 1024 ** 2;
        try {
            Object.defineProperty(navigator, 'storage', { configurable: true, value: { estimate: async () => ({ usage: 99.5 * MIB, quota: 100 * MIB }) } });
            await manager.saveReplay(record('Only'));
            await screen.onEnter();
            await rest(100);
            expect(words('.replays-warning')).toHaveLength(1);
        }
        finally {
            Object.defineProperty(navigator, 'storage', { configurable: true, value: storage });
        }
    });
    test('plays by a double click, but nothing of another mod', async () => {
        await manager.saveReplay(record('Other mod', { modHash: '6' }));
        await manager.saveReplay(record('Mine'));
        await screen.onEnter();
        await rest();
        const [mine, other] = root.querySelectorAll('.th-row');
        other.dispatchEvent(new SmallEvent('dblclick', { bubbles: true }));
        await rest();
        expect([asked, gone]).toEqual([[texts.get('GUI:ReplayModMismatch')], []]);
        mine.dispatchEvent(new SmallEvent('dblclick', { bubbles: true }));
        await rest();
        expect(gone).toMatchObject([[ScreenType.Replay, { replay: { name: 'Mine', endTick: 15 * 754 } }]]);
    });
    test('keeps under a name, and tells when there is one already', async () => {
        await manager.saveReplay(record('Taken'), true);
        await manager.saveReplay(record('Loose'));
        await screen.onEnter();
        await rest();
        answers = ['Taken', 'Mine', 'Mine'];
        await press(texts.get('GUI:KeepReplay'));
        expect(wrong).toEqual([texts.get('GUI:ReplayExistsError')]);
        await press(texts.get('GUI:KeepReplay'));
        expect(shelf.list.map(({ name, keep }) => [name, keep])).toEqual([['Mine', true], ['Taken', true]]);
        // Kept now, the button changes the name. The same one again changes nothing.
        await press(texts.get('GUI:RenameReplay'));
        expect([wrong.length, shelf.list.map(({ name }) => name)]).toEqual([1, ['Mine', 'Taken']]);
    });
    test('deletes only after a yes and goes on with the neighbour, down to an empty list', async () => {
        await manager.saveReplay(record('b'));
        await manager.saveReplay(record('a'));
        await screen.onEnter();
        await rest(200);
        answers = [false, true, true];
        await press(texts.get('GUI:DeleteReplay'));
        expect(shelf.list).toHaveLength(2);
        await press(texts.get('GUI:DeleteReplay'));
        await rest();
        expect([words('.th-row > b'), root.querySelectorAll('.th-row')[0].getAttribute('aria-selected')]).toEqual([['b'], 'true']);
        await press(texts.get('GUI:DeleteReplay'));
        expect([shelf.files.size, words('.th-nothing'), shown.primary!.disabled, shown.side]).toEqual([0, [texts.get('TS:NoReplays')], true, undefined]);
    });
    test('something that is no recording can still be deleted, and is not played', async () => {
        await manager.saveReplay(record('Broken'));
        shelf.files.set('false Broken', 'nothing of use');
        await screen.onEnter();
        await rest(200);
        expect(words('.th-row > span')).toEqual([texts.get('TS:ReplayUnreadable')]);
        shown.primary!.onClick();
        await rest();
        expect([wrong, gone]).toEqual([[texts.get('GUI:ReplayError')], []]);
        answers = [true];
        await press(texts.get('GUI:DeleteReplay'));
        expect(shelf.list).toEqual([]);
    });
    test('without a list it goes back to the menu', async () => {
        shelf.getManifest = async () => { throw new Error('no folder'); };
        await screen.onEnter();
        expect(wrong).toEqual([texts.get('GUI:ReplayListError')]);
    });
});
describe('what a recording tells about its match', () => {
    const starts = [{ x: 10, y: 10 }, { x: 90, y: 10 }, { x: 10, y: 90 }, { x: 90, y: 90 }];
    test('chance is drawn again in the order of the match', async () => {
        const replay = record('x'), details = await readReplay(replay.serialize()), { opts } = details, random = GameOptRandomGen.factory('77', 1_766_480_123_457);
        const [colour] = random.generateColors(opts!).values(), [country] = random.generateCountries(opts!, rules).values(), [start] = random.generateStartLocations(opts!, starts as never).values();
        const { players, starts: flags } = readPlayers(details, rules, (key) => key, starts);
        expect(players.map(({ name, isAi }) => [name, isAi])).toEqual([['Ann', false], ['GUI:AINormal', true]]);
        expect(players[0]).toMatchObject({ colour: '#000001', nation: 'Russians', nationName: 'Name:Russians' });
        expect(players[1]).toMatchObject({ colour: `#00000${colour}`, nation: ['Americans', 'French', 'Germans', 'Russians'][country] });
        expect([flags[1], flags[start]]).toEqual(players);
    });
    test('who only watched has no flag, and a recording that breaks off no length', async () => {
        const replay = record('x', {}, { humanPlayers: [{ name: 'Ann', countryId: 0, colorId: 0, startPos: 0, teamId: 0 }, { name: 'Bob', countryId: -3, colorId: -2, startPos: -2, teamId: -3 }], aiPlayers: [] });
        const details = await readReplay(new Blob([replay.serialize().replace(/^END .*$/m, '')]));
        expect([details.seconds, details.playedAt?.getTime(), readPlayers(details, rules, (key) => key).players.map(({ name }) => name)]).toEqual([undefined, 1_766_480_123_457, ['Ann']]);
    });
});
