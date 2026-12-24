import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PackDownload, type PackFile } from '@/engine/gameRes/PackDownload';
import { LocalPrefs, StorageKey } from '@/LocalPrefs';
import { listPackFiles } from '../../../build/packFiles';

const FILES: PackFile[] = [['/res/models/a.bin', 600, 'aaaa'], ['/res/models/a.png', 300, 'bbbb'], ['/res/models/b.bin', 100, 'cccc']];

function createPrefs(): LocalPrefs {
    const items = new Map<string, string>();
    return new LocalPrefs({ getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) } as unknown as Storage);
}

const settle = (millis: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, millis));

async function until(isTrue: () => boolean): Promise<void> {
    while (!isTrue()) {
        await settle(1);
    }
}

/** Answers every request when the test says so; those that were given up are no longer waiting. */
function createLine(statusOf: (url: string) => number = () => 200) {
    const asked: string[] = [], waiting = new Set<() => void>();
    const request = ((url: string, { signal }: { signal: AbortSignal }) => {
        asked.push(url);
        return new Promise<Response>((resolve, reject) => {
            const reply = (): void => resolve(new Response('content', { status: statusOf(url) }));
            waiting.add(reply);
            signal.addEventListener('abort', () => {
                waiting.delete(reply);
                reject(signal.reason);
            });
        });
    }) as unknown as typeof fetch;
    const answer = async (): Promise<void> => {
        await until(() => waiting.size > 0);
        const [reply] = waiting;
        waiting.delete(reply);
        reply();
    };
    return { asked, waiting, request, answer };
}

describe('PackDownload', () => {
    test('fetches one file after the other and tells the share of the bytes', async () => {
        const line = createLine(), shares: number[] = [];
        const download = new PackDownload(FILES, createPrefs(), line.request);
        download.onProgress.subscribe((share) => shares.push(share));
        expect(download.progress).toBe(0);
        download.resume();
        download.resume();
        expect(line.asked).toEqual(['/res/models/a.bin']);
        for (let i = 0; i < 3; i++) {
            await line.answer();
        }
        await until(() => download.isComplete);
        expect(line.asked).toEqual(FILES.map(([url]) => url));
        expect(shares.map((share) => share.toFixed(2))).toEqual(['0.60', '0.90', '1.00']);
    });
    test('leaves the line to a match at once and goes on afterwards', async () => {
        const line = createLine();
        const download = new PackDownload(FILES, createPrefs(), line.request);
        download.resume();
        await line.answer();
        await until(() => line.asked.length === 2);
        download.pause();
        expect(line.waiting.size).toBe(0);
        await settle(20);
        expect(line.asked.length).toBe(2);
        expect(download.progress).toBeCloseTo(0.6);
        download.resume();
        await line.answer();
        await line.answer();
        await until(() => download.isComplete);
        expect(line.asked).toEqual(['/res/models/a.bin', '/res/models/a.png', '/res/models/a.png', '/res/models/b.bin']);
    });
    test('a pause at any moment forgets no file', async () => {
        for (let moment = 0; moment < 20; moment++) {
            const line = createLine(), prefs = createPrefs();
            const download = new PackDownload(FILES, prefs, line.request);
            download.resume();
            await line.answer();
            for (let i = 0; i < moment; i++) {
                await Promise.resolve();
            }
            download.pause();
            download.resume();
            while (!download.isComplete) {
                await (line.waiting.size ? line.answer() : settle(0));
            }
            expect(new Set(line.asked)).toEqual(new Set(FILES.map(([url]) => url)));
            expect(new PackDownload(FILES, prefs).isComplete).toBe(true);
        }
    });
    test('the next visit only fetches what is missing or has changed', async () => {
        const prefs = createPrefs(), first = createLine();
        const download = new PackDownload(FILES, prefs, first.request);
        download.resume();
        await first.answer();
        await first.answer();
        await until(() => first.asked.length === 3);
        download.pause();
        const later: PackFile[] = [FILES[0], ['/res/models/a.png', 300, 'new'], FILES[2]];
        const second = createLine(), next = new PackDownload(later, prefs, second.request);
        next.resume();
        await second.answer();
        await second.answer();
        await until(() => next.isComplete);
        expect(second.asked).toEqual(['/res/models/a.png', '/res/models/b.bin']);
        expect(new PackDownload(later, prefs).isComplete).toBe(true);
    });
    test('files that a new version does not have any more are forgotten', async () => {
        const prefs = createPrefs(), line = createLine(), remembered = () => Object.keys(JSON.parse(prefs.getItem(StorageKey.ArrivedPacks)!));
        for (const files of [FILES.slice(0, 2), FILES.slice(1)]) {
            const download = new PackDownload(files, prefs, line.request);
            download.resume();
            while (!download.isComplete) {
                await (line.waiting.size ? line.answer() : settle(0));
            }
            expect(remembered()).toEqual(files.map(([url]) => url));
        }
        expect(line.asked).toEqual(FILES.map(([url]) => url));
    });
    test('a file that does not arrive is tried again after the others', async () => {
        let isBroken = true;
        const line = createLine((url) => isBroken && url.endsWith('a.bin') ? 503 : 200);
        const download = new PackDownload(FILES, createPrefs(), line.request, 1);
        download.resume();
        await line.answer();
        isBroken = false;
        for (let i = 0; i < 3; i++) {
            await line.answer();
        }
        await until(() => download.isComplete);
        expect(line.asked).toEqual(['/res/models/a.bin', '/res/models/a.png', '/res/models/b.bin', '/res/models/a.bin']);
    });
    test('the build lists the packs with what every match shows first, and every file of other folders', () => {
        const folder = mkdtempSync(join(tmpdir(), 'public-')), pack = (name: string, from?: string) => ({ name, from, models: [name], bytes: name.length, stamp: 'ab12' });
        ['models', 'sounds'].forEach((name) => mkdirSync(join(folder, name)));
        writeFileSync(join(folder, 'models', 'packs.json'), JSON.stringify({ packs: [pack('CAHSE01', 'town'), pack('HTNK', 'tanks-soviet'), pack('GI', 'people'), pack('shots')] }));
        writeFileSync(join(folder, 'models', 'HTNK.pack'), 'tank');
        writeFileSync(join(folder, 'sounds', 'rain.ogg'), 'drops');
        expect(listPackFiles(folder, 'models')).toEqual([['/models/shots.pack?ab12', 5, 'ab12'], ['/models/GI.pack?ab12', 2, 'ab12'], ['/models/HTNK.pack?ab12', 4, 'ab12'], ['/models/CAHSE01.pack?ab12', 7, 'ab12']]);
        expect(listPackFiles(folder, 'sounds')).toEqual([['/sounds/rain.ogg', 5, expect.stringMatching(/^[0-9a-f]{8}$/)]]);
        expect(listPackFiles(folder, 'elsewhere')).toEqual([]);
        rmSync(folder, { recursive: true });
    });
    test('without files there is nothing to do', () => {
        const download = new PackDownload([], createPrefs());
        expect(download.isComplete).toBe(true);
        expect(download.progress).toBe(1);
    });
});
