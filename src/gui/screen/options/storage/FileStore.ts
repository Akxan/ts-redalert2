import { Zip } from '@/data/zip/Zip';
import { compareTexts } from '@/language/formats';
import { isSystemFile, pathOf } from './fileRules';
/** Names of the folders from the root on. */
export type Folder = readonly string[];
export interface StoredThing {
    name: string;
    kind: 'folder' | 'file';
    /** Only of files. */
    size?: number;
    date?: Date;
    /** Belongs to the game: cannot be moved and gets no other name. */
    isSystem: boolean;
}
const ZIP_NAME = 'cdexport.zip';
/** The files the browser keeps for the game: what can be done with them, without any page. */
export class FileStore {
    constructor(private readonly root: FileSystemDirectoryHandle) { }
    /** Folders first, both by name. */
    async list(folder: Folder): Promise<StoredThing[]> {
        const place = await this.open(folder), things: Promise<StoredThing>[] = [];
        for await (const [name, handle] of place.entries()) {
            things.push(this.describe(folder, name, handle));
        }
        return (await Promise.all(things)).sort((one, other) => (one.kind === other.kind ? compareTexts(one.name, other.name) : one.kind === 'folder' ? -1 : 1));
    }
    /** How many things are in a folder. */
    async count(folder: Folder): Promise<number> {
        let count = 0;
        for await (const _ of (await this.open(folder)).entries()) {
            count++;
        }
        return count;
    }
    /** Names of the folders in a folder. */
    async folders(folder: Folder): Promise<string[]> {
        const names: string[] = [];
        for await (const [name, handle] of (await this.open(folder)).entries()) {
            handle.kind === 'directory' && names.push(name);
        }
        return names.sort(compareTexts);
    }
    async has(folder: Folder, name: string): Promise<boolean> {
        return !!(await this.find(await this.open(folder), name));
    }
    async createFolder(folder: Folder, name: string): Promise<void> {
        await (await this.open(folder)).getDirectoryHandle(name, { create: true });
    }
    async write(folder: Folder, name: string, content: Blob): Promise<void> {
        await writeInto(await this.open(folder), name, content);
    }
    async remove(folder: Folder, names: readonly string[]): Promise<void> {
        const place = await this.open(folder);
        for (const name of names) {
            await place.removeEntry(name, { recursive: true });
        }
    }
    /** Browsers cannot give everything another name: it is copied, and the old one goes. */
    async rename(folder: Folder, name: string, next: string): Promise<void> {
        const place = await this.open(folder), thing = await this.find(place, name);
        if (thing) {
            await copyInto(thing, place, next);
            await place.removeEntry(name, { recursive: true });
        }
    }
    /**
     * Copies or moves things into another folder. In their own folder copies get a new name.
     * @param mayReplace Asked for everything that has a namesake there
     * @returns How many have arrived
     */
    async transfer(from: Folder, names: readonly string[], to: Folder, isMove: boolean, mayReplace: (name: string) => Promise<boolean>): Promise<number> {
        const source = await this.open(from), target = await this.open(to), isSame = pathOf(from) === pathOf(to);
        let done = 0;
        for (const name of isSame && isMove ? [] : names) {
            const thing = await this.find(source, name), isIntoItself = `${pathOf(to)}/`.startsWith(`${pathOf(from, name)}/`);
            if (!thing || isIntoItself) {
                continue;
            }
            const next = isSame ? await this.findCopyName(target, name) : name;
            if (await this.find(target, next)) {
                if (!await mayReplace(next)) {
                    continue;
                }
                await target.removeEntry(next, { recursive: true });
            }
            await copyInto(thing, target, next);
            isMove && await source.removeEntry(name, { recursive: true });
            done++;
        }
        return done;
    }
    /** One file as it is, several or a folder as one archive. */
    async pack(folder: Folder, names: readonly string[]): Promise<{ name: string; content: Blob }> {
        const place = await this.open(folder), things = await Promise.all(names.map((name) => this.find(place, name)));
        if (names.length === 1 && things[0]?.kind === 'file') {
            return { name: names[0], content: await (things[0] as FileSystemFileHandle).getFile() };
        }
        const zip = new Zip(), parts: BlobPart[] = [];
        for (const [i, thing] of things.entries()) {
            thing && await addTo(zip, thing, names[i]);
        }
        zip.finish();
        await readAll(zip.getOutputStream(), (part) => parts.push(part as BlobPart));
        return { name: ZIP_NAME, content: new Blob(parts, { type: 'application/zip' }) };
    }
    private async open(folder: Folder): Promise<FileSystemDirectoryHandle> {
        let place = this.root;
        for (const name of folder) {
            place = await place.getDirectoryHandle(name);
        }
        return place;
    }
    private async describe(folder: Folder, name: string, handle: FileSystemHandle): Promise<StoredThing> {
        const isSystem = isSystemFile(pathOf(folder, name));
        if (handle.kind === 'directory') {
            return { name, kind: 'folder', isSystem };
        }
        const { size, lastModified } = await (handle as FileSystemFileHandle).getFile();
        return { name, kind: 'file', isSystem, size, date: new Date(lastModified) };
    }
    private async find(place: FileSystemDirectoryHandle, name: string): Promise<FileSystemFileHandle | FileSystemDirectoryHandle | undefined> {
        try {
            return await place.getFileHandle(name);
        }
        catch {
            return place.getDirectoryHandle(name).catch(() => undefined);
        }
    }
    private async findCopyName(place: FileSystemDirectoryHandle, name: string): Promise<string> {
        const dot = name.lastIndexOf('.'), [stem, end] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
        for (let i = 1;; i++) {
            const next = `${stem} - copy${i > 1 ? ` ${i}` : ''}${end}`;
            if (!await this.find(place, next)) {
                return next;
            }
        }
    }
}
async function writeInto(place: FileSystemDirectoryHandle, name: string, content: Blob): Promise<void> {
    const stream = await (await place.getFileHandle(name, { create: true })).createWritable();
    try {
        await stream.write(content);
        await stream.close();
    }
    catch (error) {
        await stream.abort?.();
        throw error;
    }
}
async function copyInto(thing: FileSystemHandle, place: FileSystemDirectoryHandle, name: string): Promise<void> {
    if (thing.kind === 'file') {
        return writeInto(place, name, await (thing as FileSystemFileHandle).getFile());
    }
    const folder = await place.getDirectoryHandle(name, { create: true });
    for await (const [child, handle] of (thing as FileSystemDirectoryHandle).entries()) {
        await copyInto(handle, folder, child);
    }
}
async function addTo(zip: Zip, thing: FileSystemHandle, path: string): Promise<void> {
    if (thing.kind === 'directory') {
        for await (const [child, handle] of (thing as FileSystemDirectoryHandle).entries()) {
            await addTo(zip, handle, `${path}/${child}`);
        }
        return;
    }
    const file = await (thing as FileSystemFileHandle).getFile();
    zip.startFile(path, new Date(file.lastModified));
    await readAll(file.stream(), (part) => zip.appendData(part));
    zip.endFile();
}
async function readAll(stream: ReadableStream<Uint8Array>, take: (part: Uint8Array) => void): Promise<void> {
    const reader = stream.getReader();
    for (let { done, value } = await reader.read(); !done; { done, value } = await reader.read()) {
        value && take(value);
    }
}
