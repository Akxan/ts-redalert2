import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { Strings } from '@/data/Strings';
import { Engine } from '@/engine/Engine';
import { MapList } from '@/engine/MapList';
import { MapManifest } from '@/engine/MapManifest';
import { BotSandbox } from '@/game/ai/thirdpartbot/BotSandbox';
import { BotUploader } from '@/game/ai/thirdpartbot/BotUploader';
import { getMapTitle } from '@/gui/mapTitle';
import { createRoomLink } from '@/gui/screen/mainMenu/online/roomLink';
import { describeRoom } from '@/gui/screen/mainMenu/online/roomNotes';
import { cleanPlayerName, cleanRoomOptions } from '@/network/online/gameOptions';

describe('titles of maps between players of different languages', () => {
    let mapList: ReturnType<typeof spyOn>;
    beforeEach(() => {
        const list = new MapList({ getAll: () => [] } as any);
        list.add(Object.assign(new MapManifest(), { fileName: 'mp01t4.map', uiName: 'DESC:MP01T4', maxSlots: 4 }));
        mapList = spyOn(Engine, 'getMapList').mockReturnValue(list);
    });
    afterEach(() => mapList.mockRestore());

    test('each one reads his own', () => {
        const sent = { mapName: 'MP01T4.map', mapTitle: '南北战争 (2-4)' };
        expect(getMapTitle(sent, new Strings({ 'desc:mp01t4': 'North by Northwest' }))).toBe('North by Northwest (2-4)');
        expect(getMapTitle(sent, new Strings({ 'desc:mp01t4': 'Norte contra sur' }))).toBe('Norte contra sur (2-4)');
    });

    test('a map only the host has keeps the title he gave it', () => {
        expect(getMapTitle({ mapName: 'own.map', mapTitle: '我的地图' }, new Strings())).toBe('我的地图');
        // A room list from a server that does not tell the file yet.
        expect(getMapTitle({ mapTitle: '南北战争 (2-4)' }, new Strings())).toBe('南北战争 (2-4)');
        expect(getMapTitle({ mapName: 'own.map' }, new Strings())).toBe('own.map');
    });

    test('the options of a room carry the file of the map', () => {
        const options = cleanRoomOptions({
            gameMode: 1, gameSpeed: 5, credits: 10000, unitCount: 1, mapName: 'mp01t4.map', mapTitle: '南北战争 (2-4)', mapDigest: 'abc123', mapSizeBytes: 1000, maxSlots: 4, mapOfficial: true,
        });
        expect(options.mapName).toBe('mp01t4.map');
    });
});

test('a made-up name is a clean one in every language', () => {
    ['指挥官 1234', 'Commander 1234', 'Comandante 1234', '玩家 1', 'Player 1', 'Jugador 1'].forEach((name) => expect(cleanPlayerName(name)).toBe(name));
});

test('a refused bot is answered with codes, the dialog has the sentences', async () => {
    expect(await BotUploader.processUpload(new File(['x'], 'bot.rar'))).toEqual({ success: false, errors: [{ code: 'NotZip' }] });
    const broken = spyOn(console, 'error').mockImplementation(() => { });
    expect(await BotUploader.processUpload(new File(['x'], 'bot.zip'))).toEqual({ success: false, errors: [{ code: 'Unreadable' }] });
    broken.mockRestore();
    expect(BotSandbox.validateSource('fetch ("x")')).toEqual([{ code: 'Forbidden', value: String.raw`\bfetch\s*\(` }]);
    expect(BotSandbox.validateZipContent([{ name: '../bot.ts', size: 1 }, { name: 'a.exe', size: 1 }, { name: 'b.ts', size: 600 * 1024 }]))
        .toEqual([{ code: 'BadName', value: '../bot.ts' }, { code: 'BadType', value: 'a.exe' }, { code: 'FileTooLarge', value: 'b.ts' }]);
});

describe('links into a room', () => {
    test('they carry the mod, but not the language of whoever sends them', () => {
        expect(createRoomLink('https://game.example/?lang=en&mod=x#/online', 'k7qf')).toBe('https://game.example/?mod=x&room=k7qf');
    });
});

describe('notes of a room', () => {
    test('they call the player himself "you" and the others by their names', () => {
        const member = (id: string, name: string) => ({ id, name, online: true, ready: true, hasMap: false, differences: ['rules'] });
        const room = { hostId: 'host', phase: 'lobby', options: { mapOfficial: true }, members: [member('me', 'Sam'), member('other', 'Alex')], seats: [] };
        const strings = new Strings(JSON.parse(readFileSync(new URL('../../../public/res/locale/en-US.json', import.meta.url), 'utf8')));
        const texts = describeRoom(strings, room as any, 'me', { state: 'missing', percent: 0 }).map(({ text }) => text);
        expect(texts).toContain('You do not have this map');
        expect(texts).toContain("Your game does not match the host's: game rules");
        expect(texts).toContain('Alex does not have this map');
        expect(texts).toContain('Alex does not match the host: game rules');
        expect(texts.join()).not.toContain('Sam');
    });
});
