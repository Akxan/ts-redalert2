#!/usr/bin/env node
// Looks through one table of texts: `node scripts/strings/check.mjs --list used-keys.json --lang es [--file es-ES.json] [--terms TERMS.md] [--all]`.
// The list is written by audit.mjs. Faults make it fail, remarks do not. It does not read the code, so it is done at once.
// The tables of the other languages in the same folder are looked at as well: all of them need the same placeholders.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FILES = { zh: 'zh-CN.json', en: 'en-US.json', es: 'es-ES.json' };
const PLACEHOLDER = /%(?:(\d+)\$)?[-+0 #]*\d*(?:\.\d+)?([a-zA-Z])/g;
/** Letters, marks and blanks of Chinese script, the full-width ones as well. */
const CHINESE = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uff60\uffe0-\uffe6]/;
const TAIWANESE = /讯息|物件|选单|连线|飞弹|计程车|份子|萤幕|档案|网际网路|伺服器|滑鼠|支援|透过|预设|建物/;

/** The placeholders of a text in the order of the values they stand for, `1text 2number`, and the names in braces. */
export function placeholdersOf(text) {
    const names = [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => `{${name}}`).sort();
    const found = [...text.replaceAll('%%', '').matchAll(PLACEHOLDER)].map(([, place, kind], index) => ({ place: place ? Number(place) : index + 1, kind: /[dif]/.test(kind) ? 'number' : 'text' }));
    return [...found.sort((a, b) => a.place - b.place).map(({ place, kind }) => `${place}${kind}`), ...names].join(' ');
}
const lettersOf = (text) => [...text].reduce((sum, letter) => sum + (CHINESE.test(letter) ? 2 : 1), 0);
/** Letters of the longer line if the text is broken at the best blank. */
const longerLine = (text) => Math.min(lettersOf(text), ...[...text.matchAll(/ /g)].map(({ index }) => Math.max(lettersOf(text.slice(0, index)), lettersOf(text.slice(index + 1)))));

