#!/usr/bin/env node
// Paints the pictures of the loading screens.
//
//   node scripts/loading/build.mjs                      all pictures -> public/res/loading
//   node scripts/loading/build.mjs france --look a.png  one picture, all its planes at rest, only to look at it
//   --draft 2       samples per pixel along one side (final 5)      --only city,front      only these planes
//   --shift 12      moves the front plane, to see what lies behind  --light flash          under this light
//   --jobs 4        threads
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { paint } from './lib/paint.mjs';
import { encodeIndexed, screenOf } from './lib/picture.mjs';
import { encodeSheet } from './lib/sheet.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, '../../public/res/loading'), LIST = join(HERE, '../../src/gui/screen/game/loadingScreen/scenery/sheets.json');
const { values: o, positionals } = parseArgs({ allowPositionals: true, options: {
    look: { type: 'string' }, draft: { type: 'string' }, only: { type: 'string' }, shift: { type: 'string', default: '0' }, light: { type: 'string' }, jobs: { type: 'string', default: String(Math.max(2, Math.floor(cpus().length / 3))) },
} });
const SCENES = ['america', 'britain', 'cuba', 'france', 'germany', 'iraq', 'korea', 'libya', 'russia'];
for (const name of positionals.length ? positionals : SCENES) {
    const { default: scene } = await import(`./scenes/${name}.mjs`), begin = performance.now();
    const art = await paint(scene, { samples: o.draft ? Number(o.draft) : 5, only: o.only?.split(','), jobs: Number(o.jobs), log: (text) => console.log(`${name}: ${text} ${((performance.now() - begin) / 1000).toFixed(1)} s`) });
    if (o.look) {
        const { width, height } = art, all = new Uint8Array(width * height), at = (x, y) => y * width + x;
        for (const p of art.planes) {
            const [plain, extra] = p.name.split('.');
            if ((extra && extra !== o.light) || (plain === 'marker' && !o.only)) {
                continue;
            }
            const dx = Math.round((art.world.planes.indexOf(plain) / Math.max(1, art.world.planes.length - 1)) * Number(o.shift)) || 0;
            for (let y = 0; y < p.height; y++) {
                for (let x = 0; x < p.width; x++) {
                    const i = p.indices[y * p.width + x], px = p.x + x + dx;
                    if (i && px >= 0 && px < width) {
                        all[at(px, p.y + y)] = i;
                    }
                }
            }
        }
        mkdirSync(dirname(resolve(o.look)), { recursive: true });
        writeFileSync(o.look, encodeIndexed(width, height, all, [[0, 0, 0], ...art.palette.map(screenOf)]));
    }
    else {
        const { png, info } = encodeSheet(name, art), list = existsSync(LIST) ? JSON.parse(readFileSync(LIST, 'utf8')) : {};
        mkdirSync(OUT, { recursive: true });
        writeFileSync(join(OUT, `${name}.png`), png);
        list[name] = info;
        // One line per plane, so that changes can be read.
        writeFileSync(LIST, `${JSON.stringify(list, null, 1).replace(/\[[^\[\]{}]*\]/g, (text) => text.replace(/\s+/g, ''))}\n`);
        console.log(`${name}: ${(png.length / 1000).toFixed(0)} KB, planes ${art.planes.map((p) => `${p.name} ${p.width}x${p.height}`).join(', ')}`);
    }
}
