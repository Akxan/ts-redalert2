import { describe, expect, test } from 'bun:test';
import { onEscape } from '@/tools/escapeKey';

/** Presses a key in a field that matches `field`, on a page that may use the key itself. @returns How often the page was left */
async function press(key: string, field?: string, isUsed = false, isOver = false): Promise<number> {
    let left = 0;
    const page = new EventTarget(), stop = onEscape(() => left++, page);
    if (isUsed) {
        page.addEventListener('keydown', (event) => event.preventDefault());
    }
    if (isOver) {
        stop();
    }
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key });
    Object.assign(page, { matches: (selector: string) => !!field && selector.includes(field) });
    page.dispatchEvent(event);
    await new Promise((resolve) => setTimeout(resolve, 2));
    return left;
}

describe('Escape on a test page', () => {
    test('leads back', async () => {
        expect(await press('Escape')).toBe(1);
    });

    test('does nothing while somebody types, when the page has used it, or when the page is closed', async () => {
        expect(await press('Escape', 'input')).toBe(0);
        expect(await press('Escape', undefined, true)).toBe(0);
        expect(await press('Escape', undefined, false, true)).toBe(0);
    });

    test('no other key does', async () => {
        expect(await press('Enter')).toBe(0);
    });
});
