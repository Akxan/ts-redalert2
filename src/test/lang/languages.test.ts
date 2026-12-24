import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, test } from 'bun:test';
import { formatDate, formatDecimal, formatLabel, formatRecent, formatValue } from '@/language/formats';
import { getLocale, languages, matchLocale, pickLocale, setLocale, startLanguage, switchLanguage } from '@/language/languages';
import { LocalPrefs, StorageKey } from '@/LocalPrefs';
import { MemoryStorage } from '@/platform/fillGaps';

const root = path.resolve(import.meta.dir, '../../..');
const names = ['window', 'navigator', 'document', 'location', 'localStorage'] as const;
const before = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const put = (name: string, value: unknown): void => void Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

afterEach(() => {
    before.forEach((descriptor, name) => descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete (globalThis as any)[name]);
    setLocale('en-US');
});

/** A page of a browser with this address, these things in its storage and these languages. */
function openPage(search: string, stored: Record<string, string>, spoken: string[] | undefined) {
    const storage = new Map(Object.entries(stored));
    const localStorage = { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => void storage.set(key, value) };
    const texts = languages.map(({ locale }) => ({ lang: locale, removed: false, remove() { this.removed = true; } }));
    const title = { getAttribute: (name: string) => `title in ${name.slice(5)}` };
    const description = { content: '', getAttribute: (name: string) => `description in ${name.slice(5)}` };
    const document = {
        title: '', description, documentElement: { lang: '' }, querySelectorAll: () => texts,
        querySelector: (selector: string) => selector.startsWith('meta') ? description : title,
    };
    const calls: string[] = [];
    const location = { search, href: `https://game.example/${search}#/`, reload: () => void calls.push('reload') };
    const history = { state: null, replaceState: (_state: unknown, _title: string, url: URL) => void calls.push(String(url)) };
    put('localStorage', localStorage);
    put('document', document);
    put('location', location);
    put('navigator', { languages: spoken, language: 'es' });
    put('window', { location, history });
    return { storage, document, texts, calls, prefs: new LocalPrefs(localStorage as unknown as Storage) };
}

describe('choice of the language', () => {
    test('takes variants of a language and leaves unknown ones alone', () => {
        expect(['zh', 'zh-TW', 'zh_Hans_CN', 'ES-mx', 'en-GB'].map(matchLocale)).toEqual(['zh-CN', 'zh-CN', 'zh-CN', 'es-ES', 'en-US']);
        expect(['de', '', 'e', 'english', undefined, null].map(matchLocale)).toEqual(Array(6).fill(undefined));
        expect(pickLocale(['de-DE', 'es-AR', 'en'])).toBe('es-ES');
        expect(pickLocale(['fr', undefined])).toBe('en-US');
    });

    const cases: [string, string, Record<string, string>, string[] | undefined, string][] = [
        ['the browser at the first start', '', {}, ['es-MX', 'en'], 'es-ES'],
        ['English for everybody else', '', {}, ['fr-FR', 'de'], 'en-US'],
        ['the remembered choice before the browser', '', { _r_language: 'zh-CN' }, ['es'], 'zh-CN'],
        ['the link before the choice', '?lang=es&room=x', { _r_language: 'zh-CN' }, ['en'], 'es-ES'],
        ['a link with nonsense', '?lang=klingon', { _r_language: 'es-ES' }, ['en'], 'es-ES'],
        ['a link with a trap', '?lang=constructor', {}, ['en'], 'en-US'],
        ['Chinese for whoever played before there was a choice', '', { _r_hadPicture: 'true' }, ['en-US'], 'zh-CN'],
        ['the browser again after a choice nobody knows', '', { _r_language: 'klingon', _r_hadPicture: 'true' }, ['es-MX', 'en'], 'es-ES'],
        ['a browser with one language only', '', {}, undefined, 'es-ES'],
    ];
    test.each(cases)('%s', (_name, search, stored, spoken, expected) => {
        const { storage, document, prefs } = openPage(search, stored, spoken);
        expect(startLanguage(prefs)).toBe(expected as any);
        expect(getLocale()).toBe(expected as any);
        expect(document.documentElement.lang).toBe(expected);
        expect(storage.get(StorageKey.Language)).toBe(expected);
    });

    // The small script of the pages that come before the game has to decide as the game does.
    const script = readFileSync(path.join(root, 'public/language.js'), 'utf8');
    test.each(cases)('language.js: %s', (_name, search, stored, spoken, expected) => {
        const { document, texts } = openPage(search, stored, spoken);
        new Function(script)();
        expect(document.documentElement.lang).toBe(expected);
        expect(document.title).toBe(`title in ${expected.slice(0, 2)}`);
        expect(document.description.content).toBe(`description in ${expected.slice(0, 2)}`);
        expect(texts.filter(({ removed }) => !removed).map(({ lang }) => lang)).toEqual([expected]);
    });

    test('a switch is remembered, takes the language out of the address and starts the page anew', () => {
        const { storage, calls, prefs } = openPage('?lang=es&room=x', {}, ['en']);
        switchLanguage(prefs, 'zh-CN');
        expect(storage.get(StorageKey.Language)).toBe('zh-CN');
        expect(calls).toEqual(['https://game.example/?room=x#/', 'reload']);
    });

    test('a switch goes into the address where the browser keeps nothing', () => {
        const { calls } = openPage('', {}, ['en']);
        switchLanguage({ setItem: () => false }, 'es-ES');
        expect(calls).toEqual(['https://game.example/?lang=es-ES#/', 'reload']);
    });

    test('a switch goes into the address where a stand-in takes the place of the storage', () => {
        const { calls } = openPage('', {}, ['en']);
        put('window', Object.assign(Object.create(window), { localStorage: new MemoryStorage() }));
        switchLanguage({ setItem: () => true }, 'es-ES');
        expect(calls).toEqual(['https://game.example/?lang=es-ES#/', 'reload']);
    });

    test('numbers and dates follow the language', () => {
        const day = new Date(2026, 11, 24, 17, 5);
        expect(formatDecimal(1234.5, 2)).toBe('1,234.50');
        expect(formatRecent(day)).toStartWith('12/24');
        expect(formatValue('4.5')).toBe('4.5');
        setLocale('es-ES');
        expect(formatDecimal(12345.5, 2)).toBe('12.345,50');
        expect(formatRecent(day)).toBe('24/12, 17:05');
        expect(formatValue('4.5')).toBe('4,5');
        expect(formatValue(10000)).toBe('10000');
        expect(formatLabel('Mapa')).toBe('Mapa: ');
        setLocale('zh-CN');
        expect(formatRecent(day)).toBe('12/24 17:05');
        expect(formatLabel('地图')).toBe('地图：');
    });

    test('dates follow the country of the player where the browser speaks the chosen language', () => {
        const day = new Date(2026, 6, 6, 17, 5);
        const inLocale = (locale: 'en-US' | 'es-ES', spoken: string[] | undefined) => {
            openPage('', {}, spoken);
            setLocale(locale);
            return formatDate(day);
        };
        expect(inLocale('en-US', ['en-GB', 'en-US'])).toBe('6 Jul 2026');
        expect(inLocale('en-US', ['de-DE', 'en'])).toBe('Jul 6, 2026');
        expect(inLocale('en-US', ['de-DE'])).toBe('Jul 6, 2026');
        expect(inLocale('en-US', undefined)).toBe('Jul 6, 2026');
        expect(inLocale('es-ES', ['en-GB'])).toBe('6 jul 2026');
    });
});
