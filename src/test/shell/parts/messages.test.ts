import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { ErrorHandler } from '@/ErrorHandler';
import { MessageBoxApi } from '@/gui/component/MessageBoxApi';
import { ToastApi } from '@/gui/component/ToastApi';
import type { NoticeMessage, QuestionProps } from '@/gui/shell/parts';
/** Stands for the question on the screen: remembers what is asked, and can be answered. */
class FakeBox {
    asked?: QuestionProps;
    shown = 0;
    get current(): number | undefined {
        return this.asked && this.shown;
    }
    show(props: QuestionProps): void {
        this.asked = props;
        this.shown++;
    }
    change(change: Partial<QuestionProps>): void {
        this.asked &&= { ...this.asked, ...change };
    }
    close(): void {
        this.asked = undefined;
    }
    get labels(): string[] {
        return this.asked!.buttons.map(({ label }) => label);
    }
    press(label: string): void {
        this.asked!.buttons.find((button) => button.label === label)!.onClick!();
    }
}
const createApi = (): { api: MessageBoxApi; box: FakeBox } => {
    const api = new MessageBoxApi({ get: (key: string) => key }), box = new FakeBox();
    Object.assign(api, { box });
    return { api, box };
};
describe('messages and questions of the game', () => {
    test('a message has one button, and it is heard after the message has gone', () => {
        const { api, box } = createApi();
        let isGone: boolean | undefined;
        api.show('Saved.', 'OK', () => (isGone = !box.asked));
        expect([box.asked!.kind, box.asked!.title, box.labels]).toEqual(['notice', 'TS:DialogNotice', ['OK']]);
        box.press('OK');
        expect(isGone).toBe(true);
    });
    test('the last of the old buttons is the safe one and stands first', () => {
        const { api, box } = createApi();
        api.show('What now?', [{ label: 'Delete' }, { label: 'Keep' }, { label: 'Cancel' }]);
        expect([box.asked!.kind, box.labels]).toEqual(['question', ['Cancel', 'Delete', 'Keep']]);
    });
    test('yes or no', async () => {
        const { api, box } = createApi();
        const no = api.confirm('Delete?', 'Yes', 'No', { isDanger: true });
        expect(box.labels).toEqual(['No', 'Yes']);
        expect(box.asked!.buttons.map(({ danger }) => !!danger)).toEqual([false, true]);
        box.press('No');
        expect(await no).toBe(false);
        const yes = api.confirm('Reload now?', 'Yes', 'No', { isConfirmSafe: true });
        expect(box.labels).toEqual(['Yes', 'No']);
        box.press('Yes');
        expect(await yes).toBe(true);
    });
    test('a field is never sent empty', async () => {
        const { api, box } = createApi(), name = api.prompt('Name', 'Save', 'Cancel', { value: '  ' });
        expect([box.asked!.kind, box.labels, box.asked!.buttons[1].disabled]).toEqual(['input', ['Cancel', 'Save'], true]);
        const field = (): { onChange(value: string): void; onSubmit(): void } => (box.asked!.children as unknown as { props: never }).props;
        field().onSubmit();
        expect(box.asked).toBeDefined();
        field().onChange('Arctic');
        expect(box.asked!.buttons[1].disabled).toBe(false);
        field().onSubmit();
        expect(await name).toBe('Arctic');
        expect(box.asked).toBeUndefined();
    });
    test('leaving a field gives nothing', async () => {
        const { api, box } = createApi(), name = api.prompt('Name', 'Save', 'Cancel', { value: 'Arctic' });
        box.press('Cancel');
        expect(await name).toBeUndefined();
    });
    test('without buttons one has to wait, and other words do not ask anew', () => {
        const { api, box } = createApi();
        api.show('Loading');
        api.updateText('Loading 45 %');
        expect([box.asked!.kind, box.asked!.title, box.labels, box.shown]).toEqual(['wait', undefined, [], 1]);
        api.destroy();
        expect(box.asked).toBeUndefined();
    });
    test('a fault does not take Esc for an answer', () => {
        const { api, box } = createApi(), closed: string[] = [];
        api.show('Crash', 'Reload', () => closed.push('reload'), { kind: 'error', onClose: () => closed.push('esc') });
        box.asked!.onClose!();
        expect([box.asked!.title, closed]).toEqual(['TS:DialogError', ['esc']]);
    });
});
test('only the first of several faults is told, but a later one is never kept back because the page with the first has gone', () => {
    const { api, box } = createApi(), errors = spyOn(console, 'error').mockImplementation(() => { }), handler = new ErrorHandler(api, { get: (key: string) => key }), answers: string[] = [];
    const fail = (name: string) => handler.handle(new Error(name), name, () => void answers.push(name));
    fail('first');
    fail('second');
    expect(box.shown).toBe(1);
    box.press('GUI:Ok');
    fail('third');
    expect([answers, box.shown]).toEqual([['first'], 2]);
    api.destroy();
    fail('fourth');
    expect(box.shown).toBe(3);
    api.show('Something else', 'OK');
    fail('fifth');
    expect(box.shown).toBe(5);
    box.press('GUI:Ok');
    expect(answers).toEqual(['first', 'fifth']);
    errors.mockRestore();
});
describe('short messages', () => {
    const real = globalThis.setTimeout;
    let ends: (() => void)[] = [];
    beforeEach(() => {
        ends = [];
        globalThis.setTimeout = ((end: () => void) => ends.push(end)) as never;
    });
    afterEach(() => {
        globalThis.setTimeout = real;
    });
    test('at most five at a time, each goes when its own time is over', () => {
        const toasts = new ToastApi();
        let texts: string[] = [];
        Object.assign(toasts, { box: { show: (notes: readonly NoticeMessage[]) => (texts = notes.map(({ text }) => String(text))) } });
        for (const text of ['1', '2', '3', '4', '5', '6']) {
            toasts.push(text);
        }
        expect(texts).toEqual(['2', '3', '4', '5', '6']);
        ends[2]();
        expect(texts).toEqual(['2', '4', '5', '6']);
        toasts.destroy();
        ends[5]();
        expect(texts).toEqual([]);
    });
});
