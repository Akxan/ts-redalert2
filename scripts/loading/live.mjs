#!/usr/bin/env node
// Shows a finished picture with everything that moves in it, without a browser: runs the program's own painter.
//
//   node scripts/loading/live.mjs france --at 1.62,1.7,1.9 --out sheet.png
//   --region x0,y0,x1,y1   only this part        --scale 2   enlarges        --columns 3
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import ts from 'typescript';
import { writePng } from '../models/lib/png.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..'), SCENERY = join(ROOT, 'src/gui/screen/game/loadingScreen/scenery');
const { values: o, positionals: [name = 'france'] } = parseArgs({ allowPositionals: true, options: {
    at: { type: 'string', default: '3' }, out: { type: 'string' }, region: { type: 'string' }, scale: { type: 'string', default: '1' }, columns: { type: 'string', default: '1' }, cost: { type: 'boolean' },
} });
registerHooks({
    resolve(specifier, context, next) {
        const own = specifier.startsWith('@/') ? pathToFileURL(join(ROOT, 'src', specifier.slice(2))).href : /^\.\.?\//.test(specifier) && context.parentURL?.endsWith('.ts') ? new URL(specifier, context.parentURL).href : null;
        return own ? { url: /\.(ts|json)$/.test(own) ? own : `${own}.ts`, shortCircuit: true } : next(specifier, context);
    },
    load(url, context, next) {
        return url.endsWith('.ts') ? { format: 'module', source: ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), { compilerOptions: { module: 'ESNext', target: 'ES2022' } }).outputText, shortCircuit: true } : next(url, context);
    },
});
const load = (file) => import(pathToFileURL(join(SCENERY, file)).href);
const [{ readSheet }, { Stage }, scenes] = [await load('readSheet.ts'), await load('Stage.ts'), await load(`scenes/${name}.ts`)];
const scene = scenes[name], info = JSON.parse(readFileSync(join(SCENERY, 'sheets.json'), 'utf8'))[name];
const file = readFileSync(join(ROOT, 'public/res/loading', info.file.split('?')[0])), stage = new Stage(scene, info, await readSheet(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)));

const [width, height] = info.size, [x0, y0, x1, y1] = o.region?.split(',').map(Number) ?? [0, 0, width, height], k = Number(o.scale), moments = o.at.split(',').map(Number), columns = Math.min(Number(o.columns), moments.length);
const w = (x1 - x0) * k, h = (y1 - y0) * k, gap = moments.length > 1 ? 4 : 0, out = new Uint8Array((w + gap) * columns * (h + gap) * Math.ceil(moments.length / columns) * 3);

/** Place of a motion at a moment, close enough to what the browser does. */
function place(motion, time) {
    if (!motion) {
        return [0, 0];
    }
    const t = ((time + (motion.ahead ?? 0)) / motion.period) % 1, { path } = motion;
    const i = Math.max(1, path.findIndex(([moment]) => moment >= t)), [a, b] = [path[i - 1], path[i]], s = (t - a[0]) / (b[0] - a[0] || 1), e = a[3]?.startsWith('ease-out') ? 1 - (1 - s) ** 2 : a[3] ? s * s * (3 - 2 * s) : s;
    return [a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
}
const begin = performance.now();
let cost = 0;
moments.forEach((time, n) => {
    const from = performance.now();
    stage.draw(time);
    cost += performance.now() - from;
    const left = (n % columns) * (w + gap), top = Math.floor(n / columns) * (h + gap), across = (w + gap) * columns, art = new Float32Array((x1 - x0) * (y1 - y0) * 3), shake = place(scene.shake, time);
    for (const group of scene.groups) {
        const [gx, gy] = place(group.motion, time);
        for (const plane of group.planes) {
            const layer = stage.layer(plane), [px, py] = place(group.own?.[plane], time), dx = Math.round(gx + px + shake[0]), dy = Math.round(gy + py + shake[1]);
            for (let y = y0; y < y1; y++) {
                for (let x = x0; x < x1; x++) {
                    const i = layer.at(x - dx, y - dy), value = i < 0 ? 0 : layer.pixels[i], share = (value >>> 24) / 255, to = ((y - y0) * (x1 - x0) + x - x0) * 3;
                    if (share) {
                        for (let c = 0; c < 3; c++) {
                            art[to + c] += (((value >> (c * 8)) & 255) - art[to + c]) * share;
                        }
                    }
                }
            }
        }
    }
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const from2 = (Math.floor(y / k) * (x1 - x0) + Math.floor(x / k)) * 3, to = ((top + y) * across + left + x) * 3;
            for (let c = 0; c < 3; c++) {
                out[to + c] = Math.round(art[from2 + c]);
            }
        }
    }
});
if (o.cost) {
    const from = performance.now();
    for (let i = 0; i < 480; i++) {
        stage.draw(i / 60);
    }
    console.log(`${((performance.now() - from) / 480).toFixed(2)} ms per frame on average`);
}
console.log(`${name}: ${moments.length} pictures, ${(cost / moments.length).toFixed(1)} ms each to paint, ${((performance.now() - begin) / 1000).toFixed(1)} s`);
if (o.out) {
    writeFileSync(resolve(o.out), writePng((w + gap) * columns, out.length / 3 / ((w + gap) * columns), out));
}
