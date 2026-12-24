#!/usr/bin/env node
// Runs the real application of any workspace in headless Chrome with synthetic assets.
// See README.md for the options and the list of scenarios.
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { cpus, loadavg } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Script } from 'node:vm';
import { ensureBuilt, leave } from './build.mjs';
import { distFile } from './dist.mjs';
import { Paint } from './lib/draw.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRATCH = dirname(HERE);
const RUN = join(HERE, '.run');
const SERVERS = join(RUN, 'servers');
const require = createRequire(join(SCRATCH, 'w', 'package.json'));

// ---------------------------------------------------------------- options
const FLAGS = new Set(['fullscreen', 'swiftshader', 'gpu', 'list', 'stop', 'stop-all', 'headed', 'touch', 'fit', 'verbose', 'warnings', 'gpu-info', 'unlocked', 'keep-going', 'no-build', 'reduced-motion', 'strict-autoplay', 'status', 'help', 'quiet']);
function parse(argv) {
    const o = { _: [], ls: {} };
    for (let i = 0; i < argv.length; i++) {
        let a = argv[i];
        if (!a.startsWith('--')) { o._.push(a); continue; }
        a = a.slice(2);
        let value;
        const eq = a.indexOf('=');
        if (eq > 0) { value = a.slice(eq + 1); a = a.slice(0, eq); }
        else if (!FLAGS.has(a)) value = argv[++i];
        else value = true;
        if (a === 'ls') { const k = value.indexOf('='); o.ls[value.slice(0, k)] = value.slice(k + 1); }
        else o[a] = value;
    }
    return o;
}
const opts = parse(process.argv.slice(2));
const say = (...a) => { if (!opts.quiet) console.log(...a); };
const complain = opts.quiet ? console.error : console.log; // with --quiet stdout holds nothing but results
const size = (s, d) => { const m = /^(\d+)x(\d+)$/.exec(s ?? ''); return m ? { width: +m[1], height: +m[2] } : d; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Code for the page from --eval or --js: an expression, a function of ra2, or statements with "return".
const pageCode = (code) => {
    const expr = code.trim().replace(/[;\s]+$/, '');
    let body = code;
    try { new Script(`(async () => (${expr}\n))`); body = `const r = (${expr}\n); return typeof r === 'function' ? await r(ra2) : r;`; }
    catch { /* statements */ }
    return `(async () => { const ra2 = window.__ra2debug ?? {}; ${body}\n})()`;
};
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
// Picture options as a player has saved them: scroll rate, flyer helper, base64 of models, shadows, resolution and the three below, which came
// with the visual upgrade. Older versions of the app ignore them.
const PICTURE = { effects: ['auto', 'minimal', 'low', 'medium', 'high', 'ultra'], weather: ['random', 'off', 'rain', 'storm', 'fog', 'snow', 'sand'], filter: ['off', 'palette', 'pixel2', 'pixel3'] };
function savedOptions() {
    const chosen = Object.entries(PICTURE).map(([name, values]) => {
        const at = values.indexOf(String(opts[name] ?? values[0]).toLowerCase());
        if (at < 0) { console.error(`--${name} is one of: ${values.join(' ')}`); process.exit(2); }
        return at;
    });
    const resolution = opts.fit ? '' : opts.res ?? (chosen.some(Boolean) ? '1024x768' : undefined); // what a new player has
    return resolution === undefined ? {} : { _r_opts_v3: `12,1,${Buffer.from([1, 3, resolution, ...chosen].join(',')).toString('base64')}` };
}
const saved = savedOptions();

// ---------------------------------------------------------------- scenarios
async function loadScenarios() {
    const all = {};
    for (const f of readdirSync(join(HERE, 'scenarios')).filter((n) => n.endsWith('.mjs')).sort()) {
        try {
            const m = await import(pathToFileURL(join(HERE, 'scenarios', f)).href);
            for (const [name, def] of Object.entries(m.default ?? {})) all[name] = { assets: m.assets ?? 'all', ...(typeof def === 'function' ? { run: def } : def), file: f };
        }
        catch (e) { console.error(`scenario file ${f} does not load: ${e.message}`); }
    }
    return all;
}

// ---------------------------------------------------------------- one dev server per workspace
const stateFile = (ws) => join(SERVERS, basename(ws).replace(/\W+/g, '_') + '-' + [...resolve(ws)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7).toString(36) + '.json');
const readState = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
async function ping(port) {
    try { return (await fetch(`http://localhost:${port}/config.ini`, { signal: AbortSignal.timeout(4000) })).ok; } catch { return false; }
}
async function freePort() {
    const used = new Set(readdirSync(SERVERS).filter((f) => f.endsWith('.json')).map((f) => readState(join(SERVERS, f))?.port));
    const net = await import('node:net');
    for (let p = 4200; p < 4400; p++) {
        if (used.has(p)) continue;
        const ok = await new Promise((r) => { const s = net.createServer(); s.once('error', () => r(false)); s.listen(p, '127.0.0.1', () => s.close(() => r(true))); });
        if (ok) return p;
    }
    throw new Error('no free port between 4200 and 4399');
}
// A server keeps running between calls; it is replaced when server.mjs or the workspace's Vite config changed.
const serverVersion = (ws) => { const h = createHash('md5'); for (const f of [join(HERE, 'server.mjs'), join(HERE, 'dist.mjs'), join(ws, 'vite.config.ts')]) if (existsSync(f)) h.update(readFileSync(f)); return h.digest('hex').slice(0, 12); };
async function ensureServer(ws) {
    mkdirSync(SERVERS, { recursive: true });
    const f = stateFile(ws);
    const version = serverVersion(ws);
    const lock = f.replace('.json', '.lock');
    for (const end = Date.now() + 90000; ;) {
        const st = readState(f);
        if (st && st.version === version && alive(st.pid) && await ping(st.port)) return st;
        if (st && !alive(st.pid)) rmSync(f, { force: true });
        let fd;
        try { fd = openSync(lock, 'wx'); }
        catch {
            if (existsSync(lock) && Date.now() - statSync(lock).mtimeMs > 60000) rmSync(lock, { force: true });
            if (Date.now() > end) throw new Error('dev server did not start, see ' + f.replace('.json', '.log'));
            await sleep(250);
            continue;
        }
        try {
            const now = readState(f);
            if (now && now.version === version && alive(now.pid)) continue; // somebody else was faster
            const port = await freePort();
            const log = f.replace('.json', '.log');
            const out = openSync(log, 'w');
            const child = spawn(process.execPath, ['--max-old-space-size=700', '--max-semi-space-size=8', join(HERE, 'server.mjs'), resolve(ws), String(port), f, version], { detached: true, stdio: ['ignore', out, out], cwd: resolve(ws) });
            child.unref();
            closeSync(out);
            const t0 = Date.now();
            while (Date.now() - t0 < 60000) {
                const s = readState(f);
                if (s && s.version === version && await ping(s.port)) {
                    // Runs that still use the old server get a minute to finish.
                    if (now && alive(now.pid)) spawn(process.execPath, ['-e', `setTimeout(() => { try { process.kill(${now.pid}, 'SIGKILL'); } catch {} }, 60000)`], { detached: true, stdio: 'ignore' }).unref();
                    say(`dev server for ${basename(ws)} on port ${s.port}`);
                    return s;
                }
                if (!alive(child.pid)) throw new Error('dev server ended:\n' + readFileSync(log, 'utf8').slice(-3000));
                await sleep(150);
            }
            throw new Error('dev server start timed out, see ' + log);
        }
        finally { closeSync(fd); rmSync(lock, { force: true }); }
    }
}
function stopServer(f) {
    const st = readState(f);
    if (st && alive(st.pid)) { process.kill(st.pid, 'SIGTERM'); console.log(`stopped ${basename(st.ws)} (port ${st.port})`); }
    rmSync(f, { force: true });
}

// ---------------------------------------------------------------- not too many browsers at once
// All callers share this machine. More browsers than this only slow each other down until everything times out, so a run waits for its
// turn, but only so long that the caller does not give up.
// Only few: the player's own game runs on the same graphics card, and a hang of the card takes every browser down (24 December, three times).
const PLACES = 5, PLACES_ALONE = 7;
/** Is the player in a match right now? Then only one of us draws at a time. See play/guard.sh. */
const isPlaying = () => Date.now() - (statSync(join(RUN, 'playing'), { throwIfNoEntry: false })?.mtimeMs ?? 0) < 20000;
/** Written by tools/guard.sh as long as nobody sits at the computer and no match runs in the player's own browser. */
const cardIsFree = () => !existsSync(join(RUN, 'hold')) && !isPlaying() && Date.now() - (statSync(join(RUN, 'card-free'), { throwIfNoEntry: false })?.mtimeMs ?? 0) < 30000;
const PLACE_DIR = join(RUN, 'places');
const otherRuns = () => {
    let n = 0;
    try {
        for (const f of readdirSync(PLACE_DIR)) {
            const file = join(PLACE_DIR, f), old = Date.now() - statSync(file, { throwIfNoEntry: false })?.mtimeMs > 1800000;
            if (old || !alive(Number(f))) rmSync(file, { force: true });
            else if (Number(f) !== process.pid) n++;
        }
    }
    catch { /* somebody else tidied up */ }
    return n;
};
/**
 * A scene needs three gigabytes with its server. Ten at once pushed each other out to the disk and stood still for twenty minutes (24 December, 14:50):
 * few that run are faster than many that wait. What counts is how much the system has already had to squeeze together, its own warning comes late.
 */
const places = () => {
    try {
        const squeezed = Number(/occupied by compressor:\s+(\d+)/.exec(execFileSync('/usr/bin/vm_stat', { encoding: 'utf8' }))[1]) * 16384 / 2 ** 30;
        const most = squeezed > 11 ? PLACES : squeezed > 8 ? PLACES + 1 : PLACES_ALONE;
        return isPlaying() ? Math.min(most, PLACES) : most;
    }
    catch { return PLACES; }
};
const QUEUE_DIR = join(RUN, 'queue');
/** How many wait since before me? Who came first goes first. */
const waitingBefore = (mine) => {
    let n = 0;
    for (const f of readdirSync(QUEUE_DIR)) {
        if (!alive(Number(f.split('-')[1]))) rmSync(join(QUEUE_DIR, f), { force: true });
        else if (f < mine) n++;
    }
    return n;
};
async function takePlace() {
    mkdirSync(PLACE_DIR, { recursive: true });
    mkdirSync(QUEUE_DIR, { recursive: true });
    const start = Date.now();
    // Whoever had to give up (or was cut off while waiting) keeps the turn: the next run of the same workspace goes on from the old time.
    const claim = join(RUN, 'lost', resolve(opts.ws ?? 'url').replace(/^.*\/lab\/(w\/)?/, '').replaceAll('/', '+'));
    mkdirSync(dirname(claim), { recursive: true });
    let since = start;
    try { const t = Number(readFileSync(claim, 'utf8')); if (t > start - 3 * 3600000 && t < start) since = t; rmSync(claim, { force: true }); }
    catch { /* no claim */ }
    const ticket = `${process.env.RA2_FIRST ? '0'.repeat(13) : since}-${process.pid}`;
    writeFileSync(join(QUEUE_DIR, ticket), '');
    let isIn = false;
    const leave = () => { rmSync(join(QUEUE_DIR, ticket), { force: true }); if (!isIn) try { writeFileSync(claim, String(since)); } catch { /* not that important */ } };
    for (const sign of ['SIGTERM', 'SIGINT', 'SIGHUP', 'SIGALRM']) process.once(sign, () => process.exit(75));
    process.on('exit', leave);
    let told = false;
    // The player's match comes first: the graphics card is theirs while they play. What the processor draws disturbs nobody.
    const isSoft = !!opts.swiftshader;
    while (isSoft ? otherRuns() + waitingBefore(ticket) >= places() : !cardIsFree() || otherRuns() >= 1) {
        if (Date.now() - start > 7200000) { writeFileSync(claim, String(since)); say(isSoft ? 'no place became free in two hours: start it again, your turn is kept' : 'the player needs the graphics card all the time: measure later'); process.exit(75); }
        if (!told && Date.now() - start > 3000) { say(`waiting, ${otherRuns()} other runs are going on, ${waitingBefore(ticket)} wait before this one`); told = true; }
        await sleep(300 + Math.random() * 500);
    }
    const mine = join(PLACE_DIR, String(process.pid));
    writeFileSync(mine, '');
    process.on('exit', () => rmSync(mine, { force: true }));
    isIn = true;
    leave();
}

// ---------------------------------------------------------------- page instrumentation
const { installPerfProbe, collectPerf } = await import('./perf.mjs');
const LOCALES = { 'zh-CN': null, 'en-US': 'general.en-US.csf' };

async function main() {
    const scenarios = await loadScenarios();
    if (opts.help) { console.log(readFileSync(join(HERE, 'README.md'), 'utf8')); return 0; }
    if (opts.list) {
        for (const [n, d] of Object.entries(scenarios)) console.log(n.padEnd(22), (d.about ?? '').padEnd(70), d.file);
        return 0;
    }
    if (opts.status || opts['stop-all']) {
        mkdirSync(SERVERS, { recursive: true });
        for (const f of readdirSync(SERVERS).filter((n) => n.endsWith('.json'))) {
            const st = readState(join(SERVERS, f));
            if (opts['stop-all']) stopServer(join(SERVERS, f));
            else console.log(basename(st.ws).padEnd(16), st.port, alive(st.pid) ? 'up' : 'dead', st.ws);
        }
        return 0;
    }
    if (!opts.ws && !opts.url) { console.error('need --ws <workspace dir> (or --url <running server>). --list shows the scenarios, --help the manual.'); return 2; }
    const ws = opts.ws && resolve(opts.ws);
    if (opts.stop) { stopServer(stateFile(ws)); return 0; }
    // @menu: every scenario of scenarios/menu.mjs, @all: every scenario there is
    const names = String(opts.scenario ?? opts._[0] ?? 'menu').split(',').filter(Boolean).flatMap((n) => n[0] !== '@' ? [n]
        : Object.keys(scenarios).filter((k) => (n === '@all' || scenarios[k].file === n.slice(1) + '.mjs') && !scenarios[k].onlyByName));
    if (!names.length) { console.error('no scenario of that name, see --list'); return 2; }
    for (const n of names) if (!scenarios[n]) { console.error(`unknown scenario "${n}". Known: ${Object.keys(scenarios).join(', ')}`); return 2; }

    if (!opts['no-build']) await ensureBuilt({ log: opts.verbose ? console.log : () => { }, scope: names.every((n) => scenarios[n].assets === 'ui') ? 'ui' : 'all' });

    const { chromium } = require('playwright-core');
    const args = [`--autoplay-policy=${opts['strict-autoplay'] ? 'document-user-activation-required' : 'no-user-gesture-required'}`, '--enable-precise-memory-info', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--mute-audio', '--force-color-profile=srgb'];
    if (opts.swiftshader) args.push('--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist');
    if (opts.unlocked) args.push('--disable-frame-rate-limit', '--disable-gpu-vsync');
    // Several test browsers at once have locked up the card and with it the player's own match. Pictures come from the processor, only measurements (--gpu) wait for the card.
    if (opts.gpu) process.env.USE_CARD = '1';
    else {
        opts.swiftshader = true;
        say('note: since 12:26 pictures are drawn by the processor, never by the graphics card (it belongs to the player, whose match we have interrupted). Same picture, 15 to 40 s a scene, real time in slow motion: step the game yourself.');
    }
    await takePlace();
    // The server only starts when it is needed (half a gigabyte each) and ends by itself soon after the last call.
    const server = opts.url ? null : await ensureServer(ws);
    const base = opts.url ? opts.url.replace(/\/$/, '') : `http://localhost:${server.port}`;
    if (server) setInterval(() => fetch(`${base}/config.ini`).then((r) => r.arrayBuffer()).catch(() => { }), 20000).unref();
    const browser = await chromium.launch({ executablePath: '$WORK/tools/TestChrome.app/Contents/MacOS/Google Chrome', headless: !opts.headed, args });
    const failed = [];
    let done = 0;
    for (const name of names) {
        const ok = await runOne({ browser, base, name, scenarios, many: names.length > 1 });
        done++;
        if (!ok) failed.push(name);
        if (!ok && !opts['keep-going'] && names.length > 1) say('stopping at the first failure (use --keep-going to run the rest)');
        if (!ok && !opts['keep-going']) break;
    }
    await browser.close();
    if (names.length > 1) say(`${done - failed.length} of ${names.length} ok${failed.length ? ', failed: ' + failed.join(', ') : ''}`);
    return failed.length ? 1 : 0;
}

function outPath(file, name, many) {
    const p = isAbsolute(file) ? file : resolve(process.cwd(), file);
    if (p.includes('{name}')) return p.replaceAll('{name}', name);
    return many ? p.replace(/(\.\w+)?$/, (ext) => `-${name}${ext || '.png'}`) : p;
}

async function runOne({ browser, base, name, scenarios, many }) {
    const def = scenarios[name];
    const viewport = size(opts.size, def.size ?? { width: 1280, height: 800 });
    const touch = !!(opts.touch || def.touch);
    const context = await browser.newContext({
        viewport,
        // The app treats a window as large as the screen as full screen, so the screen is larger unless asked.
        screen: opts.fullscreen ? viewport : { width: Math.max(1920, viewport.width + 200), height: Math.max(1080, viewport.height + 200) },
        ignoreHTTPSErrors: true,
        deviceScaleFactor: Number(opts.dpr ?? 1),
        hasTouch: touch,
        isMobile: touch,
        locale: opts.locale ?? 'zh-CN',
        reducedMotion: opts['reduced-motion'] ? 'reduce' : 'no-preference',
    });
    const page = await context.newPage();
    const slow = opts.swiftshader ? 4 : 1; // the processor draws many times slower than the card
    const timeout = Number(opts.timeout ?? def.timeout ?? 60000) * slow;
    page.setDefaultTimeout(timeout);
    const problems = new Map();
    const note = (kind, text) => {
        const key = kind + ' ' + text.split('\n').slice(0, 6).join('\n');
        problems.set(key, (problems.get(key) ?? 0) + 1);
    };
    page.on('console', (m) => {
        const t = m.type();
        if (opts.verbose) console.log(`[${t}] ${m.text().slice(0, 400)}`);
        if (t === 'error') {
            const loc = m.location();
            note('console.error', m.text().slice(0, 1200) + (loc?.url && !/^data:/.test(loc.url) ? `\n    at ${loc.url.replace(base, '')}:${loc.lineNumber + 1}` : ''));
        }
        else if (t === 'warning' && opts.warnings) note('console.warn', m.text().slice(0, 600));
    });
    page.on('pageerror', (e) => note('page error', (e.stack ?? String(e)).replaceAll(base, '')));
    page.on('crash', () => note('page crash', 'the tab crashed'));
    // Since "menus" (W17) the game asks before a running match is left. Without an answer the browser would never close.
    page.on('dialog', (d) => { if (page.listenerCount('dialog') === 1) (d.type() === 'beforeunload' ? d.accept() : d.dismiss()).catch(() => { }); });
    // No request leaves this machine.
    await context.route((url) => !['localhost', '127.0.0.1'].includes(url.hostname), (route) => { note('blocked request', route.request().url()); return route.abort(); });
    if (opts.url) {
        await context.route('**/cdn/**', (route) => {
            const file = distFile(decodeURIComponent(new URL(route.request().url()).pathname).slice(5));
            return file ? route.fulfill({ path: file, headers: { 'Cross-Origin-Resource-Policy': 'same-origin' } }) : route.fulfill({ status: 404, body: 'not in harness/dist' });
        });
    }
    if (LOCALES[opts.locale]) await context.route('**/general.csf*', (route) => route.fulfill({ path: join(HERE, 'dist', LOCALES[opts.locale]) }));

    const res = opts.fit ? 'fit' : opts.res;
    const ls = { _r_gameRes: '1', ...(def.ls ?? {}), ...saved, ...opts.ls };
    if (def.import) delete ls._r_gameRes;
    await context.addInitScript((entries) => {
        if (sessionStorage.getItem('harness_init')) return;
        sessionStorage.setItem('harness_init', '1');
        for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    }, ls);
    if (opts.init) await context.addInitScript({ path: resolve(opts.init) });
    if (opts.perf || opts['gpu-info']) await context.addInitScript(installPerfProbe);
    if (Number(opts.throttle) > 1) {
        const cdp = await context.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(opts.throttle) });
    }

    const ctx = {
        opts, base, viewport, name, sleep, res, page,
        log: say,
        // Opens the application. `hash` for the tester pages, `query` for url parameters.
        async open({ hash = opts.hash ?? '', query = opts.query ?? '' } = {}) {
            const url = `${base}/${query ? '?' + query.replace(/^\?/, '') : ''}${hash ? '#' + hash.replace(/^#/, '') : ''}`;
            await page.goto(url, { waitUntil: 'commit', timeout });
        },
        // Runs another scenario first.
        async run(other) {
            if (!scenarios[other]) throw new Error('unknown scenario ' + other);
            await scenarios[other].run({ page, ctx });
        },
        // ctx.ra2((ra2, arg) => ..., arg): runs in the page with window.__ra2debug.
        ra2: (fn, arg) => page.evaluate(`(${fn.toString()})(window.__ra2debug ?? {}, ${JSON.stringify(arg) ?? 'undefined'})`),
        async waitFor(fn, arg, what = 'condition', wait) {
            const ms = wait ? wait * slow : timeout;
            try { return await page.waitForFunction(`(${fn.toString()})(window.__ra2debug ?? {}, ${JSON.stringify(arg) ?? 'undefined'})`, undefined, { timeout: ms, polling: 50 }); }
            catch (e) { throw new Error(`timed out waiting for ${what}`); }
        },
        async shot(file) {
            const p = outPath(file, name, false);
            mkdirSync(dirname(p), { recursive: true });
            await page.screenshot({ path: p });
            say('saved', p);
        },
        problems,
    };
    const t0 = Date.now();
    let error;
    try {
        await def.run({ page, ctx });
        for (const step of ['mouse', 'click']) {
            if (!opts[step]) continue;
            // "x,y" or "x,y;x,y": hover (or click) one point after the other
            for (const [x, y] of String(opts[step]).split(';').map((q) => q.split(',').map(Number))) {
                await page.mouse.move(x, y, { steps: 4 });
                await sleep(120);
                if (step === 'click') await page.mouse.click(x, y, { delay: 60 });
                await sleep(300);
            }
        }
        if (opts.settle) await sleep(Number(opts.settle));
        if (opts.script) {
            const m = await import(pathToFileURL(resolve(opts.script)).href);
            const r = await m.default({ page, ctx });
            if (r !== undefined) console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1));
        }
        for (const code of [opts.eval && readFileSync(resolve(opts.eval), 'utf8'), opts.js].filter(Boolean)) {
            const r = await page.evaluate(pageCode(code));
            if (r !== undefined) console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1));
        }
        if (opts.perf) {
            const before = otherRuns();
            const result = await collectPerf(page, Number(opts.perf), { scenario: name, throttle: Number(opts.throttle ?? 1), swiftshader: !!opts.swiftshader });
            const others = Math.max(before, otherRuns()), load = Math.round(loadavg()[0]);
            console.log(JSON.stringify({ ...result, otherRuns: others, machineLoad: load }, null, 1));
            if (others > 1 || load > cpus().length) console.error(`note: ${others} other runs were going on (load ${load}), the times are higher than on a quiet machine`);
        }
        else if (opts['gpu-info']) console.log(JSON.stringify(await page.evaluate(() => window.__harnessPerf?.gpu()), null, 1));
        if (opts.frames) await captureSheet(page, name, many);
    }
    catch (e) { error = e; }
    if (opts.out || error) {
        const file = opts.out ? outPath(opts.out, name, many) : join(HERE, 'shots', `failed-${name}-${process.pid}.png`);
        mkdirSync(dirname(file), { recursive: true });
        const clip = opts.crop && (([x, y, width, height]) => ({ x, y, width, height }))(opts.crop.split(',').map(Number));
        await page.screenshot({ path: file, ...(clip ? { clip } : {}) }).then(() => say(error ? `state at failure: ${file}` : `saved ${file}`)).catch((e) => say('no screenshot: ' + e.message));
    }
    const real = [...problems].filter(([k]) => !k.startsWith('blocked request'));
    const blocked = [...problems].filter(([k]) => k.startsWith('blocked request'));
    if (real.length) {
        complain(`--- ${real.length} different app problem(s) in "${name}"`);
        const most = opts.verbose ? Infinity : 12;
        for (const [k, n] of real.slice(0, most)) complain(`${n > 1 ? n + 'x ' : ''}${k}`);
        if (real.length > most) complain(`... and ${real.length - most} more, --verbose shows all`);
    }
    if (blocked.length && opts.verbose) for (const [k] of blocked) console.log(k);
    if (error) complain(`FAILED ${name} after ${((Date.now() - t0) / 1000).toFixed(1)} s: ${error.message}`);
    else say(`ok ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    await context.close();
    return !error;
}

async function captureSheet(page, name, many) {
    const { PNG } = require('pngjs');
    const n = Number(opts.frames);
    const every = Number(opts.every ?? 100);
    const cols = Number(opts.cols ?? Math.ceil(Math.sqrt(n * 1.6)));
    const scale = Number(opts.scale ?? 1);
    const clip = opts.crop && (([x, y, width, height]) => ({ x, y, width, height }))(opts.crop.split(',').map(Number));
    const shots = [];
    const start = Date.now();
    for (let i = 0; i < n; i++) {
        const wait = start + i * every - Date.now();
        if (wait > 0) await sleep(wait);
        shots.push({ t: Date.now() - start, buf: await page.screenshot(clip ? { clip } : {}) });
    }
    const list = shots.map((s) => {
        const png = PNG.sync.read(s.buf);
        const im = new Paint(png.width, png.height);
        im.rgba.set(png.data);
        return { im, t: s.t };
    });
    const w = Math.round(list[0].im.w * scale), h = Math.round(list[0].im.h * scale);
    const sheet = new Paint((w + 4) * cols + 4, (h + 12) * Math.ceil(n / cols) + 4, '#101216');
    list.forEach(({ im, t }, i) => {
        const x = 4 + (i % cols) * (w + 4), y = 4 + Math.floor(i / cols) * (h + 12);
        for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) sheet.set(x + k, y + j, im.get(Math.floor(k / scale), Math.floor(j / scale)));
        sheet.text(`${i} T=${t}MS`, x, y + h + 2, '#ffb42a', { font: '3x5' });
    });
    const file = outPath(opts.sheet ?? join(HERE, 'shots', `sheet-${name}.png`), name, many);
    sheet.save(file);
    say(`saved ${n} frames to ${file}`);
}

main().then(leave, (e) => { console.error(e); leave(1); });
