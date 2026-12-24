#!/usr/bin/env node
// Builds the models of the game from the sources in packs/. A finished pack is one file, <name>.pack.
//
//   node scripts/models/build.mjs allied --each                         every model of a source as a pack of its own, into public/res/models
//   node scripts/models/build.mjs --each --model GAPOWR,GAREFN          only these, all others stay as they are. Their sources are found
//   node scripts/models/build.mjs --each                                all sources; those whose name begins with _ are only built by name
//   node scripts/models/build.mjs _try --out $WORK/replay/tmp/t2/try                   somewhere else. A folder that has a packs.json gets a new one
//   Things that the game needs at the same time share a pack also with --each: models that name the same one, `pack: 'GAWALL'`, and
//   everything of a source that says `export const together = true`. Without --each all models of a source go into one pack.
//   node scripts/models/build.mjs --palette                             writes src/engine/view3d/model/MasterPalette.ts
//   --jobs 2      models baked at the same time (3)
//   --cost        lists the lines of the source that cost the most triangles
import { once } from 'node:events';
import { existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { KIND_NAMES, bake } from './lib/bake.mjs';
import { ENDING, seal } from './lib/container.mjs';
import { LIST, tidy, writeList } from './lib/list.mjs';
import { LEVELS, Model } from './lib/Model.mjs';
import { packModels } from './lib/pack.mjs';
import { paletteSource } from './lib/palette.mjs';
import { isDrawn } from './lib/sides.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '..', '..'), PACKS = join(HERE, 'packs');
export const RESULT = join(ROOT, 'public', 'res', 'models');
const packNames = () => readdirSync(PACKS).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)).sort(), sourceNames = () => packNames().filter((name) => !name.startsWith('_'));
export const loadPack = async (name) => {
    if (!packNames().includes(name)) throw new Error(`there is no pack "${name}": ${packNames().join(', ')}`);
    const { models, rigs = {}, together = false } = await import(join(PACKS, `${name}.mjs`));
    if (!models) throw new Error(`packs/${name}.mjs exports no "models"`);
    return { models, rigs, together };
};

// Triangles per line of the source: [line, core, detail, fine], the dearest first.
function costOf(model) {
    const lines = new Map();
    for (const f of model.faces) {
        const n = f.side.reduce((sum, s) => sum + (s === 3 ? 2 : 1), 0), row = lines.get(f.line) ?? [f.line, 0, 0, 0];
        LEVELS.forEach((_, level) => { if (isDrawn(f, level)) row[level + 1] += n; });
        lines.set(f.line, row);
    }
    return [...lines.values()].sort((a, b) => b[3] - a[3]).slice(0, 24);
}
// One model in all its states, ready for packModels().
export function bakeModel(name, def, trace = false) {
    if (!KIND_NAMES.includes(def.kind)) throw new Error(`${name}: unknown kind "${def.kind}": ${KIND_NAMES.join(', ')}`);
    const shapes = {}, notes = [];
    for (const state of ['normal', ...(def.states ?? [])]) {
        const model = new Model(name, state, def), begin = performance.now();
        model.trace = trace;
        try { def.build(model); }
        catch (e) { throw new Error(`${name} (${state}), part "${model.parts[model.now]?.name}": ${e.message}`, { cause: e }); }
        if (!model.faces.length) throw new Error(`${name} (${state}): draws nothing`);
        const { pictures, levels, texels, report, whole } = bake(model, def.kind, def);
        shapes[state] = { whole, model: { real: model.real, parts: model.parts, points: model.points, anims: model.anims, materials: model.materials.map((m) => ({ kind: m.kind, surface: m.surface })) }, pictures, levels, texels };
        notes.push({ name, state, ms: performance.now() - begin, ...report, cost: trace && costOf(model) });
    }
    // Only what the packer needs travels between the threads.
    for (const { pictures } of Object.values(shapes)) for (const p of pictures) { delete p.score; delete p.group; delete p.tri; delete p.f.steps; }
    return { shapes, notes };
}

