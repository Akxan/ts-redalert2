import { createHudSample } from '@/gui/screen/game/component/hud/createHudSample';
import { tellRehearsal } from '@/gui/screen/game/loadingScreen/tellRehearsal';
import { EntryGuard, PROOF_MILLIS } from '@/performance/quality/EntryGuard';
import { RootScreen } from '@/gui/screen/RootScreen';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { ScreenType, MainMenuScreenType } from '@/gui/screen/ScreenType';
import { hearOut, MatchCurtain } from '@/gui/screen/MatchCurtain';
import type { ScoreScreenParams } from '@/gui/screen/mainMenu/score/ScoreScreen';
import { resultWord } from '@/gui/screen/mainMenu/score/resultWord';
import { WolGameReportResult } from '@/network/WolGameReport';
import { summarizeScore } from '@/gui/screen/mainMenu/score/scoreSummary';
import { GameStatus } from '@/game/Game';
import { ActionFactory } from '@/game/action/ActionFactory';
import { ActionQueue } from '@/game/action/ActionQueue';
import { DevToolsApi } from '@/tools/DevToolsApi';
import { GameAnimationLoop } from '@/engine/GameAnimationLoop';
import { SoundHandler } from '@/gui/screen/game/SoundHandler';
import { HordeNotices } from '@/gui/screen/game/HordeNotices';
import { BreachLesson } from './BreachLesson';
import { StorageKey } from '@/LocalPrefs';
import { CombatantUi } from '@/gui/screen/game/CombatantUi';
import { ObserverUi } from '@/gui/screen/game/ObserverUi';
import { GameMenu } from '@/gui/screen/game/GameMenu';
import type { MatchMenuKit } from '@/gui/screen/game/gameMenu/MatchMenuKit';
import { WorldView } from '@/gui/screen/game/WorldView';
import { Eva } from '@/engine/sound/Eva';
import { EvaSpecs } from '@/engine/sound/EvaSpecs';
import { SideType } from '@/game/SideType';
import { HudFactory } from '@/gui/screen/game/HudFactory';
import { WatchedSide } from '@/gui/screen/game/WatchedSide';
import { Minimap } from '@/gui/screen/game/component/Minimap';
import { Replay } from '@/network/gamestate/Replay';
import { ReplayRecorder } from '@/network/gamestate/ReplayRecorder';
import { SoloPlayTurnManager } from '@/network/gamestate/SoloPlayTurnManager';
import { MatchOverReason } from '@/network/online/matchMessages';
import { createMatchReport, findDifferences } from '@/network/online/matchReport';
import type { MatchSession, MatchSplit } from '@/network/online/MatchSession';
import { NetworkTurnManager } from '@/network/online/NetworkTurnManager';
import { computeStartChecksum } from '@/network/online/stateChecksum';
import { CombatantSidebarModel } from '@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel';
import { ActionFactoryReg } from '@/game/action/ActionFactoryReg';
import { MessageList } from '@/gui/screen/game/component/hud/viewmodel/MessageList';
import { ChannelType } from '@/engine/sound/ChannelType';
import { ChatTypingHandler } from '@/gui/screen/game/ChatTypingHandler';
import { MatchChatHandler } from '@/gui/screen/game/MatchChatHandler';
import { TauntHandler } from '@/gui/screen/game/TauntHandler';
import { TauntPlayback } from '@/gui/screen/game/TauntPlayback';
import { MatchNotices } from '@/gui/screen/game/MatchNotices';
import { CancellationTokenSource, OperationCanceledError } from '@puzzl/core/lib/async/cancellation';
import { MusicType } from '@/engine/sound/Music';
import { ActionType } from '@/game/action/ActionType';
import { CommandBarButtonList } from '@/gui/screen/game/component/hud/commandBar/CommandBarButtonList';
import { LoadingScreenType } from '@/gui/screen/game/loadingScreen/LoadingScreenApiFactory';
import { MapFile } from '@/data/MapFile';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { MapDigest } from '@/engine/MapDigest';
import { MapSupport } from '@/engine/MapSupport';
import { MainMenuRoute } from '@/gui/screen/mainMenu/MainMenuRoute';
import { ChatHistory } from '@/gui/chat/ChatHistory';
import { SidebarModel } from '@/gui/screen/game/component/hud/viewmodel/SidebarModel';
import { Engine } from '@/engine/Engine';
import type { BoxedVar } from '@/util/BoxedVar';
import * as A from '@/gui/screen/game/worldInteraction/WorldInteractionFactory';
import { ChatMessageFormat } from '@/gui/chat/ChatMessageFormat';
import { ActionsApi } from '@/game/api/ActionsApi';
import { OrderType } from '@/game/order/OrderType';
import { RadialTileFinder } from '@/game/map/tileFinder/RadialTileFinder';
import { Coords } from '@/game/Coords';
import { addKeptNote, explainCrash, explainMapError, explainStartError } from './matchErrors';
import { ReplaySnapshot } from '@/gui/replay/ReplaySnapshot';
import { forgetMatch } from './debugReferences';
import { PictureLossCare } from './PictureLossCare';
import { SoundKey } from '@/engine/sound/SoundKey';
import { createRest } from './pace/createRest';
import { PauseReason, type MatchPace } from './pace/MatchPace';
import { PaceControl, refusePaceKeys } from './pace/PaceControl';
import { Stillness, type PictureRest } from '@/engine/gfx/PictureRest';
import { followWeatherSetting } from './followWeatherSetting';
import * as THREE from 'three';
import { getMapTitle } from '@/gui/mapTitle';
import type { ErrorHandler } from '@/ErrorHandler';
const matchOverTexts = new Map<MatchOverReason, string>([
    [MatchOverReason.Dropped, 'TS:NetOverDropped'],
    [MatchOverReason.TooSlow, 'TS:NetOverTooSlow'],
    [MatchOverReason.BrokenRules, 'TS:NetOverBrokenRules'],
    [MatchOverReason.ServerStopped, 'TS:NetOverServerStopped'],
    [MatchOverReason.FilesDiffer, 'TS:NetOverFilesDiffer'],
    [MatchOverReason.TooLate, 'TS:NetOverTooLate'],
    [MatchOverReason.LineLost, 'TS:NetOverLineLost'],
    [MatchOverReason.NotReady, 'TS:NetOverNotReady'],
]);
/** So long the word for the end of a match stands over the battle, longer only for the announcer. */
const SIGN_MS = 2200;
/** Out of a match that is over for this computer: the word on the button and the kind of the message. */
type WayBack = Parameters<ErrorHandler['handle']>[3];
export class GameScreen extends RootScreen {
    private disposables = new CompositeDisposable();
    readonly preventUnload = true;
    protected controller?: any;
    private game?: any;
    private replay?: any;
    private replayRecorderInstance?: ReplayRecorder;
    private replaySnapshot?: ReplaySnapshot;
    private gameTurnMgr?: any;
    private gameAnimationLoop?: any;
    private hud?: any;
    private hudFactory?: any;
    private minimap?: any;
    private worldView?: any;
    private activeWorldScene?: any;
    private playerUi?: any;
    private menu?: any;
    private sidebarModel?: any;
    private loadingScreenApi?: any;
    private chatTypingHandler?: any;
    private chatNetHandler?: any;
    private matchSession?: MatchSession;
    private matchNotices?: MatchNotices;
    private isSinglePlayer = false;
    private isTournament = false;
    private returnTo?: any;
    private debugMapFile?: any;
    /** Only without other people in the match. */
    private pace?: MatchPace;
    /** What this match was started with. */
    private enterParams?: any;
    private gameEndHandled = false;
    private isEndReported = false;
    /** The question whether to leave before the battle has begun. */
    private leaveBox?: number;
    constructor(private engineVersion: string, private engineModHash: string, private errorHandler: any, private matchMenu: MatchMenuKit, private loadingScreenApiFactory: any, private config: any, private strings: any, private renderer: any, private uiScene: any, private runtimeVars: any, private messageBoxApi: any, private toastApi: any, private uiAnimationLoop: any, private viewport: any, private jsxRenderer: any, private pointer: any, private sound: any, private music: any, private mixer: any, private keyBinds: any, private generalOptions: any, private localPrefs: any, private actionLogger: any, private replayManager: any, private fullScreen: any, private mapFileLoader: any, private gameLoader: any, private vxlGeometryPool: any, private buildingImageDataCache: any, private mutedPlayers: any, private tauntsEnabled: BoxedVar<boolean>, private speedCheat: any, private battleControlApi: any) {
        super();
    }
    setController(controller: any): void {
        this.controller = controller;
    }
    async onEnter(params: any): Promise<void> {
        this.gameEndHandled = this.isEndReported = false;
        // Whoever waits for others can leave, and needs the mouse of the browser for it.
        if (params.matchSession) {
            this.pointer.unlock();
        }
        else {
            this.pointer.lock();
        }
        this.pointer.setVisible(false);
        await this.music?.play(MusicType.Loading);
        const cancellationTokenSource = new CancellationTokenSource();
        this.disposables.add(() => cancellationTokenSource.cancel());
        const cancellationToken = cancellationTokenSource.token;
        let gameOpts: any;
        const matchSession: MatchSession | undefined = this.matchSession = params.matchSession;
        const match = matchSession?.descriptor;
        const gameId = match?.gameId ?? params.gameId;
        const timestamp = match?.timestamp ?? params.timestamp;
        this.returnTo = params.returnTo;
        this.enterParams = params;
        this.isTournament = params.tournament;
        const playerName = match?.gameOpts.humanPlayers[match.localSlot].name ?? params.playerName;
        const isSinglePlayer = this.isSinglePlayer = params.create && params.singlePlayer;
        if (isSinglePlayer) {
            gameOpts = { ...params.gameOpts, weather: this.generalOptions.graphics.weather.value };
        }
        else {
            gameOpts = match!.gameOpts;
            this.enterMatch(matchSession!);
        }
        if (this.config.devMode) {
            this.runtimeVars.cheatsEnabled.value = this.isSinglePlayer;
        }
        else if (!this.isSinglePlayer) {
            this.runtimeVars.cheatsEnabled.value = false;
        }
        if (!this.isSinglePlayer) {
            this.speedCheat.value = false;
        }
        let mapFile: any;
        try {
            const mapFileData = matchSession
                ? await this.loadMatchMap(matchSession, params.map, gameOpts)
                : await this.mapFileLoader.load(gameOpts.mapName, cancellationToken);
            if (!gameOpts.mapOfficial) {
                this.debugMapFile = mapFileData;
                this.disposables.add(() => this.debugMapFile = undefined);
            }
            mapFile = new MapFile(mapFileData);
            const mapSupportError = MapSupport.check(mapFile, this.strings);
            if (mapSupportError) {
                this.handleError(mapSupportError, mapSupportError);
                return;
            }
        }
        catch (error) {
            this.handleMapLoadError(error, gameOpts);
            return;
        }
        const loadingScreenType =
            isSinglePlayer
                ? LoadingScreenType.SinglePlayer
                : matchSession
                    ? LoadingScreenType.Network
                    : LoadingScreenType.MultiPlayer;
        if (cancellationToken.isCancelled()) {
            return;
        }
        const loadingScreenApi = this.loadingScreenApiFactory.create(loadingScreenType, matchSession, matchSession && (() => void this.askToLeave()));
        const wayOut = matchSession && this.openWayOut();
        this.loadingScreenApi = loadingScreenApi;
        const guard = new EntryGuard(), isEased = guard.ease(this.generalOptions.graphics);
        if (isEased) {
            console.warn('[GameScreen] The last battlefield never appeared, this one is drawn in the light way');
            this.localPrefs.setItem(StorageKey.Options, this.generalOptions.serialize());
        }
        this.disposables.add(loadingScreenApi, () => this.loadingScreenApi = undefined);
        this.disposables.add(() => this.gameLoader.clearStaticCaches());
        let gameLoadResult: any;
        try {
            if (isEased) {
                loadingScreenApi.onNote(this.strings.get('TS:LoadingLighter'));
            }
            gameLoadResult = await this.gameLoader.load(gameId, timestamp, gameOpts, mapFile, playerName, this.isSinglePlayer, loadingScreenApi, cancellationToken);
        }
        catch (error) {
            console.error('[GameScreen] Failed to load game', {
                isNetworkGame: Boolean(matchSession),
                isSinglePlayer: this.isSinglePlayer,
                playerName,
                gameId,
                timestamp,
                gameOpts,
                error,
            });
            this.handleGameLoadError(error, params, gameOpts);
            return;
        }
        if (cancellationToken.isCancelled()) {
            return;
        }
        const { game, theater, hudSide, cameoFilenames } = gameLoadResult;
        this.game = game;
        this.disposables.add(game, () => this.game = undefined, () => Engine.unloadTheater(theater.type));
        let localPlayer: any;
        try {
            localPlayer = game.getPlayerByName(playerName);
        }
        catch (error) {
            console.error('[GameScreen] Failed to resolve local player after load', {
                isNetworkGame: Boolean(matchSession),
                playerName,
                players: game.getAllPlayers?.().map((player: any) => player.name),
                gameOpts,
                error,
            });
            throw error;
        }
        let uiInitResult: any;
        try {
            uiInitResult = this.loadUi(game, theater, localPlayer, hudSide, cameoFilenames);
        }
        catch (error) {
            this.handleError(error, explainStartError(this.strings, error, game.gameOpts));
            return;
        }
        const actionFactory = new ActionFactory();
        new ActionFactoryReg().register(actionFactory, game, playerName);
        const actionQueue = new ActionQueue();
        const replay = this.replay = new Replay();
        replay.gameId = gameId;
        // Must be the exact value the simulation was seeded with: playback feeds it
        // back into the PRNG, so rounding it to seconds yields a different game.
        replay.gameTimestamp = timestamp;
        replay.gameOpts = gameOpts;
        replay.engineVersion = this.engineVersion;
        replay.modHash = this.engineModHash;
        replay.timestamp = Date.now();
        const playerNames = (gameOpts.humanPlayers ?? []).map((p: any) => p.name).join(' vs ');
        const mapTitle = getMapTitle(gameOpts, this.strings) || 'Unknown';
        replay.name = Replay.sanitizeFileName(`${playerNames} - ${mapTitle}`);
        this.disposables.add(() => this.replay = undefined);
        const replayRecorder = this.replayRecorderInstance = new ReplayRecorder(game, replay);
        this.disposables.add(() => this.replayRecorderInstance = undefined);
        if (this.isSinglePlayer) {
            this.gameTurnMgr = new SoloPlayTurnManager(game, localPlayer, actionQueue, this.actionLogger, replayRecorder);
            this.disposables.add(followWeatherSetting(this.generalOptions.graphics.weather, actionFactory, actionQueue));
        }
        else {
            this.gameTurnMgr = new NetworkTurnManager(game, actionQueue, actionFactory, matchSession!, this.actionLogger, replayRecorder);
        }
        this.gameTurnMgr.init();
        // Behind the loading screen: in the match the picture would stand still for it.
        this.disposables.add(() => this.renderer.stopRehearsal());
        guard.begin();
        this.disposables.add(guard.end);
        const { hudSample } = uiInitResult;
        await this.renderer.rehearse(uiInitResult.worldViewInitResult.worldScene, tellRehearsal(loadingScreenApi, this.strings), hudSample);
        hudSample?.destroy();
        const proof = setTimeout(guard.end, PROOF_MILLIS);
        this.disposables.add(() => clearTimeout(proof));
        if (cancellationToken.isCancelled()) {
            return;
        }
        const startGameHandler = () => {
            if (game.status !== GameStatus.Started) {
                try {
                    this.onGameStart(localPlayer, game, uiInitResult, actionQueue, actionFactory, replay, hudSide);
                }
                catch (error) {
                    this.handleError(error, explainStartError(this.strings, error, game.gameOpts));
                }
            }
        };
        if (isSinglePlayer) {
            startGameHandler();
            DevToolsApi.registerCommand('reset', async () => {
                await this.onLeave();
                await this.onEnter(params);
            });
            DevToolsApi.registerVar('speed', game.desiredSpeed);
            this.disposables.add(() => DevToolsApi.unregisterCommand('reset'), () => DevToolsApi.unregisterVar('speed'));
            DevToolsApi.registerVar('cheats', this.runtimeVars.cheatsEnabled);
            this.disposables.add(() => DevToolsApi.unregisterVar('cheats'));
        }
        else if (matchSession) {
            loadingScreenApi.onLoadProgress(100);
            matchSession.reportLoaded(computeStartChecksum(game));
            await this.waitForFirstTurn(matchSession);
            if (cancellationToken.isCancelled()) {
                return;
            }
            wayOut?.();
            this.pointer.lock();
            startGameHandler();
        }
    }

