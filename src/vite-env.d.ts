/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** Digest of the sources; see vite.config.ts. */
    readonly VITE_BUILD_ID?: string;
    /** Big files of a match, only in the built game; see build/packFiles.ts. */
    readonly VITE_PACK_FILES?: readonly (readonly [url: string, bytes: number, digest: string])[];
}
