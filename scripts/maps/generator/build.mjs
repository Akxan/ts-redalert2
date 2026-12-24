// node build.mjs [names ...] [--big] [--write]: lays out the maps, measures them, writes the pictures to look at and the files.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { TMP } from './paths.mjs';
import { SPECS } from './specs.mjs';
import { TileStore } from './tiles.mjs';
import { judge, measure, summary } from './measure.mjs';
import { mapText, picture } from './write.mjs';

const args = process.argv.slice(2), wanted = args.filter((a) => !a.startsWith('--')), has = (o) => args.includes('--' + o);
const stores = {};
mkdirSync(TMP + '/look', { recursive: true });
const rows = [];
for (const [id, spec] of Object.entries(SPECS)) {
    if (wanted.length && !wanted.some((w) => id === w || (w.endsWith('*') && id.startsWith(w.slice(0, -1))))) continue;
    const begin = Date.now(), plan = spec.make(spec.variant ?? ''), world = (spec.duel ? plan.startTogether(spec.players) : plan).build(), store = (stores[world.theater] ??= new TileStore(world.theater));
    if (world.starts.length !== spec.players) world.notes.push(`${world.starts.length} starts for ${spec.players} players`);
    let result = measure(world, store);
    // Ore in corners that nobody can drive to is taken away.
    if (result.lost.length) { result.lost.forEach((key) => world.overlays.delete(key)); measure.first.delete(world); const was = result.lost.length; result = measure(world, store); if (was > 30) world.notes.push(`${was} cells of ore were out of reach`); }
    const out = summary(result), wrong = judge(result, spec);
    const { text, small } = mapText(world, store, { name: spec.name, players: spec.players, modes: spec.modes ?? 'standard' });
    writeFileSync(`${TMP}/look/${id}-small.png`, small.toPng());
    if (has('big')) writeFileSync(`${TMP}/look/${id}.png`, picture(world, store, 1100).toPng());
    if (has('write')) { mkdirSync(TMP + '/maps', { recursive: true }); writeFileSync(`${TMP}/maps/${spec.file ?? id + '.map'}`, text); }
    rows.push({ id, ...out });
    console.log(`${id.padEnd(10)} ${world.W}x${world.H} free ${out.free} ore ${out.first} money ${out.money} near ${out.nearest} mean ${out.mean} yard ${out.yard} water ${out.water}% wells ${out.wells} | trees ${world.objects.terrain.length} houses ${world.objects.structures.length} | ${((Date.now() - begin) / 1000).toFixed(1)} s, pictures ${JSON.stringify(store.count())}`);
    for (const line of [...world.notes, ...wrong]) console.log('    ! ' + line);
    if (wrong.length || has('detail')) world.starts.forEach((c, k) => { const p = result.players[k], [s, t] = world.placeOf(c.rx, c.ry), f = (v) => (Number.isFinite(v) ? Math.round(v) : '-'); console.log(`      ${k + 1} (${f(s)},${f(t)}) free ${p.free} ore ${f(p.first)} money ${p.money} near ${f(Math.min(...p.ways))} mean ${f(p.ways.reduce((a, b) => a + b, 0) / p.ways.length)} yard ${f(p.yard)} wells ${p.wells.filter((d) => d < 34).length} | fields ${world.fields.filter((o) => Math.hypot(o.rx - c.rx, o.ry - c.ry) < 40).map((o) => { const [a, b] = world.placeOf(o.rx, o.ry); return `${o.gems ? 'g' : ''}(${f(a)},${f(b)})${o.worth}@${f(Math.hypot(o.rx - c.rx, o.ry - c.ry))}`; }).join(' ')}`); });
}
for (const store of Object.values(stores)) {
    store.save();
    if (has('write')) { const files = store.files(); let size = 0; mkdirSync(TMP + '/tiles', { recursive: true }); for (const [name, bytes] of Object.entries(files)) { writeFileSync(`${TMP}/tiles/${name}`, bytes); size += bytes.length; } console.log(store.theater, Object.keys(files).length, 'tile files', (size / 1e6).toFixed(1), 'MB', JSON.stringify(store.count())); }
}
void rmSync;
