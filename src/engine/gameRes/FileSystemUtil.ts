import { FileNotFoundError } from '../../data/vfs/FileNotFoundError';
import { IOError } from '../../data/vfs/IOError';
export class FileSystemUtil {
    static async listDir(directoryHandle: FileSystemDirectoryHandle): Promise<string[]> {
        const entries: string[] = [];
        try {
            for await (const key of directoryHandle.keys()) {
                entries.push(key);
            }
        }
        catch (e: any) {
            if (e.name === "NotFoundError") {
                const err = new FileNotFoundError(`Directory "${directoryHandle.name}" not found while listing dir`);
                (err as any).cause = e;
                throw err;
            }
            if (e instanceof DOMException) {
                const err = new IOError(`Directory "${directoryHandle.name}" could not be read (${e.name}) while listing dir`);
                (err as any).cause = e;
                throw err;
            }
            throw e;
        }
        return entries;
    }
    static async showArchivePicker(fsAccessLib: any, description: string): Promise<FileSystemFileHandle | null> {
        const pickerOptions = {
            types: [
                {
                    description,
                    accept: {
                        "application/zip": [".zip"],
                        "application/x-7z-compressed": [".7z"],
                        "application/vnd.rar": [".rar"],
                        "application/x-tar": [".tar"],
                        "application/gzip": [".gz", ".tgz"],
                        "application/x-bzip2": [".bz2", ".tbz2"],
                        "application/x-xz": [".xz"],
                        "application/octet-stream": [".exe", ".mix"],
                    },
                },
            ],
            multiple: false,
        };
        const pickerFn = fsAccessLib?.showOpenFilePicker || (window as any).showOpenFilePicker;
        if (!pickerFn) {
            return null;
        }
        try {
            const handles = await pickerFn(pickerOptions);
            if (Array.isArray(handles)) {
                if (handles.length === 0)
                    return null;
                return handles[0];
            }
            return handles as FileSystemFileHandle;
        }
        catch (e: any) {
            if (e.name === 'AbortError') {
                console.log('File picker aborted by user.');
                return null;
            }
            console.error("Error showing file picker:", e);
            throw e;
        }
    }
}
export {};
