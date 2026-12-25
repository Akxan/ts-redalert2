import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'bun:test';
import type { JsxElement } from '@/gui/jsx/jsx';
import { loadingTips, pickTips, tellTip, tipCommands } from '@/gui/screen/game/loadingScreen/LoadingTips';
import { arrangeByTeam, LoadingScreenHost, type LoadingPlayer } from '@/gui/screen/game/loadingScreen/LoadingScreenHost';
import type { LoadingScreenProps, PlayerInfo, Viewport } from '@/gui/screen/game/loadingScreen/LoadingScreen';
import { MpLoadingScreenApi } from '@/gui/screen/game/loadingScreen/MpLoadingScreenApi';
import { NetworkLoadingScreenApi } from '@/gui/screen/game/loadingScreen/NetworkLoadingScreenApi';
import { NO_TEAM_ID, OBS_COUNTRY_ID } from '@/game/gameopts/constants';
import { LoadInfoParser } from '@/network/gameopt/LoadInfoParser';
import { PlayerConnectionStatus } from '@/network/gamestate/PlayerConnectionStatus';
import { EventDispatcher } from '@/util/event';
import { FakeNetwork } from '../online/matchFixture';

const ROOT = path.resolve(import.meta.dir, '../../..');
const source = (file: string): string => readFileSync(path.join(ROOT, file), 'utf8');
const zh = JSON.parse(source('public/res/locale/zh-CN.json')) as Record<string, string>;
const en = JSON.parse(source('public/res/locale/en-US.json')) as Record<string, string>;

/** Always the same numbers between 0 and 1. */
function counter(): () => number {
    let n = 0;
    return () => (n = (n + 0.38) % 1);
}

describe('loading tips', () => {
    test('are different ones, and never more than there are', () => {
        const picked = pickTips(5, false, counter());
        expect(new Set(picked).size).toBe(5);
        expect(new Set(pickTips(999, false, counter())).size).toBe(loadingTips.length);
    });

    test('do not mention keys on a touch screen', () => {
        for (const key of pickTips(999, true, counter())) {
            expect(zh[key.toLowerCase()]).not.toMatch(/Ctrl|Shift|Alt|键/);
            expect(en[key.toLowerCase()]).not.toMatch(/\b(Ctrl|Shift|Alt|Press|key)\b/i);
        }
    });

    test('name the key itself wherever they are shown', () => {
        const strings = { get: (key: string, ...values: string[]) => values.reduce((text, value) => text.replace('%s', value), zh[key.toLowerCase()]) };
        for (const tip of loadingTips) {
            expect(tellTip(strings, tip)).not.toMatch(/%./);
        }
        expect(source('src/gui/shell/ShellFoot.tsx')).toContain('tellTip(strings, tip)');
    });

    test('exist in both languages, fit into two lines and leave a place for the key that the player can change', () => {
        for (const tip of loadingTips) {
            const key = tip.toLowerCase(), places = tipCommands[tip] ? ['%s', '%s'] : [];
            expect([key, typeof zh[key], typeof en[key]]).toEqual([key, 'string', 'string']);
            expect(zh[key].length).toBeLessThanOrEqual(48);
            expect(en[key].length).toBeLessThanOrEqual(110);
            expect((zh[key] + en[key]).match(/%./g) ?? []).toEqual(places);
        }
    });
});

