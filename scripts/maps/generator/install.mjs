// Puts the built maps and tile files where the game finds them, and writes the list of maps.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { HARNESS, TMP, WORK } from './paths.mjs';
import { RES, THEATERS } from './tiles.mjs';

const { writeMix } = await import(HARNESS + '/lib/mix.mjs');
const MAPS = WORK + '/public/cdn/maps/', noteFile = TMP + '/installed.json';
const before = existsSync(noteFile) ? JSON.parse(readFileSync(noteFile, 'utf8')) : [], now = readdirSync(TMP + '/maps').filter((f) => f.endsWith('.map'));
// Maps of an older build point to pictures that are gone: they leave, or the plain ones of the lab come back.
for (const f of before) if (!now.includes(f)) { const old = `${HARNESS}/dist/maps/${f}`; if (existsSync(old)) copyFileSync(old, MAPS + f); else rmSync(MAPS + f, { force: true }); }
let size = 0;
for (const f of now) { const bytes = readFileSync(`${TMP}/maps/${f}`); writeFileSync(MAPS + f, bytes); size += bytes.length; }
writeFileSync(noteFile, JSON.stringify(now));
const tiles = readdirSync(TMP + '/tiles');
for (const { ext, mix } of Object.values(THEATERS)) {
    const files = Object.fromEntries(tiles.filter((f) => f.endsWith(ext)).sort().map((f) => [f, new Uint8Array(readFileSync(`${TMP}/tiles/${f}`))])), bytes = writeMix(files);
    writeFileSync(RES + mix, bytes);
    console.log(mix, Object.keys(files).length, 'files', (bytes.length / 1e6).toFixed(2), 'MB');
}
console.log(now.length, 'maps', (size / 1e6).toFixed(1), 'MB');
console.log(execFileSync('node', [WORK + '/scripts/maps/index.mjs'], { cwd: WORK }).toString().trim());
