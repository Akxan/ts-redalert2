import { afterEach, expect, spyOn, test } from 'bun:test';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { VirtualFileSystem } from '@/data/vfs/VirtualFileSystem';
import { Engine } from '@/engine/Engine';
import { SideType } from '@/game/SideType';
import { GameLoader } from '@/gui/screen/game/GameLoader';
import { WatchedSide } from '@/gui/screen/game/WatchedSide';

const { GDI, Nod } = SideType, american = { country: { side: GDI } }, russian = { country: { side: Nod } };
const { vfs } = Engine, PALETTE = 'sidebar.pal';
const settle = () => Bun.sleep(1);

function watch(read: (side: SideType) => Promise<boolean> = async () => true) {
    const asked: SideType[] = [], shown: SideType[] = [];
    const watched = new WatchedSide(GDI, (side) => {
        asked.push(side);
        return read(side);
    }, (side) => shown.push(side));
    return { watched, asked, shown };
}
/** The files of both sides have the same names in them, only the first colour tells whose they are. */
function openFiles(names: readonly string[]) {
    const silent = { info() { }, warn() { }, error() { } }, files = Engine.vfs = new VirtualFileSystem({} as any, silent as any);
    files.addMixFile = async (name) => {
        await settle();
        if (names.includes(name)) {
            files.addArchive({ containsFile: (file: string) => file === PALETTE, openFile: () => VirtualFile.fromBytes(new Uint8Array(768).fill(name.startsWith('sidec01') ? 1 : 2), PALETTE) } as any, name);
        }
    };
    Engine.palettes.setVfs(files);
    const loader = new (GameLoader as any)();
    loader.gameResConfig = { isCdn: () => false };
    return { loader, files, getColor: () => Engine.palettes.get(PALETTE)!.colors[0].r / 4 };
}
afterEach(() => {
    Engine.vfs = vfs;
    Engine.palettes.setVfs(vfs as any);
    Engine.palettes.clear(PALETTE);
});

test('the frame follows the side of the player that somebody watches, and comes back for the whole map', async () => {
    const { watched, asked, shown } = watch();
    for (const player of [russian, russian, american, russian, undefined, { ...russian, isObserver: true }]) {
        watched.follow(player);
        await settle();
    }
    expect([asked, shown]).toEqual([[Nod, GDI, Nod, GDI], [Nod, GDI, Nod, GDI]]);
});

test('who goes on before the pictures are there ends with the frame of the last player', async () => {
    const { watched, shown } = watch(async () => {
        await settle();
        return true;
    });
    [russian, american, russian, american].forEach((player) => watched.follow(player));
    await Bun.sleep(20);
    expect(shown[shown.length - 1]).toBe(GDI);
});

test('without the pictures the old frame stays, and they are asked for again the next time', async () => {
    let answer: () => Promise<boolean> = () => Promise.reject(new Error('Connection lost'));
    const warn = spyOn(console, 'warn').mockImplementation(() => { }), { watched, asked, shown } = watch(() => answer());
    watched.follow(russian);
    await settle();
    answer = async () => false;
    watched.follow(russian);
    await settle();
    expect([asked.length, shown]).toEqual([2, []]);
    answer = async () => true;
    watched.follow(russian);
    await settle();
    expect(shown).toEqual([Nod]);
    warn.mockRestore();
});

test('nothing is built any more after the match', async () => {
    const { watched, shown } = watch();
    watched.follow(russian);
    watched.dispose();
    await settle();
    expect(shown).toEqual([]);
});

test('the pictures of one side stay until those of the other are there, and are the same ones when it comes back', async () => {
    const { loader, files, getColor } = openFiles(['sidec01.mix', 'sidec01cd.mix', 'sidec02.mix', 'sidec02cd.mix']);
    await loader.loadHudSideImages(undefined, GDI);
    const allied = Engine.palettes.get(PALETTE);
    expect(getColor()).toBe(1);
    const change = loader.changeHudSide(Nod);
    expect(getColor()).toBe(1);
    expect([await change, getColor(), files.listArchives()]).toEqual([true, 2, ['sidec02.mix', 'sidec02cd.mix']]);
    const soviet = Engine.palettes.get(PALETTE);
    expect([await loader.changeHudSide(GDI), files.listArchives()]).toEqual([true, ['sidec01.mix', 'sidec01cd.mix']]);
    expect(Engine.palettes.get(PALETTE) === allied).toBe(true);
    expect([await loader.changeHudSide(Nod), Engine.palettes.get(PALETTE) === soviet]).toEqual([true, true]);
    // The next match begins with its own side.
    await loader.loadHudSideImages(undefined, GDI);
    expect([getColor(), files.listArchives()]).toEqual([1, ['sidec01.mix', 'sidec01cd.mix']]);
});

test('an installation without the files of the other side keeps its frame', async () => {
    const { loader, files, getColor } = openFiles(['sidec01.mix', 'sidec01cd.mix', 'sidec02cd.mix']);
    await loader.loadHudSideImages(undefined, GDI);
    expect([await loader.changeHudSide(Nod), getColor(), files.listArchives()]).toEqual([false, 1, ['sidec01.mix', 'sidec01cd.mix']]);
});

test('matches and recordings tell whom somebody watches', async () => {
    for (const screen of ['game/GameScreen', 'replay/ReplayScreen']) {
        const source = await Bun.file(new URL(`../../gui/screen/${screen}.ts`, import.meta.url)).text();
        expect(source).toContain('watchedSide.follow(player)');
    }
});
