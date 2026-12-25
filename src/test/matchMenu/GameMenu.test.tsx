import { afterAll, afterEach, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { GameMenu, MenuMatch } from '@/gui/screen/game/GameMenu';
import { openPage, SmallEvent, type SmallElement } from '../shell/smallPage';
// The program looks for a page as soon as it is loaded.
const page = openPage(), { root } = page;
const { Strings } = await import('@/data/Strings');
const { ChatHistory } = await import('@/gui/chat/ChatHistory');
const { MessageBoxApi } = await import('@/gui/component/MessageBoxApi');
const { GameMenu: Menu } = await import('@/gui/screen/game/GameMenu');
const { TO_ALL, TO_TEAM } = await import('@/gui/screen/game/gameMenu/chatLines');
const { DiploScreen } = await import('@/gui/screen/game/gameMenu/DiploScreen');
const { GameMenuHomeScreen } = await import('@/gui/screen/game/gameMenu/GameMenuHomeScreen');
const { ScreenType } = await import('@/gui/screen/game/gameMenu/ScreenType');
const { UiScene } = await import('@/gui/UiScene');
const { BoxedVar } = await import('@/util/BoxedVar');
const { EventDispatcher } = await import('@/util/event');
setDefaultTimeout(30_000);
const rest = (ms = 40): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const all = (selector: string): SmallElement[] => root.querySelectorAll(selector);
const nameOf = (element: SmallElement): string => (element.getAttribute('aria-label') || element.textContent).trim();
const words = (selector: string): string[] => all(selector).map((element) => element.textContent.trim() || nameOf(element));
const click = async (element: SmallElement): Promise<void> => {
    element.click();
    await rest();
};
const press = async (key: string): Promise<void> => {
    page.document.activeElement.dispatchEvent(new SmallEvent('keydown', { key, keyCode: 0, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, isComposing: false }));
    await rest();
};
const texts = new Strings(JSON.parse(readFileSync(new URL('../../../public/res/locale/en-US.json', import.meta.url), 'utf8')));
const boxes = new MessageBoxApi(texts), t = (key: string, ...args: unknown[]): string => texts.get(key, ...args);
const person = (name: string, change = {}): any => ({ name, color: { asHexString: () => '#2060e0' }, country: { name: 'Americans' }, isAi: false, defeated: false, getUnitsKilled: () => 4, isCombatant: () => true, ...change });
let menu: GameMenu, scene: InstanceType<typeof UiScene>, log: unknown[], covered: boolean[], taunts: InstanceType<typeof BoxedVar<boolean>>, muted: Set<string>, history: InstanceType<typeof ChatHistory>, me: any, friend: any, onEnd: any, visits: string[];
const hud = (): any => ({ onOptButtonClick: new EventDispatcher(), onDiploButtonClick: new EventDispatcher(), setCovered: (isCovered: boolean) => void covered.push(isCovered) });
function start(change: Partial<MenuMatch> = {}): any {
    const strings = texts, game = {
        gameOpts: { mapTitle: 'Tundra', gameMode: 1, shortGame: true, cratesAppear: false, superWeapons: true, destroyableBridges: true, multiEngineer: false, noDogEngiKills: false },
        currentTime: 754_000, onEnd,
        rules: { mpDialogSettings: { alliesAllowed: true, allyChangeAllowed: true }, getMultiplayerCountries: () => [] },
        alliances: { filterByPlayer: () => [], canRequestAlliance: () => true, canFormAlliance: () => true },
        getNonNeutralPlayers: () => [me, friend],
    };
    const options = { setController: () => undefined, onEnter: () => void visits.push('options'), onLeave: () => void visits.push('options left') };
    const screens = new Map<number, any>([
        [ScreenType.Home, new GameMenuHomeScreen({ strings, fullScreen: { isAvailable: () => true }, messageBoxApi: boxes })],
        [ScreenType.Diplo, new DiploScreen({ strings, gameModes: { getById: () => ({ label: 'GUI:Battle' }) }, taunts, mutedPlayers: muted })],
        [ScreenType.Options, options],
    ]);
    menu = new Menu({ screens, frame: { strings }, stage: scene }, { game, localPlayer: me, chatHistory: history, isSinglePlayer: true, ...change });
    for (const name of ['onOpen', 'onQuit', 'onObserve', 'onRestart', 'onCancel'] as const) {
        menu[name].subscribe(() => void log.push(name));
    }
    menu.onToggleAlliance.subscribe((isWanted: boolean, player: any) => void log.push([player.name, isWanted]));
    menu.onSendMessage.subscribe((message: unknown) => void log.push(message));
    const display = hud();
    menu.init(display);
    return display;
}
beforeEach(() => {
    [log, covered, visits, muted, taunts, history, onEnd] = [[], [], [], new Set(), new BoxedVar(true), new ChatHistory(), new EventDispatcher()];
    [me, friend] = [person('Me'), person('Friend')];
    scene = UiScene.factory({ x: 0, y: 0, width: 1512, height: 860 });
    scene.create3DObject();
    root.appendChild(scene.getHtmlContainer()!.getElement() as never);
});
afterEach(async () => {
    menu.dispose();
    boxes.destroy();
    await rest();
    root.textContent = '';
});
afterAll(async () => {
    await rest();
    page.close();
});
describe('the menu of a match', () => {
    test('lets go of the match when it is over, and a page that comes too late opens nothing', async () => {
        start();
        const { controller } = menu as any;
        menu.dispose();
        await controller.pushScreen(ScreenType.Diplo);
        await rest();
        expect(all('.shell-root')).toHaveLength(0);
        expect([controller.hud, controller.createShell, covered]).toEqual([undefined, undefined, []]);
    });

    test('comes over the battle with its entries, and Esc leads back into the battle', async () => {
        const display = start();
        display.onOptButtonClick.dispatch(display);
        await rest();
        expect(log).toEqual(['onOpen']);
        expect(covered).toEqual([true]);
        expect(all('.shell-root.in-match')).toHaveLength(1);
        expect(all('.shell-menu button').map((button) => button.textContent.replace(t('TS:MatchResumeAlone'), '').trim() || nameOf(button.querySelector('.th-title')!))).toEqual(['TS:MatchResume', 'GUI:Options', 'TS:MatchDiplomacy', 'TS:MatchRestart', 'TS:MatchLeave'].map((key) => t(key)));
        expect(nameOf(all('.shell-brand .th-title')[0])).toBe(t('TS:MatchPaused'));
        expect(words('.shell-place')).toEqual(['12:34']);
        await press('Escape');
        expect(log).toEqual(['onOpen', 'onCancel']);
        expect(covered).toEqual([true, false]);
        expect(all('.shell-root')).toHaveLength(0);
        expect(menu.getCurrentScreen()).toBeUndefined();
    });
    test('is opened only once, and closes itself when the match ends under it', async () => {
        start({ isSinglePlayer: false });
        menu.open();
        menu.open();
        menu.openDiplo();
        await rest();
        await click(all('.shell-menu button')[1]);
        expect(log).toEqual(['onOpen']);
        onEnd.dispatch(undefined);
        expect(all('.shell-root')).toHaveLength(0);
        expect(visits).toEqual(['options', 'options left']);
        expect(log).toEqual(['onOpen']);
    });
    test('asks before the battle ends: Esc takes back the question, the safe answer leads into the battle', async () => {
        start();
        menu.open();
        await rest();
        await click(all('.shell-menu button')[4]);
        expect(words('.th-answers button')).toEqual([t('TS:MatchStay'), t('TS:MatchLeave')]);
        await press('Escape');
        expect(all('.th-question')).toHaveLength(0);
        expect(all('.shell-menu')).toHaveLength(1);
        await click(all('.shell-menu button')[4]);
        await click(all('.th-answers button')[0]);
        expect(log).toEqual(['onOpen', 'onCancel']);
        menu.open();
        await rest();
        await click(all('.shell-menu button')[4]);
        await click(all('.th-answers button')[1]);
        expect(log.slice(2)).toEqual(['onOpen', 'onQuit']);
        expect(all('.shell-root')).toHaveLength(0);
    });
    test('begins the same battle anew, if nobody else is in it', async () => {
        start();
        menu.open();
        await rest();
        await click(all('.shell-menu button')[3]);
        await click(all('.th-answers button')[1]);
        expect(log).toEqual(['onOpen', 'onRestart']);
    });
    test('offers to watch only to those who still fight against others, and never a new start', async () => {
        start({ isSinglePlayer: false });
        menu.open();
        await rest();
        expect(all('.shell-menu button')).toHaveLength(4);
        expect(nameOf(all('.shell-brand .th-title')[0])).toBe(t('TS:MatchGoingOn'));
        await click(all('.shell-menu button')[3]);
        expect(words('.th-answers button')).toEqual([t('TS:MatchStay'), t('TS:MatchLeave'), t('GUI:Observe')]);
        await click(all('.th-answers button')[2]);
        expect(log).toEqual(['onOpen', 'onObserve']);
        menu.dispose();
        start({ isSinglePlayer: false, isTournament: true });
        menu.open();
        await rest();
        await click(all('.shell-menu button')[3]);
        expect(all('.th-answers button')).toHaveLength(2);
        onEnd.dispatch(undefined);
        await rest();
        expect(all('.th-question')).toHaveLength(0);
    });
    test('a recording says how long it is', async () => {
        start({ localPlayer: undefined, chatHistory: undefined, replay: { endTick: 27000 } });
        menu.open();
        await rest();
        expect(words('.shell-place')).toEqual(['12:34 / 30:00']);
        expect(words('.shell-menu button').pop()).toBe(t('TS:MatchLeaveReplay'));
        await click(all('.shell-menu button')[2]);
        expect(all('.match-players .th-slot')).toHaveLength(2);
        expect(all('.match-players .th-lamp')).toHaveLength(0);
    });
});
describe('diplomacy', () => {
    test('is closed again by the key that opens it, or leads back to the menu it was opened from', async () => {
        const display = start();
        display.onDiploButtonClick.dispatch(display);
        await rest();
        expect(all('.match-chat')).toHaveLength(0);
        expect(words('.match-rules li').length).toBe(9);
        await press('Tab');
        expect(log).toEqual(['onOpen', 'onCancel']);
        menu.open();
        await rest();
        await click(all('.shell-menu button')[2]);
        await rest(200);
        expect(all('.match-players')).toHaveLength(1);
        await press('Escape');
        await rest(200);
        expect(all('.shell-menu')).toHaveLength(1);
        expect(log).toEqual(['onOpen', 'onCancel', 'onOpen']);
    });
    test('asks for an alliance, mutes, switches the taunts, and shows both after a while', async () => {
        start({ isSinglePlayer: false });
        menu.openDiplo();
        await rest();
        await click(all('.match-ally')[0]);
        expect(log).toEqual(['onOpen', ['Friend', true]]);
        const [hear] = all('.match-players .th-lamp').filter((lamp) => !lamp.className.includes('match-ally'));
        expect(nameOf(hear)).toBe(t('TS:MatchHear', 'Friend'));
        await click(hear);
        expect([...muted]).toEqual(['Friend']);
        await click(hear);
        expect(muted.size).toBe(0);
        await click(all('.match-chat .th-lamp')[0]);
        expect(taunts.value).toBe(false);
        friend.defeated = true;
        await rest(700);
        expect(all('.match-players .th-slot.shut')).toHaveLength(1);
    });
    test('the chat speaks to everybody, to the allies or to one person', async () => {
        start({ isSinglePlayer: false });
        menu.openDiplo();
        await rest();
        const field = all('.match-chat input')[0] as SmallElement & { value: string };
        expect(page.document.activeElement === field).toBe(true);
        const say = async (text: string): Promise<void> => {
            field.value = text;
            field.dispatchEvent(new SmallEvent('input'));
            await rest();
            field.closest('form')!.dispatchEvent(new SmallEvent('submit'));
            await rest();
        };
        await say('hello');
        await press('Tab');
        await say('attack');
        await say('/w friend psst');
        await say('again');
        await say('/w nobody hey');
        expect(log.slice(1)).toEqual([{ value: 'hello', recipient: TO_ALL }, { value: 'attack', recipient: TO_TEAM }, { value: 'psst', recipient: { type: 2, name: 'Friend' } }, { value: 'again', recipient: { type: 2, name: 'Friend' } }] as never);
        expect(words('.shell-tip')[0]).toContain(t('TS:MatchNobody', 'nobody'));
        history.addChatMessage({ from: 'Friend', to: TO_ALL, text: 'gl hf', time: new Date() });
        await rest();
        expect(words('.match-chat .th-scroll p')[0]).toContain('gl hf');
        expect(menu.getCurrentScreen()).toBeDefined();
    });
});
