import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Keeps files of the public folder out of the build.
 * @param files Paths inside the public folder
 */
export function leftOut(files: readonly string[]): Plugin {
    let folder: string;
    return {
        name: 'left-out',
        apply: 'build',
        configResolved({ root, build }) {
            folder = resolve(root, build.outDir);
        },
        async writeBundle() {
            await Promise.all(files.map((file) => rm(resolve(folder, file), { force: true })));
        },
    };
}
