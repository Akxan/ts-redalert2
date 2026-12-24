#!/usr/bin/env node
// Builds dist/ (what the app sees under /cdn/) from assets/ui/*.mjs and assets/game/*.mjs.
//   node build.mjs            only what changed
//   node build.mjs --force    everything
//   node build.mjs --only ui/menu,game/voxels
// A module: export default async function build(ctx) { ctx.add('ui.mix', 'shell.pal', bytes); }
// Files whose name starts with "_" are helpers. A module is rebuilt when it, one of its relative imports or a
// file named in `export const deps = [...]` changes. When a module fails, its last good output is used.
// Game modules are merged after ui modules, so on a name clash inside one mix the game file wins.
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync, writeSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { toBytes } from './lib/bytes.mjs';
import { writeMix } from './lib/mix.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRATCH = dirname(HERE);
const DIST = join(HERE, 'dist');
const CACHE = join(HERE, '.run', 'cache');
export const GAMEDATA = join(SCRATCH, 'gamedata');
const RES = 'game-res/v2/';

// process.exit() can hang for good in node 26 while the compiler works in the background (it waits for a thread that
// waits for the main thread). Ending by itself is safe, the timer only covers a forgotten handle.
export const leave = (code) => { process.exitCode = code; setTimeout(() => process.exit(code), 3000).unref(); };

// ---------------------------------------------------------------- worker: run one module
if (!isMainThread && workerData?.harnessModule) {
    const files = [];
    const add = (mix, name, data) => {
        if (!/\.mix$/.test(mix)) throw new Error(`first argument of add() is a .mix name, got "${mix}"`);
        files.push({ mix, name: String(name).toLowerCase(), bytes: toBytes(data).slice() });
    };
    const ctx = {
        add,
        addCdn: (path, data) => files.push({ mix: null, name: path, bytes: toBytes(data).slice() }),
        gamedata: (name) => readFileSync(join(GAMEDATA, name), 'latin1'),
        repoFile: (path) => new Uint8Array(readFileSync(join(SCRATCH, 'w', 'main', path))),
        log: (...a) => parentPort.postMessage({ log: a.join(' ') }),
        root: HERE,
    };
    try {
        const m = await import(pathToFileURL(workerData.harnessModule).href);
        const extra = await m.default(ctx);
        if (extra && typeof extra === 'object') for (const [mix, list] of Object.entries(extra)) for (const [n, b] of Object.entries(list)) add(mix, n, b);
        parentPort.postMessage({ files }, files.map((f) => f.bytes.buffer));
    }
    catch (e) { parentPort.postMessage({ error: e.stack ?? String(e) }); }
}

// ---------------------------------------------------------------- change detection
const read = (f) => { try { return readFileSync(f); } catch { return null; } };
function moduleList() {
    const out = [];
    for (const dir of ['ui', 'game']) {
        const d = join(HERE, 'assets', dir);
        if (!existsSync(d)) continue;
        for (const f of readdirSync(d).filter((n) => n.endsWith('.mjs') && !n.startsWith('_')).sort()) out.push({ id: `${dir}/${f.slice(0, -4)}`, file: join(d, f) });
    }
    return out;
}
function dependencies(file, seen = new Set()) {
    if (seen.has(file)) return seen;
    seen.add(file);
    const src = read(file)?.toString('utf8') ?? '';
    for (const m of src.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) dependencies(resolve(dirname(file), m[1]), seen);
    const extra = /export\s+const\s+deps\s*=\s*\[([^\]]*)\]/.exec(src);
    if (extra) for (const m of extra[1].matchAll(/['"]([^'"]+)['"]/g)) seen.add(isAbsolute(m[1]) ? m[1] : existsSync(join(GAMEDATA, m[1])) ? join(GAMEDATA, m[1]) : resolve(dirname(file), m[1]));
    return seen;
}
const digest = (files) => {
    const h = createHash('sha1');
    for (const f of [...files].sort()) h.update(relative(HERE, f)).update(read(f) ?? 'missing');
    return h.digest('hex').slice(0, 16);
};
// Cheap signature: names, sizes and times of everything a module could depend on. Scope 'ui' leaves the game modules out.
function quickStamp(scope = 'all') {
    const h = createHash('sha1');
    const walk = (d) => {
        if (!existsSync(d)) return;
        for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
            const p = join(d, e.name);
            if (e.isDirectory()) walk(p);
            else { const s = statSync(p); h.update(`${p}:${s.size}:${s.mtimeMs};`); }
        }
    };
    walk(join(HERE, 'assets', scope === 'ui' ? 'ui' : ''));
    walk(join(HERE, 'lib'));
    walk(GAMEDATA);
    return h.digest('hex');
}

