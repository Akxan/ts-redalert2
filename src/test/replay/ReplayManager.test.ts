import { expect, test } from 'bun:test';
import { ReplayStorageMemStorage } from '@/gui/replay/ReplayStorageMemStorage';
import { ReplayManager } from '@/gui/ReplayManager';

/** A finished match, as far as the shelf of the recordings looks at it. */
const record = (name: string, text: string): any => ({ name, timestamp: 1, serialize: () => text });

test('without a folder in the browser a recording can be kept under a name and given another one', async () => {
    const manager = new ReplayManager(new ReplayStorageMemStorage());
    await manager.saveReplay(record('Match', 'first'));
    await manager.saveReplay(record('Match', 'second'));
    const [second, first] = await manager.loadList();
    expect([second.name, first.name]).toEqual(['Match (2)', 'Match']);
    await manager.keepReplay(first.id, 'Mine');
    await manager.keepReplay(first.id, 'Ours');
    const list = await manager.loadList();
    expect(list.map(({ name, keep }) => [name, keep])).toEqual([['Match (2)', false], ['Ours', true]]);
    expect(await Promise.all(list.map((entry) => manager.loadSerializedReplay(entry)))).toEqual(['second', 'first']);
    await expect(manager.keepReplay(second.id, 'ours')).rejects.toThrow('already exists');
    await manager.deleteReplay(list[1]);
    expect(await manager.loadList()).toEqual([second]);
});
test('a recording that cannot be written under its new name is still there under the old one', async () => {
    const storage = new ReplayStorageMemStorage(), manager = new ReplayManager(storage);
    await manager.saveReplay(record('Match', 'text'));
    const [entry] = await manager.loadList();
    storage.saveReplayData = async () => {
        throw new Error('This name is too long for the disk');
    };
    await expect(manager.keepReplay(entry.id, 'Mine')).rejects.toThrow('too long');
    expect(await manager.loadList()).toEqual([entry]);
    expect(await manager.loadSerializedReplay(entry)).toBe('text');
});
