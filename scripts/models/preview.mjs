#!/usr/bin/env node
// Shows models of finished packs in the look of the game, in headless Chrome, as a labelled contact sheet.
//
//   node scripts/models/preview.mjs --model GAPOWR,GAREFN --out x.png        --pack allied   everything of a source or of a pack
//   --fresh            builds the models shown first, into a temporary folder: the quick way while writing a model. A source whose
//                      name begins with _ is only found with --pack _try
//   --dir folder       takes the packs from there instead of public/res/models
//   --yaw 0,45,90      directions of the camera in degrees; default are eight        --pitch 25    how far it looks down (30)
//   --zoom 2           pixels per unit; --scale 3 enlarges them. The game shows zoom 4 on a sharp screen as 8 pixels per unit
//   --level fine       core (weak devices, shadows), detail (everybody), fine (from near); default is what the game takes at that zoom
//   --beside GI,HTNK   other models next to it, in the size the game gives them, from this pack or from public/res/models
//   --team blue        colour of the player: red, blue, green, gold, orange, sky, violet, pink
//   --state damaged    --turret 45 --gun 10 (degrees)    --open 1 (doors, hatches and gates, 0 to 1; also shows the garrison)
//   --anims 0.4        second of the animations        --clip Walk (all its poses; --yaw defaults to 0 and 135)
//   --age 0.6 --snow 0.5 --wet 1 --night    a plain version of the weather the game paints
//   --columns 4        cells per row; with a single direction the models stand side by side
//   --check            tells what is wrong with the model, see lib/check.mjs, and how large it is. No picture without --out
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RESULT, buildPack, findSources, writePack } from './build.mjs';
import { check } from './lib/check.mjs';
import { readPack } from './lib/container.mjs';
import { readList } from './lib/list.mjs';
import { LEVELS } from './lib/Model.mjs';
import { COLORS, PROPERTIES, TEAMS, ramps, teamRamp } from './lib/palette.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), FLAGS = new Set(['fresh', 'core', 'night', 'check']);
const KNOWN = new Set([...FLAGS, 'pack', 'model', 'dir', 'yaw', 'pitch', 'zoom', 'scale', 'level', 'beside', 'team', 'state', 'anims', 'clip', 'age', 'snow', 'wet', 'turret', 'gun', 'open', 'columns', 'out', 'jobs']);
// From this zoom on the game draws the finest things.
const NEAR = 1.75;
function options(argv) {
    const o = {};
    for (let i = 0; i < argv.length; i++) {
        const key = argv[i].replace(/^--/, '');
        if (!argv[i].startsWith('--') || !KNOWN.has(key)) throw new Error(`unknown option "${argv[i]}": ${[...KNOWN].map((k) => `--${k}`).join(' ')}`);
        o[key] = FLAGS.has(key) ? true : argv[++i];
    }
    return o;
}
// Colours, properties and the class of weathering per index, as three rows of RGBA.
function paletteRows(team) {
    const rows = new Uint8Array(256 * 4 * 3), CLASS = { 1: 'steel gun cream white olive red orange gold team', 2: 'stone sand brick terracotta asphalt', 3: 'wood timber', 5: 'copper' };
    for (let i = 0; i < 256; i++) rows.set([...COLORS.subarray(i * 3, i * 3 + 3), 255], i * 4);
    if (!TEAMS[team]) throw new Error(`unknown team "${team}": ${Object.keys(TEAMS).join(', ')}`);
    teamRamp(TEAMS[team]).forEach((c, i) => rows.set(c.map(Math.round), (16 + i) * 4));
    rows.set(PROPERTIES, 256 * 4);
    for (const [kind, names] of Object.entries(CLASS)) for (const name of names.split(' ')) { const r = ramps[name]; for (let i = 0; i < r.count; i++) rows[(512 + r.first + i * r.step) * 4] = Number(kind); }
    return rows;
}
// Size of a cell in pixels that holds what stands in the box from every side, with room for its shadow.
function frame(b, zoom, pitch, clip) {
    const scale = zoom / 6.034, center = [(b[0] + b[3]) / 2, (Math.max(b[1], -20) + b[4]) / 2, (b[2] + b[5]) / 2], a = (pitch * Math.PI) / 180;
    const wide = Math.hypot(b[3] - b[0], b[5] - b[2]) * (clip ? 2 : 1), high = (b[4] - Math.min(0, b[1])) * Math.cos(a) + wide * Math.sin(a);
    const even = (v) => Math.ceil(v / 2) * 2;
    return { box: b, center, width: even(wide * scale + 16), height: even(high * scale + 16) };
}
// Finds models by name, first in the packs at hand, then among all of the game, and adds their packs.
function findModels(names, packs, sizeOf) {
    const list = readList(RESULT);
    return names.map((name) => {
        let pack = packs.find((p) => JSON.parse(p.json).models[name]), model = name;
        const line = !pack && list.find(({ models }) => models[name]);
        if (line) { model = line.models[name]; pack = packs.find((p) => p.name === line.name) ?? packs[packs.push(readPack(RESULT, line.name)) - 1]; }
        if (!pack) throw new Error(`there is no model "${name}" to put beside, neither in ${packs.map((p) => p.name).join(', ')} nor in ${RESULT}`);
        const def = JSON.parse(pack.json).models[model];
        return { pack: pack.name, model, bounds: def.bounds, size: sizeOf(name, def) };
    });
}
// The finished packs that hold what is wanted: everything of a source or a pack, single models, or all there is. Each with its models.
function choosePacks(folder, wanted, only) {
    const chosen = readList(folder).filter(({ name, from }) => !wanted || wanted.includes(name) || wanted.includes(from))
        .map(({ name, models }) => [name, Object.values(models).filter((id) => !only || only.includes(id))]).filter(([, ids]) => ids.length);
    if (chosen.length) return new Map(chosen);
    throw new Error(`${folder} has no pack with ${(only ?? wanted)?.join(', ') ?? 'models'}: build it, or use --fresh`);
}
// Side by side with a metre between them. Returns the others with their places and the box around all of them.
function lineUp(def, size, others) {
    const box = def.bounds.map((v) => v * size), beside = [], GAP = 51;
    for (const { pack, model, bounds, size: k } of others) {
        const b = bounds.map((v) => v * k), at = [(box[0] + box[3]) / 2 - (b[0] + b[3]) / 2, 0, box[5] + GAP - b[2]];
        beside.push({ pack, model, whole: [...at, k] });
        for (let i = 0; i < 3; i++) { box[i] = Math.min(box[i], b[i] + at[i]); box[i + 3] = Math.max(box[i + 3], b[i + 3] + at[i]); }
    }
    return { beside, box };
}
async function shoot(rows, packs, team, scale, out) {
    const require = createRequire(join(HERE, '..', '..', 'package.json')), { chromium } = require('playwright-core');
    const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--force-color-profile=srgb', '--mute-audio'] });
    try {
        const page = await browser.newPage(), errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
        await page.setContent('<!doctype html><title>models</title>');
        await page.addScriptTag({ content: readFileSync(join(HERE, 'lib', 'view.js'), 'utf8') });
        const base64 = (data) => Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('base64');
        await page.evaluate((o) => window.setUp(o), { colours: base64(paletteRows(team)), firsts: Object.fromEntries(Object.entries(ramps).map(([k, r]) => [k, r.first])) });
        for (const p of packs) await page.evaluate((o) => window.addPack(o), { name: p.name, json: p.json, bin: base64(p.bin), picture: { ...p.picture, data: base64(p.picture.data) } });
        const png = await page.evaluate(([list, k]) => window.sheet(list, k), [rows, scale]);
        if (errors.length) throw new Error(errors.join('\n'));
        mkdirSync(dirname(resolve(out)), { recursive: true });
        writeFileSync(out, Buffer.from(png, 'base64'));
    }
    finally { await browser.close(); }
}