// ---------------------------------------------------------------- build
const store = (id, hash, files) => {
    const dir = join(CACHE, id.replace('/', '__'));
    mkdirSync(dir, { recursive: true });
    let at = 0;
    const index = files.map((f) => { const e = { mix: f.mix, name: f.name, at, len: f.bytes.length }; at += f.bytes.length; return e; });
    const blob = Buffer.concat(files.map((f) => Buffer.from(f.bytes.buffer, f.bytes.byteOffset, f.bytes.length)));
    // Another run may read at the same time: the new output is complete before the old one goes away.
    for (const [name, data] of [[hash + '.bin', blob], [hash + '.json', JSON.stringify(index)]]) {
        const tmp = join(dir, `${name}.${process.pid}.tmp`);
        writeFileSync(tmp, data);
        renameSync(tmp, join(dir, name));
    }
    for (const old of readdirSync(dir)) if (!old.startsWith(hash) && !old.endsWith('.tmp')) rmSync(join(dir, old), { force: true });
};
const load = (id, hash) => {
    const dir = join(CACHE, id.replace('/', '__'));
    if (!existsSync(dir)) return null;
    const newest = () => readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), statSync(join(dir, f)).mtimeMs]).sort((a, b) => b[1] - a[1])[0]?.[0];
    try {
        const name = hash ?? newest();
        if (!name || !existsSync(join(dir, name + '.json'))) return null;
        const blob = readFileSync(join(dir, name + '.bin'));
        return JSON.parse(readFileSync(join(dir, name + '.json'), 'utf8')).map((e) => ({ mix: e.mix, name: e.name, bytes: new Uint8Array(blob.buffer, blob.byteOffset + e.at, e.len).slice() }));
    }
    catch (e) {
        if (e.code === 'ENOENT') return hash ? null : load(id); // replaced a moment ago
        throw e;
    }
};
const runModule = (file, log) => new Promise((done) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { harnessModule: file } });
    let result;
    w.on('message', (m) => { if (m.log) log('    ' + m.log); else result = m; });
    w.on('error', (e) => { result = { error: e.stack ?? String(e) }; });
    w.on('exit', () => done(result ?? { error: 'worker ended without a result' }));
});
const put = (path, bytes) => {
    const file = join(DIST, path);
    const old = read(file);
    if (old && old.length === bytes.length && old.equals(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length))) return false;
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, bytes);
    renameSync(tmp, file);
    return true;
};