    /** Esc on the loading screen of a match with others. @returns Ends it, also a question that is still open */
    private openWayOut(): () => void {
        const handleKey = (event: KeyboardEvent): void => {
            if (event.key === 'Escape' && !event.repeat && !event.defaultPrevented) {
                void this.askToLeave();
            }
        };
        window.addEventListener('keydown', handleKey);
        const close = (): void => {
            window.removeEventListener('keydown', handleKey);
            if (this.leaveBox !== undefined && this.leaveBox === this.messageBoxApi.current) {
                this.messageBoxApi.destroy();
            }
            this.leaveBox = undefined;
        };
        this.disposables.add(close);
        return close;
    }

    /** Nobody has to wait for a slow computer, his own or another: the way back into the room is always open. */
    private async askToLeave(): Promise<void> {
        // What stands there already, such as the end of the match, is more important.
        if (this.messageBoxApi.current !== undefined) {
            return;
        }
        const session = this.matchSession, { strings } = this;
        const answer = this.messageBoxApi.confirm(strings.get('TS:LoadingLeaveAsk'), strings.get('GUI:AbortMission'), strings.get('TS:LoadingGoOnWaiting'), { isDanger: true });
        this.leaveBox = this.messageBoxApi.current;
        if (await answer && session && session === this.matchSession) {
            session.leave();
            this.goBack();
        }
    }

