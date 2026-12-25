import type { VirtualFileSystem } from '../data/vfs/VirtualFileSystem';
import type { VirtualFile } from '../data/vfs/VirtualFile';
export class LazyResourceCollection<T> {
    private resourceFactory: (file: VirtualFile) => T;
    private resources: Map<string, T> = new Map();
    private vfs?: VirtualFileSystem;
    /** What was looked for in vain, to say it only once. */
    private readonly missing = new Set<string>();
    constructor(resourceFactory: (file: VirtualFile) => T) {
        this.resourceFactory = resourceFactory;
    }
    setVfs(vfs: VirtualFileSystem): void {
        this.vfs = vfs;
    }
    set(key: string, resource: T): void {
        this.resources.set(key, resource);
    }
    has(key: string): boolean {
        return this.resources.has(key) || (this.vfs?.fileExists(key) ?? false);
    }
    get(key: string): T | undefined {
        let resource = this.resources.get(key);
        if (!resource) {
            if (this.vfs?.fileExists(key)) {
                resource = this.resourceFactory(this.vfs.openFile(key));
                this.resources.set(key, resource!);
            }
            else if (!this.missing.has(key)) {
                this.missing.add(key);
                console.warn(`[LazyResourceCollection.get] not found in VFS: ${key}`);
            }
        }
        return resource;
    }
    /** Removes something that may come back. */
    take(key: string): T | undefined {
        const resource = this.resources.get(key);
        this.resources.delete(key);
        return resource;
    }
    clear(key?: string): void {
        if (key) {
            this.resources.delete(key);
        }
        else {
            this.resources.clear();
        }
    }
    clearAll(): void {
        this.resources.clear();
    }
}
