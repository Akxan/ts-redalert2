#!/usr/bin/env node
// Paints the icons of the sidebar and packs them into one picture for the game.
//
//   node scripts/icons/build.mjs                    all icons -> public/res/icons/cameos.webp and iconAtlas.json
//   node scripts/icons/build.mjs --only gi,mtnk     paints these again and takes the others from painted/
//   node scripts/icons/build.mjs --only gi --look   paints without packing, to look at painted/gi.png
//   --draft       quick and rough            --jobs 4      icons painted at the same time
//   --sheet x.png contact sheet of all icons
//
// Packing needs Chrome (through Playwright) for the WebP encoder, painting needs only node.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, setPriority } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Worker } from 'node:worker_threads';
import { ICON, buildAtlas, contactSheet, encodeWebp } from './atlas.mjs';
import { ICONS } from './recipes/index.mjs';
import { decodePng, encodePng } from './render/png.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '..', '..'), PAINTED = join(HERE, 'painted');
const { values: options } = parseArgs({ options: {
    only: { type: 'string' },
    look: { type: 'boolean' },
    draft: { type: 'boolean' },
    jobs: { type: 'string', default: String(Math.max(1, Math.floor(cpus().length / 3))) },
    sheet: { type: 'string' },
} });
setPriority(15);

const all = Object.keys(ICONS), wanted = options.only?.split(',') ?? all;
const unknown = wanted.filter((name) => !ICONS[name]);
if (unknown.length) {
    throw new Error(`There is no recipe for ${unknown.join(', ')}`);
}
mkdirSync(PAINTED, { recursive: true });
await paint(wanted);
if (!options.look) {
    const pictures = all.map((name) => decodePng(readFileSync(join(PAINTED, `${name}.png`))).rgb);
    const atlas = buildAtlas(all, pictures);
    const webp = await encodeWebp(atlas);
    mkdirSync(join(ROOT, 'public/res/icons'), { recursive: true });
    writeFileSync(join(ROOT, 'public/res/icons/cameos.webp'), webp);
    writeFileSync(join(ROOT, 'src/gui/screen/game/component/hud/icons/iconAtlas.json'), `${JSON.stringify(atlas.index, null, 4)}\n`);
    console.log(`${all.length} icons, ${atlas.width}x${atlas.height}, ${(webp.length / 1e6).toFixed(2)} MB`);
    if (options.sheet) {
        const sheet = contactSheet(pictures);
        writeFileSync(resolve(options.sheet), encodePng(sheet.width, sheet.height, sheet.rgb));
    }
}

function paint(names) {
    const queue = [...names], begin = performance.now();
    let done = 0;
    const work = () => new Promise((finish, fail) => {
        const worker = new Worker(join(HERE, 'worker.mjs'), { workerData: { draft: options.draft } });
        const next = () => {
            const name = queue.shift();
            if (name) {
                worker.postMessage(name);
            }
            else {
                worker.terminate().then(finish);
            }
        };
        worker.on('message', ({ name, rgb }) => {
            writeFileSync(join(PAINTED, `${name}.png`), encodePng(ICON.width, ICON.height, rgb));
            console.log(`${++done}/${names.length} ${name} ${((performance.now() - begin) / 1000).toFixed(0)} s`);
            next();
        });
        worker.on('error', fail);
        next();
    });
    return Promise.all(Array.from({ length: Math.min(Number(options.jobs), names.length) }, work));
}