    private goBack(): void {
        this.controller?.goToScreen(ScreenType.MainMenuRoot, this.returnTo ? { route: this.returnTo } : undefined);
    }

    private enterMatch(session: MatchSession): void {
        const handleSplit = (split: MatchSplit) => this.showSplit(session, split);
        const handleOver = (reason: MatchOverReason) => this.endMatch(reason);
        session.onSplit.subscribe(handleSplit);
        session.onOver.subscribe(handleOver);
        this.disposables.add(() => session.onSplit.unsubscribe(handleSplit), () => session.onOver.unsubscribe(handleOver));
        session.start();
        if (session.over !== undefined) {
            this.endMatch(session.over);
        }
    }

    /** After a reload of the page a map that a player has made comes once more over the line. */
    private async loadMatchMap(session: MatchSession, map: Promise<Uint8Array>, gameOpts: any): Promise<VirtualFile> {
        const notice = setTimeout(() => this.messageBoxApi.show(this.strings.get('TS:MatchMapArriving'), []), 500);
        try {
            const file = VirtualFile.fromBytes(await map, gameOpts.mapName);
            if (MapDigest.compute(file) !== gameOpts.mapDigest) {
                throw new Error(`${gameOpts.mapName} is not the map of this match`);
            }
            return file;
        }
        finally {
            clearTimeout(notice);
            // The box tells something else if the match has ended meanwhile.
            if (session.over === undefined) {
                this.messageBoxApi.destroy();
            }
        }
    }

    /** The authority closes the first turn when everybody has loaded, or when it waited long enough. */
    private waitForFirstTurn(session: MatchSession): Promise<void> {
        return new Promise((resolve) => {
            if (session.receivedTurns) {
                resolve();
            }
            else {
                session.onTurns.subscribeOnce(() => resolve());
            }
        });
    }

    /** The computers no longer calculate the same battle: nobody can repair that, but everybody shall know it. */
    private showSplit(session: MatchSession, split: MatchSplit): void {
        const { humanPlayers } = session.descriptor.gameOpts;
        const names = findDifferences(split).map(({ slot }) => humanPlayers[slot]?.name).join(', ');
        const { game, gameTurnMgr } = this;
        const goOn = () => {
            if (this.playerUi) {
                this.pointer.lock();
                this.playerUi.worldInteraction.setEnabled(true);
            }
        };
        this.pointer.unlock();
        this.playerUi?.worldInteraction.setEnabled(false);
        this.messageBoxApi.show(this.strings.get('TS:NetSplit', names), [
            {
                label: this.strings.get('TS:NetSaveReport'),
                onClick: () => {
                    const report = createMatchReport(game, session, split, gameTurnMgr?.checksums ?? new Map(), this.engineVersion, this.engineModHash);
                    saveTextFile(`match-${report.gameId.slice(0, 8)}-${session.localSlot + 1}.json`, JSON.stringify(report));
                    goOn();
                },
            },
            { label: this.strings.get('GUI:Ok'), onClick: goOn },
        ]);
    }

    /** The match is over for this computer although the battle is not. */
    private endMatch(reason: MatchOverReason): void {
        const label = this.strings.get(reason === MatchOverReason.ServerStopped ? 'GUI:Ok' : 'TS:BackToRoom');
        void this.reportEnd(new Error(`Match over: ${MatchOverReason[reason]}`), this.strings.get(matchOverTexts.get(reason) ?? 'TS:NetOverLineLost'), false, { label, kind: 'notice' });
    }

