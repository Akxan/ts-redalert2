import { describe, expect, test } from 'bun:test';
import { DownloadError } from '@/network/HttpRequest';
import { ReplayScreen } from '@/gui/screen/replay/ReplayScreen';
const strings = { get: (key: string, ...args: any[]) => [key, ...args].join(' ') };
/** Opens a recording of the map "Island" and gives back what the player is told, and whether the way back is open. */
async function open(load: () => Promise<any>, recording = {}) {
    const said: string[] = [];
    let left = 0;
    const loading = { create: () => ({ dispose() { }, updateViewport() { } }) }, pointer = { lock() { }, unlock() { }, setVisible() { } };
    const say = (text: string, close?: () => void) => { said.push(text); close?.(); };
    const parts: Record<number, any> = {
        0: '1', 1: 'mod', 2: { handle: (_: any, text: string, close?: () => void) => say(text, close) }, 4: loading, 5: {}, 6: strings,
        10: { show: (text: string, _: string, close?: () => void) => say(text, close) }, 14: pointer, 21: { load }, 22: { load: () => Promise.reject(new Error('broken')) }, 25: () => left++,
    };
    const screen = new (ReplayScreen as any)(...Array.from({ length: 27 }, (_, i) => parts[i]));
    const gameOpts = { mapName: 'x.map', mapTitle: 'Island', mapDigest: 'other', mapOfficial: true, humanPlayers: [] };
    await screen.onEnter({ replay: { gameId: '1', gameTimestamp: 0, gameOpts, engineVersion: '1', modHash: 'mod', ...recording } });
    return { said, left };
}
describe('recordings that cannot be played', () => {
    test('the map is gone', async () => {
        const { said, left } = await open(() => Promise.reject(new DownloadError('Not found', undefined, 404)));
        expect(said).toEqual(['TS:MapNotFound Island\n\nTS:MapNotFoundHelp']);
        expect(left).toBe(1);
    });
    test('the map cannot be read', async () => {
        expect((await open(() => Promise.reject(new Error('x')))).said).toEqual(['TS:GameInitError']);
    });
    test('another version of the game', async () => {
        const { said, left } = await open(() => Promise.reject(new Error('never asked')), { engineVersion: '0' });
        expect(said).toEqual(['GUI:ReplayVersionMismatch 0']);
        expect(left).toBe(1);
    });
});
