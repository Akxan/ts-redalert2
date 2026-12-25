import { afterAll, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { openPage } from '../shell/smallPage';
import { gameModes, listOf, smallMap, smallModes, smallPrefs, strings } from './smallLobby';
// The program looks for a page as soon as it is loaded.
const page = openPage();
const { MapSelScreen } = await import('@/gui/screen/mainMenu/mapSel/MapSelScreen');
const { MapSupport } = await import('@/engine/MapSupport');
const { Engine } = await import('@/engine/Engine');
const { VirtualFile } = await import('@/data/vfs/VirtualFile');
const { LobbyType } = await import('@/gui/screen/mainMenu/lobby/component/viewmodel/lobby');
const { StorageKey } = await import('@/LocalPrefs');
const LAND = '[Basic]\nName=My hill\nNewINIFormat=4\nGameMode=standard\n[Map]\nTheater=TEMPERATE\nSize=0,0,10,10\nLocalSize=1,1,8,8\n[Waypoints]\n0=5005\n1=9009\n2=5012\n[IsoMapPack5]\n1=\n';
const rest = (ms = 5): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
/** No file is on its way any more, and nothing is asked. Takes longer on a busy machine. */
const settled = async (): Promise<void> => {
    for (let calm = 0, i = 0; calm < 4 && i < 1000; i++) {
        await rest(2);
        calm = (screen as any).loading || (screen as any).isTaking ? 0 : calm + 1;
    }
};
const land = (name: string) => VirtualFile.fromBytes(new TextEncoder().encode(LAND), name);
const checked = spyOn(MapSupport, 'check');
let shown: any, popped: unknown[], said: string[], asked: string[], answer: boolean, fetched: string[], broken: Set<string>, errors: string[], prefs: ReturnType<typeof smallPrefs>, picked: File | undefined, written: string[], screen: InstanceType<typeof MapSelScreen>, maps: any;
const world = new Proxy({}, { get: () => () => undefined });
const controller = { world, setPage: (next: unknown) => (shown = next), popScreen: async (result?: unknown) => void popped.push(result), say: (text: string) => void said.push(text) };
const modes = { ...gameModes, getAll: () => [...gameModes.getAll().map((mode) => ({ ...mode, type: 0 })), { id: 9, label: 'GUI:Coop', type: 4, mapFilter: 'cooperative' }] };
const loader = {
    load: async (name: string, token?: { throwIfCancelled(): void }) => {
        fetched.push(name);
        await rest(1);
        token?.throwIfCancelled();
        if (broken.has(name)) {
            throw new Error('404');
        }
        return land(name);
    },
};
const boxes = { alert: async (text: string) => void asked.push(text), confirm: async (text: string) => (asked.push(text), answer), destroy: () => undefined };
const make = (mapDir: unknown = { writeFile: async ({ filename }: { filename: string }) => void written.push(filename) }) => {
    const made = new MapSelScreen(strings as never, loader as never, { handle: (_error: unknown, text: string) => void errors.push(text) }, boxes, prefs, maps, modes as never, mapDir as never, { showOpenFilePicker: async () => [{ getFile: async () => picked }] });
    made.setController(controller);
    return made;
};
/** Opens the page as a lobby does. */
const enter = async (change: object = {}, gameOpts: object = {}): Promise<void> => {
    screen.onEnter({ lobbyType: LobbyType.Singleplayer, usedSlots: () => 2, gameOpts: { gameMode: 1, mapName: 'b.map', ...gameOpts }, ...change });
    await settled();
};
const finder = () => shown.work.props, card = () => shown.side.props;
const quiet = spyOn(console, 'error').mockImplementation(() => undefined);
Object.assign(Engine, { getActiveEngine: () => 0, getTheaterIni: () => ({ getSection: () => undefined }) });
beforeEach(() => {
    popped = [];
    said = [];
    asked = [];
    fetched = [];
    errors = [];
    written = [];
    answer = true;
    broken = new Set();
    prefs = smallPrefs();
    picked = undefined;
    const all = [smallMap('a.map', 8), smallMap('b.map', 4, [1, 2]), smallMap('c.map', 2, [3]), smallMap('d.map', 4, [2, 9], false), smallMap('coop.map', 2, [9])];
    maps = { ...listOf(all), add: (map: never) => void all.push(map) };
    checked.mockReset().mockReturnValue(undefined);
    // The one before would still show its page when a late photo comes.
    screen?.onLeave();
    screen = make();
});
afterAll(() => {
    checked.mockRestore();
    quiet.mockRestore();
    page.close();
});
describe('choice of a map', () => {
    test('opens with the map of the lobby among all others, without those for a campaign', async () => {
        await enter();
        expect(finder().maps.map(({ fileName }: { fileName: string }) => fileName)).toEqual(['a.map', 'b.map', 'c.map', 'd.map']);
        expect(finder().modes.map(({ id }: { id: number }) => id)).toEqual(smallModes.map(({ id }) => id));
        expect([finder().chosen, card().mode, finder().filter.mode]).toEqual(['b.map', 1, undefined]);
        expect(card().photo.starts).toHaveLength(3);
        expect(shown.back.label).toBe('TS:HomeSkirmish');
    });
    test('looking is not choosing: Esc leads back without a word about the maps one has seen', async () => {
        await enter();
        finder().onChoose('a.map');
        await settled();
        expect(card().map.fileName).toBe('a.map');
        shown.back.onClick();
        expect(popped).toEqual([undefined]);
        expect(prefs.saved.get(StorageKey.LastMap)).toBeUndefined();
    });
    test('hands over the new map with its file, and the old one without', async () => {
        await enter();
        shown.primary.onClick();
        await settled();
        expect(popped).toEqual([{ gameMode: modes.getById(1), mapName: 'b.map', changedMapFile: undefined }]);
        finder().onUse('a.map');
        await settled();
        expect(popped[1]).toMatchObject({ mapName: 'a.map', gameMode: { id: 1 }, changedMapFile: { filename: 'a.map' } });
        expect(checked).toHaveBeenCalledTimes(1);
    });
    test('fetches nothing for the maps one only runs past', async () => {
        await enter();
        fetched = [];
        for (const name of ['a.map', 'c.map', 'd.map', 'a.map', 'c.map']) {
            finder().onChoose(name);
            await rest(2);
        }
        await settled();
        // The first step is a step, and only the next ones are a run.
        expect(fetched).toEqual(['a.map', 'c.map']);
        expect(card().map.fileName).toBe('c.map');
    });
    test('a map that is not made for the wanted kind of match is played as one of its own, and the wish stays', async () => {
        await enter();
        finder().onChoose('c.map');
        expect(card().mode).toBe(3);
        finder().onChoose('a.map');
        expect(card().mode).toBe(1);
        card().onMode(2);
        expect(card().mode).toBe(2);
        finder().onFilter({ mode: 3 });
        expect([finder().chosen, card().mode]).toEqual(['a.map', 3]);
        finder().onChoose('b.map');
        finder().onFilter({ mode: 3 });
        expect(finder().chosen).toBe('a.map');
    });
    test('keeps the order of the list for the next time', async () => {
        await enter();
        finder().onFilter({ sort: 'nameDesc' });
        expect(prefs.saved.get(StorageKey.LastSortMap)).toBe('nameDesc');
        await enter();
        expect(finder().filter).toEqual({ search: '', sort: 'nameDesc' });
    });
    test('a map that cannot be had leaves the player in the list, and is asked for once more when he wants it', async () => {
        await enter();
        broken.add('a.map');
        finder().onChoose('a.map');
        for (let i = 0; i < 500 && !card().note; i++) {
            await rest(4);
        }
        expect([card().note, errors, popped]).toEqual(['TS:MapMissing', [], []]);
        shown.primary.onClick();
        await settled();
        expect([errors, popped, shown.primary.disabled]).toEqual([['TXT_DOWNLOAD_FAILED'], [], false]);
        broken.clear();
        shown.primary.onClick();
        await settled();
        expect(popped).toHaveLength(1);
    });
    test('a map the game cannot play is refused with the reason', async () => {
        await enter();
        checked.mockReturnValue('too old');
        finder().onUse('a.map');
        await settled();
        expect([asked, popped, shown.primary.disabled]).toEqual([['too old'], [], false]);
    });
    test('asks before computers lose their place, and refuses a map without a place for everybody in a room', async () => {
        await enter({ usedSlots: () => 4 });
        answer = false;
        finder().onUse('c.map');
        await settled();
        expect([asked, popped]).toEqual([['GUI:EjectPlayers'], []]);
        answer = true;
        shown.primary.onClick();
        await settled();
        expect(popped).toHaveLength(1);
        popped = [];
        await enter({ lobbyType: LobbyType.MultiplayerHost, from: 'Room 1' }, { humanPlayers: [0, 1, 2, -3].map((countryId) => ({ countryId })) });
        expect([shown.back.label, shown.primary.disabled]).toEqual(['Room 1', false]);
        finder().onUse('c.map');
        await settled();
        const why = 'TS:MapTooSmall|Map c.map (2)|2|3';
        expect([shown.primary.disabled, shown.primary.why, shown.tip, said, popped]).toEqual([true, why, why, [why], []]);
    });
    test('whoever has not got the map of the room gets the first one of its kind of match, with the file', async () => {
        await enter({ lobbyType: LobbyType.MultiplayerHost }, { mapName: 'gone.map', gameMode: 3 });
        expect(finder().chosen).toBe('a.map');
        shown.primary.onClick();
        await settled();
        expect(popped[0]).toMatchObject({ mapName: 'a.map', gameMode: { id: 3 }, changedMapFile: { filename: 'a.map' } });
    });
    test('nothing happens any more once the player has left', async () => {
        await enter();
        finder().onUse('a.map');
        screen.onLeave();
        await settled();
        expect(popped).toEqual([]);
    });
});
describe('map of the player', () => {
    const add = async (name: string, text = LAND): Promise<void> => {
        picked = new File([text], name);
        await enter();
        shown.second.onClick();
        await settled();
    };
    test('there is no button for it where it could not be kept', async () => {
        screen = make(null);
        await enter();
        expect(shown.second).toBeFalsy();
    });
    test('is written down, stands in the list whatever was looked for, and is shown at once', async () => {
        await enter();
        finder().onFilter({ search: 'nothing', size: 2, mode: 3 });
        picked = new File([LAND], 'hill.map');
        shown.second.onClick();
        await settled();
        expect(written).toEqual(['hill.map']);
        expect([finder().chosen, finder().filter]).toEqual(['hill.map', { search: '', sort: '', size: undefined, mode: undefined }]);
        expect(card().map).toMatchObject({ title: 'NOSTR:My hill (2-3)', maxSlots: 3, isOfficial: false, modes: [1, 2] });
    });
    test('is refused with words when it is no map, is there already, or cannot be played', async () => {
        await add('hill.txt');
        await add('a.map');
        await add('hill.map', 'nothing');
        await add('hill.map', LAND.replace('standard', 'cooperative2'));
        checked.mockReturnValue('too old');
        await add('hill.map');
        expect(asked.map((text) => text.split('|')[0])).toEqual(['TS:ImportMapUnsupportedType', 'TS:ImportMapDuplicateError', 'TXT_MAP_ERROR', 'TS:MapUnsupportedGameMode', 'too old']);
        expect(written).toEqual([]);
    });
    test('says when there is no room for it', async () => {
        screen = make({ writeFile: async () => { throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); } });
        await add('hill.map');
        expect(errors).toEqual(['TS:ImportMapError\n\nts:storage_quota_exceeded']);
    });
});