// Everything of the models by name and state, for the checks. Only there if they were built with a trace.
const wholesOf = (baked) => Object.fromEntries(baked.map(({ name, shapes }) => [name, Object.fromEntries(Object.entries(shapes).map(([state, { whole }]) => [state, whole]))]));
// Bakes and packs models one after the other in this thread. For tests and small things.
export function buildModels(models, rigs = {}, { trace = false } = {}) {
    if (trace) Error.stackTraceLimit = 40;
    const baked = Object.entries(models).map(([name, def]) => ({ name, def, shapes: bakeModel(name, def, trace).shapes }));
    return { ...packModels(baked, rigs), wholes: wholesOf(baked) };
}
const rigsOf = (rigs, defs) => Object.fromEntries(Object.entries(rigs).filter(([id]) => defs.some((def) => def.rig === id)));
// Which packs --each makes of a source: { name: [ids] }. One that is drawn like another, `{ same: 'TIB01' }`, goes with that one.
export function sharePacks(models) {
    const packs = {}, packOf = (id) => models[id].pack ?? id;
    for (const [id, { same }] of Object.entries(models)) (packs[packOf(same ?? id)] ??= []).push(id);
    return packs;
}
// Which sources hold the models, or packs of them that are shared: [[source, ids]].
export async function findSources(only, names = sourceNames()) {
    const found = [], missing = new Set(only);
    for (const name of names) {
        const { models } = await loadPack(name), packs = sharePacks(models), ids = only.filter((id) => models[id] || packs[id]);
        ids.forEach((id) => missing.delete(id));
        if (ids.length) found.push([name, ids]);
        if (missing.size && names.length === 1) findDrawn(name, models, [...missing]);
    }
    if (missing.size) throw new Error(`no source has a model "${[...missing].join('" or "')}": ${names.join(', ')}`);
    return found;
}
// The models that are baked for these names. One that is drawn like another only gets a line in its index.
function findDrawn(name, models, only) {
    const wanted = only ?? Object.keys(models);
    for (const id of wanted) if (!models[id]) throw new Error(`pack "${name}" has no model "${id}": ${Object.keys(models).join(', ')}`);
    return { wanted, drawn: [...new Set(wanted.map((id) => models[id].same ?? id))] };
}
// Shares the models out among a few threads and hands every answer to `take` as soon as it is there.
async function bakeAll(name, ids, { jobs = 3, cost = false, trace = cost, each = false, log = () => {} }, take) {
    const queue = [...ids], { length } = queue;
    const work = async () => {
        const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { name, trace, each } });
        try {
            for (let id = queue.shift(); id; id = queue.shift()) {
                worker.postMessage(id);
                const [answer] = await once(worker, 'message');
                for (const n of answer.notes ?? []) {
                    log(`  ${n.name}${n.state === 'normal' ? '' : ` ${n.state}`}: ${(n.ms / 1000).toFixed(1)} s, ${n.hidden} hidden triangles left out, ${n.turned} turned round, ${n.doubled} drawn on both sides`);
                    if (!cost) continue;
                    log('     fine detail   core');
                    for (const [line, core, detail, fine] of n.cost) log(`    ${[fine, detail, core].map((v) => String(v).padStart(5)).join('  ')}  ${line}`);
                }
                take(id, answer);
            }
        }
        catch (e) { queue.length = 0; throw e; }
        finally { await worker.terminate(); }
    };
    await Promise.all(Array.from({ length: Math.min(jobs, length) }, work));
}
// Models of one source in one pack.
export async function buildPack(name, { only, ...options } = {}) {
    const { models, rigs } = await loadPack(name), { wanted, drawn } = findDrawn(name, models, only), results = new Map(), begin = performance.now();
    await bakeAll(name, drawn, options, (id, { error, shapes }) => { if (error) throw new Error(error); results.set(id, shapes); });
    const baked = drawn.map((id) => ({ name: id, def: models[id], shapes: results.get(id) }));
    const pack = packModels(baked, rigsOf(rigs, drawn.map((id) => models[id])), wanted.filter((id) => models[id].same).map((id) => [id, models[id].same]));
    return { ...pack, name, wholes: wholesOf(baked), seconds: (performance.now() - begin) / 1000 };
}
// The packs of --each. `write` gets each one as soon as it is ready. One that cannot be built does not hold up the others: returns
// the names of all packs, and what went wrong.
export async function buildEach(name, { only, ...options }, write) {
    const { models } = await loadPack(name), packs = sharePacks(models), names = Object.keys(packs), faults = [];
    for (const id of only ?? []) if (!models[id] && !packs[id]) findDrawn(name, models, [id]);
    const wanted = only ? names.filter((pack) => only.includes(pack) || packs[pack].some((id) => only.includes(id))) : names;
    await bakeAll(name, wanted, { ...options, each: true }, (pack, { error, file, facts }) => (error ? faults.push(error) : write({ name: pack, file, facts })));
    return { names: wanted, faults };
}
// Size of a pack in numbers, for the one who builds it.
const factsOf = ({ json, pictures }) => { const { atlas, vertices, indices } = JSON.parse(json); return { atlas, vertices, triangles: Math.round(indices / 3), pictures }; };
// Nobody ever sees half a file: it gets its name when it is complete.
export function writePack({ name, file, ...pack }, folder = RESULT) {
    const path = join(folder, name + ENDING), data = file ?? seal(pack);
    mkdirSync(folder, { recursive: true });
    writeFileSync(`${path}.new`, data);
    renameSync(`${path}.new`, path);
    return data.length;
}

