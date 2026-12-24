/**
 * Puts a text into the clipboard, to be called at once after a click. Pages without https get no clipboard from the browser,
 * so that the old way has to do: marking the text and copying it.
 */
export async function copyText(text: string): Promise<void> {
    if (navigator.clipboard) {
        return navigator.clipboard.writeText(text);
    }
    const before = document.activeElement as HTMLElement | null, field = document.createElement('textarea');
    field.value = text;
    field.readOnly = true;
    field.style.cssText = 'position: fixed; top: 0; opacity: 0';
    document.body.append(field);
    field.select();
    const hasCopied = document.execCommand('copy');
    field.remove();
    before?.focus?.();
    if (!hasCopied) {
        throw new Error('The browser does not give its clipboard away');
    }
}