async function main() {
    const o = options(process.argv.slice(2)), only = o.model?.split(','), numbers = (text) => text.split(',').map(Number);
    let folder = o.dir ? resolve(o.dir) : RESULT, temporary;
    const built = new Map();
    try {
        const wanted = o.pack?.split(',');
        let shown = new Map();
        if (o.fresh) {
            if (!wanted && !only) throw new Error('--fresh needs a name: --model GAPOWR, or --pack allied for all of a source');
            folder = temporary = mkdtempSync(join(tmpdir(), 'models-'));
            for (const [name, ids] of only ? await findSources(only, wanted) : wanted.map((name) => [name])) {
                const pack = await buildPack(name, { only: ids, jobs: Number(o.jobs ?? 3), trace: o.check, log: console.log });
                writePack(pack, folder);
                built.set(name, pack);
                shown.set(name, Object.keys(JSON.parse(pack.json).models));
            }
        }
        else shown = choosePacks(folder, wanted, only);
        const packs = [...shown.keys()].map((name) => readPack(folder, name)), rows = [], zoom = Number(o.zoom ?? 2), yaws = o.yaw ? numbers(o.yaw) : o.clip ? [0, 135] : [0, 45, 90, 135, 180, 225, 270, 315], columns = Number(o.columns ?? (o.clip ? 99 : 4)), pitch = Number(o.pitch ?? 30), level = o.core ? 'core' : o.level ?? (zoom >= NEAR ? 'fine' : 'detail');
        if (!LEVELS.includes(level)) throw new Error(`unknown level "${level}": ${LEVELS.join(', ')}`);
        const weather = Object.fromEntries(['age', 'snow', 'wet', 'turret', 'gun', 'open'].filter((k) => o[k] !== undefined).map((k) => [k, Number(o[k])])), missing = new Set(only);
        if (o.check) for (const p of packs) check(p, shown.get(p.name), built.get(p.name)).forEach((line) => console.log(line));
        const { sizeOf } = o.beside ? await import('./lib/factors.mjs') : {}, others = o.beside && o.out ? findModels(o.beside.split(','), packs, sizeOf) : [];
        for (const p of packs.slice(0, shown.size)) for (const [model, def] of Object.entries(JSON.parse(p.json).models)) {
            if (!shown.get(p.name).includes(model)) continue;
            missing.delete(model);
            if (o.state && o.state !== 'normal' && !def.states?.[o.state]) continue;
            const clip = o.clip && (def.clips?.[o.clip] ?? JSON.parse(p.json).rigs?.[def.rig]?.clips[o.clip]);
            if (o.clip && !clip) continue;
            const size = others.length ? sizeOf(model, def) : 1, { beside, box } = lineUp(def, size, others);
            const cells = yaws.flatMap((yaw) => Array.from({ length: clip ? clip.frames.length : 1 }, (_, pose) => ({
                pack: p.name, model, yaw, pitch, zoom, state: o.state, level, beside, ...(size !== 1 && { whole: [0, 0, 0, size] }), night: o.night, ground: !['aircraft', 'projectile'].includes(def.kind), ...weather, ...(o.anims !== undefined && { time: Number(o.anims) }), ...(clip && { clip: o.clip, pose }),
                ...frame(box, zoom, pitch, clip), label: `${model}${o.state ? ` ${o.state}` : ''} ${clip ? `${o.clip} ${pose} ` : ''}${yaw}°`,
            }))), per = clip ? clip.frames.length : columns, last = rows[rows.length - 1];
            if (yaws.length === 1 && !clip && last?.length < per) last.push(...cells);
            else for (let i = 0; i < cells.length; i += per) rows.push(cells.slice(i, i + per));
        }
        if (missing.size) throw new Error(`not in the pack: ${[...missing].join(', ')}`);
        if (!o.out) { if (!o.check) throw new Error('--out file.png is missing'); return; }
        if (!rows.length) throw new Error('no model has that state or movement');
        await shoot(rows, packs, o.team ?? 'red', Number(o.scale ?? 3), o.out);
        console.log(resolve(o.out));
    }
    finally { if (temporary) rmSync(temporary, { recursive: true, force: true }); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
