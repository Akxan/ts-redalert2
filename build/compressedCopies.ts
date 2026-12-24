import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { compress, COPY_SUFFIXES, type Encoding, isWorthCompressing } from '../server/compression';

/** The best quality is for what every visitor waits for; big archives would take minutes with it. */
const BEST_QUALITY_UP_TO = 3 * 1024 * 1024;
const FILES_AT_ONCE = 4;

/** Puts compressed copies beside the files of the build, so that a small server has nothing left to do. */
export function compressedCopies(): Plugin {
    let folder: string;
    return {
        name: 'compressed-copies',
        apply: 'build',
        configResolved({ root, build }) {
            folder = resolve(root, build.outDir);
        },
        writeBundle: {
            order: 'post',
            sequential: true,
            async handler() {
                const files = (await readdir(folder, { recursive: true, withFileTypes: true }))
                    .filter((item) => item.isFile())
                    .map((item) => resolve(item.parentPath, item.name));
                await Promise.all(Array.from({ length: FILES_AT_ONCE }, async () => {
                    for (let file = files.pop(); file; file = files.pop()) {
                        await writeCopies(file);
                    }
                }));
            },
        },
    };
}

async function writeCopies(file: string): Promise<void> {
    const { size } = await stat(file);
    if (isWorthCompressing(file, size)) {
        const copies = await compress(await readFile(file), size > BEST_QUALITY_UP_TO ? 9 : 11);
        await Promise.all(Object.entries(copies).map(([encoding, bytes]) => writeFile(file + COPY_SUFFIXES[encoding as Encoding], bytes)));
    }
}
