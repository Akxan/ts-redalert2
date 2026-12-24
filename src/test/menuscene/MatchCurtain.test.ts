import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { MainMenuScreenType } from '@/gui/screen/ScreenType';
import { MainMenuController } from '@/gui/screen/mainMenu/MainMenuController';
import { openPage } from '../shell/smallPage';

let page: ReturnType<typeof openPage>;
const log = console.log;
beforeEach(() => {
    page = openPage();
    console.log = () => undefined;
});
afterEach(() => {
    page.close();
    console.log = log;
});
const wait = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));
const curtain = () => page.root.querySelector('.match-curtain');

function shellPage(name = 'shell-page entering') {
    const element = page.document.createElement('main');
    element.className = name;
    page.root.appendChild(element);
}

describe('curtain between a battle and the menu', () => {
    test('stays closed until a page of the menu stands, then goes', async () => {
        const { MatchCurtain } = await import('@/gui/screen/MatchCurtain');
        const { close } = new MatchCurtain({ word: 'Victory', tone: 'gold', bar: 168 });
        expect(close).toBeDefined();
        page.root.querySelector('.th-over')!.remove();
        const other = new MatchCurtain();
        expect(curtain()!.classList.contains('closed')).toBe(false);
        await other.close();
        expect(curtain()!.classList.contains('closed')).toBe(true);
        shellPage('shell-page leaving');
        await wait(20);
        expect(curtain()!.classList.contains('lifted')).toBe(false);
        shellPage();
        await wait(20);
        expect(curtain()!.classList.contains('lifted')).toBe(true);
        await wait(300);
        expect(curtain()).toBeNull();
    });

    test('waits for the announcer, but not forever', async () => {
        const { hearOut } = await import('@/gui/screen/MatchCurtain');
        const start = performance.now(), eva = { get isSpeaking() { return performance.now() - start < 250; } };
        await hearOut(eva, 50, 5000);
        expect(performance.now() - start).toBeGreaterThan(240);
        const begin = performance.now();
        await hearOut({ isSpeaking: true }, 10, 200);
        expect(performance.now() - begin).toBeLessThan(900);
    });
});

test('one step back from a page that a match has led to is the main menu, not an empty window', async () => {
    const entered: number[] = [];
    const controller = new MainMenuController({});
    for (const type of [MainMenuScreenType.Home, MainMenuScreenType.ReplaySelection, MainMenuScreenType.MapSelection]) {
        controller.addScreen(type, { onEnter: () => void entered.push(type), onLeave: () => undefined });
    }
    await controller.goToScreenBlocking(MainMenuScreenType.ReplaySelection);
    await controller.pushScreen(MainMenuScreenType.MapSelection);
    await controller.popScreen();
    expect(controller.getCurrentScreenType()).toBe(MainMenuScreenType.ReplaySelection);
    await controller.popScreen();
    expect(controller.getCurrentScreenType()).toBe(MainMenuScreenType.Home);
    expect(entered).toEqual([MainMenuScreenType.ReplaySelection, MainMenuScreenType.MapSelection, MainMenuScreenType.Home]);
});
