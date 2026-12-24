import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/** Bundles the server for online matches into one file that plain Node runs without any package. */
export default defineConfig({
    publicDir: false,
    resolve: {
        alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    ssr: { noExternal: true },
    build: {
        ssr: 'server/main.ts',
        outDir: 'dist-server',
        emptyOutDir: true,
        target: 'node20',
        minify: false,
        rolldownOptions: {
            output: { entryFileNames: 'server.mjs', codeSplitting: false },
        },
    },
});