const byId = (table) => new Map(Object.entries(table).map(([key, text]) => [key.toLowerCase(), text]));
/** Faults and remarks about the texts of one language. `others` are the tables in the other languages, to compare placeholders with. */
export function problemsOf(list, table, lang, others = []) {
    const faults = [], remarks = [], texts = byId(table), otherTexts = others.map(byId);
    const seen = new Set(), twice = Object.keys(table).filter((key) => seen.size === seen.add(key.toLowerCase()).size);
    twice.forEach((key) => faults.push({ key, what: 'stands twice in the table, in small and in capital letters' }));
    for (const entry of list) {
        const { key, max, lines, dormant, rare } = entry, text = texts.get(key.toLowerCase());
        const say = (problems, what) => problems.push({ key, what, text });
        if (!text?.trim()) {
            // Screens that are not loaded and objects nobody meets can wait.
            const excuse = dormant ? ', its screen is not loaded yet' : rare ? ', it only stands on maps of the player\'s own' : '';
            say(excuse ? remarks : faults, `missing${excuse}${lang === 'zh' && entry.from === 'csf' ? ' (the old csf answers)' : ''}`);
            continue;
        }
        const wanted = [entry.zh, entry.en, entry.es, ...otherTexts.map((other) => other.get(key.toLowerCase()))].filter(Boolean).map(placeholdersOf);
        if (wanted.some((other) => other !== placeholdersOf(text))) {
            say(faults, `placeholders ${placeholdersOf(text) || 'none'}, in another language ${wanted.find((other) => other !== placeholdersOf(text)) || 'none'}`);
        }
        if (placeholdersOf(text) && /(^|[^%])%(?![-+0 #\d.$]*[a-zA-Z%])/.test(text.replaceAll('%%', ''))) {
            say(faults, 'a single % beside placeholders has to be written %%');
        }
        if (lang !== 'zh' && CHINESE.test(text)) {
            say(faults, 'Chinese letters or full-width marks');
        }
        if (/\$\{|\{[^}\s]*[.(\s][^}]*\}/.test(text)) {
            say(faults, 'a piece of code in braces');
        }
        if (entry.where?.some((place) => place.startsWith('map list')) && /[(（]\s*\d(-\d)?\s*[)）]\s*$/.test(text)) {
            say(remarks, 'title of a map with a number of players: the game adds it by itself');
        }
        // A blank behind a comma or a colon is meant: something follows.
        if (/^\s|[ \u3000]{2}|\u3000$|[^,:] $/.test(text)) {
            say(remarks, 'blanks at an end or two together');
        }
        if (max && lettersOf(text) > max) {
            say(remarks, `${lettersOf(text)} letters, ${max} fit`);
        }
        else if (lines > 1 && longerLine(text) > max / lines) {
            say(remarks, `a line of ${longerLine(text)} letters below the icon, ${max / lines} fit`);
        }
        if (lang === 'es' && ((/\?/.test(text) && !/¿/.test(text)) || (/!/.test(text) && !/¡/.test(text)))) {
            say(remarks, 'without the opening mark ¿ or ¡');
        }
        if (lang === 'zh' && (TAIWANESE.test(text) || /您/.test(text))) {
            say(remarks, `wording: ${(TAIWANESE.exec(text) ?? /您/.exec(text))[0]}`);
        }
        if (lang === 'zh' && /[\u4e00-\u9fff][,!?;:]|[\u4e00-\u9fff]\.(?![\w.])/.test(text)) {
            say(remarks, 'a mark in half width after a Chinese letter');
        }
    }
    return { faults, remarks };
}
/** Rows of the table of terms: `{ words: { zh, en, es }, keys }`, several words in a cell are alternatives. */
export function readTerms(markdown) {
    const cut = (cell) => cell.replace(/\([^)]*\)/g, '').split(/[,;、]/).map((word) => word.trim().toLowerCase()).filter(Boolean);
    return markdown.split('\n').filter((line) => line.startsWith('|')).map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim())).filter(([, , , keys]) => /^[a-z_]+[:_]/.test(keys ?? ''))
        .map(([zh, en, es, keys]) => ({ words: { zh: cut(zh), en: cut(en), es: cut(es) }, keys: keys.split(',').map((key) => key.trim().toLowerCase()) }));
}
/** Keys that carry a term but use another word. Keys with a star are families: there the word is only one of several. */
export function strangersOf(terms, table, lang) {
    const texts = Object.entries(table).map(([key, text]) => [key.toLowerCase(), text.toLowerCase()]);
    return terms.flatMap(({ words, keys }) => keys.filter((key) => !key.includes('*')).flatMap((key) => texts.filter(([name]) => name === key)
        .filter(([, text]) => !words[lang].some((word) => text.includes(word))).map(([, text]) => ({ key, text, what: `the term is ${words[lang].join(' or ')}` }))));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const given = (name) => process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : undefined;
    const lang = given('lang') ?? 'en', tables = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/res/locale');
    const file = given('file') ?? path.join(tables, FILES[lang]), list = JSON.parse(readFileSync(given('list'), 'utf8')), table = JSON.parse(readFileSync(file, 'utf8'));
    const beside = Object.values(FILES).map((name) => path.join(path.dirname(path.resolve(file)), name)).filter((name) => name !== path.resolve(file) && existsSync(name));
    const { faults, remarks } = problemsOf(list, table, lang, beside.map((name) => JSON.parse(readFileSync(name, 'utf8')))), most = process.argv.includes('--all') ? Infinity : 12;
    if (given('terms')) {
        remarks.push(...strangersOf(readTerms(readFileSync(given('terms'), 'utf8')), table, lang));
    }
    for (const [title, problems] of [['FAULTS', faults], ['REMARKS', remarks]]) {
        // The same kind of trouble stands together; numbers in it do not make it another kind.
        const kinds = Map.groupBy(problems, ({ what }) => what.replace(/\d+\w*( \d+\w*)*/g, 'n').replace(/(term is|wording:).*/, '$1 ...'));
        console.log(`${title} ${problems.length}`);
        for (const [kind, some] of kinds) {
            console.log(`  ${some.length} x ${kind}`);
            some.slice(0, most).forEach(({ key, what, text }) => console.log(`      ${key}  ${/missing/.test(what) ? '' : `${what}: ${JSON.stringify(text ?? '').slice(0, 110)}`}`));
        }
    }
    const asked = new Set(list.map(({ key }) => key.toLowerCase()));
    const unasked = Object.keys(table).filter((key) => !asked.has(key.toLowerCase()));
    console.log(`keys of the table that are not in the list (for the pages in src/tools, or left over): ${unasked.length}${most === Infinity ? `\n      ${unasked.join(' ')}` : ''}`);
    process.exitCode = faults.length ? 1 : 0;
}
