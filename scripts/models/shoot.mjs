#!/usr/bin/env node
// Photographs models with the renderer of the game itself: its light, shadows, weathering, weather and ground, as sharp as on the
// screen of the player. Several views make one labelled sheet.
//
//   node scripts/models/shoot.mjs --model HTNK --zoom 4 --yaw 0,90,180,270 --out x.png
//   node scripts/models/shoot.mjs --model HTNK,MTNK --fresh --zoom 2,4 --age 0,0.7 --beside GI --out x.png
//
//   --model A,B        image names of the game; --pack name only where two sources draw the same name
//   --ws folder        workspace that the sources and packs come from; default is the one this file lies in
//   --fresh            builds the models from the sources of that workspace first, into a temporary folder
//   --dir folder       reads the packs from there instead of public/res/models
//   --against folder   the same models from the packs of another workspace next to them: before and after
//   --renderer folder  draws with the renderer of another workspace; default is the one this file lies in
// Every one of the following takes a list, and every combination is a picture of its own:
//   --yaw 0,90         degrees the camera has walked around the model, 0 is the classic view (0,90,180,270)
//   --pitch 30         degrees the camera looks down (30 as in the classic view, 18 to 72)
//   --zoom 2           2 is the start of a match, 1 far away, 4 close (4)
//   --state damaged    as listed by the tool at the end      --level core   core (weak devices, shadows) detail fine; default: as in the game
//   --ground grass     grass snow sand road soil rock water  --hour 0.5     0 noon, 0.5 sunset, 1 night; --night is --hour 1
//   --age 0.6          rust, 0..1; also --soot --mud         --snow 0.6 --wet 1   what the weather has left on everything
//   --clip Walk        movement of a body, --time 0.4 its second            --team red       red blue green gold orange sky violet pink
//   --turret 30 --barrel 8   degrees      --pick 2     which one of turrets that take turns
//   --open 1           doors and hatches  --spin 1     rotors turn          --built 0.5   half finished building
//   --garrison 1       soldiers have moved in: sandbags and boards at the windows
// For all pictures:
//   --beside GI,HTNK   stand next to it, to compare sizes    --dark   without power    --works   what moves only while it works
//   --focus turret     middle of the picture: a part, a named point, or metres from the origin of the model: 1.5,2,0
//   --size 300x200     game pixels of a picture (default: as large as the model)      --dpr 2      device pixels per game pixel
//   --columns 4        --enlarge 3   shows every pixel as 3 x 3     --plain  no labels --quality high   minimal low medium high ultra
//   --sizes 1,2        device pixels per pixel of the things and of the land (1,1)
//   --surface brick    lays this surface over everything that does not name its own, to see what it looks like
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ENDING, readPack, seal } from './lib/container.mjs';
import { readList } from './lib/list.mjs';
import { writePng } from './lib/png.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '..', '..'), PACKS = join('public', 'res', 'models');
const FLAGS = ['fresh', 'night', 'dark', 'works', 'plain', 'quiet'], LISTS = ['yaw', 'pitch', 'zoom', 'state', 'level', 'ground', 'hour', 'age', 'soot', 'mud', 'snow', 'wet', 'clip', 'time', 'team', 'turret', 'barrel', 'pick', 'open', 'garrison', 'spin', 'built'];
const SINGLE = ['model', 'pack', 'ws', 'dir', 'against', 'renderer', 'beside', 'focus', 'size', 'dpr', 'columns', 'enlarge', 'quality', 'sizes', 'surface', 'out', 'jobs', 'max'];
const DEFAULTS = { yaw: '0,90,180,270', pitch: '30', zoom: '4', state: '', level: '', ground: 'grass', hour: '0', age: '0', soot: '0', mud: '0', snow: '0', wet: '0', clip: 'Ready', time: '0.4', team: 'red', turret: '0', barrel: '0', pick: '0', open: '0', garrison: '0', spin: '0', built: '1' };
const TEXTS = new Set(['state', 'level', 'ground', 'clip', 'team']);
const TEAMS = { red: 0xc22018, blue: 0x2a4fc4, green: 0x2f8f36, gold: 0xd9b428, orange: 0xe07a1c, sky: 0x3fa6d8, violet: 0x7a3fc0, pink: 0xd860a8 };
/** By number, as in the packs. */
const SURFACES = 'none plate cast sheet tread concrete plaster brick stone felt tile planks canvas rubber glass cloth leather skin fur gravel'.split(' ');
const GROUNDS = ['grass', 'snow', 'sand', 'road', 'soil', 'rock', 'water'], TIERS = ['minimal', 'low', 'medium', 'high', 'ultra'];
const MIME = { '.json': 'application/json', '.js': 'text/javascript', '.png': 'image/png' }, BYTES = 'application/octet-stream';
/** So many of these browsers draw at the same time, whoever has started them. */
const PLACES = 2, PATIENCE = 180000, TIMEOUT = 90000;

