import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { RealFileSystem } from '@/data/vfs/RealFileSystem';
import { Engine } from '@/engine/Engine';
import { GameRes } from '@/engine/gameRes/GameRes';
import { GameResConfig } from '@/engine/gameRes/GameResConfig';
import { GameResSource } from '@/engine/gameRes/GameResSource';
import { ResourceLoader } from '@/engine/ResourceLoader';

const spies: { mockRestore(): void }[] = [];
afterEach(() => spies.splice(0).forEach((spy) => spy.mockRestore()));

/** Loads until the files are given to the reader, and says what it was given. */
async function load(source: GameResSource): Promise<unknown> {
    let given: unknown;
    const config = Object.assign(new GameResConfig('/cdn/'), { source });
    spies.push(
        spyOn(ResourceLoader.prototype, 'loadJson').mockResolvedValue({ version: 2, format: 'mix', checksums: {} }),
        spyOn(Engine, 'initVfs').mockImplementation(async (files) => {
            given = files;
            throw new Error('far enough');
        }),
    );
    await Object.assign(Object.create(GameRes.prototype) as any, { appConfig: { mapsBaseUrl: '' } }).loadResources(undefined, config, () => { }).catch((error: Error) => {
        if (error.message !== 'far enough') {
            throw error;
        }
    });
    return given;
}

describe('a page that may not keep anything', () => {
    test('reads what a server gives it, next to a folder without files', async () => {
        const files = await load(GameResSource.Cdn) as RealFileSystem;
        expect(files).toBeInstanceOf(RealFileSystem);
        expect(files.getRootDirectory()).toBeUndefined();
        for await (const name of files.getEntries()) {
            throw new Error(`Where does ${name} come from?`);
        }
    });

    test('says so when the files should have come from its own store', async () => {
        await expect(load(GameResSource.Local)).rejects.toMatchObject({ name: 'NoStorageError' });
    });
});
