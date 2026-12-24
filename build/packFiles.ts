import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

type PackFile = [url: string, bytes: number, digest: string];
/** A line of the list that scripts/models/build.mjs writes. */
interface ListedPack {
    name: string;
    /** Source of the models, if the pack has only a few of them */
    from?: string;
    bytes: number;
    stamp: string;
}
const PACK_LIST = 'packs.json';
/** Sources of the models that every match shows, then of what players build. What only some maps have comes last. */
const FIRST = ['shots', 'pieces', 'people', 'nature', 'ore', 'props', 'bridges', 'walls', 'tanks-allied', 'tanks-soviet', 'allied', 'soviet', 'air', 'navy', 'animals'];

/**
 * Tells the program about the big files of the public folder that only a match needs. The menu fetches them in the background.
 * @param folders Paths inside the public folder; those that do not exist are skipped
 */
export function packFiles(folders: readonly string[]): Plugin {
    return {
        name: 'pack-files',
        apply: 'build',
        config({ root = process.cwd() }) {
            const list = folders.flatMap((folder) => listPackFiles(join(root, 'public'), folder));
            return { define: { 'import.meta.env.VITE_PACK_FILES': JSON.stringify(list) } };
        },
    };
}

/** Address, bytes and digest of every file. */
export function listPackFiles(publicFolder: string, folder: string): PackFile[] {
    const path = join(publicFolder, folder), list = join(path, PACK_LIST);
    if (existsSync(list)) {
        return listPacks(JSON.parse(readFileSync(list, 'utf8')).packs, folder);
    }
    return existsSync(path) ? readdirSync(path, { recursive: true, withFileTypes: true })
        .filter((item) => item.isFile() && !item.name.startsWith('.'))
        .map((item) => join(item.parentPath, item.name))
        .sort()
        .map((file) => [`/${relative(publicFolder, file).split(sep).join('/')}`, statSync(file).size, digest(readFileSync(file))]) : [];
}

/** The most useful first, each under the address that a match asks for, see ModelLibrary: under another one the browser would load it twice. */
function listPacks(packs: ListedPack[], folder: string): PackFile[] {
    const rankOf = ({ name, from = name }: ListedPack): number => FIRST.includes(from) ? FIRST.indexOf(from) : FIRST.length;
    return packs.sort((a, b) => rankOf(a) - rankOf(b)).map(({ name, bytes, stamp }) => [`/${folder}/${name}.pack?${stamp}`, bytes, stamp]);
}

function digest(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex').slice(0, 8);
}
