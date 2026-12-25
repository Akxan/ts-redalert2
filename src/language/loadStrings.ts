import { CsfFile } from '../data/CsfFile';
import { DataStream } from '../data/DataStream';
import { Strings } from '../data/Strings';
import { VirtualFile } from '../data/vfs/VirtualFile';
import { DEFAULT_LOCALE, setLocale, type Locale } from './languages';
type Table = {
    [key: string]: string;
};
export interface TextSources {
    /** The texts written for this game, public/res/locale/<locale>.json. */
    loadTable(locale: Locale): Promise<Table>;
    /** The old table of the original kind. It is in one language only, today in Chinese. */
    loadCsf(): Promise<CsfFile>;
}
async function attempt<T>(what: string, load: () => Promise<T>, tries = 2): Promise<T | undefined> {
    for (let i = 1; i <= tries; i++) {
        try {
            return await load();
        }
        catch (error) {
            console.warn(`[loadStrings] ${what} could not be loaded, try ${i} of ${tries}:`, error);
        }
    }
    return undefined;
}
/**
 * The texts in this language. What it lacks is answered by English, and in Chinese by the old table: Chinese never shows up
 * in the other languages. If only the English table arrives, the game speaks English this time and the choice stays as it is.
 * @throws If there are no texts at all
 */
export async function loadStrings(locale: Locale, sources: TextSources): Promise<Strings> {
    const isChinese = locale === 'zh-CN';
    const [own, english, csf] = await Promise.all([
        attempt(`${locale}.json`, () => sources.loadTable(locale)),
        isChinese || locale === DEFAULT_LOCALE ? undefined : attempt(`${DEFAULT_LOCALE}.json`, () => sources.loadTable(DEFAULT_LOCALE)),
        isChinese ? attempt('The old table', () => sources.loadCsf()) : undefined,
    ]);
    const strings = new Strings();
    if (own) {
        // An owner of a site can put a table in another language there.
        if (csf?.getIsoLocale() === locale) {
            strings.fromCsf(csf);
        }
        strings.fromJson(own);
        strings.setFallback(english ?? {});
        strings.locale = locale;
    }
    else {
        const table = english ?? (isChinese ? await attempt(`${DEFAULT_LOCALE}.json`, () => sources.loadTable(DEFAULT_LOCALE)) : undefined);
        if (!table) {
            throw new Error('No table of texts could be loaded');
        }
        strings.fromJson(table);
        strings.locale = DEFAULT_LOCALE;
        setLocale(DEFAULT_LOCALE);
    }
    return strings;
}
export function fetchTexts(version: string, csfFile: string): TextSources {
    const load = async (path: string): Promise<Response> => {
        const response = await fetch(path);
        if (!response.ok) {
            throw new Error(`${path}: ${response.status} ${response.statusText}`);
        }
        return response;
    };
    return {
        loadTable: async (locale) => (await load(`/res/locale/${locale}.json?v=${version}`)).json(),
        loadCsf: async () => {
            const stream = new DataStream(await (await load(`/${csfFile}`)).arrayBuffer(), 0, DataStream.LITTLE_ENDIAN);
            stream.dynamicSize = false;
            return new CsfFile(new VirtualFile(stream, csfFile));
        },
    };
}
