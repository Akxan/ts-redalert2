import { describe, expect, test } from 'bun:test';
import atlas from '@/gui/screen/game/component/hud/icons/iconAtlas.json';
import { collectOwners, listIcons } from '@/tools/panel/iconCatalog';
import { CHATTER, PanelNews } from '@/tools/panel/PanelNews';

const [first, second, third, fourth] = atlas.names;
const strings = { has: (key: string) => key.startsWith('NAME:'), get: (key: string) => ` ${key.slice(5)} ` };
const item = (cameo: string, uiName: string, cost?: number) => ({ cameo: `${cameo}icon`, target: { rules: { uiName, cost } } });

describe('icons of the command panel', () => {
    test('the build list comes tab by tab, everything else after it', () => {
        const groups = listIcons([{ items: [item(first, 'NAME:Works', 800)] }, { items: [] }, { items: [item(second, 'NAME:Soldier', 200)] }, { items: [] }],
            [{ cameo: `${third}icon`, uiName: 'NAME:Other' }], strings);
        expect(groups.map(({ title, entries }) => [title, ...entries.map(({ name }) => name)])).toEqual([
            ['TS:PanelStructures', 'Works'], ['TS:PanelInfantry', 'Soldier'], ['TS:PanelOthers', 'Other'],
        ]);
        expect(groups[0].entries[0].cost).toBe(800);
        expect(groups[0].entries[0].rules).toBeDefined();
        expect(groups[2].entries[0].rules).toBeUndefined();
    });

    test('no icon is shown twice', () => {
        const groups = listIcons([{ items: [item(first, 'NAME:A'), item(first, 'NAME:B')] }], [{ cameo: `${first}icon` }, { cameo: `${second}icon` }, { cameo: `${second}icon`, uiName: 'NAME:Late' }], strings);
        expect(groups.flatMap(({ entries }) => entries.map(({ name }) => name))).toEqual(['A', second]);
    });

    test('what has no icon of ours is left out', () => {
        expect(listIcons([{ items: [item('nosuchthing', 'NAME:A')] }], [], strings)).toEqual([]);
    });

    test('the owner that can be built gives an icon its name', () => {
        const objects = [{ name: 'CAMPAIGN', uiName: 'NAME:Campaign', techLevel: -1 }, { name: 'TANK', uiName: 'NAME:Tank', cost: 700, techLevel: 2 }, { name: 'ROCK', techLevel: 1 }];
        const owners = collectOwners(objects, ({ name }) => name === 'ROCK' ? undefined : `${fourth}icon`, [{ uiName: 'NAME:Storm', sidebarImage: `${third}icon` }]);
        expect(owners.map(({ uiName }) => uiName)).toEqual(['NAME:Storm', 'NAME:Tank', 'NAME:Campaign']);
        expect(listIcons([], owners, strings)[0].entries.map(({ name }) => name)).toEqual(['Storm', 'Tank']);
    });
});

describe('news of the panel', () => {
    function listen() {
        const lines: string[] = [];
        const add = (text: string, color: string) => void lines.push(`${text} ${color}`);
        return { lines, news: new PanelNews({ addSystemMessage: add, addChatMessage: add } as any, (key) => key === 'TS:PanelNewsBuilt' ? 'ready: #1' : key, () => 'blue') };
    }

    test('goes round, with the colours of the players', () => {
        const { lines, news } = listen();
        for (let i = 0; i < 7 * (CHATTER.length + 1); i++) {
            news.update(1);
        }
        expect(lines.length).toBeGreaterThan(CHATTER.length);
        expect(lines.slice(0, CHATTER.length)).toEqual(CHATTER.map(({ key, color }) => `${key} ${color ?? 'blue'}`));
    });

    test('a report names the thing and is not pushed away at once', () => {
        const { lines, news } = listen();
        news.update(1);
        news.report('TS:PanelNewsBuilt', 'Works');
        news.update(1);
        expect(lines).toEqual(['ready: Works blue']);
    });
});
