import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';

const ROOT = join(import.meta.dir, '../../..');
const readTexts = (locale: string): Record<string, string> => JSON.parse(readFileSync(join(ROOT, `public/res/locale/${locale}.json`), 'utf8'));
const chinese = readTexts('zh-CN'), english = readTexts('en-US');
const CHINESE = /[\u3400-\u9fff]/;
const sources = readdirSync(join(ROOT, 'src/tools'), { recursive: true }).map(String).filter((name) => name.endsWith('.ts'));
const keys = new Set(sources.flatMap((name) => readFileSync(join(ROOT, 'src/tools', name), 'utf8').match(/(?<=['"`])TS:\w+(?=['"`])/g) ?? []));

describe('texts of the test pages', () => {
    test('are found in the code', () => {
        expect(keys.size).toBeGreaterThan(150);
    });

    test('every text is there in both languages', () => {
        const missing = [...keys].filter((key) => !chinese[key.toLowerCase()] || !english[key.toLowerCase()]);
        expect(missing).toEqual([]);
    });

    test('both languages have a place for the same names and numbers', () => {
        const places = (text: string) => (text.match(/#\d/g) ?? []).sort().join();
        expect([...keys].filter((key) => places(chinese[key.toLowerCase()] ?? '') !== places(english[key.toLowerCase()] ?? ''))).toEqual([]);
    });

    test('no Chinese in the English texts', () => {
        expect([...keys].filter((key) => CHINESE.test(english[key.toLowerCase()] ?? ''))).toEqual([]);
    });
});
