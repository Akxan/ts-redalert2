import { describe, expect, test } from 'bun:test';
import { ReplayManager } from '@/gui/ReplayManager';
import { ReplaySnapshot } from '@/gui/replay/ReplaySnapshot';
import { Replay } from '@/network/gamestate/Replay';

function createArchive() {
    const files = new Map<string, string>();
    let list: any[] = [];
    const storage = {
        getManifest: async () => list.map((entry) => ({ ...entry })),
        saveManifest: async (next: any[]) => void (list = next),
        getReplayData: async ({ name }: any) => files.get(name)!,
        hasReplayData: async ({ name }: any) => files.has(name),
        saveReplayData: async ({ name }: any, data: string) => void files.set(name, data),
        deleteReplayData: async ({ name }: any) => void files.delete(name),
    };
    return { files, manager: new ReplayManager(storage), names: () => list.map(({ name }) => name) };
}
function createMatch(): Replay {
    const replay = new Replay();
    Object.assign(replay, {
        name: 'Test map', timestamp: 5, gameId: '7', gameTimestamp: 1766480123457, engineVersion: '0.85.0', modHash: '0',
        gameOpts: {
            gameMode: 1, gameSpeed: 6, credits: 10000, unitCount: 0, shortGame: true, superWeapons: true, buildOffAlly: false, mcvRepacks: true, cratesAppear: false,
            mapTitle: 'Test map', maxSlots: 2, mapOfficial: true, mapSizeBytes: 1, mapName: 'test.map', mapDigest: 'digest', destroyableBridges: true, multiEngineer: false,
            noDogEngiKills: false, humanPlayers: [{ name: 'Player', countryId: 0, colorId: 0, startPos: 0, teamId: 0 }], aiPlayers: [],
        },
        actionRecords: [{ tick: 40, playerId: 0, actionType: 1, data: new Uint8Array([1, 2]) }],
        hashCheckpoints: [{ tick: 30, hash: 99 }],
    });
    return replay;
}

describe('ReplaySnapshot', () => {
    test('stores a recording that can be watched, and leaves the match alone', async () => {
        const { manager, names } = createArchive(), replay = createMatch();
        await new ReplaySnapshot(manager).save(replay, 'Interrupted: Test map', 120);
        expect(names()).toEqual(['Interrupted_ Test map']);
        // Recording goes on.
        expect(replay.finishedTick).toBeUndefined();
        expect(replay.name).toBe('Test map');
        replay.actionRecords.push({ tick: 130, playerId: 0, actionType: 1, data: new Uint8Array([3]) });
        const [entry] = await manager.loadList(), stored = await manager.loadReplay(entry);
        expect(stored.endTick).toBe(120);
        expect(stored.actionRecords.map(({ tick, data }) => [tick, ...data])).toEqual([[40, 1, 2]]);
        expect(stored.hashCheckpoints).toEqual([{ tick: 30, hash: 99 }]);
    });

    test('keeps one per match, the last, until the whole match is stored', async () => {
        const { files, manager, names } = createArchive(), replay = createMatch(), snapshot = new ReplaySnapshot(manager), earlier = createMatch();
        earlier.finish(50);
        await manager.saveReplay(earlier);
        // The second does not wait for the first.
        const first = snapshot.save(replay, 'Interrupted', 120);
        await Promise.all([first, snapshot.save(replay, 'Interrupted', 300)]);
        expect(names()).toEqual(['Interrupted (2)', 'Test map']);
        expect((await manager.loadReplay((await manager.loadList())[0])).endTick).toBe(300);
        await snapshot.drop();
        expect(names()).toEqual(['Test map']);
        expect([...files.keys()]).toEqual(['Test map']);
        await snapshot.save(replay, 'Interrupted', 400);
        expect(names()).toEqual(['Test map']);
    });

    test('a full disk is told, and the next try works', async () => {
        const { manager, names } = createArchive(), replay = createMatch(), snapshot = new ReplaySnapshot(manager), { saveReplay } = manager;
        manager.saveReplay = async () => {
            throw new Error('no space');
        };
        expect(snapshot.save(replay, 'Interrupted', 120)).rejects.toThrow('no space');
        manager.saveReplay = saveReplay;
        await snapshot.save(replay, 'Interrupted', 130);
        expect(names()).toEqual(['Interrupted']);
        await snapshot.drop();
        expect(names()).toEqual([]);
    });
});
