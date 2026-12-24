#!/usr/bin/env node
// Lists every text a player can meet: `node scripts/strings/audit.mjs [--out list.json]`.
// Sources: the requests in the code (code.mjs), the rules, modes, maps and music (data.mjs), the texts that stand in the code
// and in the HTML pages (hard.mjs, written.mjs), and the tables with what they hold today.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { looksLikeKey, openCode } from './code.mjs';
import { openArchives, readCsf, readDataKeys } from './data.mjs';
import { openEngine, silently } from './engine.mjs';
import { answersOf, explain } from './explained.mjs';
import { hardTexts, pageTexts, rawErrors } from './hard.mjs';
import { kindOf, roomOf } from './kinds.mjs';
import { PROPOSED, settle } from './written.mjs';

const LOCALES = { zh: 'zh-CN', en: 'en-US', es: 'es-ES' };
/** Looks into some texts to find out which language a table has, and shows none of them. */
const ONLY_LOOKS = /^src\/data\/CsfFile\.ts/;

const readTable = (root, locale) => {
    const file = path.join(root, `public/res/locale/${locale}.json`);
    return new Map(existsSync(file) ? Object.entries(JSON.parse(readFileSync(file, 'utf8'))).map(([key, text]) => [key.toLowerCase(), { key, text }]) : []);
};
/** Everything there is to know about the texts of a copy of the game. */
export async function audit(root) {
    const load = openEngine(root);
    const { csf, data } = await silently(async () => {
        const archives = await openArchives(root, load);
        return { csf: await readCsf(root, load, archives), data: await readDataKeys(root, load, archives) };
    });
    const tables = Object.fromEntries(Object.entries(LOCALES).map(([short, locale]) => [short, readTable(root, locale)]));
    const code = openCode(root), entries = new Map(), open = [], odd = [];
    const isKnown = (key) => csf.has(key.toLowerCase()) || Object.values(tables).some((table) => table.has(key.toLowerCase()));
    const add = (key, where, use) => {
        const id = key.toLowerCase();
        if (/^nostr:/i.test(key)) {
            return;
        }
        const entry = entries.get(id) ?? entries.set(id, { id, where: new Set(), uses: [], args: [], isReached: false, isAsked: false, reasons: new Set() }).get(id);
        entry.where.add(where);
        entry.uses.push(use);
        entry.isReached ||= use.isReached;
        entry.isAsked ||= !!use.isAsked;
        entry.isEarly ||= use.isEarly;
        if ((use.args?.length ?? 0) > entry.args.length) {
            entry.args = use.args;
        }
        if (use.reason) {
            entry.reasons.add(use.reason);
        }
    };
    for (const request of code.requests.filter(({ isTool }) => !isTool)) {
        const words = request.words.filter((word) => looksLikeKey(word) || isKnown(word));
        const explained = request.holes.length || !words.length ? explain(request, data) : undefined;
        const ask = (word, reason) => {
            const callers = request.callers.filter((caller) => caller.words.includes(word));
            (callers.length ? callers : [request]).forEach(({ place, node, args }) => add(word, place, { node, args, isReached: request.isReached, isAsked: true, reason }));
        };
        if (explained) {
            explained.words.forEach((word) => ask(word));
        }
        else if (request.holes.length || !words.length) {
            open.push(request);
        }
        words.forEach((word) => ask(word, 'code'));
    }
    // Every place where a key stands is worth knowing. Known words whose request was not seen count as well: better one too many than one too few.
    for (const { text, place, node, isReached } of code.literals.filter(({ isTool, text, place }) => !isTool && looksLikeKey(text) && !ONLY_LOOKS.test(place))) {
        entries.has(text.toLowerCase()) || isKnown(text) ? add(text, place, { node, isReached, isAsked: true, reason: 'code' }) : odd.push({ place, text });
    }
    for (const { key, where, ...use } of data.found) {
        add(key, where, { ...use, isReached: true });
    }
    // What stands in the code gets a key as well: a known one, or a new one that is only proposed here.
    const written = hardTexts(code), isShown = ({ isTool, isReached, isLogged, isThrown }) => isReached && !isTool && !isLogged && !isThrown;
    const { entries: settled, open: hard } = settle(root, [...written.filter(isShown), ...pageTexts(root)], rawErrors(code).filter(({ isReached }) => isReached));
    settled.forEach(({ key, where, isEarly }) => where.forEach((place) => add(key, place, { isEarly, isReached: true, reason: 'code' })));
    const proposals = new Map(Object.entries(PROPOSED).map(([key, proposal]) => [key.toLowerCase(), proposal]));
    const list = [...entries.values()].map((entry) => {
        const [zh, en, es] = Object.values(tables).map((table) => table.get(entry.id)), proposal = proposals.get(entry.id);
        const isNew = !!proposal && !entry.isAsked && !isKnown(entry.id);
        const text = { zh: zh?.text ?? csf.get(entry.id) ?? proposal?.zh, en: en?.text ?? proposal?.en, es: es?.text ?? proposal?.es };
        const kind = proposal?.kind ?? kindOf(entry, text, code), hints = [...new Set([proposal?.hint, ...entry.uses.map(({ hint }) => hint)].filter(Boolean))].slice(0, 4);
        return {
            key: zh?.key ?? en?.key ?? entry.id,
            zh: text.zh ?? null, en: text.en ?? null, es: text.es ?? null,
            where: [...entry.where].sort((a, b) => a.startsWith('src/') - b.startsWith('src/')), kind, ...roomOf(entry, kind, text),
            ...entry.args.length ? { args: entry.args } : {},
            ...hints.length ? { hint: hints.join(', ') } : {},
            ...isNew ? { new: true } : zh ? {} : csf.has(entry.id) ? { from: 'csf' } : { from: 'none' },
            ...entry.isEarly ? { early: true } : {},
            ...entry.isReached ? {} : { dormant: true },
            ...entry.reasons.size === 1 && entry.reasons.has('possible') ? { rare: true } : {},
        };
    });
    const count = (test) => written.filter(test).length;
    const left = { tools: count(({ isTool }) => isTool), thrown: count((text) => !text.isTool && text.isThrown), dormant: count((text) => !text.isTool && !text.isThrown && !text.isReached) };
    // How many keys each source of the data names; `code` are those that nothing in the data names.
    const sources = Map.groupBy([...entries.values()].flatMap(({ uses }) => { const origins = new Set(uses.map(({ origin }) => origin).filter(Boolean)); return origins.size ? [...origins] : ['code']; }), (origin) => origin);
    return { list, open, hard, left, odd, csf, tables, data, code, sources: [...sources].map(([origin, all]) => [origin, all.length]), answers: answersOf() };
}
const byKey = (a, b) => (a.dormant ?? false) - (b.dormant ?? false) || (a.rare ?? false) - (b.rare ?? false) || a.key.localeCompare(b.key, 'en');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const at = process.argv.indexOf('--out'), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const { list, open, hard, left, odd, csf, sources } = await audit(root);
    list.sort(byKey);
    if (at > 0) {
        writeFileSync(process.argv[at + 1], `[\n${list.map((entry) => JSON.stringify(entry)).join(',\n')}\n]\n`);
    }
    const count = (test) => list.filter(test).length;
    console.log(`${list.length} keys (${count((entry) => entry.dormant)} only in files the client does not load, ${count((entry) => entry.rare)} only on maps of the player's own)`);
    console.log(`without Chinese ${count((entry) => entry.zh === null)}, Chinese only from the csf ${count((entry) => entry.from === 'csf')}, without English ${count((entry) => entry.en === null)}, without Spanish ${count((entry) => entry.es === null)}`);
    console.log(`texts in the code: ${count((entry) => entry.new)} new keys proposed, ${count((entry) => entry.early)} shown before the tables are there; left out: ${left.tools} in src/tools, ${left.thrown} in exceptions, ${left.dormant} in files the client does not load`);
    console.log(`kinds: ${[...Map.groupBy(list, ({ kind }) => kind)].map(([kind, all]) => `${kind} ${all.length}`).join(', ')}`);
    console.log(`named by the data (a key can be named twice): ${sources.map(([origin, all]) => `${origin} ${all}`).join(', ')}`);
    console.log(`csf entries nobody asks for: ${csf.size - list.filter((entry) => csf.has(entry.key.toLowerCase())).length}`);
    open.forEach(({ place, text, holes }) => console.log(`NOT EXPLAINED ${place} ${text.replace(/\s+/g, ' ').slice(0, 90)} <- ${holes[0]?.why ?? 'no words'} ${holes[0]?.place ?? ''}`));
    hard.forEach(({ place, text }) => console.log(`STANDS IN THE CODE ${place} ${text.slice(0, 120)}`));
    odd.forEach(({ place, text }) => console.log(`LOOKS LIKE A KEY ${place} ${text}`));
    process.exitCode = open.length || hard.length ? 1 : 0;
}
