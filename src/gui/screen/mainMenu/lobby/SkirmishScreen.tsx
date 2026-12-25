import type { VirtualFile } from '@/data/vfs/VirtualFile';
import { MusicType } from '@/engine/sound/Music';
import { BotRegistry } from '@/game/ai/thirdpartbot/BotRegistry';
import { AiDifficulty, type AiPlayerInfo } from '@/game/gameopts/GameOpts';
import { Battlefield, lookAt } from '@/gui/screen/mainMenu/lobby/component/Battlefield';
import { BotBox } from '@/gui/screen/mainMenu/lobby/component/BotBox';
import { PlayersPlate } from '@/gui/screen/mainMenu/lobby/component/PlayersPlate';
import { RulesPlate } from '@/gui/screen/mainMenu/lobby/component/RulesPlate';
import { LobbyType, SlotOccupation } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import type { LobbyFormModel } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobbyForm';
import { PregameController, PregameMapSelectionResult } from '@/gui/screen/mainMenu/lobby/PregameController';
import { MainMenuRoute } from '@/gui/screen/mainMenu/MainMenuRoute';
import { MainMenuScreen } from '@/gui/screen/mainMenu/MainMenuScreen';
import { Plate } from '@/gui/shell/parts';
import type { ListedMap } from '@/gui/shell/world';
import type { GeneralOptions } from '@/gui/screen/options/GeneralOptions';
import type { WeatherMode } from '@/game/weather/WeatherMode';
import { StorageKey } from '@/LocalPrefs';
import { isNotNullOrUndefined } from '@/util/typeGuard';
import { MainMenuScreenType } from '../../ScreenType';

interface GameMode {
    id: number;
    label: string;
    mpDialogSettings: any;
}

interface GameModes {
    getAll(): GameMode[];
    getById(id: number): GameMode;
}

interface MapListEntry extends ListedMap {
    maxSlots: number;
    getFullMapTitle(strings: any): string;
}

interface MapList {
    getAll(): MapListEntry[];
    getByName(name: string): MapListEntry | undefined;
}

interface MapFileLoader {
    load(mapName: string): Promise<any>;
}

interface RootController {
    createGame(gameId: string, timestamp: number, gservUrl: string, username: string, gameOpts: any, singlePlayer: boolean, tournament: boolean, mapTransfer: boolean, privateGame: boolean, fallbackRoute: MainMenuRoute): void;
}

interface ErrorHandler {
    handle(error: any, message: string, onClose: () => void): void;
}

interface LocalPrefs {
    getItem(key: string): string | undefined;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

interface Rules {
    getMultiplayerCountries(): any[];
    getMultiplayerColors(): Map<number, any>;
    mpDialogSettings: any;
    general?: any;
}

/** So long the menu stands still while a map is read. After that the page says what it is waiting for. */
const PATIENCE_MS = 400;

export interface SkirmishParams {
    /** Opens the lobby with the mode against the dead switched on. */
    zombies?: boolean;
}
/** A match against the computer: who plays with whom, by which rules, and where. */
export class SkirmishScreen extends MainMenuScreen {
    declare public musicType: MusicType;

    private readonly playerName: string;
    /** Entered for a match against the dead. */
    private isHorde = false;
    private pregameController?: PregameController;
    private waiting?: ReturnType<typeof setTimeout>;
    /** The country that is looked at in an open list. */
    private country?: string;
    /** Whose opponent is looked for among the bots of the player. */
    private botSeat?: number;

    constructor(
        private readonly rootController: RootController,
        private readonly errorHandler: ErrorHandler,
        _messageBoxApi: unknown,
        private readonly strings: any,
        private readonly rules: Rules,
        private readonly mapFileLoader: MapFileLoader,
        private readonly mapList: MapList,
        private readonly gameModes: GameModes,
        private readonly localPrefs: LocalPrefs,
        private readonly generalOptions: GeneralOptions
    ) {
        super();
        this.playerName = this.strings.get('TS:PlayerNameLocal');
        this.musicType = MusicType.Intro;
    }

