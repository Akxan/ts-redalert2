import { ReplayMeta } from './ReplayMeta';
/** Like the names of files: the kept ones and the others do not get in each other's way, and small and capital letters are the same. */
const keyOf = ({ keep, name }: ReplayMeta): string => `${keep ? 'keep' : 'temp'}:${name.toLowerCase()}`;
/** For browsers that keep no files for this address. The recordings are gone with the page. */
export class ReplayStorageMemStorage {
    private replays = new Map<string, string>();
    private manifest?: string;
    async getManifest(): Promise<ReplayMeta[]> {
        return this.manifest ? JSON.parse(this.manifest) : [];
    }
    async saveManifest(manifest: ReplayMeta[]): Promise<void> {
        this.manifest = JSON.stringify(manifest);
    }
    async getReplayData(meta: ReplayMeta): Promise<string> {
        const data = this.replays.get(keyOf(meta));
        if (!data) {
            throw new Error(`Replay "${meta.name}" not found in memory`);
        }
        return data;
    }
    async hasReplayData(meta: ReplayMeta): Promise<boolean> {
        return this.replays.has(keyOf(meta));
    }
    async saveReplayData(meta: ReplayMeta, data: string): Promise<void> {
        this.replays.set(keyOf(meta), data);
    }
    async deleteReplayData(meta: ReplayMeta): Promise<void> {
        this.replays.delete(keyOf(meta));
    }
}
