import { Renderer } from './engine/gfx/Renderer.js';
import { OutputScaleWatcher, getOutputScale } from './engine/gfx/OutputScale.js';
import { UiScene } from './gui/UiScene.js';
import { JsxRenderer } from './gui/jsx/JsxRenderer.js';
import { BoxedVar } from './util/BoxedVar.js';
import { RootController } from './gui/screen/RootController.js';
import { ScreenType, MainMenuScreenType } from './gui/screen/ScreenType.js';
import { MainMenuRootScreen } from './gui/screen/mainMenu/MainMenuRootScreen.js';
import { HomeScreen } from './gui/screen/mainMenu/main/HomeScreen.js';
import { LanSetupScreen } from './gui/screen/mainMenu/lan/LanSetupScreen.js';
import { MainMenuRoute } from './gui/screen/mainMenu/MainMenuRoute.js';
import { OnlineLobby } from './gui/screen/mainMenu/online/OnlineLobby.js';
import { OnlineScreen } from './gui/screen/mainMenu/online/OnlineScreen.js';
import { computeFingerprint, createOnlineClient } from './network/online/browserClient.js';
import { resolveServerUrl } from './network/online/serverAddress.js';
import { SkirmishScreen } from './gui/screen/mainMenu/lobby/SkirmishScreen.js';
import { MapSelScreen } from './gui/screen/mainMenu/mapSel/MapSelScreen.js';
import { TestEntryScreen } from './gui/screen/mainMenu/main/TestEntryScreen.js';
import { AboutScreen } from './gui/screen/mainMenu/about/AboutScreen';
import { LiveScreen } from './gui/screen/mainMenu/live/LiveScreen';
import { ModSelScreen } from './gui/screen/mainMenu/modSel/ModSelScreen';
import { OptionsScreen } from './gui/screen/options/OptionsScreen.js';
import { ReplaySelScreen } from './gui/screen/replay/ReplaySelScreen.js';
import { ReplayManager } from './gui/ReplayManager.js';
import { ReplayStorageFileSystem } from './gui/replay/ReplayStorageFileSystem.js';
import { ReplayStorageMemStorage } from './gui/replay/ReplayStorageMemStorage.js';
import { RealFileSystemDir } from './data/vfs/RealFileSystemDir.js';
import { Config } from './Config.js';
import { Strings } from './data/Strings.js';
import { Engine } from './engine/Engine.js';
import { MusicType } from './engine/sound/Music.js';
import { MessageBoxApi } from './gui/component/MessageBoxApi.js';
import { ToastApi } from './gui/component/ToastApi';
import { ShpFile } from './data/ShpFile.js';
import { Palette } from './data/Palette.js';
import { UiAnimationLoop } from './engine/UiAnimationLoop.js';
import { Mixer } from './engine/sound/Mixer.js';
import { ChannelType } from './engine/sound/ChannelType.js';
import { AudioSystem } from './engine/sound/AudioSystem.js';
import { Sound } from './engine/sound/Sound.js';
import { SoundSpecs } from './engine/sound/SoundSpecs.js';
import { OriginalSounds } from './engine/sound/OriginalSounds.js';
import { Music, type OriginalMusic } from './engine/sound/Music.js';
import { MusicSpecs } from './engine/sound/MusicSpecs.js';
import { LocalPrefs, StorageKey } from './LocalPrefs.js';
import { GeneralOptions } from './gui/screen/options/GeneralOptions.js';
import { FullScreen } from './gui/FullScreen.js';
import { Pointer } from './gui/Pointer.js';
import { CanvasMetrics } from './gui/CanvasMetrics.js';
import { getGraphicsHealth } from './engine/gfx/recovery/GraphicsHealth';
import { GraphicsNotice } from './gui/recovery/GraphicsNotice';
import { QualityNotice } from './gui/recovery/QualityNotice';
import { listenToParts } from './gui/shell/partSounds.js';
import { createMobileTouchControls } from './gui/MobileTouchControls.js';
import { ErrorHandler } from './ErrorHandler.js';
import { ResourceLoader } from './engine/ResourceLoader.js';
import { TextureUtils } from './engine/gfx/TextureUtils.js';
import { ShpBuilder } from './engine/renderable/builder/ShpBuilder.js';
import { MapFileLoader } from './gui/screen/game/MapFileLoader.js';
import { Rules } from './game/rules/Rules.js';
import { GameResConfig } from './engine/gameRes/GameResConfig.js';
import { PackDownload } from './engine/gameRes/PackDownload.js';
import { PackDownloadNote } from './gui/PackDownloadNote.js';
import { KeyBinds } from './gui/screen/game/worldInteraction/keyboard/KeyBinds.js';
import { commandKeys } from './gui/screen/game/worldInteraction/keyboard/commandKeys.js';
import { controlLessons } from './gui/screen/game/ControlLessons.js';
import { ClientApi } from './ClientApi.js';
import type { ViewportRect } from './gui/Viewport.js';
import type { MatchMenuKit, MatchMenuScreen } from './gui/screen/game/gameMenu/MatchMenuKit.js';
import { attachPerformanceOptions, installPerformanceDebugApi } from './performance/PerformanceRuntime.js';
import { prepareModels } from './engine/view3d/prepareModels.js';
import { guardMatch } from './platform/guardMatch.js';
import { getDeviceFacts, isDrawnByProcessor } from './performance/quality/DeviceProbe.js';
import { getVisualQuality } from './performance/quality/QualityManager.js';
import { ViewMode } from './performance/quality/VisualQuality.js';
/** Milliseconds for a note that asks the player to change something outside of the game. */
const LONG_NOTE_TIME = 20000;
export interface MenuRoute {
    screenType: MainMenuScreenType;
    params?: any;
}
export class Gui {
    private appVersion: string;
    private strings: Strings;
    private config: Config;
    private viewport: BoxedVar<ViewportRect>;
    private rootEl: HTMLElement;
    private renderer?: Renderer;
    private uiScene?: UiScene;
    private jsxRenderer?: JsxRenderer;
    private graphicsNotice?: GraphicsNotice;
    private qualityNotice?: QualityNotice;
    private uiAnimationLoop?: UiAnimationLoop;
    private rootController?: RootController;
    private messageBoxApi?: MessageBoxApi;
    private toastApi?: any;
    private runtimeVars?: any;
    private pointer?: Pointer;
    private canvasMetrics?: CanvasMetrics;
    private outputScale?: OutputScaleWatcher;
    private cdnResourceLoader?: any;
    private gameResConfig?: GameResConfig;
    private mixer?: Mixer;
    private audioSystem?: AudioSystem;
    private sound?: Sound;
    private music?: Music;
    private localPrefs: LocalPrefs;
    private generalOptions?: GeneralOptions;
    private fullScreen?: FullScreen;
    private keyBinds?: any;
    private onlineLobby?: OnlineLobby;
    private images: Map<string, ShpFile> = new Map();
    private palettes: Map<string, Palette> = new Map();
    private stopPackDownload?: () => void;
    private endGuard?: () => void;
    private stopPartSounds?: () => void;
    private animationId?: number;
    private lastTime: number = 0;
    constructor(appVersion: string, strings: Strings, config: Config, viewport: BoxedVar<ViewportRect>, rootEl: HTMLElement, cdnResourceLoader?: any, gameResConfig?: GameResConfig, runtimeVars?: any, generalOptions?: GeneralOptions, fullScreen?: FullScreen) {
        this.appVersion = appVersion;
        this.strings = strings;
        this.config = config;
        this.viewport = viewport;
        this.rootEl = rootEl;
        this.localPrefs = new LocalPrefs(localStorage);
        controlLessons.remember(this.localPrefs);
        this.cdnResourceLoader = cdnResourceLoader;
        this.gameResConfig = gameResConfig;
        this.runtimeVars = runtimeVars;
        this.generalOptions = generalOptions;
        this.fullScreen = fullScreen;
    }
    /** @param startRoute Screen of the main menu to begin with, the home screen by default */
    async init(startRoute?: MenuRoute): Promise<void> {
        console.log('[Gui] Initializing GUI system');
        this.initRenderer();
        this.initUiScene();
        await this.loadGameResources();
        await this.initAudioSystem();
        await this.initOptionsSystem();
        this.initPointer();
        this.initJsxRenderer();
        this.initRootController();
        this.initOnlineLobby();
        this.startAnimationLoop();
        await this.routeToInitialScreen(startRoute);
        createMobileTouchControls(this.rootEl);
        // Without a word everything would just be slow. Automatic tests always draw like that.
        if (isDrawnByProcessor(getDeviceFacts()) && !navigator.webdriver) {
            this.toastApi.push(this.strings.get('TS:NoGraphicsCard'), LONG_NOTE_TIME);
        }
    }
    private initRenderer(): void {
        console.log('[Gui] Initializing renderer');
        this.outputScale = new OutputScaleWatcher(window, () => this.viewport.value, getVisualQuality().profile, () => this.fitInterface(this.viewport.value, true));
        this.outputScale.init();
        const { width, height } = this.viewport.value;
        this.renderer = new Renderer(width, height, getOutputScale());
        this.renderer.init(this.rootEl);
        this.localPrefs.setItem(StorageKey.HadPicture, '1');
        this.graphicsNotice = new GraphicsNotice(this.rootEl, this.strings, getGraphicsHealth());
        this.uiAnimationLoop = new UiAnimationLoop(this.renderer);
        this.uiAnimationLoop.start();
        console.log('[Gui] UiAnimationLoop started');
        this.viewport.onChange.subscribe(this.handleViewportChange);
        // After the renderer, which listens first and gets ready to draw again.
        this.renderer.getCanvas().addEventListener('webglcontextrestored', this.rebuildInterface);
    }
    /** The reset has also emptied the canvases of the HUD, so that the screen has to be built anew. */
    private readonly rebuildInterface = (): void => {
        try {
            this.fitInterface(this.viewport.value, true);
        }
        catch (error) {
            console.error('[Gui] The interface could not be painted again after the reset of the graphics card', error);
        }
    };
    private readonly handleViewportChange = (newViewport: ViewportRect): void => this.fitInterface(newViewport);
    /** The size is the same, but the page shows it larger or smaller. */
    handleViewportScaled(): void {
        this.outputScale?.check();
    }
    /** @param isStale Whether the screen has to be built anew although its size is the same */
    private fitInterface(newViewport: {
        x: number;
        y: number;
        width: number;
        height: number;
    }, isStale = false): void {
        console.log('[Gui] Viewport changed:', newViewport);
        this.outputScale?.refresh();
        this.renderer?.setSize(newViewport.width, newViewport.height, getOutputScale());
        if (this.uiScene) {
            const { width, height } = this.uiScene.viewport;
            const newCamera = UiScene.createCamera(newViewport);
            this.uiScene.setCamera(newCamera);
            this.uiScene.setViewport(newViewport);
            if (this.jsxRenderer) {
                this.jsxRenderer.setCamera(newCamera);
            }
            // At another scale the page stays as it is: the keyboard of a phone changes that, and must not lose the field it writes into.
            if (isStale || newViewport.width !== width || newViewport.height !== height) {
                this.rootController?.rerenderCurrentScreen();
            }
            this.canvasMetrics?.notifyViewportChange();
        }
    }
    private initUiScene(): void {
        console.log('[Gui] Initializing UI scene');
        this.uiScene = UiScene.factory(this.viewport.value);
    }
    private initJsxRenderer(): void {
        console.log('[Gui] Initializing JSX renderer');
        if (!this.uiScene) {
            throw new Error('UiScene must be initialized before JsxRenderer');
        }
        this.jsxRenderer = new JsxRenderer(Engine.images, Engine.palettes, this.uiScene.getCamera(), this.pointer?.pointerEvents);
        this.messageBoxApi = new MessageBoxApi(this.strings);
        this.toastApi = new ToastApi();
        this.qualityNotice = new QualityNotice(getVisualQuality(), this.strings, (text, millis) => this.toastApi.push(text, millis));
    }
    private initPointer(): void {
        if (!this.renderer || !this.uiScene || !this.generalOptions)
            return;
        const canvasMetrics = new CanvasMetrics(this.renderer.getCanvas(), window);
        canvasMetrics.init();
        this.canvasMetrics = canvasMetrics;
        const pointer = Pointer.factory(Engine.images.get('mouse.shp'), Engine.palettes.get('mousepal.pal'), this.renderer, document, canvasMetrics, this.generalOptions.mouseAcceleration);
        pointer.init();
        this.pointer = pointer;
        this.uiScene.add(pointer.getSprite());
    }
    private initRootController(): void {
        console.log('[Gui] Initializing root controller');
        const serverRegions = { loaded: true } as any;
        const rootController = this.rootController = new RootController(serverRegions);
        // Without a picture the browser needs its own keys, for example to load the page anew.
        const isShown = (...types: ScreenType[]) => types.includes(rootController.getCurrentScreenType()!) && !getGraphicsHealth().isBroken;
        this.endGuard = guardMatch({
            isShown: () => isShown(ScreenType.Game, ScreenType.Replay),
            isAtStake: () => !!rootController.getCurrentScreen()?.preventUnload,
        });
    }
    /** Looks for a server at once, so that the menu knows about it when it opens. */
    private initOnlineLobby(): void {
        const serverUrl = resolveServerUrl(window.location.href, this.config.onlineServerUrl);
        const mapFileLoader = new MapFileLoader(new ResourceLoader(this.config.mapsBaseUrl ?? ''), Engine.vfs);
        const client = createOnlineClient(serverUrl, mapFileLoader);
        client.onMatch.subscribe(({ session, map }) => this.rootController!.goToScreen(ScreenType.Game, {
            matchSession: session,
            map,
            returnTo: new MainMenuRoute(MainMenuScreenType.Online, {}),
        }));
        this.onlineLobby = new OnlineLobby(client, serverUrl, computeFingerprint, this.strings, this.localPrefs);
        void this.onlineLobby.checkServer();
    }
    private async loadGameResources(): Promise<void> {
        console.log('[Gui] Loading game resources');
        if (!Engine.vfs) {
            console.warn('[Gui] Engine.vfs not available - skipping resource loading');
            return;
        }
        Engine.images.setVfs(Engine.vfs);
        Engine.palettes.setVfs(Engine.vfs);
        console.log('[Gui] Engine LazyResourceCollections configured with VFS');
        const testImages = ['mnscrnl.shp', 'lwscrnl.shp', 'sdtp.shp'];
        for (const imageName of testImages) {
            try {
                const shpFile = Engine.images.get(imageName);
                if (shpFile) {
                    console.log(`[Gui] Successfully loaded test image: ${imageName} (${shpFile.width}x${shpFile.height})`);
                }
                else {
                    console.warn(`[Gui] Failed to load test image: ${imageName}`);
                }
            }
            catch (error) {
                console.warn(`[Gui] Error loading test image ${imageName}:`, error);
            }
        }
    }
    private async getMainMenuVideoUrl(): Promise<string | File | undefined> {
        console.log('[Gui] Getting main menu video URL');
        const videoFileName = Engine.rfsSettings.menuVideoFileName;
        console.log('[Gui] Video file name:', videoFileName);
        try {
            if (Engine.rfs) {
                console.log('[Gui] Checking RFS for video file...');
                try {
                    const rfsContainsVideo = await Engine.rfs.containsEntry(videoFileName);
                    console.log(`[Gui] RFS contains ${videoFileName}:`, rfsContainsVideo);
                    if (rfsContainsVideo) {
                        console.log('[Gui] Found video file in RFS:', videoFileName);
                        const fileData = await Engine.rfs.getRawFile(videoFileName);
                        const videoFile = new File([fileData], videoFileName, { type: "video/webm" });
                        console.log('[Gui] Created video File object from RFS:', videoFile.name, videoFile.size, 'bytes');
                        if (videoFile.size === 0) {
                            console.warn('[Gui] Video file from RFS is empty!');
                        }
                        else {
                            return videoFile;
                        }
                    }
                }
                catch (error) {
                    console.warn('[Gui] Error checking RFS for video file:', error);
                }
            }
            else {
                console.warn('[Gui] Engine.rfs not available');
            }
            if (!Engine.vfs) {
                console.warn('[Gui] Engine.vfs not available - cannot load video');
                return undefined;
            }
            console.log('[Gui] Checking if video file exists in VFS...');
            console.log('[Gui] Available archives:', Engine.vfs.listArchives());
            console.log(`[Gui] Checking for video file: ${videoFileName}`);
            console.log(`[Gui] VFS fileExists result:`, Engine.vfs.fileExists(videoFileName));
            if (Engine.vfs.fileExists(videoFileName)) {
                console.log('[Gui] Found video file in VFS:', videoFileName);
                const fileData = Engine.vfs.openFile(videoFileName).asFile();
                const videoFile = new File([fileData], videoFileName, { type: "video/webm" });
                console.log('[Gui] Created video File object:', videoFile.name, videoFile.size, 'bytes');
                if (videoFile.size === 0) {
                    console.warn('[Gui] Video file is empty!');
                    return undefined;
                }
                return videoFile;
            }
            else {
                console.warn('[Gui] Video file not found in VFS:', videoFileName);
                const alternativeNames = ['ra2ts_l.bik', 'ra2ts_l.mp4', 'menu.webm', 'menu.mp4', 'ra2ts_l.avi'];
                for (const altName of alternativeNames) {
                    console.log(`[Gui] Checking alternative video file: ${altName}`);
                    if (Engine.vfs.fileExists(altName)) {
                        console.log('[Gui] Found alternative video file:', altName);
                        if (altName.endsWith('.bik')) {
                            console.warn(`[Gui] Found .bik file but cannot play directly: ${altName}`);
                            console.warn('[Gui] .bik files need to be converted to .webm during import process');
                            continue;
                        }
                        const fileData = Engine.vfs.openFile(altName).asFile();
                        const videoFile = new File([fileData], altName, {
                            type: altName.endsWith('.mp4') ? "video/mp4" : "video/webm"
                        });
                        console.log('[Gui] Created alternative video File object:', videoFile.name, videoFile.size, 'bytes');
                        return videoFile;
                    }
                }
                console.warn('[Gui] No playable video file found, will proceed without video');
                return undefined;
            }
        }
        catch (error) {
            console.error('[Gui] Failed to read video file from VFS:', error);
            return undefined;
        }
    }
    private async routeToInitialScreen(startRoute?: MenuRoute): Promise<void> {
        console.log('[Gui] Routing to initial screen');
        if (!this.rootController || !this.uiScene || !this.jsxRenderer || !this.renderer || !this.messageBoxApi) {
            throw new Error('GUI components not properly initialized');
        }
        this.renderer.addScene(this.uiScene);
        this.rootEl.appendChild(this.uiScene.getHtmlContainer().getElement()!);
        console.log('[Gui] Added UiScene HTML container to DOM');
        await this.navigateToMainMenu(startRoute);
    }
    private async navigateToMainMenu(startRoute?: MenuRoute): Promise<void> {
        console.log('[Gui] Navigating to main menu');
        if (!this.rootController || !this.uiScene || !this.jsxRenderer || !this.renderer || !this.messageBoxApi) {
            throw new Error('GUI components not properly initialized');
        }
        const videoSrc = await this.getMainMenuVideoUrl();
        console.log('[Gui] Video source:', videoSrc);
        const subScreens = new Map<MainMenuScreenType, any>();
        subScreens.set(MainMenuScreenType.Home, HomeScreen);
        subScreens.set(MainMenuScreenType.OptionsStorage, OptionsScreen);
        subScreens.set(MainMenuScreenType.Skirmish, SkirmishScreen);
        subScreens.set(MainMenuScreenType.MapSelection, MapSelScreen);
        subScreens.set(MainMenuScreenType.TestEntry, TestEntryScreen);
        subScreens.set(MainMenuScreenType.About, AboutScreen);
        subScreens.set(MainMenuScreenType.Live, LiveScreen);
        subScreens.set(MainMenuScreenType.ModSelection, ModSelScreen);
        subScreens.set(MainMenuScreenType.LanSetup, LanSetupScreen);
        subScreens.set(MainMenuScreenType.Online, OnlineScreen);
        subScreens.set(MainMenuScreenType.Options, OptionsScreen);
        subScreens.set(MainMenuScreenType.OptionsSound, OptionsScreen);
        subScreens.set(MainMenuScreenType.OptionsKeyboard, OptionsScreen);
        subScreens.set(MainMenuScreenType.ReplaySelection, ReplaySelScreen);
        let replayManager: ReplayManager | undefined;
        try {
            const replayDirHandle = await Engine.getReplayDir();
            if (replayDirHandle) {
                replayManager = new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(replayDirHandle) as any));
            }
        }
        catch (error) {
            console.error('[Gui] Failed to initialize persistent replay storage', error);
        }
        replayManager ??= new ReplayManager(new ReplayStorageMemStorage());
        const mainMenuRootScreen = new MainMenuRootScreen(subScreens, this.uiScene, this.strings, Engine.images, this.jsxRenderer, this.messageBoxApi, this.appVersion, this.config, videoSrc, this.sound, this.music, this.generalOptions, this.localPrefs, this.fullScreen, this.mixer, this.keyBinds, this.rootController, this.onlineLobby);
        (mainMenuRootScreen as any).replayManager = replayManager;
        this.rootController.addScreen(ScreenType.MainMenuRoot, mainMenuRootScreen);
        const route = startRoute ?? (this.onlineLobby?.isExpected ? new MainMenuRoute(MainMenuScreenType.Online, {}) : undefined);
        const opening = this.rootController.goToScreenBlocking(ScreenType.MainMenuRoot, route && { route });
        const arrival = this.addMatchScreens(replayManager);
        void arrival
            .catch((error) => console.error('[Gui] The code of a match is missing', error))
            .then(() => this.startPackDownload());
        this.rootController.expectScreens(arrival, () => this.waitForMatchCode(arrival));
        await opening;
    }
    /** The big files of a match arrive while the player is in the menus. */
    private startPackDownload(): void {
        const download = new PackDownload(import.meta.env.VITE_PACK_FILES ?? [], this.localPrefs);
        if (download.isComplete || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) {
            return;
        }
        const note = new PackDownloadNote(this.rootEl, this.strings.get('TS:Preloading'));
        const follow = (): void => {
            if (this.rootController!.getCurrentScreenType() === ScreenType.MainMenuRoot && !download.isComplete) {
                download.resume();
                note.show(download.progress);
            }
            else {
                download.pause();
                note.hide();
            }
        };
        download.onProgress.subscribe(follow);
        this.rootController!.onScreenChange.subscribe(follow);
        this.stopPackDownload = () => {
            download.pause();
            note.dispose();
        };
        follow();
    }
    /** Somebody started a match before its code had arrived. */
    private async waitForMatchCode(arrival: Promise<void>): Promise<void> {
        this.messageBoxApi!.show(this.strings.get('TS:MatchCodeLoading'), []);
        try {
            await arrival;
            this.messageBoxApi!.destroy();
        }
        catch {
            this.messageBoxApi!.show(this.strings.get('TS:StartFailed'), [{ label: this.strings.get('TS:ReloadPage'), onClick: () => window.location.reload() }], { kind: 'error', onClose: () => undefined });
        }
    }
    private async addMatchScreens(replayManager: ReplayManager): Promise<void> {
        const {
            DiploScreen, GameLoader, GameMenuHomeScreen, GameMenuScreenType, GameScreen, LoadingScreenApiFactory, ReplayScreen, VxlGeometryCache, VxlGeometryPool, preloadPictures, registerBuiltInBot,
        } = await import('./gui/matchCode.js');
        registerBuiltInBot();
        const errorHandler = new ErrorHandler(this.messageBoxApi, this.strings);
        const gameResBaseUrl = this.config.gameresBaseUrl ?? '';
        const mapsBaseUrl = this.config.mapsBaseUrl ?? '';
        console.log('[Gui] Creating game loaders', { gameResBaseUrl, mapsBaseUrl });
        const gameResLoader = this.cdnResourceLoader ?? new ResourceLoader(gameResBaseUrl);
        const mapResLoader = new ResourceLoader(mapsBaseUrl);
        const mapFileLoader = new MapFileLoader(mapResLoader, (Engine as any).vfs);
        const rules = new Rules(Engine.getRules(), undefined);
        const loadingScreenApiFactory = new LoadingScreenApiFactory(rules, this.strings, this.uiScene, this.jsxRenderer!, undefined);
        void preloadPictures();
        const gameModes = Engine.getMpModes();
        const speedCheat = new BoxedVar<boolean>(false);
        const mutedPlayers = new Set<string>();
        const tauntsEnabled = new BoxedVar<boolean>(this.localPrefs.getBool(StorageKey.TauntsEnabled, true));
        tauntsEnabled.onChange.subscribe((value: boolean) => {
            this.localPrefs.setItem(StorageKey.TauntsEnabled, String(Number(value)));
        });
        const clientApi = new ClientApi();
        window.dispatchEvent(new CustomEvent('CdApiReady', { detail: clientApi }));
        (window as any).CdApi = clientApi;
        const { strings, fullScreen, messageBoxApi, mixer, sound, localPrefs: prefs } = this, menuScreens = new Map<number, MatchMenuScreen>();
        menuScreens.set(GameMenuScreenType.Home, new GameMenuHomeScreen({ strings, fullScreen: fullScreen!, messageBoxApi }));
        menuScreens.set(GameMenuScreenType.Diplo, new DiploScreen({ strings, gameModes, taunts: tauntsEnabled, mutedPlayers }));
        menuScreens.set(GameMenuScreenType.Options, new OptionsScreen({
            strings, options: this.generalOptions!, prefs, fullScreen: fullScreen!, mixer: mixer!, music: this.music, keyBinds: this.keyBinds!, messageBoxApi, isInMatch: true,
        }));
        const matchMenu: MatchMenuKit = { screens: menuScreens, frame: { strings, fullScreen, sound, mixer, prefs }, stage: this.uiScene! };
        const sharedVxlGeometryPool = new VxlGeometryPool(new VxlGeometryCache(null, Engine.getActiveMod?.() ?? null), this.generalOptions!.graphics.models.value);
        const buildingImageDataCache = new Map();
        const prepareView = async (game: any, onProgress: (share: number) => void): Promise<void> => {
            if (this.generalOptions!.graphics.view.value !== ViewMode.Classic) {
                await prepareModels(game, onProgress);
            }
        };
        const engineVersion = Engine.getVersion();
        const engineModHash = String(Engine.getModHash());
        const gameScreen = new GameScreen(undefined, undefined, undefined, undefined, undefined, engineVersion, engineModHash, errorHandler, matchMenu, loadingScreenApiFactory, undefined, undefined, this.config, this.strings, this.renderer, this.uiScene, this.runtimeVars || {}, this.messageBoxApi, this.toastApi, this.uiAnimationLoop, this.viewport, this.jsxRenderer, this.pointer, this.sound, this.music, this.mixer, this.keyBinds, this.generalOptions, this.localPrefs, undefined, undefined, replayManager, this.fullScreen, mapFileLoader, undefined, Engine.getMapList?.(), new GameLoader(this.appVersion, undefined, gameResLoader, gameResLoader, rules, gameModes, this.sound, (console as any), console, speedCheat, this.gameResConfig!, sharedVxlGeometryPool, buildingImageDataCache, (this as any).runtimeVars?.debugBotIndex, this.config.devMode ?? false, this.strings, prepareView), sharedVxlGeometryPool, buildingImageDataCache, mutedPlayers, tauntsEnabled, speedCheat, undefined, clientApi.battleControl);
        (gameScreen as any).setController?.(this.rootController);
        this.rootController.addScreen(ScreenType.Game, gameScreen as any);
        const replayGameLoader = new GameLoader(this.appVersion, undefined, gameResLoader, gameResLoader, rules, gameModes, this.sound, (console as any), console, speedCheat, this.gameResConfig!, sharedVxlGeometryPool, buildingImageDataCache, (this as any).runtimeVars?.debugBotIndex, this.config.devMode ?? false, this.strings, prepareView);
        const replayScreen = new ReplayScreen(engineVersion, engineModHash, errorHandler, matchMenu, loadingScreenApiFactory, this.config as any, this.strings, this.renderer as any, this.uiScene as any, this.runtimeVars || {} as any, this.messageBoxApi as any, this.uiAnimationLoop as any, this.viewport as any, this.jsxRenderer as any, this.pointer as any, this.sound as any, this.music as any, this.keyBinds as any, this.generalOptions as any, undefined as any, this.fullScreen as any, mapFileLoader as any, replayGameLoader as any, sharedVxlGeometryPool as any, buildingImageDataCache as any, (params?: any, screen = ScreenType.MainMenuRoot) => {
            this.rootController!.goToScreen(screen, params);
        }, clientApi.battleControl);
        this.rootController.addScreen(ScreenType.Replay, replayScreen as any);
    }
    private startAnimationLoop(): void {
        console.log('[Gui] Animation loop already started by UiAnimationLoop');
    }
    getRootController(): RootController {
        if (!this.rootController) {
            throw new Error('Root controller is not initialized');
        }
        return this.rootController;
    }
    getMessageBoxApi(): MessageBoxApi {
        if (!this.messageBoxApi) {
            throw new Error('MessageBoxApi is not initialized');
        }
        return this.messageBoxApi;
    }
    async destroy(): Promise<void> {
        console.log('[Gui] Destroying GUI system');
        await this.rootController?.leaveCurrentScreen();
        this.onlineLobby?.disconnect();
        this.stopPackDownload?.();
        this.endGuard?.();
        this.viewport.onChange.unsubscribe(this.handleViewportChange);
        try {
            ShpBuilder.clearCaches();
            TextureUtils.cache.forEach((texture) => texture.dispose());
            TextureUtils.cache.clear();
        }
        catch (e) {
            console.warn('[Gui] Failed to clear caches during destroy:', e);
        }
        if (this.messageBoxApi) {
            this.messageBoxApi.destroy();
        }
        if (this.music) {
            this.music.stopPlaying();
            this.music.dispose();
        }
        this.stopPartSounds?.();
        if (this.sound) {
            this.sound.dispose();
        }
        if (this.audioSystem) {
            this.audioSystem.dispose();
        }
        if (this.mixer) {
            this.localPrefs.setItem(StorageKey.Mixer, this.mixer.serialize());
        }
        if (this.music) {
            this.localPrefs.setItem(StorageKey.MusicOpts, this.music.serializeOptions());
        }
        const debugRoot = (window as any).__ra2debug;
        if (debugRoot) {
            debugRoot.audioSystem = undefined;
            debugRoot.mixer = undefined;
            debugRoot.music = undefined;
            debugRoot.generalOptions = undefined;
            debugRoot.keyBinds = undefined;
            debugRoot.fullScreen = undefined;
            debugRoot.localPrefs = undefined;
        }
        if (this.uiAnimationLoop) {
            this.uiAnimationLoop.destroy();
        }
        if (this.rootController) {
            this.rootController.destroy();
        }
        if (this.uiScene) {
            const htmlElement = this.uiScene.getHtmlContainer().getElement();
            if (htmlElement && this.rootEl.contains(htmlElement)) {
                this.rootEl.removeChild(htmlElement);
            }
            this.uiScene.destroy();
        }
        this.outputScale?.dispose();
        this.graphicsNotice?.dispose();
        this.qualityNotice?.dispose();
        if (this.renderer) {
            this.rootEl.removeChild(this.renderer.getCanvas());
            this.renderer.dispose();
        }
    }
    private async initAudioSystem(): Promise<void> {
        console.log('[Gui] Initializing audio system');
        try {
            let mixer: Mixer;
            const mixerData = this.localPrefs.getItem(StorageKey.Mixer);
            if (mixerData) {
                try {
                    mixer = new Mixer().unserialize(mixerData);
                    console.log('[Gui] Loaded mixer settings from local storage');
                }
                catch (error) {
                    console.warn('Failed to read mixer values from local storage', error);
                    mixer = this.createDefaultMixer();
                }
            }
            else {
                mixer = this.createDefaultMixer();
            }
            mixer.setMuted(ChannelType.Master, this.localPrefs.getBool(StorageKey.Muted));
            this.mixer = mixer;
            this.audioSystem = new AudioSystem(mixer as any);
            const debugRoot = ((window as any).__ra2debug ??= {});
            debugRoot.audioSystem = this.audioSystem;
            debugRoot.mixer = this.mixer;
            if (Engine.vfs) {
                const soundIni = Engine.getIni('sound.ini');
                const soundSpecs = new SoundSpecs(soundIni);
                const audioVisualRules = {
                    ini: {
                        getString: (key: string) => {
                            try {
                                const rulesIni = Engine.getIni('rules.ini');
                                const audioVisualSection = rulesIni.getSection('AudioVisual');
                                if (audioVisualSection) {
                                    return audioVisualSection.getString(key);
                                }
                            }
                            catch (error) {
                                console.warn(`[Gui] Failed to get AudioVisual setting for key "${key}":`, error);
                            }
                            return undefined;
                        }
                    }
                };
                const soundAudioSystemAdapter = {
                    initialize: () => this.audioSystem!.initialize(),
                    dispose: () => this.audioSystem!.dispose(),
                    playWavFile: (file: any, channel: ChannelType, volume?: number, pan?: number, delay?: number, rate?: number, loop?: boolean) => {
                        return this.audioSystem!.playWavFile(file, channel, volume, pan, delay, rate, loop);
                    },
                    playWavSequence: (files: any[], channel: ChannelType, volume?: number, pan?: number, delay?: number, rate?: number) => {
                        return this.audioSystem!.playWavSequence(files, channel, volume, pan, delay, rate);
                    },
                    playWavLoop: (files: any[], channel: ChannelType, volume?: number, pan?: number, delayMs?: {
                        min: number;
                        max: number;
                    }, rate?: number, attack?: boolean, decay?: boolean, loops?: number) => {
                        return this.audioSystem!.playWavLoop(files, channel, volume, pan, delayMs, rate, attack, decay, loops);
                    },
                    setMuted: (muted: boolean) => this.audioSystem!.setMuted(muted),
                    getInput: (channel: ChannelType) => this.audioSystem!.getInput(channel),
                    isInitialized: () => this.audioSystem!.isInitialized(),
                    isSuspended: () => this.audioSystem!.isSuspended(),
                    isAwake: this.audioSystem.isAwake,
                };
                this.sound = new Sound(soundAudioSystemAdapter, Engine.getSounds(), soundSpecs, audioVisualRules, document);
                if (!this.gameResConfig?.isCdn()) {
                    this.sound.originals = new OriginalSounds(Engine.getSounds(), soundSpecs);
                }
                this.sound.initialize();
                this.stopPartSounds = listenToParts(document, this.sound);
                // Small, and wanted for the very click that wakes the sound.
                void this.loadUiSounds().catch((error) => console.warn('[Gui] The sounds of the menus are not available', error));
                console.log('[Gui] Sound system initialized');
            }
            await this.initMusicSystem();
            console.log('[Gui] Audio system initialization completed');
        }
        catch (error) {
            console.error('[Gui] Failed to initialize audio system:', error);
        }
    }
    /** Nothing big is loaded for somebody who cannot hear it. */
    private untilAudible(): Promise<void> {
        const { isAwake } = this.audioSystem!;
        return isAwake.value ? Promise.resolve() : new Promise((resolve) => isAwake.onChange.subscribeOnce(() => resolve()));
    }
    private async loadUiSounds(): Promise<void> {
        const { UiSounds } = await import('./engine/sound/UiSounds.js');
        const uiSounds = new UiSounds(() => this.audioSystem?.getInput(ChannelType.Ui));
        uiSounds.prepare();
        this.sound!.uiSounds = uiSounds;
    }
    private createDefaultMixer(): Mixer {
        const mixer = new Mixer();
        mixer.setVolume(ChannelType.Master, 0.7);
        mixer.setVolume(ChannelType.CreditTicks, 0.2);
        mixer.setVolume(ChannelType.Music, 0.45);
        mixer.setVolume(ChannelType.Ambient, 0.45);
        mixer.setVolume(ChannelType.Effect, 0.5);
        mixer.setVolume(ChannelType.Voice, 0.8);
        mixer.setVolume(ChannelType.Ui, 0.5);
        console.log('[Gui] Created default mixer settings');
        return mixer;
    }
    private async initMusicSystem(): Promise<void> {
        if (!this.audioSystem || !Engine.vfs) {
            console.warn('[Gui] Cannot initialize music system - missing dependencies');
            return;
        }
        try {
            const { OwnMusic } = await import('./engine/sound/music/OwnMusic.js');
            const { MusicDeck } = await import('./engine/sound/music/MusicDeck.js');
            const { readPieces } = await import('./engine/sound/music/MusicPieces.js');
            const load = async (file: string): Promise<Response> => {
                const response = await fetch(`/res/music/${file}?v=${this.appVersion}`);
                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}`);
                }
                return response;
            };
            const deck = new MusicDeck(() => this.audioSystem?.getInput(ChannelType.Music), async (id) => (await load(`${id}.mp3`)).arrayBuffer());
            this.music = new Music(await this.findOriginalMusic(), new OwnMusic(deck, {
                loadPieces: async () => readPieces(await (await load('index.json')).json()),
                untilAudible: () => this.untilAudible(),
                getLanguage: () => this.strings.locale.slice(0, 2),
            }));
            const musicOptions = this.localPrefs.getItem(StorageKey.MusicOpts);
            if (musicOptions) {
                this.music.unserializeOptions(musicOptions);
            }
            const debugRoot = ((window as any).__ra2debug ??= {});
            debugRoot.music = this.music;
            console.log('[Gui] Music system initialized');
        }
        catch (error) {
            console.error('[Gui] Failed to initialize music system:', error);
        }
    }
    /** The music of the player's own files, if there is any. */
    private async findOriginalMusic(): Promise<OriginalMusic | undefined> {
        try {
            if (!(await Engine.rfs?.containsEntry(Engine.rfsSettings.musicDir))) {
                return undefined;
            }
            const themeIni = Engine.getIni(Engine.getFileNameVariant('theme.ini'));
            return {
                audioSystem: {
                    playMusicFile: async (file: any, repeat: boolean, onEnded?: () => void): Promise<boolean> => {
                        try {
                            await this.audioSystem!.playMusicFile(file, repeat, onEnded);
                            return true;
                        }
                        catch (error) {
                            console.error('Failed to play music file:', error);
                            return false;
                        }
                    },
                    stopMusic: () => this.audioSystem!.stopMusic(),
                },
                audioFiles: Engine.getThemes(),
                musicSpecs: new MusicSpecs(themeIni),
            };
        }
        catch (error) {
            console.warn('[Gui] The original music cannot be used', error);
        }
    }
    private async initOptionsSystem(): Promise<void> {
        console.log('[Gui] Initializing options system');
        if (!this.generalOptions) {
            this.generalOptions = new GeneralOptions();
            const optionsData = this.localPrefs.getItem(StorageKey.Options);
            if (optionsData) {
                try {
                    this.generalOptions.unserialize(optionsData);
                    console.log('[Gui] Loaded general options from local storage');
                }
                catch (error) {
                    console.warn('Failed to read general options from local storage', error);
                }
            }
        }
        if (!this.fullScreen) {
            this.fullScreen = new FullScreen(document);
            this.fullScreen.init();
        }
        const keyboardIniFileName = Engine.getFileNameVariant('keyboard.ini');
        this.keyBinds = new KeyBinds(Engine.rfs?.getRootDirectory?.(), keyboardIniFileName, Engine.getIni(keyboardIniFileName));
        await this.keyBinds.load();
        commandKeys.use(this.keyBinds, this.strings);
        const debugRoot = ((window as any).__ra2debug ??= {});
        debugRoot.generalOptions = this.generalOptions;
        debugRoot.keyBinds = this.keyBinds;
        debugRoot.fullScreen = this.fullScreen;
        debugRoot.localPrefs = this.localPrefs;
        const performanceOptions = this.generalOptions.performance;
        attachPerformanceOptions(performanceOptions);
        const runtimeVars = this.runtimeVars ?? {};
        this.runtimeVars = Object.assign(runtimeVars, {
            debugWireframes: runtimeVars.debugWireframes ?? new BoxedVar<boolean>(false),
            debugPaths: runtimeVars.debugPaths ?? new BoxedVar<boolean>(false),
            debugText: runtimeVars.debugText ?? new BoxedVar<boolean>(false),
            debugBotIndex: runtimeVars.debugBotIndex ?? new BoxedVar<number>(0),
            debugLogging: runtimeVars.debugLogging ?? new BoxedVar<boolean>(false),
            debugGameState: runtimeVars.debugGameState ?? new BoxedVar<boolean>(false),
            forceResolution: runtimeVars.forceResolution ?? new BoxedVar<string | undefined>(undefined),
            freeCamera: runtimeVars.freeCamera ?? new BoxedVar<boolean>(false),
            fps: runtimeVars.fps ?? new BoxedVar<boolean>(false),
            persistentHoverTags: runtimeVars.persistentHoverTags ?? new BoxedVar<boolean>(false),
            cheatsEnabled: runtimeVars.cheatsEnabled ?? new BoxedVar<boolean>(false),
            fullScreenZoomOut: runtimeVars.fullScreenZoomOut ?? new BoxedVar<number>(1.3),
            perfRaycastHelperReuse: performanceOptions.raycastHelperReuse,
            perfEntityIntersectTraversal: performanceOptions.entityIntersectTraversal,
            perfMapTileHitTest: performanceOptions.mapTileHitTest,
            perfWorldViewportCache: performanceOptions.worldViewportCache,
            perfWorldSoundLoopCache: performanceOptions.worldSoundLoopCache,
            perfTelemetry: performanceOptions.telemetry,
        });
        debugRoot.runtimeVars = this.runtimeVars;
        installPerformanceDebugApi(debugRoot);
        console.log('[Gui] Runtime vars ready', Object.keys(this.runtimeVars));
        console.log('[Gui] Options system initialized');
    }
}
