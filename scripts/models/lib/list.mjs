// The list of finished packs, packs.json: which file holds which model, how large it is, from which source it comes. The game reads
// it before anything else. Two kinds of packs lie side by side: one model alone (build.mjs --each), and all models of a source.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENDING, isSealed, readIndex } from './container.mjs';

export const LIST = 'packs.json';

// The finished packs of a folder. One that somebody is writing right now is left out and told to `log`.
export function findPacks(folder, log = () => {}) {
    if (!existsSync(folder)) return [];
    return readdirSync(folder).filter((f) => f.endsWith(ENDING) && !f.startsWith('_')).sort().flatMap((f) => {
        const name = f.slice(0, -ENDING.length), path = join(folder, f), file = readFileSync(path);
        try {
            const { from, models } = isSealed(file) ? readIndex(file) : {};
            if (!models) throw new Error('this is no model pack');
            return [{ name, path, from, models: Object.keys(models), real: new Set(Object.keys(models).filter((id) => models[id].real)), bytes: file.length, stamp: createHash('sha1').update(file).digest('hex').slice(0, 10), time: statSync(path).mtimeMs }];
        }
        catch (e) { log(`${path} is left out: ${e.message}`); return []; }
    });
}
// What lies in a folder, by pack: { name, from, models: { SHOWN: 'NAME IN THE PACK' } }. Also reads what older tools have written:
// lists that give a model a second name, "DTRUCK=TRUCKA", and packs of three plain files.
export function readList(folder) {
    const list = join(folder, LIST), names = (models) => Object.fromEntries(models.map((entry) => { const [shown, id = shown] = entry.split('='); return [shown, id]; }));
    if (existsSync(list)) return JSON.parse(readFileSync(list, 'utf8')).packs.map(({ name, from, models }) => ({ name, from, models: names(models) }));
    const old = existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith('.json')).map((f) => ({ name: f.slice(0, -5), models: Object.keys(JSON.parse(readFileSync(join(folder, f), 'utf8')).models ?? {}) })) : [];
    return [...findPacks(folder), ...old].map(({ name, from, models }) => ({ name, from, models: names(models) }));
}
// Which pack a model is taken from: one to the scale of life before an older one, a pack of its own before one of many, the later one
// in the list before the earlier one.
export function chooseOwners(packs) {
    const rank = (pack, id) => (pack.real.has(id) ? 2 : 0) + (pack.from ? 1 : 0), owners = new Map();
    for (const pack of packs) for (const id of pack.models) { const now = owners.get(id); if (!now || rank(pack, id) >= rank(now, id)) owners.set(id, pack); }
    return owners;
}
// The packs that are needed, each with the models that are taken from it.
export function pickPacks(packs) {
    const owners = chooseOwners(packs);
    return packs.map((pack) => ({ ...pack, models: pack.models.filter((id) => owners.get(id) === pack) })).filter(({ models }) => models.length);
}
const lineOf = ({ name, from, models, bytes, stamp }) => ({ name, ...(from && { from }), models, bytes, stamp });
export function writeList(folder, packs = pickPacks(findPacks(folder, console.error))) {
    // One pack per line, so that one can read it and see what has changed.
    writeFileSync(join(folder, LIST), `{"packs":[\n${packs.map((pack) => JSON.stringify(lineOf(pack))).join(',\n')}\n]}\n`);
    return packs;
}
// After all models of a source have been built: takes away what it has made before and does not make any more.
export function tidy(folder, source, written) {
    for (const { name, path, from } of findPacks(folder)) if ((from ?? name) === source && !written.includes(name)) rmSync(path);
}

// Brings the best of every model from several folders into one, which may be one of them, and takes away what is not needed there
// any more. `models`: only packs with one of these come from the others.
export function collect(target, folders, { models, log = () => {} } = {}) {
    const isWanted = (folder) => (pack) => !models || folder === target || pack.models.some((id) => models.includes(id));
    const picked = pickPacks(folders.flatMap((folder) => findPacks(folder, log).filter(isWanted(folder)))), names = new Set();
    mkdirSync(target, { recursive: true });
    for (const pack of picked) {
        // Two sources of one name may both have something to give.
        for (let i = 2, name = pack.name; names.has(pack.name.toLowerCase()); i++) pack.name = `${name}-${i}`;
        names.add(pack.name.toLowerCase());
    }
    // First the new files under a name of their own: the target may be one of the folders.
    for (const pack of picked) { const to = join(target, pack.name + ENDING); if (pack.path !== to) copyFileSync(pack.path, `${to}.new`); }
    const kept = new Set(picked.map(({ name }) => name + ENDING));
    for (const f of readdirSync(target)) if (!f.endsWith('.new') && f !== LIST && !kept.has(f)) rmSync(join(target, f), { recursive: true });
    for (const pack of picked) { const to = join(target, pack.name + ENDING); if (pack.path !== to) { copyFileSync(`${to}.new`, to); rmSync(`${to}.new`); } }
    return writeList(target, picked);
}
