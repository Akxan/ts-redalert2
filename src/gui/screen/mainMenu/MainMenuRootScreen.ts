import { RootScreen } from '../RootScreen';
import { MenuShell } from '../../shell/MenuShell';
import { MainMenuController } from './MainMenuController';
import { MainMenuScreenType } from '../ScreenType';
import { ScoreScreen } from './score/ScoreScreen';
import { HomeNotes } from './main/HomeNotes';
import { StartScreen } from './main/StartScreen';
import { Strings } from '../../../data/Strings';
import { ShpFile } from '../../../data/ShpFile';
import { JsxRenderer } from '../../jsx/JsxRenderer';
import { LazyResourceCollection } from '../../../engine/LazyResourceCollection';
import { MessageBoxApi } from '../../component/MessageBoxApi';
import { Config } from '../../../Config';
import { browserFileSystemAccess } from '../../../engine/gameRes/browserFileSystemAccess';
import { PregameController } from './lobby/PregameController';
import type { OnlineLobby } from './online/OnlineLobby';
import type { OptionsTab } from '../options/OptionsNeeds';
import { ErrorHandler } from '../../../ErrorHandler';
import { Rules } from '../../../game/rules/Rules';
import { MapFileLoader } from '../game/MapFileLoader';
import { Engine } from '../../../engine/Engine';
import { ResourceLoader } from '../../../engine/ResourceLoader';
import { RealFileSystemDir } from '../../../data/vfs/RealFileSystemDir';
import { ModManager } from './modSel/ModManager';
export interface UiScene {
    menuViewport: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    viewport: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    add(object: any): void;
    remove(object: any): void;
}
/** Every part of the options has an address of its own, all of them are one page. */
const OPTIONS_TABS: Partial<Record<MainMenuScreenType, OptionsTab>> = { [MainMenuScreenType.Options]: 'game', [MainMenuScreenType.OptionsSound]: 'sound', [MainMenuScreenType.OptionsKeyboard]: 'keys', [MainMenuScreenType.OptionsStorage]: 'storage' };
/** Where the viewers of a broadcast fight. */
const LIVE_MAP = '2_reconcile.map';
/** The start page is only for the first time: neither after a match nor for somebody who came by a link to another page. */
let hasStarted = false;
export class MainMenuRootScreen extends RootScreen {
    private subScreens: Map<MainMenuScreenType, any>;
    private rules?: Rules;
    private uiScene: UiScene;
    private strings: Strings;
    private jsxRenderer: JsxRenderer;
    private messageBoxApi: MessageBoxApi;
    private sound?: any;
    private music?: any;
    private appVersion: string;
    private generalOptions?: any;
    private localPrefs?: any;
    private fullScreen?: any;
    private mixer?: any;
    private keyBinds?: any;
    private rootController?: any;
    private config: Config;
    private onlineLobby?: OnlineLobby;
    private mainMenu?: MenuShell;
    /** The menu that was left for a match, until the loading page lies over it. */
    private leftMenu?: MenuShell;
    private mainMenuCtrl?: MainMenuController;
    private lanSetupScreen?: any;
    private onlineScreen?: any;
    constructor(subScreens: Map<MainMenuScreenType, any>, uiScene: UiScene, strings: Strings, _images: LazyResourceCollection<ShpFile>, jsxRenderer: JsxRenderer, messageBoxApi: MessageBoxApi, appVersion: string, config: Config, _videoSrc?: string | File, sound?: any, music?: any, generalOptions?: any, localPrefs?: any, fullScreen?: any, mixer?: any, keyBinds?: any, rootController?: any, onlineLobby?: OnlineLobby) {
        super();
        this.subScreens = subScreens;
        this.uiScene = uiScene;
        this.strings = strings;
        this.jsxRenderer = jsxRenderer;
        this.messageBoxApi = messageBoxApi;
        this.appVersion = appVersion;
        this.config = config;
        this.sound = sound;
        this.music = music;
        this.generalOptions = generalOptions;
        this.localPrefs = localPrefs;
        this.fullScreen = fullScreen;
        this.mixer = mixer;
        this.keyBinds = keyBinds;
        this.rootController = rootController;
        this.onlineLobby = onlineLobby;
    }
    createView(): void {
        this.mainMenu = new MenuShell({
            strings: this.strings,
            fullScreen: this.fullScreen,
            sound: this.sound,
            mixer: this.mixer,
            prefs: this.localPrefs,
        }, this.jsxRenderer);
    }
    createViewAndController(): MainMenuController {
        console.log('[MainMenuRootScreen] Creating view and controller');
        this.createView();
        this.mainMenuCtrl = new MainMenuController(this.mainMenu, this.sound, this.music);
        const debugRoot = ((window as any).__ra2debug ??= {});
        debugRoot.mainMenu = this.mainMenu;
        debugRoot.mainMenuController = this.mainMenuCtrl;
        this.mainMenuCtrl.onScreenChange.subscribe((screenType, _controller) => {
            if (screenType !== undefined) {
                console.log(`[MainMenuRootScreen] Navigated to screen: ${screenType}`);
            }
            else {
                console.log('[MainMenuRootScreen] Navigated to previous screen');
            }
        });
        return this.mainMenuCtrl;
    }
    /** Every page lays itself out anew in the window it finds. */
    onViewportChange(): void {
        this.mainMenu?.setViewport(this.uiScene.menuViewport);
    }
    async onEnter(params?: any): Promise<void> {
        console.log('[MainMenuRootScreen] Entering main menu root screen');
        const controller = this.createViewAndController();
        // So that the main menu knows all its entries when it opens.
        void this.onlineLobby?.checkServer();
        // First of all, so that there is something to see while the pages are made.
        this.dropLeftMenu();
        this.uiScene.add(this.mainMenu);
        this.mainMenu!.open();
        if (!this.subScreens.has(MainMenuScreenType.Score)) {
            this.subScreens.set(MainMenuScreenType.Score, ScoreScreen as any);
        }
        this.subScreens.set(MainMenuScreenType.Start, StartScreen);
        for (const [screenType, screenClass] of this.subScreens) {
            const screen: any = await this.createScreen(screenType, screenClass, controller);
            if (screen) {
                if (screen.setController) {
                    screen.setController(controller);
                }
                controller.addScreen(screenType, screen);
            }
        }
        const first = hasStarted ? MainMenuScreenType.Home : MainMenuScreenType.Start;
        hasStarted = true;
        setTimeout(() => {
            if (params?.route) {
                controller.goToScreen(params.route.screenType, params.route.params);
            }
            else {
                controller.goToScreen(first);
            }
        }, 0);
    }
    private async createScreen(screenType: MainMenuScreenType, screenClass: any, _controller: any): Promise<any> {
        let screen: any;
        const optionsTab = OPTIONS_TABS[screenType];
        if (optionsTab) {
            screen = new screenClass({
                strings: this.strings, options: this.generalOptions, prefs: this.localPrefs, fullScreen: this.fullScreen, mixer: this.mixer, music: this.music, keyBinds: this.keyBinds, messageBoxApi: this.messageBoxApi, isInMatch: false,
            }, optionsTab);
        }
        else if (screenType === MainMenuScreenType.Skirmish) {
            console.log('[MainMenuRootScreen] Creating SkirmishScreen with real dependencies');
            const errorHandler = new ErrorHandler(this.messageBoxApi, this.strings);
            const rules = this.getRules();
            const mapResourceLoader = new ResourceLoader(this.config.mapsBaseUrl ?? '');
            const mapFileLoader = new MapFileLoader(mapResourceLoader, Engine.vfs);
            const mapList = Engine.getMapList();
            const gameModes = Engine.getMpModes();
            screen = new screenClass(this.rootController, errorHandler, this.messageBoxApi, this.strings, rules, this.jsxRenderer, mapFileLoader, mapList, gameModes, this.localPrefs, this.generalOptions);
        }
        else if (screenType === MainMenuScreenType.MapSelection) {
            console.log('[MainMenuRootScreen] Creating MapSelScreen with real dependencies');
            const errorHandler = new ErrorHandler(this.messageBoxApi, this.strings);
            const mapResourceLoader = new ResourceLoader(this.config.mapsBaseUrl ?? '');
            const mapFileLoader = new MapFileLoader(mapResourceLoader, Engine.vfs);
            const mapList = Engine.getMapList();
            const gameModes = Engine.getMpModes();
            let mapDir: any = undefined;
            try {
                const mapDirHandle = await Engine.getMapDir();
                if (mapDirHandle) {
                    mapDir = new RealFileSystemDir(mapDirHandle);
                }
            }
            catch (e) {
                console.error("[MainMenuRootScreen] Couldn't get map dir", e);
            }
            const fsAccessLib = browserFileSystemAccess;
            const sentry = undefined as any;
            screen = new screenClass(this.strings, this.jsxRenderer, mapFileLoader, errorHandler, this.messageBoxApi, this.localPrefs, mapList, gameModes, mapDir, fsAccessLib, sentry);
        }
        else if (screenType === MainMenuScreenType.Score) {
            screen = new screenClass(this.strings, (this as any).wolService);
        }
        else if (screenType === MainMenuScreenType.ReplaySelection) {
            screen = new screenClass({
                strings: this.strings, engineVersion: Engine.getVersion(), engineModHash: String(Engine.getModHash()), rootController: this.rootController, errorHandler: new ErrorHandler(this.messageBoxApi, this.strings), messageBoxApi: this.messageBoxApi,
                replayManager: (this as any).replayManager, rules: this.getRules(), mapFileLoader: new MapFileLoader(new ResourceLoader(this.config.mapsBaseUrl ?? ''), Engine.vfs), mapList: Engine.getMapList(), gameModes: Engine.getMpModes(),
            });
        }
        else if (screenType === MainMenuScreenType.LanSetup) {
            // The connections of a room last longer than the menu, which is built anew after every match.
            if (this.lanSetupScreen) {
                return this.lanSetupScreen;
            }
            const rules = this.getRules();
            const mapResourceLoader = new ResourceLoader(this.config.mapsBaseUrl ?? '');
            const mapFileLoader = new MapFileLoader(mapResourceLoader, Engine.vfs);
            const mapList = Engine.getMapList();
            const gameModes = Engine.getMpModes();
            screen = this.lanSetupScreen = new screenClass(this.rootController, this.strings, this.jsxRenderer, rules, mapFileLoader, mapList, gameModes, this.localPrefs, this.messageBoxApi);
        }
        else if (screenType === MainMenuScreenType.Online) {
            // Goes on after a match with the rules its player has set up.
            if (this.onlineScreen) {
                return this.onlineScreen;
            }
            const mapFileLoader = new MapFileLoader(new ResourceLoader(this.config.mapsBaseUrl ?? ''), Engine.vfs);
            const gameModes = Engine.getMpModes();
            const createPregame = () => new PregameController(this.strings, this.getRules(), mapFileLoader, Engine.getMapList(), gameModes, this.localPrefs, this.onlineLobby!.name);
            screen = this.onlineScreen = new screenClass(this.onlineLobby, this.strings, this.jsxRenderer, gameModes, this.messageBoxApi, createPregame, mapFileLoader);
        }
        else if (screenType === MainMenuScreenType.Home) {
            const notes = new HomeNotes({
                strings: this.strings,
                prefs: this.localPrefs,
                maps: () => Engine.getMapList()?.getAll() ?? [],
                replays: (this as any).replayManager,
                effects: this.generalOptions?.graphics.effects,
                mixer: this.mixer,
                activeMod: () => Engine.getActiveMod(),
            });
            screen = new screenClass(this.strings, this.appVersion, notes, this.onlineLobby);
        }
        else if (screenType === MainMenuScreenType.About) {
            screen = new screenClass(this.strings, this.appVersion, this.localPrefs, {
                patchNotesUrl: this.config.patchNotesUrl,
                hasArtwork: !!this.config.gameresBaseUrl,
                countMaps: () => Engine.getMapList()?.getAll().length ?? 0,
            });
        }
        else if (screenType === MainMenuScreenType.Live) {
            screen = new screenClass(this.strings, { getMap: () => Engine.getMapList()?.getAll().find(({ fileName }) => fileName.toLowerCase() === LIVE_MAP) });
        }
        else if (screenType === MainMenuScreenType.ModSelection) {
            let modDir: RealFileSystemDir | undefined;
            try {
                const handle = await Engine.getModDir();
                modDir = handle && new RealFileSystemDir(handle);
            }
            catch (error) {
                console.error('[MainMenuRootScreen] The folder of the mods cannot be opened', error);
            }
            // What the server offers lies there together with its list.
            const loader = this.config.modsBaseUrl ? new ResourceLoader(this.config.modsBaseUrl) : undefined;
            screen = new screenClass(this.strings, {
                errorHandler: new ErrorHandler(this.messageBoxApi, this.strings),
                messageBoxApi: this.messageBoxApi,
                manager: modDir && new ModManager(window.location, modDir, loader),
                activeId: Engine.getActiveMod(),
                sdkUrl: this.config.modSdkUrl,
                loader,
                files: browserFileSystemAccess,
            });
        }
        else if (screenType === MainMenuScreenType.Start) {
            screen = new screenClass(this.strings, this.localPrefs, this.fullScreen, this.sound, this.sound?.audioSystem);
        }
        else {
            screen = new screenClass(this.strings, this.messageBoxApi, this.appVersion);
        }
        return screen;
    }
    /** One for all screens: they only look things up, and it takes a while to build. */
    private getRules(): Rules {
        return this.rules ??= new Rules(Engine.getRules());
    }
    async onLeave(): Promise<void> {
        console.log('[MainMenuRootScreen] Leaving main menu root screen');
        await this.mainMenu?.depart();
        if (this.mainMenuCtrl) {
            await this.mainMenuCtrl.leaveCurrentScreen();
            this.mainMenuCtrl.destroy();
            this.mainMenuCtrl = undefined;
        }
        const debugRoot = (window as any).__ra2debug;
        if (debugRoot) {
            delete debugRoot.mainMenu;
            delete debugRoot.mainMenuController;
        }
        const menu = this.leftMenu = this.mainMenu;
        this.mainMenu = undefined;
        void menu?.untilCovered().then(() => menu === this.leftMenu && this.dropLeftMenu());
    }
    private dropLeftMenu(): void {
        if (this.leftMenu) {
            this.uiScene.remove(this.leftMenu);
            this.leftMenu.destroy();
            this.leftMenu = undefined;
        }
    }
    update(deltaTime: number): void {
        if (this.mainMenuCtrl) {
            this.mainMenuCtrl.update(deltaTime);
        }
        if (this.mainMenu) {
            this.mainMenu.update(deltaTime);
        }
    }
    destroy(): void {
        console.log('[MainMenuRootScreen] Destroying');
        this.lanSetupScreen?.dispose();
        this.dropLeftMenu();
        if (this.mainMenuCtrl) {
            this.mainMenuCtrl.destroy();
        }
        if (this.mainMenu) {
            this.mainMenu.destroy();
        }
    }
}
