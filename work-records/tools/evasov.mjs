// Spoken lines without original recordings are silent, like in the final version of the archive generator.
import { readFileSync, writeFileSync } from 'node:fs';
const W = process.env.HOME + '/ts-redalert2-work', H = W + '/stage/harness';
const { writeMix, readMix } = await import(H + '/lib/mix.mjs');
const OUT = W + '/game/public/cdn/game-res/v2/';
const ally = readMix(new Uint8Array(readFileSync(OUT + 'eva-ally.mix'))), old = readMix(new Uint8Array(readFileSync(H + '/dist/game-res/v2/eva-sov.mix')));
const ini = readFileSync(W + '/stage/gamedata/inimix-eva.ini', 'latin1');
const names = (key) => [...new Set([...ini.matchAll(new RegExp('^' + key + '\\s*=\\s*([A-Za-z0-9_]+)', 'gmi'))].map((m) => m[1].toLowerCase()))];
const A = names('Allied'), R = names('Russian');
const held = A.filter((n) => ally.has(n + '.wav'));
console.log('allied names', A.length, 'held by the published archive', held.length, 'of', ally.hashes?.length ?? ally.hashes?.size, 'russian names', R.length, 'held by the old one', R.filter((n) => old.has(n + '.wav')).length);
const sizes = new Set(held.map((n) => ally.get(n + '.wav').length)); console.log('sizes in the published one', [...sizes].join(' '));
const silence = ally.get(held[0] + '.wav');
console.log('all alike', held.every((n) => Buffer.compare(Buffer.from(ally.get(n + '.wav')), Buffer.from(silence)) === 0), 'loudest sample', Math.max(...new Int16Array(new Uint8Array(silence).slice(44).buffer).map(Math.abs)));
const missing = A.filter((n) => !ally.has(n + '.wav')); console.log('not held', missing.slice(0, 12).join(' '));
const files = Object.fromEntries(R.map((n) => [n + '.wav', new Uint8Array(silence)]));
writeFileSync(OUT + 'eva-sov.mix', writeMix(files)); console.log('written', Object.keys(files).length);
