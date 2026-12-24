import { describe, expect, test } from 'bun:test';
import { Engine } from '@/engine/Engine';
import { FileStore } from '@/gui/screen/options/storage/FileStore';
import { canHaveFolder, isFolderName, isSystemFile, isWelcome, storedName, writeSize } from '@/gui/screen/options/storage/fileRules';
import { openFolder, type Tree } from './smallFolder';
const make = () => {
    const tree: Tree = { 'ra2.mix': 'game', Replays: { 'b.rpl': 'bb', 'A.rpl': 'a' }, mods: { first: { 'rules.ini': '[x]', deep: { 'one.map': '1' } } }, 'keyboard.ini': 'keys' };
    return { tree, store: new FileStore(openFolder(tree)) };
};
const yes = async (): Promise<boolean> => true;
describe('files kept by the browser', () => {
    test('folders come first, both by name, with size, date and the mark of the game', async () => {
        const { store } = make();
        expect((await store.list([])).map(({ name, kind, isSystem }) => [name, kind, isSystem])).toEqual([['mods', 'folder', false], ['Replays', 'folder', false], ['keyboard.ini', 'file', true], ['ra2.mix', 'file', true]]);
        expect(await store.list(['Replays'])).toEqual([{ name: 'A.rpl', kind: 'file', isSystem: false, size: 1, date: new Date(1000) }, { name: 'b.rpl', kind: 'file', isSystem: false, size: 2, date: new Date(1000) }]);
        expect(await store.count(['Replays'])).toBe(2);
        expect(await store.folders([])).toEqual(['mods', 'Replays']);
    });
    test('a folder gets another name with everything in it', async () => {
        const { tree, store } = make();
        await store.rename(['mods'], 'first', 'second');
        expect(tree.mods).toEqual({ second: { 'rules.ini': '[x]', deep: { 'one.map': '1' } } });
    });
    test('copies in the same folder get new names, nothing is moved onto itself or into itself', async () => {
        const { tree, store } = make();
        expect(await store.transfer(['Replays'], ['b.rpl'], ['Replays'], false, yes)).toBe(1);
        expect(await store.transfer(['Replays'], ['b.rpl'], ['Replays'], false, yes)).toBe(1);
        expect(Object.keys(tree.Replays).sort()).toEqual(['A.rpl', 'b - copy 2.rpl', 'b - copy.rpl', 'b.rpl']);
        expect(await store.transfer(['Replays'], ['b.rpl'], ['Replays'], true, yes)).toBe(0);
        expect(await store.transfer(['mods'], ['first'], ['mods', 'first', 'deep'], true, yes)).toBe(0);
        expect(tree.mods).toEqual({ first: { 'rules.ini': '[x]', deep: { 'one.map': '1' } } });
    });
    test('asks before it replaces a namesake, and leaves both alone after a no', async () => {
        const { tree, store } = make(), asked: string[] = [];
        (tree.mods as Tree)['b.rpl'] = 'old';
        expect(await store.transfer(['Replays'], ['A.rpl', 'b.rpl'], ['mods'], true, async (name) => (asked.push(name), false))).toBe(1);
        expect(asked).toEqual(['b.rpl']);
        expect([(tree.mods as Tree)['b.rpl'], (tree.mods as Tree)['A.rpl'], tree.Replays]).toEqual(['old', 'a', { 'b.rpl': 'bb' }]);
        expect(await store.transfer(['Replays'], ['b.rpl'], ['mods'], true, yes)).toBe(1);
        expect([(tree.mods as Tree)['b.rpl'], tree.Replays]).toEqual(['bb', {}]);
    });
    test('hands out one file as it is, several as one archive', async () => {
        const { store } = make(), one = await store.pack(['Replays'], ['b.rpl']);
        expect([one.name, await one.content.text()]).toEqual(['b.rpl', 'bb']);
        const all = await store.pack([], ['Replays', 'mods']), text = new TextDecoder('latin1').decode(await all.content.arrayBuffer());
        expect(all.name).toBe('cdexport.zip');
        for (const path of ['Replays/b.rpl', 'Replays/A.rpl', 'mods/first/deep/one.map']) {
            expect(text).toContain(path);
        }
    });
});
describe('what may be put where', () => {
    test('only what the game looks for, where it looks for it', () => {
        for (const path of ['/keyboard.ini', '/RA2.MIX', '/music/song.mp3', '/replays/any thing.rpl', '/taunts/tauam01.wav', '/mods/x/anything.txt', '/maps/one.map', '/maps/two.yrm']) {
            expect([path, isWelcome(path)]).toEqual([path, true]);
        }
        for (const path of ['/rules.ini', '/music/song.wav', '/maps/one.txt', '/maps/deep/one.map', '/taunts/other.wav', '/mods/loose.txt', '/other/ra2.mix']) {
            expect([path, isWelcome(path)]).toEqual([path, false]);
        }
    });
    test('names of the game become small, others stay, folders are made for mods only', () => {
        expect([storedName([], 'RA2.MIX'), storedName(['music'], 'Song.MP3'), storedName(['Replays'], 'My Match.rpl')]).toEqual(['ra2.mix', 'song.mp3', 'My Match.rpl']);
        expect([canHaveFolder([]), canHaveFolder([Engine.rfsSettings.modDir]), canHaveFolder([Engine.rfsSettings.modDir, 'x'])]).toEqual([false, true, false]);
        expect([isFolderName('my-mod_2'), isFolderName('my mod'), isFolderName('../x'), isFolderName('')]).toEqual([true, false, false, false]);
        expect([isSystemFile('/ra2.mix'), isSystemFile('/mods/x/ra2.mix')]).toEqual([true, false]);
    });
    test('sizes are written short', () => {
        expect([0, 999, 1536, 12.6 * 1024 * 1024, 3 * 1024 ** 3].map(writeSize)).toEqual(['0 B', '999 B', '1.5 KiB', '12.6 MiB', '3.0 GiB']);
    });
});
