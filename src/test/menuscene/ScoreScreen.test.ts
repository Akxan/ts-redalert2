import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test';
import { MainMenuScreenType } from '@/gui/screen/ScreenType';
import { MainMenuController } from '@/gui/screen/mainMenu/MainMenuController';
import { MusicType } from '@/engine/sound/Music';
import { ScoreScreen } from '@/gui/screen/mainMenu/score/ScoreScreen';
import { EventDispatcher } from '@/util/event';

const log = console.log;
beforeAll(() => {
    console.log = () => undefined;
});
afterAll(() => {
    console.log = log;
});

/** Waits for queued redraws, but not forever, so that the expectations can tell what is missing. */
async function settle(done: () => boolean): Promise<void> {
    for (let i = 0; i < 300 && !done(); i++) {
        await new Promise(resolve => setTimeout(resolve, 5));
    }
}

/** Side bar of the menu: buttons need a moment to slide out, as in the real one. */
class FakeMenu {
    collapsed = true;
    labels: string[] = [];
    readonly onSidebarToggle = new EventDispatcher<FakeMenu, boolean>();
    isSidebarCollapsed(): boolean {
        return this.collapsed;
    }
    setButtons(buttons: { label: string }[]): void {
        this.labels = buttons.map(button => button.label);
    }
    showButtons(): void {
        this.collapsed = false;
    }
    hideButtons(): void {
        this.collapsed = true;
        this.labels = [];
        setTimeout(() => this.onSidebarToggle.dispatch(this, false), 2);
    }
}

function setUp() {
    const menu = new FakeMenu();
    const played: MusicType[] = [];
    const controller = new MainMenuController(menu, undefined, { play: async (type: MusicType) => void played.push(type) });
    const drawn: { animate: boolean; game: unknown }[] = [];
    const renderer = {
        render(element: any): object[] {
            drawn.push(element.props.children[1].props.props);
            return [{}];
        },
    };
    const screen = new ScoreScreen({ get: (key: string) => key }, renderer);
    screen.setController(controller);
    controller.addScreen(MainMenuScreenType.Score, screen as any);
    controller.addScreen(MainMenuScreenType.Home, { onEnter: () => undefined, onLeave: () => undefined });
    const createPlayer = (name: string) => ({ name, score: 0, defeated: false, getUnitsKilled: () => 0, getUnitsLost: () => 0 });
    const [localPlayer, enemy] = [createPlayer('Me'), createPlayer('Enemy')];
    const params = {
        game: { id: 'game', currentTime: 0, alliances: { getAllies: () => [] }, getNonNeutralPlayers: () => [localPlayer, enemy] },
        localPlayer,
        singlePlayer: true,
        tournament: false,
        returnTo: { screenType: MainMenuScreenType.Home, params: undefined },
    };
    return { menu, controller, drawn, played, enemy, screen: screen as any, params };
}

describe('score screen', () => {
    test('comes back with its button after several changes of the window size, and counts up only once', async () => {
        const { menu, controller, drawn, params } = setUp();
        await controller.goToScreenBlocking(MainMenuScreenType.Score, params);
        for (let i = 0; i < 3; i++) {
            controller.rerenderCurrentScreen(true);
        }
        await settle(() => drawn.length === 4 && !menu.collapsed);
        controller.rerenderCurrentScreen(true);
        await settle(() => drawn.length === 5 && !menu.collapsed);
        expect(menu.labels).toEqual(['GUI:Continue']);
        expect(menu.collapsed).toBe(false);
        expect(drawn.map(props => props.animate)).toEqual([true, false, false, false, false]);
        expect(drawn[drawn.length - 1].game).toBe(params.game);
    });

    test('sounds like the end of the match', async () => {
        const { controller, played, enemy, params } = setUp();
        const { localPlayer } = params;
        for (const [isBeaten, hasWon] of [[false, false], [true, false], [false, true]]) {
            localPlayer.defeated = isBeaten;
            enemy.defeated = hasWon;
            await controller.goToScreenBlocking(MainMenuScreenType.Score, { ...params });
        }
        expect(played).toEqual([MusicType.Score, MusicType.Defeat, MusicType.Victory]);
    });

    test('opens even if nobody knows how the match has ended', async () => {
        const { controller, played, drawn, params } = setUp();
        const warnings = spyOn(console, 'warn').mockImplementation(() => { });
        await controller.goToScreenBlocking(MainMenuScreenType.Score, { ...params, game: { id: 'game' } });
        warnings.mockRestore();
        expect(drawn).toHaveLength(1);
        expect(played).toEqual([MusicType.Score]);
    });

    test('lets go of the finished match when the player moves on', async () => {
        const { controller, screen, params } = setUp();
        await controller.goToScreenBlocking(MainMenuScreenType.Score, params);
        expect(screen.params).toBe(params);
        await controller.goToScreenBlocking(MainMenuScreenType.Home);
        await settle(() => screen.params === undefined);
        expect(screen.params).toBeUndefined();
    });
});