    onEnter(params?: SkirmishParams): void {
        this.isHorde = !!params?.zombies;
        this.country = this.botSeat = undefined;
        this.loadPersistedBots();
        this.pregameController = new PregameController(
            this.strings,
            this.rules,
            this.mapFileLoader,
            this.mapList,
            this.gameModes,
            this.localPrefs,
            this.playerName
        );
        void this.createGame();
    }

    onStack(): void {
        this.country = undefined;
    }

    async onUnstack(params?: PregameMapSelectionResult): Promise<void> {
        const controller = this.pregameController;
        if (params) {
            await controller?.applyMapSelection(params);
        }
        if (controller && this.pregameController === controller) {
            this.show();
        }
    }

    onLeave(): void {
        clearTimeout(this.waiting);
        this.pregameController = undefined;
        const debugRoot = (window as any).__ra2debug;
        if (debugRoot) {
            delete debugRoot.skirmishLobby;
        }
    }

    private async createGame(): Promise<void> {
        const controller = this.requirePregameController();
        clearTimeout(this.waiting);
        this.waiting = setTimeout(() => this.showWaiting(), PATIENCE_MS);
        try {
            await controller.initialize(this.isHorde);
        }
        catch (error) {
            if (this.pregameController === controller) {
                clearTimeout(this.waiting);
                this.handleError(
                    error,
                    (error as any)?.name === 'DownloadError'
                        ? this.strings.get('TXT_DOWNLOAD_FAILED')
                        : this.strings.get('WOL:MatchErrorCreatingGame')
                );
            }
            return;
        }

        // Bail out if the screen was left or re-entered during initialization
        if (this.pregameController === controller) {
            clearTimeout(this.waiting);
            this.show();
        }
    }

    private showWaiting(): void {
        this.controller.setPage({
            title: this.getTitle(this.isHorde),
            work: <Plate className="shell-pad">{this.strings.get('TS:MapLoading')}</Plate>,
            back: this.getWayBack(),
        });
    }

    /** Again after every change. */
    private show(): void {
        const { strings, controller, country, botSeat } = this, pregameController = this.requirePregameController(), gameOpts = pregameController.getGameOpts();
        const form = this.createForm(), map: ListedMap = this.mapList.getByName(gameOpts.mapName) ?? { fileName: gameOpts.mapName }, why = this.findObstacle();
        controller.setPage({
            title: this.getTitle(!!gameOpts.zombies),
            work: (<>
              <PlayersPlate form={form} onLook={(next) => this.change(() => (this.country = next))} onUpload={(seat) => this.change(() => (this.botSeat = seat))}/>
              <RulesPlate form={form}/>
              {botSeat !== undefined && <BotBox strings={strings} onClose={() => this.change(() => (this.botSeat = undefined))} onChange={(uploaded) => {
                    this.persistBots();
                    uploaded ? form.onSlotChange(SlotOccupation.Occupied, botSeat, AiDifficulty.Custom, uploaded) : this.show();
                }}/>}
            </>),
            side: <Battlefield form={form} world={controller.world} map={map} file={pregameController.getCurrentMapFile() as VirtualFile} mode={strings.get(this.gameModes.getById(gameOpts.gameMode).label)} isOfficial={gameOpts.mapOfficial} country={country} onChooseMap={() => this.chooseMap()}/>,
            primary: { label: strings.get('GUI:StartGame'), disabled: why !== undefined, why, onClick: () => this.handleStartGame() },
            ...lookAt(map, country),
            keys: [{ key: '↑ ↓ ← →', label: strings.get('TS:ShellChoose') }, { key: 'Enter', label: strings.get('TS:ShellConfirm') }, { key: 'Esc', label: strings.get('TS:ShellBack') }],
            back: this.getWayBack(),
        });
        this.syncDebugState(form);
    }

    private getTitle(isHorde: boolean): string {
        return this.strings.get(isHorde ? 'TS:HomeZombies' : 'TS:HomeSkirmish');
    }

    private change(modify: () => void): void {
        modify();
        // An open list closes when its page goes.
        if (this.pregameController?.isInitialized()) {
            this.show();
        }
    }

    private getWayBack(): { label: string; onClick(): void } {
        return { label: this.strings.get('GUI:MainMenu'), onClick: () => this.controller.goToScreen(MainMenuScreenType.Home) };
    }

