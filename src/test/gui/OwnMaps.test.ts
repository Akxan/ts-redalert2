import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { RealFileSystem } from '@/data/vfs/RealFileSystem';

const outside = globalThis as any;
const withoutWindow = !('window' in globalThis);
if (withoutWindow) {
    outside.window = {};
}
const { Engine } = await import('@/engine/Engine');
if (withoutWindow) {
    delete outside.window;
}

type Folder = { [name: string]: string | Folder };
const missing = () => Object.assign(new Error('missing'), { name: 'NotFoundError' });
/** What the browser gives for a folder of its storage. */
function folder(name: string, content: Folder): any {
    const handles = new Map(Object.entries(content).map(([entry, value]) => [entry, typeof value === 'string'
        ? { kind: 'file', name: entry, getFile: async () => new File([value], entry) }
        : folder(entry, value)]));
    const get = (kind: string) => async (entry: string) => {
        const handle = handles.get(entry);
        if (handle?.kind !== kind) {
            throw missing();
        }
        return handle;
    };
    return {
        kind: 'directory',
        name,
        entries: async function* () { yield* handles.entries(); },
        values: async function* () { yield* handles.values(); },
        getFileHandle: get('file'),
        getDirectoryHandle: get('directory'),
    };
}
const map = (title: string) => `[Basic]\nName=${title}\nGameMode=standard\n\n[Waypoints]\n0=1001\n1=2002\n\n`;

describe('list of maps', () => {
    const spies: { mockRestore(): void }[] = [];
    const before = { rfs: Engine.rfs, vfs: Engine.vfs };
    beforeEach(() => {
        spies.push(
            spyOn(Engine, 'getMpModes').mockImplementation(() => ({ getAll: () => [{ id: 1, mapFilter: 'standard' }] }) as any),
            spyOn(console, 'warn').mockImplementation(() => undefined),
        );
        Engine.vfs = { listArchives: () => [], fileExists: () => false } as any;
    });
    afterEach(() => {
        spies.splice(0).forEach(spy => spy.mockRestore());
        Object.assign(Engine, before);
    });
    async function start(content: Folder): Promise<string[]> {
        const rfs = Engine.rfs = new RealFileSystem();
        const root = rfs.addRootDirectoryHandle(folder('', content));
        if (content.maps) {
            rfs.addDirectory(await root.getDirectory('maps'));
        }
        return (await Engine.loadMapList()).getAll().map(({ fileName, uiName, maxSlots }) => `${fileName} ${uiName} ${maxSlots}`);
    }

    test('a map the player added is still there after the next start', async () => {
        expect(await start({ 'ra2.mix': 'x', 'lake.map': map('Lake'), maps: { 'mine.map': map('My own'), 'notes.txt': 'x' } }))
            .toEqual(['lake.map NOSTR:Lake 2', 'mine.map NOSTR:My own 2']);
    });
    test('works without such a folder, and a broken map does not hide the others', async () => {
        expect(await start({ 'lake.map': map('Lake') })).toEqual(['lake.map NOSTR:Lake 2']);
        expect(await start({ maps: { 'broken.map': 'nothing', 'mine.map': map('My own') } })).toEqual(['mine.map NOSTR:My own 2']);
    });
});
