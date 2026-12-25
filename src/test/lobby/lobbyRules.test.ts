import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { lobbyRules } from '@/gui/screen/mainMenu/lobby/component/lobbyRules';
import { LobbyType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import { openLobby } from './smallLobby';
const read = (path: string): string => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
describe('rules of a match', () => {
    test('every lamp switches its own rule and no other one', async () => {
        const { form, pregame } = await openLobby(), all = (): boolean[] => lobbyRules.map((rule) => rule.isOn(form()));
        lobbyRules.forEach((rule, i) => {
            const before = all();
            rule.set(form(), !before[i]);
            expect([rule.label, all()]).toEqual([rule.label, before.map((isOn, k) => (k === i ? !isOn : isOn))]);
        });
        expect(pregame.getGameOpts()).toMatchObject({ gameSpeed: form().gameSpeed, credits: form().credits });
    });
    test('who chooses teams for whom is a question only in a room', async () => {
        const { form } = await openLobby(), offered = (lobbyType: LobbyType): string[] => lobbyRules.filter(({ isOffered }) => isOffered?.({ ...form(), lobbyType }) ?? true).map(({ label }) => label);
        expect(offered(LobbyType.Singleplayer)).toHaveLength(12);
        expect(offered(LobbyType.MultiplayerHost)).toEqual([...offered(LobbyType.Singleplayer), 'GUI:HostTeams']);
    });
    test('no rule that can be switched is missing on the page', () => {
        const switches = [...read('src/gui/screen/mainMenu/lobby/PregameController.ts').matchAll(/^\s+(onToggle\w+):/gm)].map(([, name]) => name), list = read('src/gui/screen/mainMenu/lobby/component/lobbyRules.ts');
        expect(switches.length).toBeGreaterThan(8);
        expect(switches.filter((name) => !list.includes(`form.${name}(`))).toEqual([]);
    });
    test('every rule of this game has its words in both languages', () => {
        const own = lobbyRules.flatMap(({ label, hint }) => [label, hint]).filter((key) => key.startsWith('TS:'));
        for (const language of ['zh-CN', 'en-US']) {
            const words = JSON.parse(read(`public/res/locale/${language}.json`));
            expect(own.filter((key) => !words[key.toLowerCase()])).toEqual([]);
        }
    });
});
