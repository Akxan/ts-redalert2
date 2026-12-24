import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { CsfFile, CsfLanguage } from '@/data/CsfFile';
import { readKey, Strings } from '@/data/Strings';
import { resolveUiNameText } from '@/gui/screen/game/TooltipTextResolver';
import { getHumanReadableKey } from '@/gui/screen/options/component/getHumanReadableKey';
import { getLocale, setLocale, type Locale } from '@/language/languages';
import { loadStrings, type TextSources } from '@/language/loadStrings';

let warnings: ReturnType<typeof spyOn>;
beforeEach(() => void (warnings = spyOn(console, 'warn').mockImplementation(() => { })));
afterEach(() => {
    warnings.mockRestore();
    setLocale('en-US');
});

describe('Strings', () => {
    test('answers from the other language, then with the words of the key, and says so once', () => {
        const strings = new Strings({ 'TS:One': 'Uno', 'TS:Empty': '' });
        strings.setFallback({ 'ts:two': 'Two', 'ts:empty': 'Empty' });
        strings.locale = 'es-ES';
        expect([strings.get('ts:one'), strings.get('TS:TWO'), strings.get('TS:Two'), strings.get('ts:empty')]).toEqual(['Uno', 'Two', 'Two', 'Empty']);
        expect(warnings).toHaveBeenCalledTimes(2);
        expect([strings.get('TS:GfxEffectsUltra'), strings.get('TS:GfxEffectsUltra')]).toEqual(['Gfx effects ultra', 'Gfx effects ultra']);
        expect(warnings).toHaveBeenCalledTimes(3);
        expect([strings.has('ts:two'), strings.has('ts:three')]).toEqual([true, false]);
        expect(strings.get('NOSTR:Country Swing LE')).toBe('Country Swing LE');
    });

    test('an empty text does not hide the one of the old table', () => {
        const strings = new Strings({ 'GUI:OK': '确定' });
        strings.fromJson({ 'gui:ok': '' });
        expect(strings.get('GUI:Ok')).toBe('确定');
    });

    test('keys become words', () => {
        expect(['GUI:BotUpload:NotZip', 'NAME:GAPOWR', 'TXT_SLOWEST', 'stt:mods', 'TS:'].map(readKey)).toEqual(['Not zip', 'GAPOWR', 'TXT SLOWEST', 'Mods', 'TS:']);
    });

    test('writes decimals as the language does and leaves the rest to the order of the table', () => {
        const strings = new Strings({ size: '%.1f MiB / %.1f MiB (%d%%)', turned: '%2$s: %1$.2f', plain: '%s 100%%' });
        expect(strings.get('size', 1.25, 10, 12)).toBe('1.3 MiB / 10.0 MiB (12%)');
        strings.locale = 'es-ES';
        expect(strings.get('size', 1.25, 10, 12)).toBe('1,3 MiB / 10,0 MiB (12%)');
        expect(strings.get('turned', 2.5, 'x')).toBe('x: 2,50');
        expect(strings.get('plain', 5)).toBe('5 100%');
    });

    test('a name where a number was expected is shown all the same', () => {
        const strings = new Strings({ overlay: 'Overlay (%d) of %s, %1$d' });
        expect(strings.get('overlay', 'CRATE', 'x')).toBe('Overlay (CRATE) of x, CRATE');
        expect(strings.get('overlay', 7, 'x')).toBe('Overlay (7) of x, 7');
        expect(warnings).toHaveBeenCalledTimes(0);
    });

    test('a slip in a table does not throw', () => {
        expect(new Strings({ bad: '%d and 5% of' }).get('bad', 'text')).toBe('%d and 5% of');
        expect(warnings).toHaveBeenCalledTimes(1);
    });
});

