// Takes sounds out of the archive: node bag.mjs name name … (writes tmp/snd/<name>.wav and prints length and loudness over time)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const W = process.env.HOME + '/ts-redalert2-work', { readMix } = await import(W + '/stage/harness/lib/mix.mjs');
const mix = readMix(new Uint8Array(readFileSync(W + '/game/public/cdn/game-res/v2/sounds.mix'))), idx = Buffer.from(mix.get('audio.idx')), bag = Buffer.from(mix.get('audio.bag'));
mkdirSync(W + '/tmp/snd', { recursive: true }); const n = idx.readInt32LE(8), all = new Map();
for (let i = 0; i < n; i++) { const p = 12 + i * 36, name = idx.toString('ascii', p, p + 16).replace(/\0.*/, ''); all.set(name, { at: idx.readUInt32LE(p + 16), size: idx.readUInt32LE(p + 20), rate: idx.readUInt32LE(p + 24), flags: idx.readUInt32LE(p + 28) }); }
const want = process.argv.slice(2);
if (!want.length) { const same = new Map(); for (const [k, v] of all) { const key = v.at; same.set(key, [...(same.get(key) ?? []), k]); } console.log(n, 'names', same.size, 'files'); for (const [k, v] of [...same].sort((a, b) => b[1].length - a[1].length).slice(0, 14)) console.log(v.length, (all.get(v[0]).size / 2 / all.get(v[0]).rate).toFixed(2) + ' s', v.slice(0, 14).join(' ')); }
for (const name of want) {
    const e = all.get(name); if (!e) { console.log(name, 'not there'); continue; }
    const raw = bag.subarray(e.at, e.at + e.size), pcm = new Int16Array(new Uint8Array(raw).buffer), sec = pcm.length / e.rate, bins = [];
    for (let k = 0; k < 24; k++) { let s = 0; const a = Math.floor(k * pcm.length / 24), b = Math.floor((k + 1) * pcm.length / 24); for (let i = a; i < b; i++) s += (pcm[i] / 32768) ** 2; bins.push(Math.sqrt(s / (b - a)).toFixed(2).slice(1)); }
    console.log(name, sec.toFixed(2) + ' s', e.rate, 'Hz', bins.join(' '));
    const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + raw.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(e.rate, 24); h.writeUInt32LE(e.rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(raw.length, 40);
    writeFileSync(`${W}/tmp/snd/${name}.wav`, Buffer.concat([h, raw]));
}
