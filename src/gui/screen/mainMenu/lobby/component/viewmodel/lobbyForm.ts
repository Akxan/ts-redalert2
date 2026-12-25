import type { AiDifficulty } from '@/game/gameopts/GameOpts';
import type { ZombieOpts } from '@/game/horde/zombieOpts';
import type { WeatherMode } from '@/game/weather/WeatherMode';
import type { LobbyType, PlayerStatus, SlotAction, SlotOccupation, SlotType } from './lobby';
interface Strings {
    get(key: string, ...args: unknown[]): string;
}
/** One line in the table of the players. */
export interface PlayerSlot {
    occupation: SlotOccupation;
    type?: SlotType;
    name?: string;
    aiDifficulty?: AiDifficulty;
    customBotId?: string;
    /** Name in the rules. */
    country: string;
    /** As `#rrggbb`, empty when it is drawn by lot. */
    color: string;
    /** Beginning with 0. */
    startPos: number;
    team: number;
    status?: PlayerStatus;
    /** Delay in ms, in a room. */
    ping?: number;
}
export interface PlayerColor {
    /** Name in the rules. */
    name: string;
    code: string;
}
/** Everything that can be set up before a match, alone and in a room. `PregameController.createLobbyFormProps` makes it, a room changes what is different there. */
export interface LobbyFormModel {
    strings: Strings;
    lobbyType: LobbyType;
    /** Limits of the sliders. */
    mpDialogSettings: { minMoney: number; maxMoney: number; moneyIncrement: number; minUnitCount: number; maxUnitCount: number };
    mapTitle: string;
    /** Start places of the map. */
    maxSlots: number;
    /** Eight of them. Where the map has no place for anybody there is none. */
    playerSlots: readonly (PlayerSlot | undefined)[];
    /** The seat of the player who looks at it, -1 while nothing can be changed. */
    activeSlotIndex: number;
    countryUiNames: ReadonlyMap<string, string>;
    countryUiTooltips: ReadonlyMap<string, string>;
    availablePlayerCountries: readonly string[];
    /** Colours nobody has yet. */
    availablePlayerColors: readonly string[];
    /** All of them. */
    playerColors: readonly PlayerColor[];
    /** Start places nobody has yet. */
    availableStartPositions: readonly number[];
    availableAiNames: ReadonlyMap<string, string>;
    teamsAllowed: boolean;
    teamsRequired: boolean;
    maxTeams: number;
    shortGame: boolean;
    mcvRepacks: boolean;
    cratesAppear: boolean;
    superWeapons: boolean;
    buildOffAlly: boolean;
    /** The host chooses teams and start places for everybody. */
    hostTeams?: boolean;
    destroyableBridges: boolean;
    multiEngineer: boolean;
    multiEngineerCount?: number;
    noDogEngiKills: boolean;
    burningTrees: boolean;
    breakableTerrain: boolean;
    conduction: boolean;
    /** Undefined in a recording from before. */
    weather?: WeatherMode;
    /** All together against the dead. */
    zombies?: ZombieOpts;
    gameSpeed: number;
    credits: number;
    unitCount: number;
    onCountrySelect(country: string, slotIndex: number): void;
    onColorSelect(color: string, slotIndex: number): void;
    onStartPosSelect(startPos: number, slotIndex: number): void;
    onTeamSelect(team: number, slotIndex: number): void;
    onSlotChange(occupation: SlotOccupation, slotIndex: number, aiDifficulty?: AiDifficulty, customBotId?: string): void;
    onToggleShortGame(isOn: boolean): void;
    onToggleMcvRepacks(isOn: boolean): void;
    onToggleCratesAppear(isOn: boolean): void;
    onToggleSuperWeapons(isOn: boolean): void;
    onToggleBuildOffAlly(isOn: boolean): void;
    onToggleHostTeams(isOn: boolean): void;
    onToggleDestroyableBridges(isOn: boolean): void;
    onToggleMultiEngineer(isOn: boolean): void;
    onToggleNoDogEngiKills(isOn: boolean): void;
    onToggleBurningTrees(isOn: boolean): void;
    onToggleBreakableTerrain(isOn: boolean): void;
    onToggleConduction(isOn: boolean): void;
    onSelectWeather(weather: WeatherMode): void;
    onToggleZombies(isOn: boolean): void;
    onChangeZombies(value: ZombieOpts): void;
    onChangeGameSpeed(value: number): void;
    onChangeCredits(value: number): void;
    onChangeUnitCount(value: number): void;
    /** Of a room with several people: one cannot simply open the seat somebody sits on. */
    getSlotActions?(slotIndex: number): SlotAction[];
}
