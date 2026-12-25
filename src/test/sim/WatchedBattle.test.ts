import { describe, expect, test } from "bun:test";
import { Game, GameStatus } from "@/game/Game";
import { OBS_COUNTRY_ID } from "@/game/gameopts/constants";

/** Whether a battle goes on, by who fights and which countries the people have. */
function goesOn(countryIds: number[], hostile: { isAi: boolean }[][]): boolean {
    const game = Object.assign(Object.create(Game.prototype), {
        gameOpts: { humanPlayers: countryIds.map((countryId) => ({ countryId })), aiPlayers: [{}, {}] },
        playerList: { getCombatants: () => [] },
        alliances: { getHostilePlayers: () => hostile.map(([first, second]) => ({ first, second })) },
        status: GameStatus.Started,
        _onEnd: { dispatch: () => { } },
    }) as Game;
    game.checkGameEndConditions();
    return game.status === GameStatus.Started;
}

describe("a battle of computer players", () => {
    const human = { isAi: false }, computer = { isAi: true };

    test("ends with the last human in it", () => {
        expect(goesOn([0, OBS_COUNTRY_ID], [[human, computer], [computer, computer]])).toBe(true);
        expect(goesOn([0, OBS_COUNTRY_ID], [[computer, computer]])).toBe(false);
    });

    test("goes on until one side has won when all people only watch", () => {
        expect(goesOn([OBS_COUNTRY_ID, OBS_COUNTRY_ID], [[computer, computer]])).toBe(true);
        expect(goesOn([OBS_COUNTRY_ID, OBS_COUNTRY_ID], [])).toBe(false);
    });
});
