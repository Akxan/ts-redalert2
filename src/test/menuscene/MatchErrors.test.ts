import { describe, expect, test } from 'bun:test';
import { describeError } from '@/gui/component/StopPage';
import { addKeptNote, explainCrash, explainMapError, explainStartError } from '@/gui/screen/game/matchErrors';
import { DownloadError } from '@/network/HttpRequest';
const strings = { get: (key: string, ...args: any[]) => [key, ...args].join(' ') };
const map = { mapName: 'x.map', mapTitle: 'Island', mapOfficial: true };
describe('errors of a match', () => {
    test('a missing map is called by its name', () => {
        const text = 'TS:MapNotFound Island\n\nTS:MapNotFoundHelp', missing = Object.assign(new Error('gone'), { name: 'FileNotFoundError' });
        expect(explainMapError(strings, missing, map)).toBe(text);
        expect(explainMapError(strings, new DownloadError('Not found', undefined, 404), map)).toBe(text);
        expect(explainMapError(strings, missing, { mapName: 'x.map' })).toContain('x.map');
    });
    test('a lost line and a damaged map are something else', () => {
        expect(explainMapError(strings, new DownloadError('Failed to fetch'), map)).toBe('TXT_DOWNLOAD_FAILED');
        expect(explainMapError(strings, new Error('bad ini'), map)).toBe('TXT_MAP_ERROR');
        expect(explainMapError(strings, 'Array buffer allocation failed', map)).toBe('TS:GameInitOom');
    });
    test('only the map of a player is suspected', () => {
        const own = { ...map, mapOfficial: false };
        expect(explainStartError(strings, new Error('x'), map)).toBe('TS:GameInitError');
        expect(explainStartError(strings, new Error('x'), own)).toBe('TS:GameInitError\n\nTS:CustomMapCrash');
        expect(explainStartError(strings, new Error('out of memory'), own)).toBe('TS:GameInitOom');
        expect(explainCrash(strings, false, own)).toBe('TS:GameCrashed\n\nTS:CustomMapCrash');
        expect(explainCrash(strings, true, own)).toBe('TS:GameCrashed');
        expect(explainCrash(strings, false, map)).toBe('TS:GameCrashed');
    });
    test('says that the recording is kept, but only if it is', async () => {
        expect(await addKeptNote(strings, 'x', Promise.resolve(true))).toBe('x\n\nTS:CrashSaved');
        expect(await addKeptNote(strings, 'x', Promise.resolve(false))).toBe('x');
        expect(await addKeptNote(strings, 'x', Promise.reject(new Error('full')))).toBe('x');
        expect(await addKeptNote(strings, 'x', new Promise(() => undefined), 10)).toBe('x');
    });
    test('the technical text names the error and what has led to it', () => {
        const text = describeError(Object.assign(new TypeError('outer'), { cause: new DownloadError('inner') }), '0.85').split('\n');
        expect(text.slice(0, 2)).toEqual(['TypeError: outer', 'DownloadError: inner']);
        expect(text[text.length - 1]).toStartWith('0.85');
        expect(describeError('desync')).toStartWith('desync');
        const loop: Error & { cause?: unknown } = new Error('loop');
        loop.cause = loop;
        expect(describeError(loop).match(/Error: loop/g)).toHaveLength(5);
    });
});