test('all other texts of the menu, loading and score screens exist in both languages', () => {
    const files = [
        'src/gui/screen/game/loadingScreen/LoadingScreen.tsx',
        'src/gui/screen/game/loadingScreen/LoadingTips.tsx',
        'src/gui/screen/mainMenu/score/ResultPage.tsx',
        'src/gui/screen/mainMenu/score/resultWord.ts',
        'src/gui/screen/mainMenu/score/ScoreScreen.ts',
    ];
    const keys = files.flatMap(file => [...source(file).matchAll(/["'](TS:\w+)["']/g)].map(match => match[1].toLowerCase()));
    expect(keys.length).toBeGreaterThan(30);
    expect(keys.filter(key => !zh[key] || !en[key])).toEqual([]);
});

describe('order of the players', () => {
    const room = (...teams: (number | 'observer')[]): [PlayerInfo[], LoadingPlayer[]] => {
        const players = teams.map((team, i) => ({ name: `${i}`, countryId: team === 'observer' ? OBS_COUNTRY_ID : 0, colorId: i, teamId: team === 'observer' ? NO_TEAM_ID : team }));
        return [players.map(({ name, teamId, countryId }) => ({ name, status: PlayerConnectionStatus.Connected, loadPercent: 0, color: '#fff', team: teamId, country: countryId === OBS_COUNTRY_ID ? undefined : { name: 'French' } })), players];
    };
    const order = (infos: PlayerInfo[]): string => infos.map(({ name }) => name).join('');

    test('teams stand together and observers at the end', () => {
        expect(order(arrangeByTeam(...room(1, 0, 'observer', 1, 0)))).toBe('14032');
    });

    test('without teams it stays', () => {
        expect(order(arrangeByTeam(...room(1, NO_TEAM_ID, 'observer', 0)))).toBe('0123');
    });
});

describe('loading together with others', () => {
    const players: LoadingPlayer[] = [
        { name: 'Anna', countryId: 0, colorId: 0, teamId: NO_TEAM_ID },
        { name: 'Bo', countryId: 1, colorId: 1, teamId: NO_TEAM_ID },
    ];

    /** A page that only remembers what the loading screen was told to show. */
    class Page {
        shown?: LoadingScreenProps;
        objects = 0;
        readonly uiScene = {
            viewport: { x: 0, y: 0, width: 1512, height: 860 } as Viewport,
            add: () => void ++this.objects,
            remove: () => void --this.objects,
        };
        readonly host = new LoadingScreenHost({
            getMultiplayerColors: () => new Map(['#f00', '#00f'].map((color, i) => [i, { asHexString: () => color }] as const)),
            getMultiplayerCountries: () => [{ name: 'French' }, { name: 'Russians' }],
        }, { get: key => key }, this.uiScene, {
            render: ({ props, ref }: JsxElement) => {
                this.shown = props;
                (ref as (screen: unknown) => void)({
                    applyOptions: (change: (options: LoadingScreenProps) => void) => change(this.shown!),
                    updateViewport: (viewport: Viewport) => (this.shown!.viewport = viewport),
                });
                props.onShown();
                return [{ dispose: () => undefined }];
            },
        }, () => undefined);

        get rows(): string[] {
            return this.shown!.playerInfos.map(({ name, country, color, loadPercent, status }) => [name, country?.name, color, loadPercent, status].join(' '));
        }
    }

    test('in a network match everybody sees how far the others are, and whose line is broken', async () => {
        const net = new FakeNetwork(2, { delay: 10, jitter: 0 }), pages = [new Page(), new Page()];
        const apis = net.players.map(({ session }, i) => new NetworkLoadingScreenApi(pages[i].host, session, { get: (key) => key }));
        net.players.forEach(({ link }) => link.open());
        await Promise.all(apis.map((api, i) => api.start(players, 'Island', players[i].name)));
        net.run(300);
        expect(pages.map(({ shown }) => [shown!.mapName, shown!.playerName])).toEqual([['Island', 'Anna'], ['Island', 'Bo']]);
        apis[0].onLoadProgress(40.7);
        apis[1].onLoadProgress(12);
        apis[1].onLoadProgress(5);
        net.run(1000);
        for (const { rows } of pages) {
            expect(rows).toEqual(['Anna French #f00 40 Connected', 'Bo Russians #00f 12 Connected']);
        }
        net.players[1].link.break();
        net.run(1000);
        for (const { rows } of pages) {
            expect(rows).toEqual(['Anna French #f00 40 Connected', 'Bo Russians #00f 12 Lagging']);
        }
        net.players[1].link.open();
        net.run(1000);
        for (const { rows } of pages) {
            expect(rows).toEqual(['Anna French #f00 40 Connected', 'Bo Russians #00f 12 Connected']);
        }
        pages[0].uiScene.viewport = { x: 0, y: 0, width: 1024, height: 768 };
        apis[0].updateViewport();
        expect(pages[0].shown!.viewport.width).toBe(1024);
        apis[0].dispose();
        expect(pages[0].objects).toBe(0);
        apis[1].onLoadProgress(90);
        net.run(1000);
        expect(pages.map(({ rows }) => rows[1])).toEqual(['Bo Russians #00f 12 Connected', 'Bo Russians #00f 90 Connected']);
    });

    test('whoever is ready reads whom he still waits for and since when, and has a way out from the start', async () => {
        const net = new FakeNetwork(2, { delay: 10, jitter: 0 }), page = new Page(), [{ session, link }] = net.players;
        const strings = { get: (key: string, ...values: string[]) => [key, ...values].join('|') };
        const api = new NetworkLoadingScreenApi(page.host, session, strings, () => net.now);
        let tick = (): void => undefined;
        const known = globalThis.setInterval;
        globalThis.setInterval = ((handler: () => void) => void (tick = handler)) as unknown as typeof setInterval;
        link.open();
        net.players[1].link.open();
        try {
            await api.start(players, 'Island', 'Anna');
        }
        finally {
            globalThis.setInterval = known;
        }
        const read = (millis: number): string | undefined => {
            net.run(millis);
            tick();
            return page.shown!.note;
        };
        api.onNote('own');
        expect(read(60000)).toBe('own');
        api.onNote();
        api.onLoadProgress(100);
        expect(read(1000)).toBeUndefined();
        expect(read(94000)).toBe('TS:LoadingWaitFor|Bo|2:35');
        net.players[1].link.break();
        expect(read(1000)).toBeUndefined();
        api.dispose();
        expect(typeof page.shown!.onLeave).toBe('function');
    });

    test('online the first answer of the server brings the screen, and it is asked again and again', async () => {
        const page = new Page(), sent: number[] = [], onLoadInfo = new EventDispatcher<any, string>(), known = globalThis.setInterval;
        let asked = 0, open = true, askAgain = (): void => undefined;
        const server = { isOpen: () => open, onLoadInfo, requestLoadInfo: () => void ++asked, sendLoadedPercent: (percent: number) => void sent.push(percent) };
        const api = new MpLoadingScreenApi(page.host, server as any, new LoadInfoParser());
        globalThis.setInterval = ((handler: () => void) => void (askAgain = handler)) as unknown as typeof setInterval;
        try {
            await api.start(players, 'Island', 'Bo');
        }
        finally {
            globalThis.setInterval = known;
        }
        expect(page.shown).toBeUndefined();
        onLoadInfo.dispatch(server, 'Bo,1,20,35,0,Anna,1,60,40,0,Stranger,1,5,40,0');
        expect(page.rows).toEqual(['Bo Russians #00f 20 1', 'Anna French #f00 60 1']);
        for (const percent of [21.2, 21.9, 20, 22]) {
            api.onLoadProgress(percent);
        }
        expect(sent).toEqual([21, 22]);
        askAgain();
        expect(asked).toBe(2);
        open = false;
        askAgain();
        expect([asked, page.objects]).toEqual([2, 0]);
        onLoadInfo.dispatch(server, 'Bo,1,99,35,0');
        expect(page.rows[0]).toContain(' 20 ');
    });

    test('without a connection to the server the own progress is shown', async () => {
        const page = new Page(), api = new MpLoadingScreenApi(page.host, undefined, new LoadInfoParser());
        await api.start(players, 'Island', 'Bo');
        api.onLoadProgress(33.3);
        expect(page.rows).toEqual(['Anna French #f00 0 Connected', 'Bo Russians #00f 33 Connected']);
        api.dispose();
        expect(page.objects).toBe(0);
    });
});
