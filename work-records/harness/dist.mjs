// Which file of dist/ answers a request under /cdn/. Shared by server.mjs and run.mjs --url.
import { existsSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = join(dirname(fileURLToPath(import.meta.url)), 'dist');
// Maps the app asks for by a fixed name, played on a map of assets/game.
const ALIAS = { 'maps/2_reconcile.map': 'maps/mp03t4.map' };

export function distFile(path) {
    for (const name of [path, ALIAS[path]]) {
        const file = name && normalize(join(DIST, name));
        if (file && file.startsWith(DIST) && existsSync(file) && statSync(file).isFile()) return file;
    }
    return null;
}
