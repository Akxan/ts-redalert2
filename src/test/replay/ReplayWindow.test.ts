import { expect, test } from 'bun:test';
import { ReplayScreen } from '@/gui/screen/replay/ReplayScreen';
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