describe('loadStrings', () => {
    const tables: Record<Locale, Record<string, string>> = { 'zh-CN': { a: '甲' }, 'en-US': { a: 'A', b: 'B' }, 'es-ES': { a: 'Á' } };
    const csf = Object.assign(new CsfFile(), { language: CsfLanguage.ChineseCN, data: { A: '旧甲', C: '旧丙' } });
    const sources = (missing: string[] = [], old = csf) => {
        const asked: string[] = [];
        const give = async <T>(name: string, value: T): Promise<T> => {
            asked.push(name);
            if (missing.includes(name)) {
                throw new Error(name);
            }
            return value;
        };
        return { asked, loadTable: (locale: Locale) => give(locale, tables[locale]), loadCsf: () => give('csf', old) } satisfies TextSources & { asked: string[] };
    };
    const read = (strings: Strings) => ['a', 'b', 'c'].map((key) => strings.get(key));

    test('only Chinese asks the old table', async () => {
        expect(read(await loadStrings('zh-CN', sources()))).toEqual(['甲', 'B', '旧丙']);
        expect(read(await loadStrings('en-US', sources()))).toEqual(['A', 'B', 'C']);
        const spanish = sources();
        expect(read(await loadStrings('es-ES', spanish))).toEqual(['Á', 'B', 'C']);
        expect(spanish.asked).not.toContain('csf');
    });

    test('an old table in another language is left out', async () => {
        const english = Object.assign(new CsfFile(), { language: CsfLanguage.EnglishUS, data: { A: 'old A', C: 'old C' } });
        expect((await loadStrings('zh-CN', sources([], english))).has('c')).toBe(false);
        expect(read(await loadStrings('zh-CN', sources(['csf'])))[0]).toBe('甲');
    });

    test('without its own table the game speaks English, and says so to the page', async () => {
        for (const locale of ['es-ES', 'zh-CN'] as const) {
            setLocale(locale);
            const from = sources([locale]), strings = await loadStrings(locale, from);
            expect(read(strings)).toEqual(['A', 'B', 'C']);
            expect([strings.locale, getLocale()]).toEqual(['en-US', 'en-US']);
            expect(from.asked.filter((name) => name === locale).length).toBe(2);
        }
    });

    test('what is no text in a damaged table counts as missing', async () => {
        const from = sources(), damaged = { a: null, b: 7, c: 'C' } as unknown as Record<string, string>;
        const strings = await loadStrings('es-ES', { ...from, loadTable: async (locale) => locale === 'es-ES' ? damaged : from.loadTable(locale) });
        expect(read(strings)).toEqual(['A', 'B', 'C']);
        expect(strings.locale).toBe('es-ES');
    });

    test('without any table the start fails', async () => {
        await expect(loadStrings('en-US', sources(['en-US']))).rejects.toThrow();
        await expect(loadStrings('zh-CN', sources(['zh-CN', 'en-US']))).rejects.toThrow();
    });
});

describe('texts that are put together', () => {
    test('the passenger stands where the language wants it', () => {
        const names = { 'tip:rocket': 'Cohetes', 'name:fv': 'VCI multifunción' };
        expect(resolveUiNameText('{tip:rocket} {name:fv}', new Strings({ ...names, 'ts:vehiclewithpassenger': '%2$s (%1$s)' }))).toBe('VCI multifunción (Cohetes)');
        expect(resolveUiNameText('name:fv', new Strings(names))).toBe('VCI multifunción');
        expect(resolveUiNameText('name:none', new Strings(names))).toBeUndefined();
    });

    test('keys of the keyboard', () => {
        const strings = new Strings({ 'ts:key:shift': 'Mayús', 'ts:key:delete': 'Supr', 'ts:key:num': 'Num %s' });
        const press = (keyCode: number, shiftKey = false) => getHumanReadableKey({ ctrlKey: false, altKey: false, metaKey: false, shiftKey, keyCode }, strings);
        expect([press(46, true), press(37), press(65), press(112), press(123), press(186)]).toEqual(['Mayús+Supr', '←', 'A', 'F1', 'F12', ';']);
        expect([96, 105, 106, 107, 109, 110, 111].map((code) => press(code))).toEqual(['Num 0', 'Num 9', 'Num *', 'Num +', 'Num -', 'Num .', 'Num /']);
    });
});
