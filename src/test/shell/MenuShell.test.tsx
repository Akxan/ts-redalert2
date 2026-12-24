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
const { UiObject } = await import('@/gui/UiObject');
const { HtmlContainer } = await import('@/gui/HtmlContainer');
const { SoundKey } = await import('@/engine/sound/SoundKey');
const THREE = await import('three');
const { createElement } = await import('react');
const rest = (ms = 30): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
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
/** Pages of the new kind: 1 is the first one, 2 lies behind it, 3 behind that. */
const pages: Record<number, () => Partial<MenuPage>> = {
    1: () => ({ title: 'one', whole: createElement('div', null, ...['a', 'b', 'c'].map((name) => createElement('button', { key: name, onClick: () => void controller.pushScreen(2) }, name))) }),
    2: () => ({ title: 'two', work: createElement('p', null, 'work'), primary: { label: 'go', onClick: () => void controller.pushScreen(3) }, back: { label: 'back to one', onClick: () => void controller.popScreen() } }),
    3: () => ({ title: 'three', wide: createElement('input', { type: 'text' }), back: { onClick: () => void controller.popScreen() } }),
};
function addPage(type: number): void {
    const show = () => controller.setPage(pages[type]() as MenuPage);
    controller.addScreen(type, { onEnter: () => (log.push(`enter ${type}`), show()), onLeave: () => void log.push(`leave ${type}`), onStack: () => void log.push(`stack ${type}`), onUnstack: () => (log.push(`unstack ${type}`), show()) });
}
/** One that knows only the frame with the red column. */
function addOldPage(type: number, hasContent: boolean): void {
    controller.addScreen(type, {
        title: 'old',
        onEnter: () => {
            controller.setSidebarButtons([{ label: 'do', onClick: () => log.push('do') }, { label: 'no', disabled: true, onClick: () => log.push('no') }, { label: 'leave', isBottom: true, onClick: () => void controller.leaveCurrentScreen() }]);
            controller.showSidebarButtons();
            if (hasContent) {
                const content = new UiObject(new THREE.Object3D(), new HtmlContainer());
                content.getHtmlContainer()!.setElement(Object.assign(document.createElement('form'), { id: 'old-form' }));
                controller.setMainComponent(content);
            }
        },
        onLeave: () => controller.hideSidebarButtons(),
    });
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
    [1, 2, 3].forEach(addPage);
    addOldPage(4, true);
    addOldPage(5, false);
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
        await controller.pushScreen(2);
        await rest();
        expect(heard).toEqual([SoundKey.GUIMoveInSound]);
        expect(words('.shell-back')).toEqual(['back to one']);
        await controller.popScreen();
        await rest();
        expect(heard).toEqual([SoundKey.GUIMoveInSound, SoundKey.GUIMoveOutSound]);
    });
    test('takes away the old page after it has faded, and nothing can be pressed on it meanwhile', async () => {
        await controller.goToScreenBlocking(1);
        await controller.pushScreen(2);
        await rest();
        const pages = root.querySelectorAll('.shell-page');
        expect(pages.map((element) => [element.className.split(' ').pop(), element.inert])).toEqual([['leaving', true], ['entering', false]]);
        await rest(150);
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
        expect(controller.getCurrentScreenType()).toBe(2);
        // The amber button is what one most likely wants.
        expect(page.document.activeElement.textContent).toBe('go');
        page.document.activeElement.click();
        await rest();
        expect(controller.getCurrentScreenType()).toBe(3);
        await press('Escape');
        expect(controller.getCurrentScreenType()).toBe(2);
        await press('Escape', { repeat: true });
        expect(controller.getCurrentScreenType()).toBe(2);
        await press('Escape');
        expect(controller.getCurrentScreenType()).toBe(1);
        expect(page.document.activeElement.textContent).toBe('c');
        await press('Escape');
        expect(controller.getCurrentScreenType()).toBe(1);
        expect(log).toEqual(['enter 1', 'stack 1', 'enter 2', 'stack 2', 'enter 3', 'leave 3', 'unstack 2', 'leave 2', 'unstack 1']);
    });
    test('shows only the last one of the pages it passes', async () => {
        await controller.goToScreenBlocking(1);
        await controller.pushScreen(2);
        await controller.pushScreen(3);
        await rest(150);
        heard.length = 0;
        await controller.goToScreenBlocking(1);
        await rest(150);
        expect(root.querySelectorAll('.shell-page').length).toBe(1);
        expect(words('.shell-page button')).toEqual(['a', 'b', 'c']);
        expect(heard.length).toBe(1);
    });
    test('a question has the keys until it is answered, then the page has its focus again', async () => {
        await controller.goToScreenBlocking(1);
        await controller.pushScreen(2);
        await rest(150);
        const box = page.document.createElement('div'), foot = page.document.createElement('div');
        box.className = 'message-box';
        foot.className = 'message-box-footer';
        for (const name of ['yes', 'no']) {
            const button = page.document.createElement('button');
            button.textContent = name;
            button.addEventListener('click', () => (log.push(name), box.remove()));
            foot.append(button);
        }
        box.append(foot);
        root.append(box);
        await rest();
        expect(find('.shell-root')!.inert).toBe(true);
        expect(page.document.activeElement.textContent).toBe('yes');
        await press('ArrowDown');
        expect(page.document.activeElement.textContent).toBe('no');
        await press('Tab');
        expect(page.document.activeElement.textContent).toBe('yes');
        await press('Escape');
        expect(log[log.length - 1]).toBe('no');
        expect(controller.getCurrentScreenType()).toBe(2);
        expect(find('.shell-root')!.inert).toBe(false);
        expect(page.document.activeElement.textContent).toBe('go');
        await press('Escape');
        expect(controller.getCurrentScreenType()).toBe(1);
    });
});
describe('a page of the old frame', () => {
    test('stands on a plate with its buttons at the right, and the lower button is the way back', async () => {
        await controller.goToScreenBlocking(1);
        await controller.pushScreen(4);
        await rest(150);
        expect(find('.shell-work #old-form')).not.toBeNull();
        expect(words('.shell-side button')).toEqual(['do', 'no']);
        expect(words('.shell-back')).toEqual(['leave']);
        expect(find('.th-title')!.getAttribute('aria-label')).toBe('old');
        root.querySelectorAll('.shell-side button').forEach((button) => button.click());
        expect(log[log.length - 1]).toBe('do');
        await press('Escape');
        expect(controller.getCurrentScreenType()).toBe(1);
        await rest(150);
        expect(find('#old-form')).toBeNull();
        expect(words('.shell-page button')).toEqual(['a', 'b', 'c']);
    });
    test('that has nothing but buttons shows them like the main menu', async () => {
        await controller.goToScreenBlocking(5);
        await rest();
        expect(words('.shell-menu button')).toEqual(['do', 'no']);
        expect(find('.shell-side')).toBeNull();
    });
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
