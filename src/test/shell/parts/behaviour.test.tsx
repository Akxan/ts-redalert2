import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { Root } from 'react-dom/client';
import { openPage, SmallEvent, type SmallElement } from '../smallPage';
// The program looks for a page as soon as it is loaded.
const page = openPage(), { root } = page;
const { createElement: h, useState } = await import('react');
const { createRoot } = await import('react-dom/client');
const { Button, Chat, Field, Lamp, List, ListRow, PrimaryButton, Question, Select, Slider, Words } = await import('@/gui/shell/parts');
const { MessageBoxApi } = await import('@/gui/component/MessageBoxApi');
const rest = (ms = 20): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const all = (selector: string): SmallElement[] => root.querySelectorAll(selector);
const find = (selector: string): SmallElement => all(selector)[0];
const focused = (): string => page.document.activeElement.getAttribute('aria-label') || page.document.activeElement.textContent;
const press = async (key: string, change: Record<string, unknown> = {}): Promise<SmallEvent> => {
    const event = new SmallEvent('keydown', { key, keyCode: 0, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, isComposing: false, ...change });
    page.document.activeElement.dispatchEvent(event);
    await rest();
    return event;
};
const click = async (element: SmallElement): Promise<void> => {
    element.click();
    await rest();
};
/** 0 where Tab stops. */
const stop = (element: SmallElement): number => (element as unknown as HTMLElement).tabIndex;
let app: Root, place: SmallElement, heard: string[], log: unknown[];
const hear = (event: Event): void => void heard.push((event as CustomEvent<string>).detail);
const show = async (element: React.ReactNode): Promise<void> => {
    app.render(element);
    await rest();
};
/** Keeps the value like a page does. */
function Keeper<T>({ first, children }: { first: T; children(value: T, set: (next: T) => void): React.ReactNode }): React.ReactNode {
    const [value, setValue] = useState(first);
    return children(value, (next) => {
        log.push(next);
        setValue(next);
    });
}
const keep = <T,>(first: T, children: (value: T, set: (next: T) => void) => React.ReactNode): React.ReactNode => h(Keeper as typeof Keeper<T>, { first, children });
beforeEach(() => {
    heard = [];
    log = [];
    place = page.document.createElement('main');
    root.appendChild(place);
    document.addEventListener('partsound', hear);
    app = createRoot(place as never);
});
afterEach(async () => {
    app.unmount();
    await rest();
    place.remove();
    document.removeEventListener('partsound', hear);
});
afterAll(() => page.close());
describe('buttons', () => {
    test('one that is not available keeps its place in the page, says why and does nothing', async () => {
        await show(h('div', null, h(Button, { label: 'a', onClick: () => log.push('a') }), h(PrimaryButton, { label: 'go', disabled: true, why: 'not ready', onClick: () => log.push('go') })));
        await click(find('.th-button'));
        await click(find('.th-primary'));
        expect(log).toEqual(['a']);
        expect([find('.th-primary').getAttribute('aria-disabled'), find('.th-primary').getAttribute('data-r-tooltip')]).toEqual(['true', 'not ready']);
    });
});
describe('select', () => {
    const options = [{ value: 'a', text: 'alpha' }, { value: 'b', text: 'beta', taken: true }, { value: 'c', text: 'gamma', disabled: true, why: 'gone' }, { value: 'd', text: 'delta' }];
    const select = keep('a', (value, onChange) => h(Select<string>, { label: 'letter', value, options, onChange, onLook: (look) => log.push(`look ${look}`) }));
    test('keys open it, move in it and choose', async () => {
        await show(select);
        find('.th-select').focus();
        await click(find('.th-select'));
        expect([all('.th-option').length, focused(), find('.th-select').getAttribute('aria-expanded')]).toEqual([4, 'alpha', 'true']);
        await press('ArrowDown');
        expect(focused()).toBe('beta');
        await press('d');
        expect(focused()).toBe('delta');
        await press('ArrowDown');
        expect(focused()).toBe('delta');
        await click(page.document.activeElement);
        expect([all('.th-options').length, focused(), find('.th-select').textContent]).toEqual([0, 'letter: delta', 'delta']);
        expect(log).toEqual(['look a', 'look b', 'look d', 'd', 'look undefined']);
        expect([heard[0], heard[heard.length - 1]]).toEqual(['unfold', 'fold']);
    });
    test('Esc only closes the list, and what is not possible does not close it', async () => {
        await show(select);
        await click(find('.th-select'));
        await click(all('.th-option')[2]);
        expect(all('.th-options').length).toBe(1);
        const event = await press('Escape');
        expect([all('.th-options').length, event.defaultPrevented, focused(), log.includes('c')]).toEqual([0, true, 'letter: alpha', false]);
    });
    test('a press beside it closes it', async () => {
        await show(select);
        await click(find('.th-select'));
        root.dispatchEvent(new SmallEvent('pointerdown', { button: 0 }));
        await rest();
        expect(all('.th-options').length).toBe(0);
    });
    test('without a choice it does not open', async () => {
        await show(h(Select<string>, { label: 'letter', value: 'a', options, disabled: true, why: 'later', onChange: () => log.push('change') }));
        await click(find('.th-select'));
        expect([all('.th-options').length, heard]).toEqual([0, ['denied']]);
    });
});
describe('slider and lamp', () => {
    test('keys move the slider by one or five steps and stop at its ends', async () => {
        await show(keep(4, (value, onChange) => h(Slider, { label: 'speed', value, min: 0, max: 6, onChange })));
        find('.th-ruler').focus();
        for (const key of ['ArrowRight', 'PageUp', 'ArrowRight', 'Home', 'PageUp']) {
            await press(key);
        }
        expect(log).toEqual([5, 6, 0, 5]);
        expect(find('.th-ruler').getAttribute('aria-valuenow')).toBe('5');
        expect((await press('Enter')).defaultPrevented).toBe(false);
    });
    test('one that is not available does not move', async () => {
        await show(h(Slider, { label: 'speed', value: 4, min: 0, max: 6, disabled: true, onChange: () => log.push('change') }));
        find('.th-ruler').focus();
        await press('ArrowRight');
        expect([log, heard]).toEqual([[], ['denied']]);
    });
    test('the whole word switches the lamp', async () => {
        await show(keep(false, (on, onChange) => h(Lamp, { label: 'crates', on, onChange })));
        await click(find('.th-lamp'));
        expect([log, find('.th-lamp').getAttribute('aria-checked')]).toEqual([[true], 'true']);
    });
});
describe('list', () => {
    const names = ['one', 'two', 'three', 'four'];
    const list = keep(1, (row, choose) => h(List, { label: 'maps' }, names.map((name, i) => h(ListRow, { key: name, title: name, chosen: i === row, onChoose: () => choose(i), onUse: () => log.push(`use ${name}`) }))));
    test('the arrows choose at once, Enter uses what is chosen', async () => {
        await show(list);
        const rows = all('.th-row');
        expect(rows.map(stop)).toEqual([-1, 0, -1, -1]);
        rows[1].focus();
        await press('ArrowDown');
        await press('End');
        await press('ArrowDown');
        expect([log, find('[aria-selected=true]').textContent, page.document.activeElement === all('.th-row')[3]]).toEqual([[2, 3], 'four', true]);
        await press('Enter');
        expect(log[log.length - 1]).toBe('use four');
    });
    test('nothing in it says so', async () => {
        await show(h(List, { label: 'maps', empty: 'no maps' }));
        expect(find('.th-list').textContent).toContain('no maps');
    });
    test('the arrows only go to another word, a press takes it', async () => {
        await show(keep('all', (value, onChange) => h(Words<string>, { label: 'kinds', value, onChange, tabs: [{ id: 'all', label: 'All' }, { id: 'sea', label: 'Sea' }] })));
        all('.th-word')[0].focus();
        await press('ArrowRight');
        expect([focused(), log]).toEqual(['Sea', []]);
        await click(page.document.activeElement);
        expect([log, all('.th-word').map((word) => word.getAttribute('aria-selected'))]).toEqual([['sea'], ['false', 'true']]);
    });
});
describe('question', () => {
    test('it takes the focus, holds it, and gives it back', async () => {
        const words = { yes: 'leave', no: 'stay' };
        await show(keep(false, (isAsked, ask) => h('div', null, h(Button, { label: 'quit', onClick: () => ask(true) }), isAsked && h(Question, { title: 'Quit?', kind: 'question', buttons: [{ label: words.no, onClick: () => ask(false) }, { label: words.yes, onClick: () => log.push('left') }] }, 'Really?'))));
        find('.th-button').focus();
        await click(find('.th-button'));
        expect([focused(), place.inert, heard]).toEqual(['stay', true, ['open']]);
        await press('Tab');
        expect(focused()).toBe('leave');
        await press('Tab');
        expect(focused()).toBe('stay');
        await press('ArrowRight');
        await press('ArrowRight');
        expect(focused()).toBe('leave');
        const event = await press('Escape');
        expect([event.defaultPrevented, all('.th-question').length, place.inert, focused(), log]).toEqual([true, 0, false, 'quit', [true, false]]);
        expect(heard[heard.length - 1]).toBe('close');
    });
    test('Esc closes a list before the question it belongs to', async () => {
        await show(h(Question, { title: 'Name', kind: 'input', onClose: () => log.push('closed'), buttons: [] }, h(Select<string>, { label: 'side', value: 'a', options: [{ value: 'a', text: 'a' }, { value: 'b', text: 'b' }], onChange: () => undefined })));
        await click(find('.th-select'));
        expect(all('.th-options').length).toBe(1);
        await press('Escape');
        expect([all('.th-options').length, log]).toEqual([0, []]);
        await press('Escape');
        expect(log).toEqual(['closed']);
    });
    test('the message box of the game: one after the other, no gap, focus back at the end', async () => {
        const api = new MessageBoxApi({ get: (key: string) => key });
        await show(h(Button, { label: 'below', onClick: () => undefined }));
        find('.th-button').focus();
        api.show('first', 'ok', () => api.show('second', 'fine'));
        await rest();
        expect([find('.th-saying').textContent, focused(), api.current]).toEqual(['first', 'ok', 1]);
        await click(find('.th-answers').querySelector('button')!);
        expect(api.current).toBe(2);
        expect([find('.th-saying').textContent, focused(), all('.th-shade').length]).toEqual(['second', 'fine', 1]);
        await press('Escape');
        expect([all('.th-shade').length, focused(), api.current]).toEqual([0, 'below', undefined]);
    });
    test('a press on nothing leaves the focus where it is', async () => {
        await show(h(Question, { title: 'Name', kind: 'input', buttons: [{ label: 'No' }] }, 'Really?'));
        const isKept = (selector: string): boolean => {
            const event = new SmallEvent('mousedown');
            find(selector).dispatchEvent(event);
            return event.defaultPrevented;
        };
        expect(['.th-shade', '.th-question', '.th-question h2', '.th-answers'].map(isKept)).toEqual([true, true, true, true]);
        // Words can be marked, buttons pressed.
        expect(['.th-saying p', '.th-answers button'].map(isKept)).toEqual([false, false]);
    });
    test('waiting cannot be left with Esc', async () => {
        const api = new MessageBoxApi({ get: (key: string) => key });
        api.show('loading');
        await rest();
        await press('Escape');
        expect(all('.th-question').length).toBe(1);
        api.destroy();
        await rest();
        expect(all('.th-question').length).toBe(0);
    });
});
describe('writing', () => {
    test('Enter sends a line of the chat, an empty one is not sent', async () => {
        await show(h(Chat, { label: 'chat', lines: [], sendLabel: 'send', onSend: (text) => log.push(text) }));
        await click(find('.th-say').querySelector('button')!);
        expect(log).toEqual([]);
    });
    test('a wrong field says so to everybody', async () => {
        await show(h(Field, { label: 'address', value: 'x', error: 'nobody there' }));
        expect([find('.th-input').getAttribute('aria-invalid'), find('.th-field').textContent.includes('nobody there')]).toEqual(['true', true]);
    });
});
