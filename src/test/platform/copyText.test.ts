import { afterEach, expect, mock, test } from 'bun:test';
import { copyText } from '@/platform/copyText';

const real = { navigator: globalThis.navigator, document: globalThis.document };
afterEach(() => Object.assign(globalThis, real));

function fakePage(clipboard: object | undefined, canCopy = true) {
    const fields: any[] = [], focus = mock();
    const document = {
        activeElement: { focus },
        body: { append: (field: any) => fields.push(field) },
        createElement: () => ({ style: {}, select: mock(), remove() { fields.splice(fields.indexOf(this), 1); } }),
        execCommand: mock(() => canCopy),
    };
    Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: { clipboard } });
    Object.assign(globalThis, { document });
    return { document, fields, focus };
}

test('the clipboard of the browser is used where there is one', async () => {
    const writeText = mock(async () => { }), { document } = fakePage({ writeText });
    await copyText('room 4711');
    expect(writeText).toHaveBeenCalledWith('room 4711');
    expect(document.execCommand).not.toHaveBeenCalled();
});

test('a page without https copies the old way and leaves nothing behind', async () => {
    const { document, fields, focus } = fakePage(undefined);
    await copyText('room 4711');
    expect(document.execCommand).toHaveBeenCalledWith('copy');
    expect(fields).toEqual([]);
    expect(focus).toHaveBeenCalled();
});

test('a refusal is an error, so that the player is told to copy by hand', async () => {
    const { fields } = fakePage(undefined, false);
    await expect(copyText('room 4711')).rejects.toThrow();
    expect(fields).toEqual([]);
});
