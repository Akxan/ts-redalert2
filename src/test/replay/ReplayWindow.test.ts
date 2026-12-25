import { expect, spyOn, test } from 'bun:test';
import { ReplayScreen } from '@/gui/screen/replay/ReplayScreen';
import { ReplayTurnManager } from '@/network/gamestate/ReplayTurnManager';
import { EventDispatcher } from '@/util/event';

test('a window that changes its size while a recording is loaded does not double the buttons', () => {
    const screen = new (ReplayScreen as any)(), shown: any[] = [], messageList = {};
    const createHud = () => {
        const clicks = new EventDispatcher<any, any>();
        return { clicks, onCommandBarButtonClick: clicks.asEvent(), setMinimap() { }, destroy() { } };
    };
    const countListeners = (hud: any): number => {
        let heard = 0;
        screen.sound = { play: () => heard++ };
        hud.clicks.dispatch(hud, undefined);
        return heard;
    };
    Object.assign(screen, {
        hud: createHud(), hudFactory: { create: createHud, setSidebarModel() { }, setViewport() { } }, messageList, viewport: { value: {} }, worldView: { handleViewportChange() { } },
        uiScene: { add: (hud: any) => shown.push(hud), remove() { } },
    });
    screen.onViewportChange();
    expect([shown, countListeners(screen.hud)]).toEqual([[], 0]);
    screen.playerUi = { handleHudChange() { } };
    screen.onViewportChange();
    expect([shown, countListeners(screen.hud)]).toEqual([[screen.hud], 1]);
});
test('a recording that no longer shows what has happened says so in one quiet line', () => {
    const screen = new (ReplayScreen as any)(), lines: any[] = [], warn = spyOn(console, 'warn').mockImplementation(() => { });
    const watch = (hash: number) => {
        const game = { currentTick: 0, speed: { value: 1 }, desiredSpeed: { onChange: { subscribe() { } } }, update() { this.currentTick++; }, getHash: () => hash };
        const turns = new ReplayTurnManager(game, { finishedTick: 700, hashCheckpoints: [{ tick: 300, hash: 1 }, { tick: 600, hash: 1 }] }, {});
        screen.strings = { get: (key: string) => key };
        screen.watchCourse(turns, { addSystemMessage: (...line: any[]) => lines.push(line.slice(0, 2)) });
        turns.init();
        while (turns.doGameTurn(0)) { }
    };
    try {
        watch(1);
        expect(lines).toEqual([]);
        watch(2);
        expect(lines).toEqual([['TS:ReplayDiverged', 'grey']]);
    }
    finally {
        warn.mockRestore();
    }
});
