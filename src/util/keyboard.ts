/** Keyboards of Apple have Command and Option where others have the Windows key and Alt. */
export function isAppleKeyboard(): boolean {
    return /Mac|iPad|iPhone/.test(navigator.platform || navigator.userAgent);
}
/** What Firefox counts differently from all others: ; = - and what lies there on European keyboards: + # < ß */
const FIREFOX_KEY_CODES: Readonly<Record<number, number>> = { 59: 186, 61: 187, 173: 189, 171: 187, 163: 191, 60: 226, 63: 219 };
/** The same number for the same key in every browser, so that key lists fit all of them. */
export function getKeyCode({ key, keyCode }: { key?: string; keyCode: number }): number {
    // Elsewhere some of these numbers are media keys.
    return (key === undefined || key.length === 1 ? FIREFOX_KEY_CODES[keyCode] : undefined) ?? keyCode;
}
