import type { Plugin } from 'vite';

export interface EarlyFile {
    /** Exactly as the program asks for it */
    url: string;
    /** For what is needed last: must not hold up the program itself */
    canWait?: boolean;
}

/** Lets the browser fetch files together with the program, which asks for them one after the other. */
export function earlyFiles(files: readonly EarlyFile[]): Plugin {
    return {
        name: 'early-files',
        apply: 'build',
        transformIndexHtml: () => files.map(({ url, canWait }) => ({
            tag: 'link',
            injectTo: 'head',
            attrs: { rel: 'preload', as: 'fetch', href: url, crossorigin: true, ...(canWait && { fetchpriority: 'low' }) },
        })),
    };
}
