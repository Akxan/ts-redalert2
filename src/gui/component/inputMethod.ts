/**
 * Whether an input method takes the key for itself, for example to accept or give up what it has just composed.
 * Windows calls such keys "Process"; on a Mac they keep their names, and Safari only tells by the code.
 */
export function isForInputMethod({ isComposing, keyCode }: Pick<KeyboardEvent, 'isComposing' | 'keyCode'>): boolean {
    return isComposing || keyCode === 229;
}