async function main() {
    const args = process.argv.slice(2), option = (key) => { const i = args.indexOf(`--${key}`); return i < 0 ? undefined : args.splice(i, 2)[1]; };
    const only = option('model')?.split(','), out = option('out'), jobs = Number(option('jobs') ?? 3), flag = (key) => { const i = args.indexOf(`--${key}`); if (i >= 0) args.splice(i, 1); return i >= 0; }, cost = flag('cost'), each = flag('each'), folder = out ? resolve(out) : RESULT;
    if (flag('palette')) {
        const file = join(ROOT, 'src', 'engine', 'view3d', 'model', 'MasterPalette.ts');
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, paletteSource());
        console.log(`wrote ${file}`);
        if (!args.length) return;
    }
    const unknown = args.find((a) => a.startsWith('--'));
    if (unknown) throw new Error(`unknown option "${unknown}", see the head of build.mjs`);
    if (only && !each && !out) throw new Error('a pack of these few would take the place of the one with all models: add --each, or --out folder');
    const begin = performance.now(), faults = [];
    const report = ({ name, atlas, vertices, triangles, pictures }, bytes) => console.log(`  ${name}: ${triangles} triangles in all lists, ${vertices} vertices, ${pictures} pictures in ${atlas.join(' x ')}, ${Math.ceil(bytes / 1024)} KB`);
    const sources = args.length ? args : sourceNames();
    for (const [name, ids] of only ? await findSources(only, sources) : sources.map((name) => [name])) {
        console.log(name);
        const { together } = await loadPack(name), options = { only: ids, jobs, cost, log: console.log };
        let written = [name];
        if (each && (ids || !together)) {
            const result = await buildEach(name, options, ({ name: id, file, facts }) => report({ name: id, ...facts }, writePack({ name: id, file }, folder)));
            faults.push(...result.faults);
            written = result.names;
        }
        else {
            const pack = await buildPack(name, options);
            report({ name, ...factsOf(pack) }, writePack(pack, folder));
        }
        // What this source has made before and does not make any more.
        if (!ids && !out && !faults.length) tidy(folder, name, written);
    }
    // A folder of somebody else only gets the packs, unless it is that of a game.
    if (!out || existsSync(join(folder, LIST))) console.log(`${writeList(folder).length} packs in ${folder}`);
    console.log(`${((performance.now() - begin) / 1000).toFixed(1)} s`);
    if (faults.length) throw new Error(`not built:\n${faults.join('\n')}`);
}
if (!isMainThread) {
    const { name, trace, each } = workerData, { models, rigs } = await loadPack(name);
    if (trace) Error.stackTraceLimit = 40;
    parentPort.on('message', (job) => {
        try {
            if (!each) { parentPort.postMessage(bakeModel(job, models[job], trace)); return; }
            const ids = sharePacks(models)[job], twins = ids.filter((id) => models[id].same).map((id) => [id, models[id].same]), notes = [];
            const baked = ids.filter((id) => !models[id].same).map((id) => { const def = models[id], made = bakeModel(id, def, trace); notes.push(...made.notes); return { name: id, def, shapes: made.shapes }; });
            const pack = packModels(baked, rigsOf(rigs, baked.map(({ def }) => def)), twins, name);
            parentPort.postMessage({ notes, file: seal(pack), facts: factsOf(pack) });
        }
        catch (e) { parentPort.postMessage({ error: e.message }); }
    });
}
else if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
