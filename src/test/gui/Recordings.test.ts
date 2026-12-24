import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { MainMenuScreenType, ScreenType } from '@/gui/screen/ScreenType';
import { Replay } from '@/network/gamestate/Replay';

const outside = globalThis as any;
const before = { document: outside.document, window: outside.window };
let input: any;
outside.window ??= {};
const { ReplaySelScreen } = await import('@/gui/screen/replay/ReplaySelScreen');

beforeAll(() => {
    outside.document = {
        body: { appendChild: () => undefined, removeChild: () => undefined },
        createElement: () => (input = Object.assign(new EventTarget(), { value: '', files: [] as unknown[], setAttribute: () => undefined })),
    };
});
afterAll(() => {
    for (const [name, value] of Object.entries(before)) {
        if (value === undefined) {
            delete outside[name];
        }
        else {
            outside[name] = value;
        }
    }
});

const recording = (id: string) => ({ id, name: 'Match ' + id, timestamp: 1, keep: true });
const settle = () => new Promise(resolve => setTimeout(resolve, 5));

describe('list of recordings', () => {
    let stored: ReturnType<typeof recording>[], shown: any, buttons: any[], opened: unknown[], screen: InstanceType<typeof ReplaySelScreen>;
    const press = async (label: string) => {
        await buttons.find(button => button.label === label).onClick();
        await settle();
    };
    beforeEach(() => {
        stored = ['a', 'b', 'c', 'd'].map(recording);
        opened = [];
        const store = {
            loadList: async () => [...stored],
            deleteReplay: async ({ id }: { id: string }) => void (stored = stored.filter(entry => entry.id !== id)),
            importReplay: async () => void (stored = [recording('new'), ...stored]),
            // Nobody waits for the details here.
            loadSerializedReplay: () => new Promise<string>(() => undefined),
            loadReplay: async ({ id }: { id: string }) => 'recording ' + id,
        };
        const renderer = {
            render: ({ props }: any) => {
                shown = props.props;
                props.innerRef({ applyOptions: (change: (options: any) => void) => change(shown) });
                return [{}];
            },
        };
        const rootController = { goToScreen: (type: ScreenType, params: unknown) => void opened.push([type, params]) };
        screen = new ReplaySelScreen('1', '2', undefined, undefined, rootController, { get: (key: string) => key }, renderer, undefined,
            { confirm: async () => true, show: () => undefined, destroy: () => undefined }, store as any);
        screen.setController({
            setSidebarButtons: (list: any[]) => void (buttons = list), showSidebarButtons: () => undefined, hideSidebarButtons: async () => undefined,
            setMainComponent: () => undefined, toggleMainVideo: () => undefined, goToScreen: (type: MainMenuScreenType) => void opened.push(type),
        } as any);
    });
    const chosen = () => shown.selectedReplay?.id;

    test('begins with the newest, or with the one that was just watched', async () => {
        await screen.onEnter();
        expect(chosen()).toBe('a');
        await screen.onLeave();
        (screen as any).selectedReplay = undefined;
        await screen.onEnter({ replayId: 'c' });
        expect(chosen()).toBe('c');
    });
    test('a window of another size does not change the choice', async () => {
        await screen.onEnter({ replayId: 'c' });
        shown.onSelectReplay(stored[1]);
        await screen.onLeave();
        await screen.onEnter({ replayId: 'c' });
        expect(chosen()).toBe('b');
    });
    test('the neighbour is chosen after deleting, so that several can go one after the other', async () => {
        await screen.onEnter({ replayId: 'c' });
        const seen: unknown[] = [];
        for (let i = 0; i < 4; i++) {
            await press('GUI:DeleteReplay');
            seen.push(chosen());
        }
        expect(seen).toEqual(['d', 'b', 'a', undefined]);
        expect(buttons.find(button => button.label === 'GUI:DeleteReplay').disabled).toBe(true);
    });
    test('an imported one is chosen, and the same file can be taken again', async () => {
        await screen.onEnter();
        input.value = 'C:\\fakepath\\match.rpl';
        input.files = [{ name: 'match.rpl' }];
        input.dispatchEvent(new Event('change'));
        await settle();
        expect(chosen()).toBe('new');
        expect(input.value).toBe('');
    });
    test('a recording knows the way back to its place in the list', async () => {
        const parseHeader = Replay.prototype.parseHeader;
        Replay.prototype.parseHeader = async () => ({ engineVersion: '1', modHash: '2' }) as any;
        try {
            (screen as any).replayManager.loadSerializedReplay = async () => '';
            (screen as any).loadReplayDetails = () => undefined;
            await screen.onEnter({ replayId: 'c' });
            await press('GUI:LoadReplay');
        }
        finally {
            Replay.prototype.parseHeader = parseHeader;
        }
        expect(opened.splice(0)).toEqual([[ScreenType.Replay, { replay: 'recording c', returnTo: { screenType: MainMenuScreenType.ReplaySelection, params: { replayId: 'c' } } }]]);
        // Coming from there, the list is the only page: "back" must not lead into an empty menu.
        await press('GUI:Back');
        expect(opened).toEqual([MainMenuScreenType.Home]);
    });
});