function readOptions(argv) {
    const o = {}, known = [...FLAGS, ...LISTS, ...SINGLE];
    for (let i = 0; i < argv.length; i++) {
        const key = argv[i].replace(/^--/, '');
        if (!argv[i].startsWith('--') || !known.includes(key)) throw new Error(`unknown option "${argv[i]}": ${known.map((k) => `--${k}`).join(' ')}`);
        o[key] = FLAGS.includes(key) ? true : argv[++i] ?? '';
    }
    if (!o.model) throw new Error('which one? --model HTNK');
    return o;
}
const listOf = (text) => String(text).split(',').map((v) => v.trim());
/** Names are written large, but for the size in the names of houses: HOUSE_2x2_1. */
const nameOf = (text) => text.toUpperCase().replace(/(\d)X(?=\d)/g, '$1x');
const pair = (text, name) => { const m = /^(\d+(?:\.\d+)?)[x,](\d+(?:\.\d+)?)$/.exec(text); if (!m) throw new Error(`--${name} takes two numbers: 300x200`); return [+m[1], +m[2]]; };

/** Which files hold the models that are wanted: { pack: { folder, models: { SHOWN: 'NAME IN THE PACK' } } }. */
function findPacks(folder, wanted, pack) {
    const list = readList(folder), found = {};
    for (const shown of wanted) {
        const own = list.find(({ name, from, models }) => (from ?? name) === pack && models[shown]) ?? list.find(({ models }) => models[shown]);
        if (!own) return { missing: shown };
        (found[own.name] ??= { folder, models: {} }).models[shown] = own.models[shown];
    }
    return { found };
}
/** Builds the wanted models from the sources of a workspace. */
async function buildFresh(ws, wanted, pack, folder, jobs, say) {
    const { buildPack, writePack, loadPack } = await import(pathToFileURL(join(ws, 'scripts', 'models', 'build.mjs')).href);
    const names = readdirSync(join(ws, 'scripts', 'models', 'packs')).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)), left = new Set(wanted), found = {};
    const built = readList(join(ws, PACKS)), likely = (name) => (name === pack ? 2 : built.some((p) => (p.from ?? p.name) === name && wanted.some((id) => p.models[id])) ? 1 : 0);
    for (const name of names.sort((a, b) => likely(b) - likely(a))) {
        if (!left.size) break;
        const { models } = await loadPack(name), here = [...left].filter((id) => models[id]);
        if (!here.length) continue;
        here.forEach((id) => left.delete(id));
        const result = await buildPack(name, { only: here, jobs });
        writePack(result, folder);
        say(`built ${here.join(', ')} of "${name}" in ${result.seconds.toFixed(1)} s`);
        found[name] = { folder, models: Object.fromEntries(here.map((id) => [id, id])) };
    }
    return { found, missing: [...left][0] };
}
/** At most so many of these browsers at a time: they share one graphics card with whoever plays. */
async function takePlace(say) {
    const folder = join(tmpdir(), 'ra2-shoot-places'), end = Date.now() + PATIENCE;
    mkdirSync(folder, { recursive: true });
    const isAlive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
    for (let told = false; ;) {
        for (let i = 0; i < PLACES; i++) {
            const file = join(folder, String(i));
            try {
                writeFileSync(file, String(process.pid), { flag: 'wx' });
                process.on('exit', () => rmSync(file, { force: true }));
                return;
            }
            catch {
                let pid = 0;
                try { pid = Number(readFileSync(file, 'utf8')); } catch { /* just left */ }
                if (pid && !isAlive(pid)) rmSync(file, { force: true });
            }
        }
        if (Date.now() > end) throw new Error('all places are taken, try again later');
        if (!told) say('waiting for a place');
        told = true;
        await new Promise((done) => setTimeout(done, 200));
    }
}
async function bundle(renderer) {
    const require = createRequire(join(ROOT, 'package.json')), { rolldown } = await import(pathToFileURL(require.resolve('rolldown')).href);
    const build = await rolldown({ tsconfig: false, input: join(HERE, 'lib', 'photo.js'), resolve: { alias: { '@': join(renderer, 'src') } }, logLevel: 'silent', transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.url': '"/"' } } });
    const { output } = await build.generate({ format: 'iife', name: 'photo', codeSplitting: false });
    await build.close();
    return output[0].code;
}
async function serve(code, roots) {
    const page = '<!doctype html><meta charset="utf-8"><base href="/a/"><link rel="icon" href="data:,"><style>body{margin:0;background:#222}</style><body><script>window.Worker = undefined;</script><script src="/photo.js"></script>';
    const server = createServer((request, response) => {
        const [, key, ...rest] = decodeURIComponent(new URL(request.url, 'http://x').pathname).split('/'), send = (type, body) => { response.writeHead(200, { 'content-type': type }); response.end(body); };
        try {
            if (!key) return send('text/html', page);
            if (key === 'photo.js') return send(MIME['.js'], code);
            const packs = roots[key], file = basename(rest.join('/')), ending = extname(file), name = file.slice(0, -ending.length);
            if (file === 'packs.json') return send(MIME['.json'], JSON.stringify({ packs: Object.entries(packs).map(([pack, { models }]) => ({ name: pack, models: Object.keys(models) })) }));
            const { folder, models } = packs[name], pack = readPack(folder, name), index = JSON.parse(pack.json);
            // Only what is shown, under the names it is asked for. Renderers of older workspaces read three plain files.
            index.models = Object.fromEntries(Object.entries(models).map(([shown, id]) => [shown, index.models[id]]));
            pack.json = JSON.stringify(index);
            const answers = { [ENDING]: () => seal(pack), '.json': () => pack.json, '.bin': () => pack.bin, '.png': () => writePng(pack.picture.width, pack.picture.height, pack.picture.data) };
            return send(MIME[ending] ?? BYTES, answers[ending]());
        }
        catch { response.writeHead(404); response.end(); }
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    return server;
}
/** Every combination of the lists, the last list changes fastest. */
function combine(lists) {
    return Object.entries(lists).reduce((all, [key, values]) => all.flatMap((one) => values.map((value) => ({ ...one, [key]: value }))), [{}]);
}
async function main() {
    const begin = performance.now(), o = readOptions(process.argv.slice(2)), say = o.quiet ? () => { } : (text) => console.log(text);
    if (o.night) o.hour = '1';
    const ws = resolve(o.ws ?? ROOT), renderer = resolve(o.renderer ?? ROOT), models = listOf(o.model).map(nameOf), beside = o.beside ? listOf(o.beside).map(nameOf) : [];
    const temporary = o.fresh ? mkdtempSync(join(tmpdir(), 'ra2-shoot-')) : undefined, roots = { a: {} }, names = { a: [...new Set([...models, ...beside])] };
    process.on('exit', () => temporary && rmSync(temporary, { recursive: true, force: true }));
    const need = ({ found, missing }, where) => { if (missing) throw new Error(`there is no model ${missing} in ${where}`); return found; };
    const built = resolve(o.dir ?? join(ws, PACKS));
    if (o.fresh) {
        Object.assign(roots.a, need(await buildFresh(ws, models, o.pack, temporary, Number(o.jobs ?? 3), say), `the sources of ${ws}`));
        // Those beside it need not be new. Two packs of one name do not fit side by side: then they are built as well.
        const others = beside.filter((id) => !models.includes(id)), old = [built, join(ROOT, PACKS)].map((folder) => findPacks(folder, others)).find(({ found }) => found && !Object.keys(found).some((name) => roots.a[name]));
        if (others.length) Object.assign(roots.a, old?.found ?? need(await buildFresh(ws, names.a, o.pack, temporary, Number(o.jobs ?? 3), say), `the sources of ${ws}`));
    }
    else roots.a = need(findPacks(built, names.a, o.pack), `${built}. Build it, or use --fresh`);
    if (o.against) {
        roots.b = need(findPacks(join(resolve(o.against), PACKS), models, o.pack), `the packs of ${o.against}`);
        names.b = [...new Set(models)];
    }
    const lists = Object.fromEntries(LISTS.map((key) => [key, listOf(o[key] ?? DEFAULTS[key]).map((v) => (TEXTS.has(key) ? v : Number(v)))]));
    lists.state = lists.state.map((state) => (state === 'normal' ? '' : state));
    for (const team of lists.team) if (!TEAMS[team]) throw new Error(`unknown team "${team}": ${Object.keys(TEAMS).join(' ')}`);
    for (const ground of lists.ground) if (!GROUNDS.includes(ground)) throw new Error(`unknown ground "${ground}": ${GROUNDS.join(' ')}`);
    if (!TIERS.includes(o.quality ?? 'high')) throw new Error(`unknown quality "${o.quality}": ${TIERS.join(' ')}`);
    if (o.surface && !SURFACES.includes(o.surface)) throw new Error(`unknown surface "${o.surface}": ${SURFACES.join(' ')}`);
    for (const key of LISTS) if (!TEXTS.has(key) && lists[key].some(Number.isNaN)) throw new Error(`--${key} takes numbers`);
    const { yaw, zoom, ...others } = lists, sources = o.against ? ['b', 'a'] : ['a'];
    const all = combine({ model: models, zoom, ...others, yaw, from: sources }), changing = [...LISTS, 'model'].filter((key) => (key === 'model' ? models : lists[key]).length > 1);
    const focus = o.focus === undefined ? undefined : /^-?[\d.]+(,-?[\d.]+){2}$/.test(o.focus) ? listOf(o.focus).map(Number) : o.focus;
    const shots = all.map((shot) => ({
        ...shot, team: TEAMS[shot.team], beside, focus, dark: !!o.dark, works: !!o.works,
        label: o.plain ? '' : [shot.model, ...o.against ? [shot.from === 'b' ? 'BEFORE' : 'AFTER'] : [], ...changing.filter((key) => key !== 'model').map((key) => (TEXTS.has(key) ? shot[key] || 'normal' : `${key} ${shot[key]}`))].join('  '),
    }));
    const [things, land] = pair(o.sizes ?? '1,1', 'sizes');
    const plan = { shots, names, dpr: Number(o.dpr ?? 2), sizes: { things, land }, surface: SURFACES.indexOf(o.surface), quality: o.quality ?? 'high', columns: Number(o.columns ?? 0), enlarge: Number(o.enlarge ?? 1), size: o.size && pair(o.size, 'size'), most: o.max ? pair(o.max, 'max') : [1600, 1300] };
    if (!o.columns && o.against) plan.columns = 2;
    const code = await bundle(renderer), out = resolve(o.out ?? 'shoot.png');
    await takePlace(say);
    const server = await serve(code, roots), { chromium } = createRequire(join(ROOT, 'package.json'))('playwright-core');
    const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force-color-profile=srgb', '--disable-background-timer-throttling'].filter((arg) => process.platform === 'darwin' || !arg.startsWith('--use-angle')) });
    try {
        const page = await browser.newPage({ viewport: { width: 400, height: 300 } }), complaints = [];
        page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') complaints.push(message.text()); });
        page.on('pageerror', (error) => complaints.push(error.message));
        page.setDefaultTimeout(TIMEOUT);
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        const work = page.evaluate(async (todo) => {
            try {
                const { blob, facts, width, height } = await window.photograph(todo), bytes = new Uint8Array(await blob.arrayBuffer());
                let text = '';
                for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
                return { data: btoa(text), facts, width, height };
            }
            catch (error) { return { error: error.stack ?? String(error) }; }
        }, plan);
        const result = await Promise.race([work, new Promise((_, no) => setTimeout(() => no(new Error(`no picture after ${TIMEOUT / 1000} s`)), TIMEOUT).unref())]);
        for (const text of [...new Set(complaints)].slice(0, 6)) console.error(text.slice(0, 1500));
        if (result.error) throw new Error(result.error);
        mkdirSync(dirname(out), { recursive: true });
        writeFileSync(out, Buffer.from(result.data, 'base64'));
        for (const { from, name, metres, triangles, core, fine, states, parts, picture } of result.facts) {
            say(`${name}${from === 'b' ? ' (before)' : ''}: ${metres.join(' x ')} m (long, high, wide), ${triangles} triangles, ${core} in the core,${fine ? ` ${fine} from near,` : ''} picture of the pack ${picture.join(' x ')}`);
            say(`  states: ${states.join(' ') || 'none'}; parts: ${parts.join(' ')}`);
        }
        say(`${out}: ${shots.length} pictures, ${result.width} x ${result.height}, ${((performance.now() - begin) / 1000).toFixed(1)} s`);
    }
    finally {
        await browser.close();
        server.close();
    }
}
main().then(() => process.exit(process.exitCode ?? 0), (error) => { console.error(error.message); process.exit(1); });
