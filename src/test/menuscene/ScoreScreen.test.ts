import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { SideType } from '@/game/SideType';
import { MainMenuScreenType } from '@/gui/screen/ScreenType';
import { MainMenuController } from '@/gui/screen/mainMenu/MainMenuController';
import { landIn } from '@/gui/screen/mainMenu/score/landAt';
import { ScoreScreen, type ScoreScreenParams } from '@/gui/screen/mainMenu/score/ScoreScreen';
import type { MenuPage } from '@/gui/shell/MenuPage';
import { seatOf } from '@/gui/shell/world';
import { loadOutlines } from '@/gui/shell/world/outlines';
import { type WolGameReport, WolGameReportResult } from '@/network/WolGameReport';

const log = console.log, all = globalThis as any, page = all.window;
beforeEach(() => {
    console.log = () => undefined;
    all.window = { innerWidth: 1512, innerHeight: 860 };
});
afterEach(() => {
    console.log = log;
    all.window = page;
});

/** Waits for what comes by itself, but not forever, so that the expectations can tell what is missing. */
async function settle(done: () => boolean): Promise<void> {
    for (let i = 0; i < 300 && !done(); i++) {
        await new Promise(resolve => setTimeout(resolve, 5));
    }
}

function look({ view }: MenuPage): unknown {
    return typeof view === 'function' ? view() : view;
}

function setUp(change: Partial<ScoreScreenParams> = {}, isLost = false, wolService?: { getLastGameReport(): WolGameReport | undefined }) {
    const pages: MenuPage[] = [], lit: unknown[] = [], flags: any[] = [];
    const world = { light: (list: unknown) => lit.push(list), flags: (list: unknown[]) => flags.push(...list) };
    const controller = new MainMenuController({ world, showPage: (page: MenuPage) => pages.push(page) });
    const screen = new ScoreScreen({ get: (key: string) => key }, wolService);
    screen.setController(controller);
    controller.addScreen(MainMenuScreenType.Score, screen as any);
    const left: unknown[] = [];
    controller.addScreen(MainMenuScreenType.Skirmish, { onEnter: (params) => void left.push(params), onLeave: () => undefined });
    const person = (name: string, country: string, side: SideType, defeated: boolean) => ({ name, score: 5, color: '#ff0000', country: { name: country, side }, defeated, getUnitsBuilt: () => 4, getUnitsKilled: () => 1, getUnitsLost: () => 2 });
    const me = person('Me', 'French', SideType.GDI, isLost), foe = person('Foe', 'Russians', SideType.Nod, !isLost);
    const params: ScoreScreenParams = {
        game: { id: 'game', currentTime: 60000, gameOpts: { mapName: 'mp33u2.map', mapTitle: 'Paris Revisited' }, alliances: { getAllies: () => [] }, getNonNeutralPlayers: () => [me, foe] },
        localPlayer: me,
        singlePlayer: true,
        tournament: false,
        returnTo: { screenType: MainMenuScreenType.Skirmish, params: { room: 1 } },
        ...change,
    };
    const props = () => (pages[pages.length - 1].whole as any).props;
    return { controller, pages, lit, flags, screen: screen as any, params, left, props };
}

describe('result page', () => {
    test('victory: day breaks, the country lights up in the own colour, the button leads back to where the match was started', async () => {
        const { controller, pages, lit, flags, params, left, props } = setUp();
        await controller.goToScreenBlocking(MainMenuScreenType.Score, params);
        expect(props().summary.result).toBe(WolGameReportResult.Win);
        expect(look(pages[0])).toMatchObject({ daylight: 'morning' });
        await settle(() => lit.length > 0);
        expect(lit).toEqual([[{ id: 'fra', side: 'allied' }]]);
        expect(flags).toEqual([{ ...(pages[0].mark as object), nation: 'fra', colour: '#ff0000' }]);
        pages[0].primary!.onClick();
        await settle(() => left.length > 0);
        expect(left).toEqual([{ room: 1 }]);
    });

    test('defeat: it ends, and the country and the flag are those of the enemy', async () => {
        const { controller, pages, lit, flags, params } = setUp({}, true);
        await controller.goToScreenBlocking(MainMenuScreenType.Score, params);
        await settle(() => lit.length > 0);
        expect(look(pages[0])).toMatchObject({ daylight: 'dusk' });
        expect(lit).toEqual([[{ id: 'fra', side: 'soviet' }]]);
        expect(flags[0].nation).toBe('rus');
    });

    test('Esc goes on as well, so that nobody is stuck, but no arrow says that one could go back into the match', async () => {
        const { controller, pages, params, left } = setUp();
        await controller.goToScreenBlocking(MainMenuScreenType.Score, params);
        expect(pages[0].back!.label).toBeUndefined();
        pages[0].back!.onClick();
        await settle(() => left.length > 0);
        expect(left.length).toBe(1);
    });

    test('says that the match was recorded only when it was', async () => {
        for (const isRecorded of [true, false]) {
            const { controller, pages, params } = setUp({ recorded: Promise.resolve(isRecorded) });
            await controller.goToScreenBlocking(MainMenuScreenType.Score, params);
            await settle(() => pages.length > 1 || !isRecorded);
            expect(pages[pages.length - 1].tip).toBe(isRecorded ? 'TS:ScoreRecorded' : undefined);
        }
    });

    test('a recording can be watched once more and has neither victory nor defeat', async () => {
        let again = 0;
        const { controller, pages, params, props } = setUp({ localPlayer: undefined, watchAgain: () => again++ });
        await controller.goToScreenBlocking(MainMenuScreenType.Score, params);
        expect(props().summary.result).toBeUndefined();
        pages[0].second!.onClick();
        expect(again).toBe(1);
    });

    test('waits for the server, which has the last word', async () => {
        let report: WolGameReport | undefined;
        const { controller, pages, params, props } = setUp({ singlePlayer: false, tournament: true }, false, { getLastGameReport: () => report });
        await controller.goToScreenBlocking(MainMenuScreenType.Score, params);
        expect(pages[0].tip).toBe('GUI:GameResultWaiting');
        report = { gameId: 'game', duration: 1, players: [{ name: 'Me', resultType: WolGameReportResult.Loss, points: -4, rank: 2 }] } as WolGameReport;
        await settle(() => pages.length > 1);
        expect(pages[1].tip).toBeUndefined();
        expect(props().showsRank).toBe(true);
        expect(props().summary.points).toBe(-4);
        expect(props().summary.result).toBe(WolGameReportResult.Loss);
    });

    test('can be drawn again, and lets go of the finished match when the player moves on', async () => {
        const { controller, screen, pages, params } = setUp();
        await controller.goToScreenBlocking(MainMenuScreenType.Score, params);
        controller.rerenderCurrentScreen();
        await settle(() => pages.length > 1);
        expect(pages.length).toBe(2);
        expect(screen.params).toBe(params);
        await controller.goToScreenBlocking(MainMenuScreenType.Skirmish);
        await settle(() => screen.params === undefined);
        expect(screen.params).toBeUndefined();
    });
});

test('finds the country a place lies in', async () => {
    const outlines = await loadOutlines();
    for (const id of ['usa', 'fra', 'deu', 'gbr', 'lby', 'irq', 'rus', 'kor'] as const) {
        expect(landIn(outlines, seatOf(id))).toBe(id);
    }
    expect(landIn(outlines, { lon: 0, lat: -40 })).toBeUndefined();
    expect(landIn(outlines, { lon: 113, lat: -1 })).toBeUndefined();
});
