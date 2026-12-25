import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, test } from 'bun:test';
import { audit } from '../../../scripts/strings/audit.mjs';
import { placeholdersOf, problemsOf } from '../../../scripts/strings/check.mjs';
import { earlyTexts } from '@/language/earlyTexts';
import { languages } from '@/language/languages';

const root = path.resolve(import.meta.dir, '../../..');
type Table = Record<string, string>;
const tables = new Map(languages.map(({ locale }) => {
    const file = path.join(root, `public/res/locale/${locale}.json`);
    return [locale, existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Table : {}];
}));

describe('the tables of texts', () => {
    // Every key the client asks for, read out of the code, the rules and the maps. Takes about 20 seconds.
    let found: Awaited<ReturnType<typeof audit>>;
    beforeAll(async () => {
        found = await audit(root);
    }, 600000);

    test('nothing the client asks for is left unexplained', () => {
        // A key put together at run time: scripts/strings/explained.mjs. A text in the code: give it a key, or written.mjs.
        // As lines: the entries hold pieces of the syntax tree, and to print one of them is to print the whole program, until the memory is full.
        expect(found.open.map(({ place, text, holes }: any) => `${place} ${text} <- ${holes.map(({ why }: any) => why).join(', ')}`)).toEqual([]);
        expect(found.hard.map(({ place, text }: any) => `${place} ${text}`)).toEqual([]);
        expect(found.list.length).toBeGreaterThan(1500);
    });

    test.each(languages.map(({ locale }) => locale))('%s has every text, with the same placeholders and in its own script', (locale) => {
        const others = [...tables].filter(([other]) => other !== locale).map(([, table]) => table);
        const { faults } = problemsOf(found.list, tables.get(locale)!, locale.slice(0, 2), others);
        const lines = faults.map(({ key, what }: { key: string; what: string }) => `${key}: ${what}`);
        expect(lines.slice(0, 20), `${lines.length} faults in ${locale}.json, the first ones`).toEqual([]);
    });
});

test('texts from before the tables exist in every language', () => {
    Object.entries(earlyTexts).forEach(([key, texts]) => {
        expect(Object.keys(texts), key).toEqual(languages.map(({ locale }) => locale));
        expect(/[\u3400-\u9fff]/.test(texts['en-US'] + texts['es-ES']), key).toBe(false);
    });
});

describe('the checker', () => {
    const list = [{ key: 'a:one', zh: '%s 有 %d 个', en: '%s has %d', es: null }, { key: 'a:two', zh: '好', en: 'Good', es: null }];
    const faults = (table: Table, lang: string, others: Table[] = [], entries: object[] = list): string[] =>
        problemsOf(entries, table, lang, others).faults.map(({ key, what }: { key: string; what: string }) => `${key} ${what.split(' ')[0]}`);

    test('finds each kind of fault', () => {
        expect(faults({ 'a:one': '%2$d de %1$s', 'A:Two': 'Bien' }, 'es')).toEqual([]);
        expect(faults({ 'a:one': '%s', 'a:two': '' }, 'es')).toEqual(['a:one placeholders', 'a:two missing']);
        expect(faults({ 'a:one': '%s，%d', 'a:two': '好' }, 'en')).toEqual(['a:one Chinese', 'a:two Chinese']);
        expect(faults({ 'a:one': '%s has %d at 5%', 'a:two': 'ok', 'A:TWO': 'ok' }, 'en')).toEqual(['A:TWO stands', 'a:one a']);
        expect(placeholdersOf('%.1f of %s, 100%%')).toBe('1number 2text');
    });

    test('compares with the tables beside and knows names in braces', () => {
        const fresh = [{ key: 'a:new', zh: null, en: null, es: null }];
        expect(faults({ 'a:new': 'Commander' }, 'en', [{ 'A:New': '指挥官 %s' }], fresh)).toEqual(['a:new placeholders']);
        expect(faults({ 'a:new': 'Commander %s' }, 'en', [{ 'A:New': '指挥官 %s' }], fresh)).toEqual([]);
        expect(faults({ 'a:new': 'Hello {name}' }, 'en', [{ 'a:new': '你好 {player}' }], fresh)).toEqual(['a:new placeholders']);
    });
});
