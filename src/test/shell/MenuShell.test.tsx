import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { MainMenuController } from '@/gui/screen/mainMenu/MainMenuController';
import type { MenuPage } from '@/gui/shell/MenuPage';
import type { MenuShell } from '@/gui/shell/MenuShell';
import { openPage, SmallEvent, type SmallElement } from './smallPage';
// The program looks for a page as soon as it is loaded.
const page = openPage(), { root } = page;
const { UiScene } = await import('@/gui/UiScene');
const { MenuShell: Shell } = await import('@/gui/shell/MenuShell');
const { MainMenuController: Controller } = await import('@/gui/screen/mainMenu/MainMenuController');
const { SoundKey } = await import('@/engine/sound/SoundKey');
const { createElement } = await import('react');
const rest = (ms = 30): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
/** The page before has faded. Takes longer on a busy machine. */
const faded = async (): Promise<void> => {
    for (let i = 0; i < 100 && root.querySelectorAll('.shell-page').length !== 1; i++) {
        await rest();
    }
};
const find = (selector: string): SmallElement | null => root.querySelector(selector);
const words = (selector: string): string[] => root.querySelectorAll(selector).map((element) => element.textContent || element.getAttribute('aria-label') || '');
const press = async (key: string, change: Record<string, unknown> = {}): Promise<SmallEvent> => {
    const event = new SmallEvent('keydown', { key, keyCode: 0, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, isComposing: false, ...change });
    page.document.activeElement.dispatchEvent(event);
    await rest();
    return event;
};
const strings = { get: (key: string) => key };
let shell: MenuShell, controller: MainMenuController, heard: unknown[], log: string[], scene: InstanceType<typeof UiScene>;
/** Pages of the new kind: 1 is the first one, 10 lies behind it, 11 behind that. */
const pages: Record<number, () => Partial<MenuPage>> = {
    1: () => ({ title: 'one', whole: createElement('div', null, ...['a', 'b', 'c'].map((name) => createElement('button', { key: name, onClick: () => void controller.pushScreen(10) }, name))) }),
    10: () => ({ title: 'two', work: createElement('p', null, 'work'), primary: { label: 'go', onClick: () => void controller.pushScreen(11) }, back: { label: 'back to one', onClick: () => void controller.popScreen() } }),
    11: () => ({ title: 'three', wide: createElement('input', { type: 'text' }), back: { onClick: () => void controller.popScreen() } }),
};
function addPage(type: number): void {
    const show = () => controller.setPage(pages[type]() as MenuPage);
    controller.addScreen(type, { onEnter: () => (log.push(`enter ${type}`), show()), onLeave: () => void log.push(`leave ${type}`), onStack: () => void log.push(`stack ${type}`), onUnstack: () => (log.push(`unstack ${type}`), show()) });
}
beforeEach(() => {
    heard = [];
    log = [];
    scene = UiScene.factory({ x: 0, y: 0, width: 1512, height: 860 });
    scene.create3DObject();
    root.appendChild(scene.getHtmlContainer()!.getElement() as never);
    shell = new Shell({ strings, sound: { play: (key: unknown) => void heard.push(key) } as never });
    controller = new Controller(shell);
    scene.add(shell);
    shell.open();
    [1, 10, 11].forEach(addPage);
});
afterEach(() => {
    scene.remove(shell);
    shell.destroy();
    root.textContent = '';
});
afterAll(async () => {
    // React tidies up a little later.
    await rest();
    page.close();
});
describe('the frame of the menus', () => {
    test('shows the first page without a sound and every other one with exactly one', async () => {
        await controller.goToScreenBlocking(1);
        await rest();
        expect(words('.shell-page button')).toEqual(['a', 'b', 'c']);
        expect(heard).toEqual([]);
        expect(find('.shell-back')).toBeNull();
        await controller.pushScreen(10);
        await rest();
        expect(heard).toEqual([SoundKey.GUIMoveInSound]);
        expect(words('.shell-back')).toEqual(['back to one']);
        await controller.popScreen();
        await rest();
        expect(heard).toEqual([SoundKey.GUIMoveInSound, SoundKey.GUIMoveOutSound]);
    });
    test('takes away the old page after it has faded, and nothing can be pressed on it meanwhile', async () => {
        await controller.goToScreenBlocking(1);
        await controller.pushScreen(10);
        await rest();
        const pages = root.querySelectorAll('.shell-page');
        expect(pages.map((element) => [element.className.split(' ').pop(), element.inert])).toEqual([['leaving', true], ['entering', false]]);
        await rest();
        await faded();
        expect(root.querySelectorAll('.shell-page').length).toBe(1);
    });
    test('goes back exactly one step with Esc, and the focus is where it was', async () => {
        await controller.goToScreenBlocking(1);
        await rest();
        expect(page.document.activeElement.textContent).toBe('a');
        await press('ArrowDown');
        await press('ArrowDown');
        expect(page.document.activeElement.textContent).toBe('c');
        page.document.activeElement.click();
        await rest();
        expect(controller.getCurrentScreenType()).toBe(10);
        // The amber button is what one most likely wants.
        expect(page.document.activeElement.textContent).toBe('go');
        page.document.activeElement.click();
        await rest();
        expect(controller.getCurrentScreenType()).toBe(11);
        await press('Escape');
        expect(controller.getCurrentScreenType()).toBe(10);
        await press('Escape', { repeat: true });
        expect(controller.getCurrentScreenType()).toBe(10);
        await press('Escape');
        expect(controller.getCurrentScreenType()).toBe(1);
        expect(page.document.activeElement.textContent).toBe('c');
        await press('Escape');
        expect(controller.getCurrentScreenType()).toBe(1);
        expect(log).toEqual(['enter 1', 'stack 1', 'enter 10', 'stack 10', 'enter 11', 'leave 11', 'unstack 10', 'leave 10', 'unstack 1']);
    });
    test('shows only the last one of the pages it passes', async () => {
        await controller.goToScreenBlocking(1);
        await controller.pushScreen(10);
        await controller.pushScreen(11);
        await rest();
        await faded();
        heard.length = 0;
        await controller.goToScreenBlocking(1);
        await rest();
        await faded();
        expect(root.querySelectorAll('.shell-page').length).toBe(1);
        expect(words('.shell-page button')).toEqual(['a', 'b', 'c']);
        expect(heard.length).toBe(1);
    });
});
test('the camera follows when the window gets another form, also on a page that leaves no part free', async () => {
    const { innerWidth, innerHeight } = window, flights: unknown[] = [], { world } = shell, fly = world.flyTo.bind(world);
    world.flyTo = (view, ms) => (flights.push([view.lon, ms]), fly(view, ms));
    controller.addScreen(16, { onEnter: () => controller.setPage({ title: 'wide or narrow', whole: createElement('p'), view: () => ({ lon: window.innerWidth > window.innerHeight * 1.5 ? 10 : 20, lat: 0, width: 90 }) }), onLeave: () => undefined });
    await controller.goToScreenBlocking(16);
    await rest();
    expect(flights).toEqual([[10, 0]]);
    try {
        Object.assign(window, { innerWidth: 1024, innerHeight: 768 });
        window.dispatchEvent(new SmallEvent('resize') as never);
        window.dispatchEvent(new SmallEvent('resize') as never);
        expect(flights).toEqual([[10, 0], [20, 0]]);
    }
    finally {
        Object.assign(window, { innerWidth, innerHeight });
    }
});
test('a quiet button may stand beside the amber one, which has the focus all the same', async () => {
    controller.addScreen(17, { onEnter: () => controller.setPage({ title: 'two deeds', second: { label: 'own map', onClick: () => log.push('second') }, primary: { label: 'use it', onClick: () => log.push('primary') } }), onLeave: () => undefined });
    await controller.goToScreenBlocking(17);
    await rest();
    expect(words('.shell-acts button')).toEqual(['own map', 'use it']);
    expect(page.document.activeElement.textContent).toBe('use it');
    root.querySelectorAll('.shell-acts button').forEach((button) => button.click());
    expect(log).toEqual(['second', 'primary']);
    controller.say('too few places');
    await rest();
    expect(find('.shell-tip')!.textContent).toContain('too few places');
});
test('a page that has to fetch its contents gives the focus to the first thing that can be pressed', async () => {
    const show = (work: unknown): void => controller.setPage({ title: 'slow', work } as MenuPage);
    controller.addScreen(7, { onEnter: () => show('...'), onLeave: () => undefined });
    await controller.goToScreenBlocking(1);
    await rest();
    await controller.pushScreen(7);
    await rest(60);
    expect(page.document.activeElement).toBe(page.document.body);
    show(createElement('button', null, 'here'));
    await rest();
    expect(page.document.activeElement.textContent).toBe('here');
});
describe('the way into a match', () => {
    test('leaves the map until the loading page has come in over it', async () => {
        await controller.goToScreenBlocking(1);
        await rest();
        const start = performance.now();
        await shell.depart();
        expect(performance.now() - start).toBeGreaterThan(150);
        expect(find('.shell')!.classList.contains('departing')).toBe(true);
        let isCovered = false;
        void shell.untilCovered().then(() => (isCovered = true));
        await press('Escape');
        const loading = page.document.createElement('div'), picture = page.document.createElement('div');
        loading.className = 'loading-screen';
        picture.className = 'loading-picture';
        loading.append(picture);
        root.append(loading);
        await rest();
        expect(find('.shell-root')!.classList.contains('covered')).toBe(true);
        expect(isCovered).toBe(false);
        picture.classList.add('shown');
        await rest(400);
        expect(isCovered).toBe(true);
        loading.remove();
    });
});
