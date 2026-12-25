import type { ZombieOpts } from '@/game/horde/zombieOpts';
import { AllianceStatus } from '@/game/Alliances';
import { aiUiNames } from '@/game/gameopts/constants';
import type { WeatherMode } from '@/game/weather/WeatherMode';
import type { MatchSession } from '@/network/online/MatchSession';
import { describeConnections, type ConnectionInfo } from './describeConnections';
export interface DiploPlayer {
    readonly name: string;
    readonly color: { asHexString(): string };
    readonly country?: { readonly name: string };
    readonly isAi: boolean;
    readonly isHorde?: boolean;
    readonly isObserver?: boolean;
    readonly defeated: boolean;
    readonly aiDifficulty?: any;
    getUnitsKilled(): number;
    isCombatant(): boolean;
}
interface DiploAlliance {
    readonly status: AllianceStatus;
    readonly players: { readonly first: DiploPlayer; readonly second: DiploPlayer };
}
/** What the page with the players reads from a match. */
export interface DiploGame {
    readonly gameOpts: {
        readonly mapName?: string;
        readonly mapTitle: string;
        readonly gameMode: any;
        readonly shortGame: boolean;
        readonly cratesAppear: boolean;
        readonly superWeapons: boolean;
        readonly destroyableBridges: boolean;
        readonly multiEngineer: boolean;
        readonly noDogEngiKills: boolean;
        readonly burningTrees?: boolean;
        readonly breakableTerrain?: boolean;
        readonly zombies?: ZombieOpts;
        readonly conduction?: boolean;
    };
    /** Missing in recordings from before, where every display makes its own. */
    readonly weather?: { readonly mode: WeatherMode };
    readonly rules: {
        readonly mpDialogSettings: { readonly alliesAllowed: boolean; readonly allyChangeAllowed: boolean };
        getMultiplayerCountries(): readonly { readonly name: string; readonly uiName: string }[];
    };
    readonly alliances: {
        filterByPlayer(player: any): readonly DiploAlliance[];
        canRequestAlliance(player: any): boolean;
        canFormAlliance(player1: any, player2: any): boolean;
    };
    getNonNeutralPlayers(): readonly DiploPlayer[];
}
/** How one stands to another player: nothing, asked by oneself, asked by the other, allied. */
export type Alliance = 'none' | 'asked' | 'offered' | 'formed';
export interface AllianceCell {
    state: Alliance;
    /** Key of the reason why it cannot be changed now. */
    why?: string;
}
export interface DiploRow {
    player: DiploPlayer;
    /** Key of the name of a computer player, or the name of a person. */
    name: { text?: string; key?: string };
    colour: string;
    /** Name of the country in the rules, and the key of the word for it. */
    country?: { name: string; key?: string };
    isOwn: boolean;
    alliance?: AllianceCell;
    /** Whether his messages are shown. Only for other people in a match over the network. */
    isHeard?: boolean;
    line?: ConnectionInfo;
    /** Only watches from the beginning: he has nothing to count. */
    kills?: number;
}
export interface DiploSource {
    game: DiploGame;
    /** Nobody in a recording. */
    localPlayer?: DiploPlayer;
    isSinglePlayer: boolean;
    matchSession?: Pick<MatchSession, 'descriptor' | 'players'>;
    mutedPlayers: ReadonlySet<string>;
}
/** Somebody who has only come to watch has no allies. */
export const canAlly = (player: DiploPlayer | undefined): player is DiploPlayer => !!player && (!player.isObserver || player.defeated);
function describeAlliance({ game: { alliances, rules: { mpDialogSettings: { alliesAllowed, allyChangeAllowed } } }, isSinglePlayer }: DiploSource, own: DiploPlayer, other: DiploPlayer): AllianceCell {
    const alliance = alliances.filterByPlayer(own).find(({ players }) => players.first === other || players.second === other);
    const state: Alliance = !alliance ? 'none' : alliance.status === AllianceStatus.Formed ? 'formed' : alliance.players.first === own ? 'asked' : 'offered';
    const why = isSinglePlayer ? 'TS:MatchAllyAlone'
        : !alliesAllowed || !allyChangeAllowed ? 'TS:MatchAllyFixed'
            : other.isAi ? 'TS:MatchAllyAi'
                : !other.isCombatant() || !alliances.canRequestAlliance(other) || own.defeated ? 'TS:MatchAllyOut'
                    // An alliance can always be left, and a question taken back.
                    : (state === 'none' || state === 'offered') && !alliances.canFormAlliance(own, other) ? 'TS:MatchAllyLast' : undefined;
    return { state, why };
}
/** One row for every player, the own one first. */
export function describePlayers(source: DiploSource): DiploRow[] {
    const { game, localPlayer, isSinglePlayer, matchSession, mutedPlayers } = source;
    const lines = matchSession && describeConnections(matchSession), countries = game.rules.getMultiplayerCountries();
    const others = game.getNonNeutralPlayers().filter((player) => player !== localPlayer);
    return [...(localPlayer ? [localPlayer] : []), ...others].map((player) => {
        const isOwn = player === localPlayer, { country } = player;
        return {
            player, isOwn,
            name: player.isHorde ? { key: 'TS:Zombies' } : player.isAi ? { key: aiUiNames.get(player.aiDifficulty) ?? 'GUI:AIDummy' } : { text: player.name },
            colour: player.color.asHexString(),
            country: country && !player.isHorde && { name: country.name, key: countries.find(({ name }) => name === country.name)?.uiName },
            alliance: !isOwn && canAlly(localPlayer) && canAlly(player) ? describeAlliance(source, localPlayer, player) : undefined,
            isHeard: !isOwn && !isSinglePlayer && !player.isAi ? !mutedPlayers.has(player.name) : undefined,
            line: lines?.find(({ name }) => name === player.name),
            kills: canAlly(player) ? player.getUnitsKilled() : undefined,
        };
    });
}
