// Writes down which maps lie in a folder, so that the game only offers those a player can really get.
// Run it again after every change of the maps:  node scripts/maps/index.mjs [folder] [--original]
// Maps count as laid out of the pictures in cdn/game-res; --original is for maps that need the files of the original game.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { crc32 } from 'node:zlib';

/** The test pages open it by this name, and it is the same as another map. */
const NOT_OFFERED = ['2_reconcile.map'];
/** The pictures of the ground that were made for the maps, one archive for each theatre. */
const ARCHIVES = ['tem.mix', 'sno.mix', 'urb.mix'];

const args = process.argv.slice(2);
const folder = resolve(args.find((arg) => !arg.startsWith('--')) ?? join(import.meta.dirname, '../../public/cdn/maps'));
const digest = (file) => crc32(readFileSync(file)).toString(16);
const pictures = join(folder, '../game-res/v2');
const archives = Object.fromEntries(ARCHIVES.filter((name) => existsSync(join(pictures, name))).map((name) => [name, digest(join(pictures, name))]));
const maps = {};
for (const name of readdirSync(folder).sort()) {
    if (!/\.(map|mpr)$/i.test(name) || NOT_OFFERED.includes(name.toLowerCase())) {
        continue;
    }
    const text = readFileSync(join(folder, name), 'latin1');
    const starts = text.match(/^\[Waypoints\][^[]*/m)?.[0].match(/^[0-7]=/gm)?.length ?? 0;
    if (starts < 2 || !text.includes('[IsoMapPack5]')) {
        console.warn(`${name} is left out: it has no ground or less than two places to start`);
        continue;
    }
    maps[name] = digest(join(folder, name));
}
writeFileSync(join(folder, 'index.json'), `${JSON.stringify({ version: 1, pictures: args.includes('--original') ? 'original' : 'own', archives, maps }, null, 1)}\n`);
console.log(`${Object.keys(maps).length} maps listed in ${join(folder, 'index.json')}`);
