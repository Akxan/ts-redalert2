import { LocalPrefs, StorageKey } from '../LocalPrefs';
import { MemoryStorage } from '../platform/fillGaps';
/** The languages of the game, each named in itself. */
export const languages = [
    { locale: 'zh-CN', name: '简体中文' },
    { locale: 'en-US', name: 'English' },
    { locale: 'es-ES', name: 'Español' },
] as const;
export type Locale = (typeof languages)[number]['locale'];
/** For everybody who speaks none of them, and for texts that are missing in the others. */
export const DEFAULT_LOCALE: Locale = 'en-US';
let current: Locale = DEFAULT_LOCALE;
/** The one the player reads. Dates, numbers and the order of names follow it, not the browser. */
export function getLocale(): Locale {
    return current;
}
/** `es`, `es-MX` and `es_419` are all Spanish. */
export function matchLocale(tag: string | null | undefined): Locale | undefined {
    const language = tag?.trim().toLowerCase().split(/[-_]/)[0];
    return language ? languages.find(({ locale }) => locale.startsWith(`${language}-`))?.locale : undefined;
}
/** The first wish the game can fulfil. */
export function pickLocale(wishes: readonly (string | null | undefined)[]): Locale {
    for (const wish of wishes) {
        const locale = matchLocale(wish);
        if (locale) {
            return locale;
        }
    }
    return DEFAULT_LOCALE;
}
/**
 * What this player wants, the strongest wish first: a link (`?lang=es`), the choice made on this device, the browser.
 * public/language.js decides in the same way for the pages that come before the game.
 */
export function readWishes(prefs: LocalPrefs): (string | undefined)[] {
    const chosen = prefs.getItem(StorageKey.Language);
    return [
        new URLSearchParams(window.location.search).get('lang') ?? undefined,
        chosen,
        // Whoever played here before there was a choice has seen Chinese, whatever the browser speaks. A choice nobody knows was one, too.
        chosen === undefined && prefs.getBool(StorageKey.HadPicture) ? 'zh-CN' : undefined,
        ...(navigator.languages ?? [navigator.language]),
    ];
}
/** Makes the page speak this language, for screen readers, line breaks and fonts as well. */
export function setLocale(locale: Locale): void {
    current = locale;
    if (typeof document !== 'undefined') {
        document.documentElement.lang = locale;
    }
}
/** Finds the language at the start and remembers it, so the next start does not depend on the link or the browser. */
export function startLanguage(prefs: LocalPrefs): Locale {
    const locale = pickLocale(readWishes(prefs));
    prefs.setItem(StorageKey.Language, locale);
    setLocale(locale);
    return locale;
}
/** Texts are read when a screen is built, and many are painted into pictures: only a new start changes all of them. */
export function switchLanguage(prefs: Pick<LocalPrefs, 'setItem'>, locale: Locale): void {
    const url = new URL(window.location.href);
    // A stand-in for a forbidden storage takes everything and has lost it when the page starts anew.
    if (prefs.setItem(StorageKey.Language, locale) && !(window.localStorage instanceof MemoryStorage)) {
        // A link that asked for a language has had its say.
        url.searchParams.delete('lang');
    }
    else {
        // The browser keeps nothing for this page: only the address can remember the choice.
        url.searchParams.set('lang', locale);
    }
    window.history.replaceState(window.history.state, '', url);
    window.location.reload();
}
