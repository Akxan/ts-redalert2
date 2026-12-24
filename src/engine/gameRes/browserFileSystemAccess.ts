import {
    getOriginPrivateDirectory,
    polyfillDataTransferItem,
    showDirectoryPicker,
    showOpenFilePicker,
    showSaveFilePicker,
    support,
} from 'file-system-access';
import cache from 'file-system-access/lib/adapters/cache.js';
import indexeddb from 'file-system-access/lib/adapters/indexeddb.js';
import memory from 'file-system-access/lib/adapters/memory.js';
import type { FileSystemAccessLib } from './FileSystemAccessLib';

/** The library has the store but does not say so. A page that may not keep anything can get an error for the question alone. */
function hasDatabase(): boolean {
    try {
        return !!globalThis.indexedDB;
    }
    catch {
        return false;
    }
}

export const browserFileSystemAccess: FileSystemAccessLib = {
    support: { adapter: { ...support.adapter, indexeddb: hasDatabase() } },
    adapters: {
        indexeddb,
        cache,
        memory,
    },
    getOriginPrivateDirectory,
    async polyfillDataTransferItem() {
        await polyfillDataTransferItem();
    },
    showDirectoryPicker,
    showOpenFilePicker,
    showSaveFilePicker,
};
