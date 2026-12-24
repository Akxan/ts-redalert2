// Vite dev server for one workspace, started by run.mjs as a background process.
//   node server.mjs <workspace dir> <port> <state file> <version>
// Uses the workspace's own vite.config.ts minus the certificate, keeps the COOP/COEP headers, serves
// /cdn/** from harness/dist and never hot-reloads a page that is being photographed.
import { createRequire } from 'node:module';
import { createReadStream, readFileSync, statSync, writeFileSync, rmSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { distFile } from './dist.mjs';

const [ws, portArg, stateFile, version] = process.argv.slice(2);
// Port of the game's own server for rooms and matches over the network, if one runs beside this page.
const online = process.env.ONLINE_PORT;
const root = resolve(ws);
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(root, 'package.json'));
const { createServer, loadConfigFromFile } = await import(pathToFileURL(require.resolve('vite')).href);

const MIME = { '.json': 'application/json', '.png': 'image/png', '.webm': 'video/webm', '.mp4': 'video/mp4', '.ini': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
const cdn = {
    name: 'harness-cdn',
    configureServer(server) {
        server.middlewares.use((req, res, next) => {
            const path = decodeURIComponent((req.url ?? '').split('?')[0]);
            if (!path.startsWith('/cdn/')) return next();
            const file = distFile(path.slice(5));
            if (!file) {
                res.statusCode = 404;
                return res.end('not in harness/dist: ' + path);
            }
            const st = statSync(file);
            const etag = `"${st.size.toString(16)}-${Math.round(st.mtimeMs).toString(16)}"`;
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('ETag', etag);
            res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
            res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
            if (req.headers['if-none-match'] === etag) {
                res.statusCode = 304;
                return res.end();
            }
            res.setHeader('Content-Type', MIME[extname(file).toLowerCase()] ?? 'application/octet-stream');
            res.setHeader('Content-Length', st.size);
            createReadStream(file).pipe(res);
        });
    },
};
const loaded = await loadConfigFromFile({ command: 'serve', mode: 'development' }, join(root, 'vite.config.ts'), root);
const own = loaded?.config ?? {};
const flat = (list) => (list ?? []).flat(Infinity).filter(Boolean);
const server = await createServer({
    ...own,
    configFile: false,
    root,
    cacheDir: join(here, '.run', 'vite', basename(root)),
    logLevel: 'warn',
    clearScreen: false,
    plugins: [cdn, ...flat(own.plugins).filter((p) => !/ssl/i.test(p.name ?? ''))],
    server: {
        ...own.server,
        host: '127.0.0.1',
        port: Number(portArg),
        strictPort: true,
        https: undefined,
        hmr: false,
        open: false,
        forwardConsole: false, // on by default under a coding agent, and it costs time in the page
        fs: { strict: false },
        headers: { 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Opener-Policy': 'same-origin' },
        warmup: { clientFiles: ['./src/main.tsx', './src/Gui.ts'] },
        ...(online && { proxy: { '^/online(\\?|$)': { target: `http://127.0.0.1:${online}`, ws: true } } }),
    },
});
await server.listen();
writeFileSync(stateFile, JSON.stringify({ pid: process.pid, port: Number(portArg), ws: root, started: Date.now(), version }));
const stop = async () => {
    // A newer server may have taken over the state file.
    try { if (JSON.parse(readFileSync(stateFile, 'utf8')).pid === process.pid) rmSync(stateFile, { force: true }); } catch { /* already gone */ }
    await server.close().catch(() => { });
    process.exit(0);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
// Idle servers end by themselves after two minutes (each holds half a gigabyte, runs ask every 20 seconds), but not the one the player uses.
let last = Date.now();
server.middlewares.stack.unshift({ route: '', handle: (req, res, next) => { last = Date.now(); next(); } });
if (version !== 'play') setInterval(() => { if (Date.now() - last > 120 * 1000) stop(); }, 15000).unref?.();