const stampFile = (scope) => join(DIST, scope === 'ui' ? '.stamp-ui' : '.stamp');
// scope 'ui': builds the ui modules only and writes only the mixes they take part in.
export async function build({ force = false, only, log = console.log, scope = 'all' } = {}) {
    const stamp = quickStamp(), stampUi = quickStamp('ui');
    const modules = moduleList();
    if (scope === 'ui') only = modules.map((m) => m.id).filter((id) => id.startsWith('ui/'));
    const todo = [];
    const failures = [];
    for (const m of modules) {
        m.hash = digest(dependencies(m.file));
        m.files = force && (!only || only.includes(m.id)) ? null : load(m.id, m.hash);
        if (!m.files && (!only || only.includes(m.id))) todo.push(m);
    }
    const queue = [...todo];
    const worker = async () => {
        for (let m; (m = queue.shift());) {
            const t = Date.now();
            const r = await runModule(m.file, log);
            if (r.error) {
                failures.push(m.id);
                log(`  FAILED ${m.id}: ${r.error}`);
            }
            else {
                m.files = r.files;
                store(m.id, m.hash, r.files);
                log(`  built ${m.id}: ${r.files.length} files in ${Date.now() - t} ms`);
            }
        }
    };
    await Promise.all(Array.from({ length: Math.max(2, Math.min(8, cpus().length - 2)) }, worker));
    const mixes = new Map();
    const plain = new Map();
    const touched = new Set();
    for (const m of modules) {
        for (const f of m.files ?? load(m.id) ?? []) {
            if (scope === 'all' || m.id.startsWith('ui/')) touched.add(f.mix ?? f.name);
            if (f.mix === null) plain.set(f.name, f.bytes);
            else {
                if (!mixes.has(f.mix)) mixes.set(f.mix, new Map());
                mixes.get(f.mix).set(f.name, f.bytes);
            }
        }
    }
    let changed = 0;
    const main = join(SCRATCH, 'w', 'main', 'public', 'ini.mix');
    if (!mixes.has('ini.mix')) changed += put(RES + 'ini.mix', new Uint8Array(readFileSync(main)));
    for (const [name, files] of mixes) if (touched.has(name)) changed += put(RES + name, writeMix(files));
    for (const [path, bytes] of plain) if (touched.has(path)) changed += put(path, bytes);
    changed += put(RES + 'manifest.json', new TextEncoder().encode(JSON.stringify({ version: 2, format: 'mix', checksums: {} })));
    // Signatures from before the build: what was saved meanwhile is picked up by the next run.
    if (!only) writeFileSync(stampFile('all'), stamp);
    if (!only || scope === 'ui') writeFileSync(stampFile('ui'), stampUi);
    return { built: todo.length - failures.length, failures, changed, mixes };
}
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
// Builds when something changed. scope 'ui' is enough for menus and the match interface, it does not wait for the big
// game modules. Any number of processes may call this at once, one of them does the work.
export async function ensureBuilt({ log = () => { }, scope = 'all' } = {}) {
    mkdirSync(DIST, { recursive: true });
    mkdirSync(CACHE, { recursive: true });
    if (!existsSync(stampFile('all'))) scope = 'all';
    const current = () => read(stampFile(scope))?.toString() === quickStamp(scope);
    if (current()) return;
    const lock = join(HERE, '.run', scope === 'ui' ? 'build-ui.lock' : 'build.lock');
    for (; ;) {
        let fd;
        try { fd = openSync(lock, 'wx'); }
        catch {
            // The owner touches its lock every few seconds and writes its process id into it.
            try {
                const owner = Number(readFileSync(lock, 'utf8')), age = Date.now() - statSync(lock).mtimeMs;
                if (age > 180000 || (age > 1000 && owner && !alive(owner))) rmSync(lock, { force: true });
            }
            catch { /* gone */ }
            await new Promise((r) => setTimeout(r, 150));
            if (current()) return;
            continue;
        }
        writeSync(fd, String(process.pid));
        const beat = setInterval(() => { try { utimesSync(lock, new Date(), new Date()); } catch { /* removed */ } }, 5000);
        try {
            if (!current()) {
                const r = await build({ log, scope });
                if (r.failures.length) console.error(`asset module(s) failed, using their last good output: ${r.failures.join(', ')} (details: node build.mjs)`);
            }
        }
        finally { clearInterval(beat); closeSync(fd); rmSync(lock, { force: true }); }
        return;
    }
}
if (isMainThread && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : undefined;
    mkdirSync(DIST, { recursive: true });
    mkdirSync(CACHE, { recursive: true });
    const t = Date.now();
    const r = await build({ force: process.argv.includes('--force'), only });
    for (const [mix, files] of r.mixes) console.log(`${mix.padEnd(18)} ${String(files.size).padStart(5)} files  ${(([...files.values()].reduce((a, b) => a + b.length, 0)) / 1024).toFixed(0).padStart(7)} KB`);
    console.log(`${r.built} module(s) built, ${r.changed} file(s) changed in dist, ${Date.now() - t} ms${r.failures.length ? ', FAILED: ' + r.failures.join(', ') : ''}`);
    leave(r.failures.length ? 1 : 0);
}
