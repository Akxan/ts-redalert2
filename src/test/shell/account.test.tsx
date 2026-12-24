import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import React from 'react';
import { readFileSync } from 'node:fs';
import type { AccountRegion, AccountService, AccountWish } from '@/gui/screen/mainMenu/account/AccountService';
import type { MenuPage } from '@/gui/shell/MenuPage';
import { openPage, SmallEvent } from './smallPage';
const page = openPage(), { root } = page;
const { createRoot } = await import('react-dom/client');
const { flushSync } = await import('react-dom');
const { Strings } = await import('@/data/Strings');
const { AccountScreen } = await import('@/gui/screen/mainMenu/account/AccountScreen');
const { AccountError } = await import('@/gui/screen/mainMenu/account/AccountService');
const { MainMenuRoute } = await import('@/gui/screen/mainMenu/MainMenuRoute');
const strings = new Strings(JSON.parse(readFileSync(new URL('../../../public/res/locale/en-US.json', import.meta.url), 'utf8')));
const rest = (ms = 5): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const host = page.document.createElement('div');
// React takes this small page for a very old browser as soon as a field has the focus.
Object.assign(Object.getPrototypeOf(host), { attachEvent: () => undefined, detachEvent: () => undefined, selectionStart: 0, selectionEnd: 0 });
root.append(host);
const view = createRoot(host as never), calls: string[] = [], prefs = new Map<string, string>();
const controller = { setPage: ({ title, whole }: MenuPage) => flushSync(() => view.render(<main title={title}>{whole}</main>)), goToScreen: (type: number, params: unknown) => void calls.push(`menu ${type} ${JSON.stringify(params)}`) };
const buttons = (): string[] => root.querySelectorAll('.th-answers button').map((button) => button.textContent + (button.getAttribute('aria-disabled') ? ' -' : ''));
const press = async (text: string): Promise<void> => {
    root.querySelectorAll('.th-question button').find((button) => button.textContent.includes(text))!.click();
    await rest();
};
const write = (...values: string[]): void => values.forEach((value, i) => {
    // The fields of this small page do not tell React that they were written in.
    const field = root.querySelectorAll('.th-question input')[i], props = Object.entries(field).find(([key]) => key.startsWith('__reactProps'))![1] as unknown as { onChange(event: object): void };
    flushSync(() => props.onChange({ target: { value } }));
});
const text = (selector: string): string => root.querySelector(selector)?.textContent ?? '';
let service: { [name in keyof AccountService]: AccountService[name] }, regions: AccountRegion[], screen: InstanceType<typeof AccountScreen>;
const enter = async (params: object = {}): Promise<void> => {
    screen = new AccountScreen(strings, service, { getItem: (key: string) => prefs.get(key), setItem: (key: string, value: string) => void prefs.set(key, value) } as never, { goToScreen: (type: number) => void calls.push(`root ${type}`) });
    screen.setController(controller as never);
    void screen.onEnter({ afterLogin: (messages) => new MainMenuRoute(3, { messages }), ...params });
    await rest();
};
const logs = { info: console.info, error: console.error };
beforeAll(() => {
    console.info = console.error = () => undefined;
});
beforeEach(() => {
    calls.length = 0;
    prefs.clear();
    regions = [{ id: 'eu', label: 'Europe', available: true }, { id: 'as', label: 'Asia', available: true }, { id: 'us', label: 'America', available: false }];
    service = {
        limits: { minName: 3, maxName: 9, maxPassword: 8 }, listRegions: async () => regions, isAnswering: async () => true, cancel: () => void calls.push('cancel'), news: async () => ' Tournament on Sunday ',
        login: async ({ regionId, user, pass }: AccountWish) => (calls.push(`login ${regionId} ${user} ${pass}`), ['welcome']), create: async ({ user }) => void calls.push(`create ${user}`),
    };
});
afterEach(() => screen.onLeave());
afterAll(async () => {
    flushSync(() => view.unmount());
    await rest();
    Object.assign(console, logs);
    page.close();
});
describe('login and new account', () => {
    test('logs in, remembers the server and goes on to where one wanted', async () => {
        prefs.set('_r_region', 'as');
        await enter({ clearCredentials: true });
        expect([buttons(), text('.th-select'), text('.account section p')]).toEqual([['Back', 'New Account', 'Log In'], 'Asia', 'Tournament on Sunday']);
        write('x!', 'secret');
        await press('Log In');
        expect([text('.account-trouble'), calls]).toEqual([strings.get('TS:BadNickname'), []]);
        write('Tanya');
        await press('Log In');
        expect(calls).toEqual(['login as Tanya secret', 'menu 3 {"messages":["welcome"]}']);
        expect([...prefs.values()].join()).not.toContain('secret');
        // The next time in the same page nobody is asked.
        calls.length = 0;
        screen.onLeave();
        await enter({ afterLogin: () => ({ screenType: 7 }) });
        expect(calls).toEqual(['login as Tanya secret', 'root 7']);
    });
    test('says why nobody is let in, and keeps what was written', async () => {
        await enter({ clearCredentials: true });
        write('Tanya', 'wrong');
        for (const [error, words] of [[new AccountError('no', 'TXT_BADPASS'), strings.get('TXT_BADPASS')], [new AccountError('Banned until Sunday'), 'Banned until Sunday'], [new Error('reset'), strings.get('TS:ConnectFailed')]] as [Error, string][]) {
            service.login = async () => { throw error; };
            await press('Log In');
            expect([text('.account-trouble'), (root.querySelectorAll('.th-question input')[0] as any).value]).toEqual([words, 'Tanya']);
        }
    });
    test('waits in the queue of a full server until one has enough of it', async () => {
        await enter({ clearCredentials: true });
        write('Tanya', 'secret');
        let come!: (messages: string[]) => void;
        service.login = (_wish, onQueue) => new Promise((resolve) => {
            come = resolve;
            onQueue({ position: 4, avgWaitSeconds: 90 });
        });
        await press('Log In');
        expect([buttons(), text('.th-saying')]).toEqual([['Cancel'], 'The server is full.Position in queue: 4Average wait time: ~2 min']);
        await press('Cancel');
        come(['too late']);
        await rest();
        expect([buttons().length, calls]).toEqual([3, ['cancel']]);
    });
    test('a new account needs the password twice and is used at once; Esc leads back to the login first', async () => {
        await enter({ clearCredentials: true });
        const escape = async () => {
            root.querySelector('.th-shade')!.dispatchEvent(new SmallEvent('keydown', { key: 'Escape', keyCode: 27 }));
            await rest();
        };
        await press('New Account');
        expect(buttons()).toEqual(['Back', 'New Account']);
        await escape();
        expect(buttons()).toHaveLength(3);
        await press('New Account');
        write('Boris', 'one', 'two');
        root.querySelectorAll('.th-answers button').at(-1)!.click();
        await rest();
        expect(text('.account-trouble')).toBe(strings.get('TXT_PASSWORD_VERIFY'));
        write('Boris', 'one', 'one');
        root.querySelectorAll('.th-answers button').at(-1)!.click();
        await rest();
        expect(calls).toEqual(['create Boris', 'login eu Boris one', 'menu 3 {"messages":["welcome"]}']);
    });
    test('offers only servers that answer, and asks again', async () => {
        service.isAnswering = async ({ id }) => id !== 'eu';
        await enter({ clearCredentials: true });
        expect(text('.th-select')).toBe('Asia');
        regions = [];
        await press('Refresh');
        expect([text('.account-trouble'), buttons().at(-1)]).toEqual([strings.get('GUI:NoServersAvailable'), 'Log In -']);
        service.listRegions = async () => { throw new Error('gone'); };
        await press('Refresh');
        expect(text('.account-trouble')).toBe(strings.get('TXT_NO_SERV_LIST'));
        await press('Back');
        expect(calls).toEqual(['menu 0 undefined']);
    });
    test('only the player of a match that is still going on can come back to it', async () => {
        await enter({ clearCredentials: true, forceUser: 'Yuri' });
        expect(buttons()).toEqual(['Back', 'New Account -', 'Log In']);
        expect([(root.querySelectorAll('.th-question input')[0] as any).value, root.querySelector('.th-select')!.getAttribute('aria-disabled')]).toEqual(['Yuri', 'true']);
    });
});
