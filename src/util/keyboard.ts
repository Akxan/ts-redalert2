/** Keyboards of Apple have Command and Option where others have the Windows key and Alt. */
export function isAppleKeyboard(): boolean {
    return /Mac|iPad|iPhone/.test(navigator.platform || navigator.userAgent);
}