    private createForm(): LobbyFormModel {
        const { generalOptions } = this, { weather } = generalOptions.graphics;
        return {
            ...this.requirePregameController().createLobbyFormProps({
                lobbyType: LobbyType.Singleplayer,
                activeSlotIndex: 0,
                onStateChange: () => this.show(),
            }),
            // Alone the weather of a match is the one of the option page, there it can be changed during the match as well.
            weather: weather.value,
            onSelectWeather: (value: WeatherMode) => {
                weather.value = value;
                this.localPrefs.setItem(StorageKey.Options, generalOptions.serialize());
                this.show();
            },
        };
    }

    private chooseMap(): void {
        const pregameController = this.requirePregameController();
        void this.controller.pushScreen(MainMenuScreenType.MapSelection, {
            lobbyType: LobbyType.Singleplayer,
            gameOpts: pregameController.getGameOpts(),
            usedSlots: () => pregameController.getUsedSlots(),
        });
    }

    /** Why the match cannot begin yet. */
    private findObstacle(): string | undefined {
        const pregameController = this.requirePregameController(), { aiPlayers, zombies } = pregameController.getGameOpts(), opponents = aiPlayers.filter(isNotNullOrUndefined);
        // Whoever only watches needs two who fight, against the dead one is enough.
        if (opponents.length < (pregameController.isHumanObserver() ? 2 : 1) - Number(!!zombies)) {
            return this.strings.get('TXT_NEED_AT_LEAST_TWO_PLAYERS');
        }
        if (!pregameController.meetsMinimumTeams()) {
            return this.strings.get('TXT_CANNOT_ALLY');
        }
        return opponents.some((ai) => ai.difficulty === AiDifficulty.Custom && !this.findUploadedBot(ai)) ? this.strings.get('TS:BotMissing') : undefined;
    }

    private handleStartGame(): void {
        const obstacle = this.findObstacle();
        if (obstacle) {
            this.controller.say(obstacle);
            return;
        }
        const gameId = '0';
        const timestamp = Date.now();
        const fallbackRoute = new MainMenuRoute(MainMenuScreenType.Skirmish, { zombies: !!this.requirePregameController().getGameOpts().zombies } satisfies SkirmishParams);
        this.rootController.createGame(gameId, timestamp, '', this.playerName, this.requirePregameController().getGameOpts(), true, false, false, false, fallbackRoute);
    }

    private findUploadedBot({ customBotId }: AiPlayerInfo): unknown {
        const registry = BotRegistry.getInstance();
        return customBotId ? registry.get(customBotId) : registry.getUploadedBots()[0];
    }

    private syncDebugState(form: LobbyFormModel): void {
        const debugRoot = ((window as any).__ra2debug ??= {});
        const { gameOpts, slotsInfo } = this.requirePregameController().getSnapshot();
        const { playerSlots, availablePlayerCountries, availablePlayerColors, availableStartPositions, teamsAllowed, teamsRequired, gameSpeed, credits, unitCount } = form;
        debugRoot.skirmishLobby = {
            gameOpts,
            slotsInfo,
            formModel: {
                playerSlots: JSON.parse(JSON.stringify(playerSlots)),
                availablePlayerCountries: [...availablePlayerCountries],
                availablePlayerColors: [...availablePlayerColors],
                availableStartPositions: [...availableStartPositions],
                teamsAllowed,
                teamsRequired,
                gameSpeed,
                credits,
                unitCount,
            },
            startGame: () => this.handleStartGame(),
        };
    }

    private handleError(error: any, message: string): void {
        this.errorHandler.handle(error, message, () => {
            this.controller?.goToScreen(MainMenuScreenType.Home);
        });
    }

    private requirePregameController(): PregameController {
        if (!this.pregameController) {
            throw new Error('Pregame controller is not initialized');
        }
        return this.pregameController;
    }

    private loadPersistedBots(): void {
        const data = this.localPrefs.getItem(StorageKey.UploadedBots);
        if (data) {
            BotRegistry.getInstance().loadPersistedBots(data);
        }
    }

    private persistBots(): void {
        this.localPrefs.setItem(StorageKey.UploadedBots, BotRegistry.getInstance().serializeUploadedBots());
    }
}
