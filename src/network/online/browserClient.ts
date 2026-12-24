import { RealFileSystemDir } from '@/data/vfs/RealFileSystemDir';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { Engine } from '@/engine/Engine';
import { MapDigest } from '@/engine/MapDigest';
import type { MapFileLoader } from '@/gui/screen/game/MapFileLoader';
import { OnlineClient } from './OnlineClient';
import type { Fingerprint } from './protocol';
import type { MapLibrary } from './RoomMap';
import { ServerLine } from './ServerLine';

export function createOnlineClient(serverUrl: string, mapFileLoader: MapFileLoader): OnlineClient {
    return new OnlineClient(new ServerLine(serverUrl), createMapLibrary(mapFileLoader), sessionStorage);
}

/** The game resources have to be loaded before. */
export function computeFingerprint(): Fingerprint {
    return { program: import.meta.env.VITE_BUILD_ID ?? 'unknown', ...Engine.computeFileDigests() };
}

export function createMapLibrary(mapFileLoader: Pick<MapFileLoader, 'load'>): MapLibrary {
    return {
        async find(name, digest) {
            const file = await mapFileLoader.load(name);
            return MapDigest.compute(file) === digest ? file.getBytes() : undefined;
        },
        async keep(name, bytes) {
            const directory = await Engine.getMapDir();
            const list = Engine.getMapList();
            // The game finds a kept map before an original one of the same name.
            if (!directory || list?.getByName(name)) {
                return;
            }
            const maps = new RealFileSystemDir(directory);
            if (!(await maps.containsEntry(name))) {
                const file = VirtualFile.fromBytes(bytes, name);
                await maps.writeFile(file);
                list?.addFromMapFile(file);
            }
        },
    };
}