    async onLeave(): Promise<void> {
        this.pointer.unlock();
        const hadGameAnimationLoop = Boolean(this.gameAnimationLoop);
        if (this.gameAnimationLoop) {
            this.gameAnimationLoop.destroy();
            this.gameAnimationLoop = undefined;
        }
        this.restoreRendererToUiOnly();
        forgetMatch();
        if (this.hud) {
            this.uiScene.remove(this.hud);
            this.hud.destroy();
            this.hud = undefined;
        }
        this.gameTurnMgr?.dispose();
        this.gameTurnMgr = undefined;
        this.matchSession?.leave();
        this.disposables.dispose();
        this.activeWorldScene = undefined;
        if (hadGameAnimationLoop) {
            this.uiAnimationLoop.start();
        }
        this.matchSession = undefined;
    }
    private restoreRendererToUiOnly(): void {
        if (!this.renderer) {
            return;
        }
        if (this.activeWorldScene) {
            this.renderer.removeScene(this.activeWorldScene);
        }
        const scenesAfterRemoval = this.renderer.getScenes?.() ?? [];
        if (!scenesAfterRemoval.includes(this.uiScene)) {
            this.renderer.addScene(this.uiScene);
        }
        this.renderer.flush?.();
    }
    onViewportChange(): void {
        this.loadingScreenApi?.updateViewport();
        this.rerenderHud();
    }
    private rerenderHud(): void {
        if (this.hud) {
            this.uiScene.remove(this.hud);
            this.hud.destroy();
            this.hudFactory.setSidebarModel(this.sidebarModel);
            this.hudFactory.setViewport(this.viewport.value);
            const newHud = this.hudFactory.create();
            this.hud = newHud;
            newHud.setMinimap(this.minimap);
            this.worldView?.handleViewportChange(this.viewport.value);
            if (this.playerUi) {
                this.uiScene.add(newHud);
                this.menu?.handleHudChange(newHud);
                this.playerUi.handleHudChange(newHud);
                this.matchNotices?.handleHudChange(newHud);
                if (this.chatTypingHandler) {
                    this.initHudChatTypingEvents(this.chatTypingHandler, this.chatNetHandler, newHud);
                }
            }
        }
    }
    private initHudChatTypingEvents(typingHandler: any, netHandler: any, hud: any): void {
        hud.onMessageCancel.subscribe(() => {
            typingHandler.endTyping();
        });
        hud.onMessageSubmit.subscribe((event: any) => {
            typingHandler.endTyping();
            if (event.value.length) {
                netHandler.submitMessage(event.value, event.recipient);
            }
        });
    }
    private handleError(error: any, message: string, skipGoToMenu?: boolean, way?: WayBack): void {
        if (this.gameTurnMgr) {
            this.gameTurnMgr.setErrorState();
        }
        // Nothing goes on here any more, so the others need not wait for this computer.
        this.matchSession?.leave();
        this.pointer.unlock();
        this.errorHandler.handle(error, message, skipGoToMenu ? undefined : () => this.goBack(), way);
        if (skipGoToMenu) {
            this.playerUi?.dispose();
        }
    }
    /** A battle that has begun cannot go on. What has been played is kept, and the player hears of it in the same message. */
    private async reportEnd(error: any, message: string, isCritical?: boolean, way?: WayBack): Promise<void> {
        const { game, replay } = this;
        // The page of the result is on its way.
        if (this.gameEndHandled) {
            console.error(error);
            return;
        }
        // It would report the same error again with every picture.
        this.gameTurnMgr?.setErrorState();
        if (replay && game) {
            if (this.isEndReported) {
                return;
            }
            this.isEndReported = true;
            replay.finish(game.currentTick);
            message = await addKeptNote(this.strings, message, this.saveReplay(replay));
        }
        if (this.game === game) {
            this.handleError(error, message, isCritical, way);
        }
    }
    /** @returns whether the recording is stored */
    private async saveReplay(replay: any): Promise<boolean> {
        if (!this.replayManager?.saveReplay) {
            console.warn('[GameScreen.saveReplay] replayManager.saveReplay is unavailable');
            return false;
        }
        const { replaySnapshot } = this;
        try {
            await this.replayManager.saveReplay(replay);
        }
        catch (error) {
            console.error(error);
            try {
                this.toastApi?.push?.(this.strings.get('GUI:SaveReplayError'));
            }
            catch (toastError) {
                console.error('[GameScreen.saveReplay] failed to report replay save error', toastError);
            }
            return false;
        }
        await replaySnapshot?.drop().catch((error: unknown) => console.error(error));
        return true;
    }
    private loadUi(game: any, theater: any, localPlayer: any, hudSide: any, cameoFilenames: any): any {
        const sidebarModel = localPlayer.isObserver
            ? new SidebarModel(game, this.replay)
            : new CombatantSidebarModel(localPlayer, game);
        const messageList = new MessageList(game.rules.audioVisual.messageDuration, 6, undefined);
        const chatHistory = new ChatHistory();
        this.sidebarModel = sidebarModel;
        this.disposables.add(() => this.sidebarModel = undefined);
        const uiIni = Engine.getUiIni();
        const commandBarButtonList = new CommandBarButtonList();
        if (!localPlayer.isObserver) {
            commandBarButtonList.fromIni(uiIni.getOrCreateSection(this.isSinglePlayer ? 'AdvancedCommandBar' : 'MultiplayerAdvancedCommandBar'));
        }
        this.hudFactory = new HudFactory(hudSide, this.viewport.value, sidebarModel, messageList, chatHistory, game.debugText, this.runtimeVars.debugText, localPlayer.isObserver ? undefined : localPlayer, game.getCombatants(), game.stalemateDetectTrait, game.countdownTimer, cameoFilenames, this.jsxRenderer, this.strings, commandBarButtonList.buttons, this.runtimeVars.persistentHoverTags, this.generalOptions?.graphics.hdIcons);
        this.disposables.add(() => this.hudFactory = undefined);
        // Before the real one, which then is the last to say that it is there, see `showMobileTouchControls`.
        const hudSample = createHudSample(this.hudFactory, this.viewport.value);
        const hud = this.hudFactory.create();
        this.hud = hud;
        const minimap = this.minimap = new Minimap(game, localPlayer, hud.getTextColor(), game.rules.general.radar);
        hud.setMinimap(minimap);
        this.disposables.add(minimap, () => this.minimap = undefined);
        minimap.setPointerEvents(this.pointer.pointerEvents);
        const hudDimensions = { width: hud.sidebarWidth, height: hud.actionBarHeight } as any;
        const worldView = new WorldView(hudDimensions, game, this.sound, this.renderer, this.runtimeVars, minimap, this.strings, this.generalOptions, this.vxlGeometryPool, this.buildingImageDataCache, () => this.gameTurnMgr?.getDelay?.(), this.isSinglePlayer);
        const worldViewInit = worldView.init(localPlayer, this.viewport.value, theater);
        this.worldView = worldView;
        this.disposables.add(worldView, () => this.worldView = undefined);
        const ws: any = worldViewInit.worldScene;
        if (ws?.set3DObject && ws?.scene) {
            ws.set3DObject(ws.scene);
        }
        worldViewInit.worldScene.create3DObject?.();
        return {
            worldViewInitResult: worldViewInit,
            messageList,
            chatHistory,
            minimap,
            hudSample
        };
    }
    private onGameStart(localPlayer: any, game: any, uiInitResult: any, actionQueue: any, actionFactory: any, replay: any, hudSide: SideType): void {
        this.loadingScreenApi?.dispose();
        this.music?.play(MusicType.Normal);
        const evaSpecs = new EvaSpecs(hudSide).readIni(Engine.getIni('eva.ini'));
        const eva = new Eva(evaSpecs, this.sound, this.renderer);
        eva.init();
        eva.play('EVA_BattlefieldControlOnline');
        this.disposables.add(eva);
        this.initUi(localPlayer, game, undefined, actionQueue, actionFactory, this.hud, eva, uiInitResult);
        const worldScene = uiInitResult.worldViewInitResult?.worldScene;
        if (worldScene) {
            this.activeWorldScene = worldScene;
            this.renderer.removeScene(this.uiScene);
            this.renderer.addScene(worldScene);
            this.renderer.addScene(this.uiScene);
        }
        const debugRoot = ((window as any).__ra2debug ??= {});
        const actionsApi = new ActionsApi(game, actionFactory, actionQueue, localPlayer);
        const renderableManager = uiInitResult.worldViewInitResult?.renderableManager;
        const worldInteraction = this.playerUi?.worldInteraction;
        debugRoot.gameScreen = this;
        debugRoot.renderer = this.renderer;
        debugRoot.uiScene = this.uiScene;
        debugRoot.worldScene = worldScene;
        debugRoot.renderableManager = renderableManager;
        debugRoot.worldInteraction = worldInteraction;
        debugRoot.localPlayer = localPlayer;
        debugRoot.game = game;
        debugRoot.minimap = this.minimap;
        debugRoot.actionQueue = actionQueue;
        debugRoot.actionFactory = actionFactory;
        debugRoot.actionsApi = actionsApi;
        debugRoot.unitSelection = game.getUnitSelection();
        debugRoot.matchSession = this.matchSession;
        const serializeOwnedUnit = (unit: any) => ({
            id: unit.id,
            name: unit.name,
            type: unit.constructor?.name,
            isSpawned: unit.isSpawned,
            tile: unit.tile ? { rx: unit.tile.rx, ry: unit.tile.ry, z: unit.tile.z } : undefined,
        });
        const serializeOwnedObject = (object: any) => ({
            id: object.id,
            name: object.name,
            className: object.constructor?.name,
            objectType: object.type,
            isSpawned: Boolean(object.isSpawned),
            isDestroyed: Boolean(object.isDestroyed),
            isBuilding: Boolean(object.isBuilding?.()),
            isUnit: Boolean(object.isUnit?.()),
            insignificant: Boolean(object.rules?.insignificant),
            inTransport: Boolean(object.limboData?.inTransport),
            limboData: object.limboData
                ? {
                    selected: Boolean(object.limboData.selected),
                    controlGroup: object.limboData.controlGroup,
                    inTransport: Boolean(object.limboData.inTransport),
                }
                : undefined,
            tile: object.tile ? { rx: object.tile.rx, ry: object.tile.ry, z: object.tile.z } : undefined,
            traits: object.traits?.getAll?.().map((trait: any) => trait.constructor?.name) ?? [],
        });
        const getVictoryBlockers = () => {
            const shortGame = game.gameOpts.shortGame;
            const combatants = game.playerList.getCombatants();
            return combatants.map((player: any) => {
                const ownedObjects = player.getOwnedObjects(true);
                const qualifyingAssets = shortGame
                    ? ownedObjects.filter((object: any) => (object.isBuilding?.() && !object.rules.insignificant) ||
                        game.rules.general.baseUnit.includes(object.name))
                    : ownedObjects.filter((object: any) => !object.rules.insignificant && !object.limboData?.inTransport);
                return {
                    name: player.name,
                    defeated: Boolean(player.defeated),
                    isObserver: Boolean(player.isObserver),
                    isAi: Boolean(player.isAi),
                    ownedCount: ownedObjects.length,
                    qualifyingCount: qualifyingAssets.length,
                    ownedObjects: ownedObjects.map((object: any) => serializeOwnedObject(object)),
                    qualifyingAssets: qualifyingAssets.map((object: any) => serializeOwnedObject(object)),
                };
            });
        };
        const resolveOwnedUnitById = (unitId: number) => {
            const unit = localPlayer.getOwnedObjectById(unitId);
            if (!unit) {
                throw new Error(`No owned unit found with id "${unitId}"`);
            }
            if (!unit.isSpawned) {
                throw new Error(`Owned unit "${unit.name}"#${unit.id} is not spawned`);
            }
            return unit;
        };
        const resolveOwnedUnitByName = (unitName: string) => {
            const unit = localPlayer
                .getOwnedObjects()
                .find((ownedUnit: any) => ownedUnit.name === unitName && ownedUnit.isSpawned);
            if (!unit) {
                throw new Error(`No spawned owned unit found with name "${unitName}"`);
            }
            return unit;
        };
        const resolveOwnedBuildingById = (buildingId: number) => {
            const building = localPlayer.getOwnedObjectById(buildingId);
            if (!building) {
                throw new Error(`No owned building found with id "${buildingId}"`);
            }
            if (!building.isBuilding?.()) {
                throw new Error(`Owned object "${building.name}"#${building.id} is not a building`);
            }
            if (!building.isSpawned) {
                throw new Error(`Owned building "${building.name}"#${building.id} is not spawned`);
            }
            return building;
        };
        const resolveOwnedBuildingByName = (buildingName: string) => {
            const building = localPlayer
                .getOwnedObjects()
                .find((ownedObject: any) => ownedObject.name === buildingName && ownedObject.isBuilding?.() && ownedObject.isSpawned);
            if (!building) {
                throw new Error(`No spawned owned building found with name "${buildingName}"`);
            }
            return building;
        };
        const projectWorldPointToCanvasPoint = (worldPoint: THREE.Vector3) => {
            if (!worldScene?.camera || !worldScene?.viewport) {
                throw new Error('World scene camera or viewport is not available');
            }
            const projected = worldPoint.clone().project(worldScene.camera);
            const viewportPoint = {
                x: worldScene.viewport.x + ((projected.x + 1) / 2) * worldScene.viewport.width,
                y: worldScene.viewport.y + ((1 - projected.y) / 2) * worldScene.viewport.height,
            };
            const resolvedViewportPoint = {
                x: Math.max(worldScene.viewport.x, Math.min(worldScene.viewport.x + worldScene.viewport.width - 1, viewportPoint.x)),
                y: Math.max(worldScene.viewport.y, Math.min(worldScene.viewport.y + worldScene.viewport.height - 1, viewportPoint.y)),
            };
            const canvas = this.renderer.getCanvas?.() ?? document.querySelector('canvas');
            const rect = canvas?.getBoundingClientRect?.() ?? { left: 0, top: 0 };
            return {
                viewportX: resolvedViewportPoint.x,
                viewportY: resolvedViewportPoint.y,
                x: rect.left + resolvedViewportPoint.x,
                y: rect.top + resolvedViewportPoint.y,
            };
        };
        const getOwnedUnitClickPoint = (unit: any) => {
            if (!renderableManager) {
                throw new Error('Renderable manager is not available');
            }
            const renderable = renderableManager.getRenderableByGameObject(unit);
            if (!renderable) {
                throw new Error(`Renderable not found for unit "${unit.name}"#${unit.id}`);
            }
            const renderablePosition = renderable.getPosition?.()?.clone?.() ?? unit.position.worldPosition.clone();
            return {
                unitId: unit.id,
                ...projectWorldPointToCanvasPoint(renderablePosition),
            };
        };
        const getOwnedBuildingClickTargets = (building: any) => {
            const foundation = building.getFoundation?.() ?? { width: 1, height: 1 };
            const baseTile = building.tile;
            if (!baseTile) {
                throw new Error(`Building "${building.name}"#${building.id} does not have a tile`);
            }
            const candidatePoints = [];
            const seen = new Set<string>();
            const pushTilePoint = (tileX: number, tileY: number, label: string) => {
                const key = `${tileX}:${tileY}`;
                if (seen.has(key)) {
                    return;
                }
                seen.add(key);
                const worldPoint = Coords.tile3dToWorld(tileX + 0.5, tileY + 0.5, baseTile.z);
                candidatePoints.push({
                    label,
                    tile: { rx: tileX, ry: tileY, z: baseTile.z },
                    ...projectWorldPointToCanvasPoint(new THREE.Vector3(worldPoint.x, worldPoint.y, worldPoint.z)),
                });
            };
            pushTilePoint(baseTile.rx + Math.floor((foundation.width - 1) / 2), baseTile.ry + Math.floor((foundation.height - 1) / 2), 'center');
            pushTilePoint(baseTile.rx, baseTile.ry, 'topLeft');
            pushTilePoint(baseTile.rx + foundation.width - 1, baseTile.ry, 'topRight');
            pushTilePoint(baseTile.rx, baseTile.ry + foundation.height - 1, 'bottomLeft');
            pushTilePoint(baseTile.rx + foundation.width - 1, baseTile.ry + foundation.height - 1, 'bottomRight');
            return {
                buildingId: building.id,
                buildingName: building.name,
                candidates: candidatePoints,
                centerScreenPoint: candidatePoints[0],
            };
        };
        const resolveSidebarTechnoSlot = (technoName: string) => {
            const sidebarModel = (this.playerUi as any)?.sidebarModel;
            const sidebarCard = (this.hud as any)?.sidebarCard;
            const uiScene = this.uiScene;
            if (!sidebarModel || !sidebarCard) {
                throw new Error('Sidebar model or sidebar card is not available');
            }
            if (!uiScene?.viewport) {
                throw new Error('UI scene viewport is not available');
            }
            const targetTabId = sidebarModel.tabs.findIndex((tab: any) => tab.items.some((item: any) => item.target?.rules?.name === technoName));
            if (targetTabId === -1) {
                throw new Error(`No sidebar item found for techno "${technoName}"`);
            }
            sidebarModel.selectTab(targetTabId);
            const itemIndex = sidebarModel.activeTab.items.findIndex((item: any) => item.target?.rules?.name === technoName);
            if (itemIndex === -1) {
                throw new Error(`Sidebar techno "${technoName}" is not available in the active tab`);
            }
            const normalizedOffset = itemIndex - (itemIndex % 2);
            if ((sidebarCard as any).pagingOffset !== normalizedOffset) {
                sidebarCard.scrollToOffset?.(normalizedOffset);
            }
            sidebarCard.updateSlots?.(sidebarModel.activeTab.items, sidebarCard.props?.slots ?? 0);
            const slotIndex = itemIndex - ((sidebarCard as any).pagingOffset ?? 0);
            const slotContainer = sidebarCard.slotContainers?.[slotIndex];
            if (!slotContainer?.get3DObject) {
                throw new Error(`Sidebar slot ${slotIndex} is not available for techno "${technoName}"`);
            }
            return {
                sidebarModel,
                sidebarCard,
                uiScene,
                targetTabId,
                itemIndex,
                slotIndex,
                slotContainer,
                slotSize: sidebarCard.getSlotSize?.() ?? {
                    width: sidebarCard.props?.slotSize?.width ?? sidebarCard.props?.cameoImages?.width ?? 0,
                    height: sidebarCard.props?.slotSize?.height ?? sidebarCard.props?.cameoImages?.height ?? 0,
                },
                cameoSize: {
                    width: sidebarCard.props?.cameoImages?.width ?? 0,
                    height: sidebarCard.props?.cameoImages?.height ?? 0,
                },
            };
        };
        const getSidebarTechnoClickPointByName = (technoName: string) => {
            const { uiScene, targetTabId, itemIndex, slotIndex, slotContainer, slotSize, } = resolveSidebarTechnoSlot(technoName);
            const clickWorldPoint = new THREE.Vector3(slotSize.width / 2, slotSize.height / 2, 0);
            slotContainer.get3DObject().localToWorld(clickWorldPoint);
            const camera = uiScene.getCamera?.() ?? (uiScene as any).camera;
            const projected = clickWorldPoint.project(camera);
            const viewport = uiScene.viewport;
            const viewportPoint = {
                x: viewport.x + ((projected.x + 1) / 2) * viewport.width,
                y: viewport.y + ((1 - projected.y) / 2) * viewport.height,
            };
            const resolvedViewportPoint = {
                x: Math.max(viewport.x, Math.min(viewport.x + viewport.width - 1, viewportPoint.x)),
                y: Math.max(viewport.y, Math.min(viewport.y + viewport.height - 1, viewportPoint.y)),
            };
            const canvas = this.renderer.getCanvas?.() ?? document.querySelector('canvas');
            const rect = canvas?.getBoundingClientRect?.() ?? { left: 0, top: 0 };
            return {
                technoName,
                tabId: targetTabId,
                itemIndex,
                slotIndex,
                viewportX: resolvedViewportPoint.x,
                viewportY: resolvedViewportPoint.y,
                x: rect.left + resolvedViewportPoint.x,
                y: rect.top + resolvedViewportPoint.y,
            };
        };
        const getSidebarTechnoDebugStateByName = (technoName: string) => {
            const { sidebarModel, sidebarCard, targetTabId, itemIndex, slotIndex, slotContainer, slotSize, cameoSize, } = resolveSidebarTechnoSlot(technoName);
            const slotObject = sidebarCard.slotObjects?.[slotIndex];
            const labelObject = sidebarCard.labelObjects?.[slotIndex];
            const quantityObject = sidebarCard.quantityObjects?.[slotIndex];
            const tagObject = sidebarCard.tagObjects?.[slotIndex];
            const container3D = slotContainer.get3DObject();
            const containerWorldPosition = new THREE.Vector3();
            container3D.getWorldPosition(containerWorldPosition);
            const getFrame = (uiObject: any) => typeof uiObject?.getFrame === 'function' ? uiObject.getFrame() : undefined;
            const getVisible = (uiObject: any) => Boolean(uiObject?.get3DObject?.()?.visible);
            const getPosition = (uiObject: any) => typeof uiObject?.getPosition === 'function' ? uiObject.getPosition() : undefined;
            return {
                technoName,
                tabId: targetTabId,
                activeTabId: sidebarModel.activeTabId,
                itemIndex,
                slotIndex,
                pagingOffset: sidebarCard.pagingOffset ?? 0,
                slotTooltip: container3D.userData?.tooltip,
                width: sidebarCard.props?.cameoImages?.width ?? 0,
                height: sidebarCard.props?.cameoImages?.height ?? 0,
                slotSize,
                cameoSize,
                containerPosition: slotContainer.getPosition?.() ?? undefined,
                containerWorldPosition: {
                    x: containerWorldPosition.x,
                    y: containerWorldPosition.y,
                    z: containerWorldPosition.z,
                },
                centerScreenPoint: getSidebarTechnoClickPointByName(technoName),
                slotFrame: getFrame(slotObject),
                label: {
                    visible: getVisible(labelObject),
                    frame: getFrame(labelObject),
                    position: getPosition(labelObject),
                },
                quantity: {
                    visible: getVisible(quantityObject),
                    frame: getFrame(quantityObject),
                    position: getPosition(quantityObject),
                },
                tag: {
                    visible: getVisible(tagObject),
                    frame: getFrame(tagObject),
                    position: getPosition(tagObject),
                },
            };
        };
        const spawnOwnedUnitCopiesById = (unitId: number, count: number, maxDistance: number = 6) => {
            if (!Number.isInteger(count) || count <= 0) {
                throw new Error(`count must be a positive integer, got "${count}"`);
            }
            const sourceUnit = resolveOwnedUnitById(unitId);
            if (!sourceUnit.isUnit?.()) {
                throw new Error(`Unit "${sourceUnit.name}"#${sourceUnit.id} is not a unit`);
            }
            const canSpawnAtTile = (tile: any) => !game.map.tileOccupation.getObjectsOnTile(tile).length &&
                game.map.terrain.getPassableSpeed(tile, sourceUnit.rules.speedType, sourceUnit.isInfantry?.() ?? false, false) > 0 &&
                !game.map.terrain.findObstacles({ tile, onBridge: undefined }, sourceUnit).length;
            const finder = new RadialTileFinder(game.map.tiles, game.map.mapBounds, sourceUnit.tile, sourceUnit.getFoundation?.() ?? { width: 1, height: 1 }, 1, maxDistance, canSpawnAtTile);
            const spawnedUnits = [];
            for (let index = 0; index < count; index += 1) {
                const spawnTile = finder.getNextTile();
                if (!spawnTile) {
                    throw new Error(`Unable to find enough spawn tiles near unit "${sourceUnit.name}"#${sourceUnit.id}. Spawned ${spawnedUnits.length}/${count}.`);
                }
                const spawnedUnit = game.createUnitForPlayer(sourceUnit.rules, localPlayer);
                game.spawnObject(spawnedUnit, spawnTile);
                spawnedUnits.push(spawnedUnit);
            }
            console.log('[GameScreen.debug] spawned owned unit copies', spawnedUnits.map((unit: any) => serializeOwnedUnit(unit)));
            return spawnedUnits.map((unit: any) => serializeOwnedUnit(unit));
        };
        const despawnOwnedUnitsByIds = (unitIds: number[]) => {
            const despawnedUnits = unitIds.map((unitId) => {
                const unit = resolveOwnedUnitById(unitId);
                game.unspawnObject(unit);
                unit.dispose();
                return serializeOwnedUnit(unit);
            });
            console.log('[GameScreen.debug] despawned owned units', despawnedUnits);
            return despawnedUnits;
        };
        debugRoot.helpers = {
            getSelectedUnitIds: () => game.getUnitSelection().getSelectedUnits().map((unit: any) => unit.id),
            getOwnedUnits: () => localPlayer.getOwnedObjects().map((unit: any) => serializeOwnedUnit(unit)),
            getOwnedUnitClickPointById: (unitId: number) => getOwnedUnitClickPoint(resolveOwnedUnitById(unitId)),
            getOwnedUnitClickPointByName: (unitName: string) => {
                return getOwnedUnitClickPoint(resolveOwnedUnitByName(unitName));
            },
            getOwnedBuildingClickTargetsById: (buildingId: number) => getOwnedBuildingClickTargets(resolveOwnedBuildingById(buildingId)),
            getOwnedBuildingClickTargetsByName: (buildingName: string) => getOwnedBuildingClickTargets(resolveOwnedBuildingByName(buildingName)),
            getSidebarTechnoClickPointByName: (technoName: string) => getSidebarTechnoClickPointByName(technoName),
            getSidebarTechnoDebugStateByName: (technoName: string) => getSidebarTechnoDebugStateByName(technoName),
            spawnOwnedUnitCopiesById: (unitId: number, count: number, maxDistance?: number) => spawnOwnedUnitCopiesById(unitId, count, maxDistance),
            spawnOwnedUnitCopiesByName: (unitName: string, count: number, maxDistance?: number) => spawnOwnedUnitCopiesById(resolveOwnedUnitByName(unitName).id, count, maxDistance),
            despawnOwnedUnitsByIds: (unitIds: number[]) => despawnOwnedUnitsByIds(unitIds),
            selectOwnedUnitByName: (unitName: string) => {
                const unit = resolveOwnedUnitByName(unitName);
                game.getUnitSelection().deselectAll();
                game.getUnitSelection().addToSelection(unit);
                return unit.id;
            },
            deploySelectedUnits: () => {
                const selectedUnits = game.getUnitSelection().getSelectedUnits();
                if (!selectedUnits.length) {
                    throw new Error('No selected units to deploy');
                }
                actionsApi.orderUnits(selectedUnits.map((unit: any) => unit.id), OrderType.DeploySelected);
                return selectedUnits.map((unit: any) => unit.id);
            },
            activateSellMode: () => {
                const sellMode = (this.playerUi as any)?.sellMode;
                if (!sellMode || !worldInteraction) {
                    throw new Error('Sell mode or world interaction is not available');
                }
                worldInteraction.setMode(sellMode);
                return true;
            },
            isSellModeActive: () => {
                const sellMode = (this.playerUi as any)?.sellMode;
                return Boolean(sellMode && worldInteraction?.getMode?.() === sellMode);
            },
            getVictoryBlockers: () => getVictoryBlockers(),
        };
        this.pointer.setVisible(true);
        const gameEndHandler = () => this.onGameEnd(game, localPlayer, eva, replay);
        game.onEnd.subscribe(gameEndHandler);
        this.disposables.add(() => game.onEnd.unsubscribe(gameEndHandler));
        game.start?.();
        const snapshot = this.replaySnapshot = new ReplaySnapshot(this.replayManager);
        this.disposables.add(new PictureLossCare({
            isHeld: this.isSinglePlayer, pointer: this.pointer, sound: this.sound, isMenuOpen: () => !!this.menu?.getCurrentScreen(),
            save: () => snapshot.save(replay, this.strings.get('TS:ReplayInterrupted', replay.name), game.currentTick),
        }));
        this.gameAnimationLoop = new GameAnimationLoop(localPlayer, this.renderer, this.sound, this.gameTurnMgr, {
            skipFrames: true,
            skipBudgetMillis: 8,
            waitsForPicture: this.isSinglePlayer,
            rest: this.createRest(),
            onError: this.config.devMode ? undefined : (error: any, isCritical?: boolean) => void this.reportEnd(error, explainCrash(this.strings, isCritical, game.gameOpts), isCritical)
        });
        this.uiAnimationLoop.stop();
        this.gameAnimationLoop.start();
    }
    /** Only a match without other people can stand still. With them it goes on, but nobody sees much of it behind a menu. */
    private createRest(): PictureRest {
        const rest = createRest(() => this.activeWorldScene, () => {
            const { pace, isSinglePlayer } = this;
            // The graphics card gets ready for something new bit by bit, one with every picture.
            if (this.renderer.isRehearsing || this.activeWorldScene?.pipeline?.isReady === false) {
                return Stillness.None;
            }
            if (!isSinglePlayer || !pace?.isPaused) {
                return this.menu?.getCurrentScreen() ? Stillness.Dimmed : Stillness.None;
            }
            return pace.isPausedBy(PauseReason.Key) && !pace.isPausedBy(PauseReason.Menu) ? Stillness.Paused : Stillness.Covered;
        });
        this.disposables.add(rest);
        return rest;
    }
    private initUi(localPlayer: any, game: any, replayRecorder: any, actionQueue: any, actionFactory: any, hud: any, eva: any, uiInitResult: any): void {
        const { messageList, chatHistory } = uiInitResult;
        const soundHandler = new SoundHandler(game, uiInitResult.worldViewInitResult.worldSound, eva, this.sound, game.events, messageList, this.strings, localPlayer);
        soundHandler.init?.();
        this.disposables.add(soundHandler);
        this.uiScene.add(hud);
        const menu = this.menu = new GameMenu(this.matchMenu, { game, localPlayer, chatHistory, isSinglePlayer: this.isSinglePlayer, isTournament: this.isTournament, matchSession: this.matchSession });
        menu.init(hud);
        this.initGameMenuEvents(menu, eva, game, localPlayer, actionQueue, actionFactory);
        this.disposables.add(menu, () => this.menu = undefined);
        const tauntHandler = this.matchSession && new TauntHandler(this.matchSession, game, this.replayRecorderInstance, this.tauntsEnabled, new TauntPlayback(this.sound.audioSystem, Engine.getTaunts(), { game, messageList, strings: this.strings }), this.mutedPlayers);
        if (tauntHandler) {
            tauntHandler.init();
            this.disposables.add(tauntHandler);
        }
        if (localPlayer.isObserver) {
            const worldScene = uiInitResult.worldViewInitResult.worldScene;
            const renderableManager = uiInitResult.worldViewInitResult.renderableManager;
            const worldInteractionFactory = new A.WorldInteractionFactory(undefined, game, game.unitSelection, renderableManager, this.uiScene, worldScene, this.pointer, this.renderer, this.keyBinds, this.generalOptions, this.runtimeVars.freeCamera, this.runtimeVars.debugPaths, this.config.devMode, document, this.minimap, this.strings, hud.getTextColor?.(), this.runtimeVars.debugText, this.battleControlApi);
            this.playerUi = new ObserverUi(game, undefined, this.sidebarModel, this.replay, this.renderer, worldScene, this.sound, worldInteractionFactory, menu, this.runtimeVars, this.strings, renderableManager, this.messageBoxApi);
            const watchedSide = new WatchedSide(this.hudFactory.sideType, (side, token) => this.gameLoader.changeHudSide(side, token), (side) => {
                this.hudFactory.sideType = side;
                this.rerenderHud();
            });
            this.disposables.add(watchedSide);
            this.playerUi.onPlayerChange.subscribe(({ player = localPlayer, sidebarModel }: any) => {
                this.sidebarModel = sidebarModel;
                this.rerenderHud();
                this.worldView?.changeLocalPlayer(player);
                this.minimap?.changeLocalPlayer(player);
                watchedSide.follow(player);
            });
        }
        else {
            const worldScene = uiInitResult.worldViewInitResult.worldScene;
            const superWeaponFxHandler = uiInitResult.worldViewInitResult.superWeaponFxHandler;
            const beaconFxHandler = uiInitResult.worldViewInitResult.beaconFxHandler;
            const renderableManager = uiInitResult.worldViewInitResult.renderableManager;
            const textColor = hud.getTextColor?.();
            const worldInteractionFactory = new A.WorldInteractionFactory(localPlayer, game, game.unitSelection, renderableManager, this.uiScene, worldScene, this.pointer, this.renderer, this.keyBinds, this.generalOptions, this.runtimeVars.freeCamera, this.runtimeVars.debugPaths, this.config.devMode, document, this.minimap, this.strings, textColor, game.debugText, this.battleControlApi);
            this.playerUi = new CombatantUi(game, localPlayer, this.isSinglePlayer, actionQueue, actionFactory, this.sidebarModel, this.renderer, worldScene, soundHandler, messageList, this.sound, eva, worldInteractionFactory, menu, this.pointer, this.runtimeVars, this.speedCheat, this.strings, tauntHandler, renderableManager, superWeaponFxHandler, beaconFxHandler, this.messageBoxApi);
        }
        this.playerUi.init?.(hud);
        this.disposables.add(this.playerUi, () => this.playerUi = undefined);
        this.initPace(game, messageList);
        this.disposables.add(new HordeNotices({ game, player: localPlayer, strings: this.strings, messageList, sound: this.sound }));
        this.disposables.add(new BreachLesson({ game, player: localPlayer, strings: this.strings, messageList, localPrefs: this.localPrefs }));
        if (this.matchSession) {
            const { strings } = this;
            const notices = this.matchNotices = new MatchNotices(this.matchSession, this.gameTurnMgr, game, {
                strings, messageList, audioSystem: this.sound.audioSystem,
            });
            notices.init(hud);
            this.disposables.add(notices, () => this.matchNotices = undefined);
        }
        if (!this.isSinglePlayer) {
            const format = new ChatMessageFormat(this.strings, localPlayer.name);
            const chatNetHandler = new MatchChatHandler(this.matchSession!, messageList, chatHistory, format, localPlayer, game, this.replayRecorderInstance!, this.mutedPlayers);
            chatNetHandler.init();
            this.disposables.add(chatNetHandler);
            menu.onSendMessage.subscribe((message: any) => chatNetHandler.submitMessage(message.value, message.recipient));
            const worldInteraction = this.playerUi.worldInteraction;
            const chatTypingHandler = new ChatTypingHandler(worldInteraction.keyboardHandler, worldInteraction.arrowScrollHandler, messageList, chatHistory);
            worldInteraction.chatTypingHandler = chatTypingHandler;
            this.chatTypingHandler = chatTypingHandler;
            worldInteraction.chatTypingHandler = chatTypingHandler;
            this.chatNetHandler = chatNetHandler;
            this.disposables.add(() => {
                this.chatTypingHandler = this.chatNetHandler = undefined;
            });
            this.initHudChatTypingEvents(chatTypingHandler, chatNetHandler, hud);
        }
    }
    private initPace(game: any, messageList: any): void {
        const { worldInteraction } = this.playerUi;
        if (this.isSinglePlayer) {
            const control = new PaceControl({ game, worldInteraction, turns: this.gameTurnMgr, renderer: this.renderer, mixer: this.mixer, sound: this.sound });
            control.init();
            this.pace = control.pace;
            this.disposables.add(control, () => this.pace = undefined);
        }
        else {
            refusePaceKeys(worldInteraction, () => {
                this.sound.play(SoundKey.ScoldSound, ChannelType.Ui);
                messageList.addUiFeedbackMessage(this.strings.get('TS:PaceTogether'));
            });
        }
    }
    private initGameMenuEvents(menu: any, eva: any, game: any, localPlayer: any, actionQueue: any, actionFactory: any): void {
        menu.onOpen.subscribe(() => {
            this.pointer.unlock();
            this.playerUi.worldInteraction.setEnabled(false);
            this.pace?.setPaused(PauseReason.Menu, true);
        });
        menu.onQuit.subscribe(async () => {
            // When the others leave at the same moment, the match may just have been won.
            if (!this.controller || this.gameEndHandled)
                return;
            this.gameEndHandled = true;
            const playedSeconds = this.pace?.playedSeconds;
            if (!localPlayer.isObserver) {
                eva.playFinal('EVA_BattleControlTerminated');
            }
            this.pointer.lock();
            this.pointer.setVisible(false);
            const curtain = new MatchCurtain();
            this.playerUi.dispose();
            if (this.matchSession) {
                // The battle goes on for the others; here it stops, and the picture stays for the farewell.
                this.gameTurnMgr.setErrorState();
                if (!localPlayer.isObserver && !localPlayer.defeated) {
                    this.matchSession.giveOrders([{ type: ActionType.ResignGame, payload: actionFactory.create(ActionType.ResignGame).serialize() }]);
                }
                this.matchSession.leave();
            }
            else if (!localPlayer.isObserver && !this.isSinglePlayer) {
                actionQueue.push(actionFactory.create(ActionType.ResignGame));
                await new Promise<void>((resolve) => {
                    this.gameTurnMgr.onActionsSent.subscribeOnce(() => resolve());
                });
            }
            this.gameTurnMgr.dispose();
            let recorded: Promise<boolean> | undefined;
            if (this.replay) {
                this.replay.finish(this.game.currentTick);
                recorded = this.saveReplay(this.replay);
            }
            await hearOut(localPlayer.isObserver ? undefined : eva, 300, 2500);
            await curtain.close();
            this.showScore(game, localPlayer, recorded, playedSeconds);
        });
        menu.onObserve.subscribe(() => {
            this.pointer.lock();
            this.playerUi.worldInteraction.setEnabled(true);
            actionQueue.push(actionFactory.create(ActionType.ObserveGame));
        });
        menu.onRestart.subscribe(() => {
            if (!this.controller || this.gameEndHandled) {
                return;
            }
            this.gameEndHandled = true;
            this.pointer.setVisible(false);
            this.gameTurnMgr.setErrorState();
            if (this.replay) {
                this.replay.finish(game.currentTick);
                this.saveReplay(this.replay);
            }
            // The same settings, but another draw of lots.
            this.controller.goToScreen(ScreenType.Game, { ...this.enterParams, timestamp: Date.now() });
        });
        menu.onCancel.subscribe(() => {
            this.pointer.lock();
            this.playerUi.worldInteraction.setEnabled(true);
            this.pace?.setPaused(PauseReason.Menu, false);
        });
    }
    private async onGameEnd(game: any, localPlayer: any, eva: any, replay: any): Promise<void> {
        if (this.gameEndHandled) {
            return;
        }
        this.gameEndHandled = true;
        const playedSeconds = this.pace?.playedSeconds;

        try {
            const isObserver = Boolean(localPlayer?.isObserver);
            const result = localPlayer && summarizeScore(game, localPlayer).result;
            // The voice says what the page will say: a computer that holds out alone has not won for the player.
            const isVictory = result === WolGameReportResult.Win;


            this.pointer?.setVisible(false);
            this.gameTurnMgr?.setErrorState?.();
            this.gameAnimationLoop?.stop?.();
            this.matchSession?.leave();

            const { text, tone } = resultWord(result);
            const curtain = new MatchCurtain({ word: this.strings.get(text), tone, bar: this.hud?.sidebarWidth });

            if (!isObserver) {
                eva?.playFinal?.(isVictory ? 'EVA_YouAreVictorious' : 'EVA_YouHaveLost');
            }

            let recorded: Promise<boolean> | undefined;
            if (replay) {
                replay.finish(game?.currentTick ?? 0);
                recorded = this.saveReplay(replay);
            }

            await hearOut(isObserver ? undefined : eva, SIGN_MS, 5000);
            await curtain.close();
            this.showScore(game, localPlayer, recorded, playedSeconds);
        }
        catch (error) {
            console.error('[GameScreen] onGameEnd failed', error);
            this.controller?.goToScreen(ScreenType.MainMenuRoot, { route: this.returnTo ?? new MainMenuRoute(MainMenuScreenType.Home, undefined) });
        }
    }
    private showScore(game: any, localPlayer: any, recorded?: Promise<boolean>, playedSeconds?: number): void {
        const params: ScoreScreenParams = {
            game,
            localPlayer,
            singlePlayer: this.isSinglePlayer,
            tournament: this.isTournament,
            playedSeconds,
            returnTo: this.returnTo ?? new MainMenuRoute(MainMenuScreenType.Home, undefined),
            recorded,
        };
        this.controller?.goToScreen(ScreenType.MainMenuRoot, { route: new MainMenuRoute(MainMenuScreenType.Score, params) });
    }
    private handleMapLoadError(error: any, gameOpts: any): void {
        if (error instanceof OperationCanceledError) {
            return;
        }
        this.handleError(error, explainMapError(this.strings, error, gameOpts));
    }
    private handleGameLoadError(error: any, params: any, gameOpts: any): void {
        if (error instanceof OperationCanceledError) {
            return;
        }
        this.handleError(error, explainStartError(this.strings, error, gameOpts));
    }
}
function saveTextFile(name: string, text: string): void {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
}
