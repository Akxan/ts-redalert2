import type { Rules } from '@/game/rules/Rules';
import { GameSpeed } from '@/game/GameSpeed';
import { OBS_COUNTRY_ID, aiUiNames } from '@/game/gameopts/constants';
import { isHumanPlayerInfo, type AiPlayerInfo, type GameOpts, type HumanPlayerInfo } from '@/game/gameopts/GameOpts';
import { GameOptRandomGen } from '@/game/gameopts/GameOptRandomGen';
import { Parser } from '@/network/gameopt/Parser';
import { Replay, type ReplayHeader } from '@/network/gamestate/Replay';
import { isNotNullOrUndefined } from '@/util/typeGuard';
export interface ReplayPlayer {
    name: string;
    colour?: string;
    /** Name of the country in the rules, for its flag. */
    nation?: string;
    /** Its name as key of the texts. */
    nationName?: string;
    isAi: boolean;
}
/** What stands in a recording about its match. The older it is, the less can be read. */
export interface ReplayDetails extends Pick<ReplayHeader, 'engineVersion' | 'modHash' | 'gameId' | 'gameTimestamp'> {
    /** When the match was played. */
    playedAt?: Date;
    seconds?: number;
    opts?: GameOpts;
}
/** Reads what a page wants to know, without the orders of the players: a long match has very many of them. */
export async function readReplay(data: string | Blob): Promise<ReplayDetails> {
    const text = typeof data === 'string' ? data : await data.text(), header = await new Replay().parseHeader(text), { engineVersion, modHash, gameId, gameTimestamp } = header;
    // Some count in seconds.
    const details: ReplayDetails = { engineVersion, modHash, gameId, gameTimestamp, playedAt: gameTimestamp ? new Date(gameTimestamp * (String(gameTimestamp).length < 13 ? 1000 : 1)) : undefined };
    try {
        let ticks: number | undefined;
        if (header.replayVersion === undefined) {
            // Only old recordings of this game itself look like that.
            const replay = new Replay();
            replay.unserialize(text);
            details.opts = replay.gameOpts;
            ticks = replay.endTick;
        }
        else {
            details.opts = new Parser().parseOptions(header.gameOptsSerialized) as GameOpts;
            ticks = Number(/^END (\d+)/m.exec(text.slice(text.lastIndexOf('\nEND ') + 1))?.[1] ?? NaN);
        }
        details.seconds = Number.isFinite(ticks) ? Math.floor(ticks / GameSpeed.BASE_TICKS_PER_SECOND) : undefined;
    }
    catch (error) {
        console.warn('A recording could not be read completely', error);
    }
    return details;
}
type PlayerInfo = HumanPlayerInfo | AiPlayerInfo;
const playersOf = ({ humanPlayers, aiPlayers }: GameOpts): PlayerInfo[] => [...humanPlayers, ...aiPlayers].filter(isNotNullOrUndefined);
/**
 * Who has played, and where each of them began. What was left to chance is drawn again: the same numbers give the same result as in the match.
 * @param starts Start places of the map, as soon as it is there
 */
export function readPlayers({ gameId, gameTimestamp, opts }: ReplayDetails, rules: Pick<Rules, 'getMultiplayerColors' | 'getMultiplayerCountries'>, getName: (key: string) => string, starts?: readonly unknown[]): { players: ReplayPlayer[]; starts: (ReplayPlayer | undefined)[] } {
    if (!opts) {
        return { players: [], starts: [] };
    }
    const colours = [...rules.getMultiplayerColors().values()], countries = rules.getMultiplayerCountries(), places: (ReplayPlayer | undefined)[] = [], random = GameOptRandomGen.factory(gameId, gameTimestamp);
    const drawn = <T>(draw: () => Map<PlayerInfo, T>): Map<PlayerInfo, T> => {
        try {
            return draw();
        }
        catch (error) {
            console.warn('The lots of a recording could not be drawn again', error);
            return new Map();
        }
    };
    // In this order, like at the beginning of a match.
    const drawnColours = drawn(() => random.generateColors(opts)), drawnCountries = drawn(() => random.generateCountries(opts, rules)), drawnStarts = drawn(() => (starts?.length ? random.generateStartLocations(opts, starts as never) : new Map()));
    const players = playersOf(opts).filter(({ countryId }) => countryId !== OBS_COUNTRY_ID).map((info): ReplayPlayer => {
        const country = countries[drawnCountries.get(info) ?? info.countryId], isAi = !isHumanPlayerInfo(info);
        const player = {
            name: isAi ? getName(aiUiNames.get((info as AiPlayerInfo).difficulty) ?? 'GUI:AINormal') : (info as HumanPlayerInfo).name,
            colour: colours[drawnColours.get(info) ?? info.colorId]?.asHexString(), nation: country?.name, nationName: country?.uiName, isAi,
        };
        const start = drawnStarts.get(info) ?? info.startPos;
        if (start >= 0) {
            places[start] = player;
        }
        return player;
    });
    return { players, starts: places };
}
