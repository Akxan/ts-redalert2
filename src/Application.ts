import { BoxedVar } from './util/BoxedVar';
import { Routing } from './util/Routing';
import { Config } from './Config';
import { IniFile } from './data/IniFile';
import SplashScreenComponent from './gui/component/SplashScreen';
import type { ComponentProps } from 'react';
import type { Strings } from './data/Strings';
import { getEarlyText } from './language/earlyTexts';
import { startLanguage, type Locale } from './language/languages';
import { fetchTexts, loadStrings } from './language/loadStrings';
import { version as appVersion } from './version';
import { GameRes } from './engine/gameRes/GameRes';
import { GameResConfig } from './engine/gameRes/GameResConfig';
import { GameResSource } from './engine/gameRes/GameResSource';
import { LocalPrefs, StorageKey } from './LocalPrefs';
import type { Viewport, ViewportRect } from './gui/Viewport';
import { Gui, type MenuRoute } from './Gui';
import { BasicErrorBoxApi } from './gui/component/BasicErrorBoxApi';
import { showStopPage } from './gui/component/StopPage';
import { askForContext, isBlock } from './engine/gfx/recovery/askForContext';
import { listWaysOut, openWhenAllowed } from './gui/recovery/GraphicsNotice';
import { MainMenuScreenType } from './gui/screen/ScreenType';
import { RouteHelper } from './RouteHelper';
import { TEST_MENU_ROUTE } from './gui/screen/mainMenu/main/testTools';
import { Engine } from './engine/Engine';
import { ResourceLoader } from './engine/ResourceLoader';
import { RendererError } from './engine/gfx/RendererError';
import { ImageContext } from './gui/component/ImageContext';
import { ConsoleVars } from './ConsoleVars';
import { GeneralOptions } from './gui/screen/options/GeneralOptions';
import { FullScreen } from './gui/FullScreen';
import { browserFileSystemAccess } from './engine/gameRes/browserFileSystemAccess';
import { findAlignment, findWholeScale, measureInGamePixels, watchPixelRatio } from './platform/wholePixels';
import type { TestToolRuntimeContext } from './tools/TestToolSupport';
import { attachPerformanceOptions, installPerformanceDebugApi } from './performance/PerformanceRuntime';
import { getDeviceFacts } from './performance/quality/DeviceProbe';
import { getVisualQuality } from './performance/quality/QualityManager';
import { setupVisualQuality } from './performance/quality/setupVisualQuality';

// Lazy-load the in-app tools. import.meta.glob lets Vite emit a chunk for each of
// them in production builds, while tsc does not follow it, so the entry typecheck
// still leaves the tools out of its compile graph.
const optionalDevModuleImporters = import.meta.glob<any>([
    './tools/*Tester.ts',
    './tools/TestToolSupport.ts',
]);

/** As long as in shell.css. */
const SPLASH_FADE_MS = 240;
export type SplashScreenUpdateCallback = (props: ComponentProps<typeof SplashScreenComponent> | null) => void;
class ViewportAdapter implements Viewport {
    constructor(private boxedVar: BoxedVar<ViewportRect>) { }
    get value(): ViewportRect {
        return this.boxedVar.value;
    }
    getValue(): ViewportRect {
        return this.boxedVar.value;
    }
    rootElement?: HTMLElement;
}
export class Application {
    private static readonly MOBILE_BASE_VIEWPORT = { width: 800, height: 600 };
    private static readonly MIN_DESKTOP_VIEWPORT = { width: 800, height: 600 };
    private async importOptionalDevModule<T = any>(path: string): Promise<T> {
        const importer = optionalDevModuleImporters[`${path}.ts`];
        if (!importer) {
            throw new Error(`Unknown optional dev module: ${path}`);
        }
        return importer();
    }
    public viewport: BoxedVar<ViewportRect>;
    private viewportAdapter: ViewportAdapter;
    public config!: Config;
    private strings!: Strings;
    private readonly locale: Locale;
    private localPrefs: LocalPrefs;
    private rootEl: HTMLElement | null = null;
    private runtimeVars: ConsoleVars;
    private fullScreen: FullScreen;
    private generalOptions: GeneralOptions;
    public routing: Routing;
    private fsAccessLib: any;
    private gameResConfig: GameResConfig | undefined;
    private cdnResourceLoader: any;
    private splashScreenUpdateCallback?: SplashScreenUpdateCallback;
    private gui?: Gui;
    private preferredViewportSize?: {
        width: number;
        height: number;
    } | null;
    private hasLoadedGeneralOptionsFromStorage: boolean = false;
    private followsWindow = false;
    private windowWidth = 0;
    private readonly handleViewportEnvironmentChange = () => {
        const field = document.activeElement;
        const isTyping = field?.matches('textarea, input:not([type=range], [type=checkbox])');
        if (field && isTyping && this.isMobileLayout() && window.innerWidth === this.windowWidth) {
            // The keyboard on the screen. Making room for it would redraw the page and with it the field that was tapped.
            field.addEventListener('blur', this.handleEndOfTyping, { once: true });
            return;
        }
        this.updateViewportSize();
    };
    private readonly handleEndOfTyping = () => {
        setTimeout(this.handleViewportEnvironmentChange, 500);
    };
    private stopWatchingRatio?: () => void;
    private readonly handlePreferredResolutionChange = (resolution?: {
        width: number;
        height: number;
    }) => this.setPreferredViewportSize(resolution);
    private readonly handleForceResolutionChange = (value?: string) => {
        if (!value?.match(/^\d+x\d+$/)) {
            return;
        }
        const [width, height] = value.split('x').map(Number);
        this.setPreferredViewportSize({ width, height });
    };
    constructor(splashScreenUpdateCallback?: SplashScreenUpdateCallback) {
        this.viewport = new BoxedVar({ x: 0, y: 0, width: window.innerWidth, height: window.innerHeight });
        this.viewportAdapter = new ViewportAdapter(this.viewport);
        this.routing = new Routing();
        this.splashScreenUpdateCallback = splashScreenUpdateCallback;
        this.localPrefs = new LocalPrefs(localStorage);
        this.locale = startLanguage(this.localPrefs);
        document.title = getEarlyText('TS:PageTitle');
        this.runtimeVars = new ConsoleVars();
        this.generalOptions = new GeneralOptions();
        this.loadGeneralOptions();
        this.bindPerformanceRuntimeVars();
        this.fullScreen = new FullScreen(document);
        this.updateViewportSize();
    }
    public getVersion(): string {
        return appVersion;
    }
    private async loadConfig(): Promise<void> {
        try {
            const response = await fetch('/config.ini');
            if (!response.ok) {
                throw new Error(`Failed to fetch config.ini: ${response.status} ${response.statusText}`);
            }
            const iniString = await response.text();
            const iniFileInstance = new IniFile(iniString);
            this.config = new Config();
            this.config.load(iniFileInstance);
        }
        catch (error) {
            console.error('[Application] Failed to parse config:', error);
            console.error('[Application] Config parsing failed. Using minimal defaults.');
            this.config = new Config();
            console.error("Failed to load application configuration (config.ini). Using minimal defaults. Some features may not work.");
        }
    }
    private async loadTranslations(): Promise<void> {
        const csfFile = this.config.getGeneralData().getString('csfFile') || 'general.csf';
        this.strings = await loadStrings(this.locale, fetchTexts(this.getVersion(), csfFile));
        // English may have stepped in.
        document.title = getEarlyText('TS:PageTitle');
    }
    private loadGeneralOptions(): void {
        const optionsData = this.localPrefs.getItem(StorageKey.Options);
        if (optionsData) {
            try {
                this.generalOptions.unserialize(optionsData);
                this.hasLoadedGeneralOptionsFromStorage = true;
            }
            catch (error) {
                console.warn('[Application] Failed to read general options from local storage', error);
            }
        }
    }
    /** The game fills the window unless the player or the owner of the site wants a fixed size. */
    private initializePreferredViewportSize(): void {
        const { resolution } = this.generalOptions.graphics, siteSize = this.config?.viewport;
        if (!this.hasLoadedGeneralOptionsFromStorage && siteSize?.width && siteSize.height) {
            resolution.value ??= { ...siteSize };
        }
        this.preferredViewportSize = resolution.value ? { ...resolution.value } : null;
    }
    private bindPerformanceRuntimeVars(): void {
        const performanceOptions = this.generalOptions.performance;
        this.runtimeVars.perfRaycastHelperReuse = performanceOptions.raycastHelperReuse;
        this.runtimeVars.perfEntityIntersectTraversal = performanceOptions.entityIntersectTraversal;
        this.runtimeVars.perfMapTileHitTest = performanceOptions.mapTileHitTest;
        this.runtimeVars.perfWorldViewportCache = performanceOptions.worldViewportCache;
        this.runtimeVars.perfWorldSoundLoopCache = performanceOptions.worldSoundLoopCache;
        this.runtimeVars.perfTelemetry = performanceOptions.telemetry;
        attachPerformanceOptions(performanceOptions);
        const debugRoot = ((window as any).__ra2debug ??= {});
        debugRoot.generalOptions = this.generalOptions;
        debugRoot.runtimeVars = this.runtimeVars;
        Object.defineProperty(debugRoot, 'quality', { configurable: true, get: () => getVisualQuality().describe() });
        installPerformanceDebugApi(debugRoot);
    }
    private setPreferredViewportSize(resolution?: {
        width: number;
        height: number;
    }): void {
        this.preferredViewportSize = resolution ? { ...resolution } : null;
        this.updateViewportSize(this.fullScreen.isFullScreen());
    }
    private getRequestedResolution(): { width: number; height: number; } | undefined {
        if (this.preferredViewportSize === undefined) {
            return this.generalOptions.graphics.resolution.value;
        }
        return this.preferredViewportSize ?? undefined;
    }
    private isMobileLayout(): boolean {
        return !!window.matchMedia?.('(pointer: coarse)')?.matches;
    }
    private getAvailableDisplaySize(): { width: number; height: number; } {
        const viewport = window.visualViewport;
        const width = Math.floor(viewport?.width ?? window.innerWidth ?? document.documentElement.clientWidth ?? Application.MOBILE_BASE_VIEWPORT.width);
        const height = Math.floor(viewport?.height ?? window.innerHeight ?? document.documentElement.clientHeight ?? Application.MOBILE_BASE_VIEWPORT.height);
        return {
            width: Math.max(1, width),
            height: Math.max(1, height),
        };
    }
    private normalizeViewportDimension(value: number, minimum: number): number {
        const normalized = Math.max(minimum, Math.floor(value));
        return normalized - (normalized % 2);
    }
    private computeDesktopViewportSize(availableSize: {
        width: number;
        height: number;
    }): {
        width: number;
        height: number;
    } {
        const wanted = this.getRequestedResolution() ?? availableSize;
        return {
            width: this.normalizeViewportDimension(Math.min(availableSize.width, wanted.width), Application.MIN_DESKTOP_VIEWPORT.width),
            height: this.normalizeViewportDimension(Math.min(availableSize.height, wanted.height), Application.MIN_DESKTOP_VIEWPORT.height),
        };
    }
    private computeViewportSize(isFullScreen: boolean, availableSize: { width: number; height: number; }, mobileLayout: boolean): {
        width: number;
        height: number;
    } {
        if (isFullScreen) {
            if (mobileLayout) {
                const requestedResolution = this.getRequestedResolution();
                const mobileWidth = requestedResolution?.width ?? Application.MOBILE_BASE_VIEWPORT.width;
                const mobileHeight = requestedResolution?.height ?? Application.MOBILE_BASE_VIEWPORT.height;
                const availableAspect = availableSize.width / availableSize.height;
                const mobileAspect = mobileWidth / mobileHeight;
                let width: number;
                let height: number;
                if (availableAspect > mobileAspect) {
                    height = Math.max(mobileHeight, availableSize.height);
                    width = Math.round(height * availableAspect);
                } else {
                    width = Math.max(mobileWidth, availableSize.width);
                    height = Math.round(width / availableAspect);
                }
                return {
                    width: this.normalizeViewportDimension(width, Application.MOBILE_BASE_VIEWPORT.width),
                    height: this.normalizeViewportDimension(height, Application.MOBILE_BASE_VIEWPORT.height),
                };
            }
            return {
                width: this.normalizeViewportDimension(availableSize.width, 2),
                height: this.normalizeViewportDimension(availableSize.height, 2),
            };
        }
        if (mobileLayout) {
            const requestedResolution = this.getRequestedResolution();
            const mobileWidth = requestedResolution?.width ?? Application.MOBILE_BASE_VIEWPORT.width;
            const mobileHeight = requestedResolution?.height ?? Application.MOBILE_BASE_VIEWPORT.height;
            return {
                width: this.normalizeViewportDimension(mobileWidth, Application.MOBILE_BASE_VIEWPORT.width),
                height: this.normalizeViewportDimension(mobileHeight, Application.MOBILE_BASE_VIEWPORT.height),
            };
        }
        return this.computeDesktopViewportSize(availableSize);
    }
    private computeViewportLayout(isFullScreen: boolean): ViewportRect {
        const availableSize = this.getAvailableDisplaySize();
        const mobileLayout = this.isMobileLayout();
        const wholeScale = mobileLayout ? 1 : findWholeScale(window.devicePixelRatio, availableSize);
        // The keyboard of a phone takes a part of the screen: the page becomes smaller, but keeps the field it writes into.
        const isTyping = mobileLayout && Boolean(document.activeElement?.matches('input[type=text], input[type=password], textarea'));
        // A phone shows the picture smaller. A tablet has more room than that, and half of its screen would stay empty.
        const { width, height } = Application.MOBILE_BASE_VIEWPORT, isTablet = mobileLayout && !this.getRequestedResolution() && availableSize.width >= width && availableSize.height >= height;
        const logicalSize = isTyping ? this.viewport.value : this.computeViewportSize(isFullScreen || isTablet, measureInGamePixels(availableSize, wholeScale), mobileLayout);
        const scale = Math.min(wholeScale, availableSize.width / logicalSize.width, availableSize.height / logicalSize.height);
        return {
            x: 0,
            y: 0,
            width: logicalSize.width,
            height: logicalSize.height,
            displayWidth: Math.max(1, Math.round(logicalSize.width * scale)),
            displayHeight: Math.max(1, Math.round(logicalSize.height * scale)),
            scale,
            isMobileLayout: mobileLayout,
            isPortrait: availableSize.height > availableSize.width,
        };
    }
    private applyRootLayout(viewport: ViewportRect): void {
        if (!this.rootEl) {
            return;
        }
        this.rootEl.style.width = `${viewport.width}px`;
        this.rootEl.style.height = `${viewport.height}px`;
        const { scale = 1 } = viewport, { style } = this.rootEl, ratio = window.devicePixelRatio;
        style.transform = scale === 1 ? '' : `scale(${scale})`;
        style.transformOrigin = 'center center';
        style.willChange = 'transform';
        if (scale !== 1 && Number.isInteger(Number((scale * ratio).toFixed(3)))) {
            // Every game pixel covers whole pixels of the screen, as long as the first one begins with one.
            const { left, top } = this.rootEl.getBoundingClientRect();
            style.transform = `translate(${findAlignment(left, ratio)}px, ${findAlignment(top, ratio)}px) scale(${scale})`;
            // With this hint the browser would keep the letters at the size they have without the scale.
            style.willChange = '';
        }
        this.rootEl.dataset.mobileLayout = String(Boolean(viewport.isMobileLayout));
        this.rootEl.dataset.orientation = viewport.isPortrait ? 'portrait' : 'landscape';
        this.rootEl.dataset.compactLayout = String(viewport.height <= 640 || viewport.width <= 800);
    }
    private isNativeFullScreen(): boolean {
        const width = window.innerWidth ?? 0;
        const height = window.innerHeight ?? 0;
        return width >= screen.width && height >= screen.height;
    }
    private updateViewportSize(isFullScreen: boolean = this.fullScreen.isFullScreen() || this.isNativeFullScreen()): void {
        this.windowWidth = window.innerWidth;
        const nextViewport = this.computeViewportLayout(isFullScreen);
        // First the place on the page: whoever hears about the new size measures where the picture is.
        this.applyRootLayout(nextViewport);
        const { width, height } = this.viewport.value;
        if (nextViewport.width !== width || nextViewport.height !== height) {
            this.viewport.value = nextViewport;
        }
        else {
            // Only moved or scaled. Drawing everything again would take the focus from text fields.
            Object.assign(this.viewport.value, nextViewport);
            this.gui?.handleViewportScaled();
        }
    }
    private onFullScreenChange(isFullScreen: boolean): void {
        this.updateViewportSize(isFullScreen);
    }
    public async main(): Promise<void> {
        this.rootEl = document.getElementById("ra2web-root");
        if (!this.rootEl) {
            console.error("CRITICAL: Missing root element #ra2web-root in HTML.");
            const errorMsg = "CRITICAL: Missing root element #ra2web-root for the application.";
            if (document.body) {
                document.body.innerHTML = `<h1>Error</h1><p>${errorMsg}</p>`;
            }
            else {
                alert(errorMsg);
            }
            return;
        }
        this.viewportAdapter.rootElement = this.rootEl;
        this.applyRootLayout(this.viewport.value);
        const facts = getDeviceFacts();
        setupVisualQuality({
            rootElement: this.rootEl,
            graphics: this.generalOptions.graphics,
            storage: this.localPrefs,
            hasSavedOptions: this.hasLoadedGeneralOptionsFromStorage,
            facts,
        });
        if (this.splashScreenUpdateCallback) {
            this.splashScreenUpdateCallback({
                width: this.viewport.value.width,
                height: this.viewport.value.height,
                parentElement: this.rootEl,
                loadingText: getEarlyText('TS:LoadingStart')
            });
        }
        try {
            await this.loadConfig();
            this.initializePreferredViewportSize();
            this.updateViewportSize();
        }
        catch (e) {
            console.error("CRITICAL: Application.loadConfig() failed. See previous errors.", e);
            throw e;
        }
        if (this.splashScreenUpdateCallback) {
            this.splashScreenUpdateCallback({
                width: this.viewport.value.width,
                height: this.viewport.value.height,
                parentElement: this.rootEl,
                loadingText: getEarlyText('TS:LoadingStart')
            });
        }
        await this.loadTranslations();
        // The probe may have failed by chance, for example while another page kept the graphics card busy.
        const answer = facts.webgl2 ? undefined : askForContext();
        if (answer && !answer.isGranted) {
            // Better now than after hundreds of megabytes of game files.
            this.splashScreenUpdateCallback?.(null);
            this.showStartError(new RendererError('The browser has no WebGL 2', answer.reason));
            return;
        }
        if (this.splashScreenUpdateCallback) {
            this.splashScreenUpdateCallback({
                width: this.viewport.value.width,
                height: this.viewport.value.height,
                parentElement: this.rootEl,
                loadingText: this.strings.get("gui:loadingex")
            });
        }
        this.runtimeVars = new ConsoleVars();
        this.bindPerformanceRuntimeVars();
        this.fullScreen.onChange.subscribe((isFS: boolean) => {
            this.onFullScreenChange(isFS);
        });
        this.followWindow();
        this.fsAccessLib = browserFileSystemAccess;
        const urlParams = new URLSearchParams(window.location.search);
        const modName = urlParams.get('mod');
        if (urlParams.has('play')) {
            // From play.html, which leaves a note if the browser lets it.
            this.localPrefs.setItem(StorageKey.GameRes, String(GameResSource.Cdn));
        }
        let gameResConfig = this.loadGameResConfig(this.localPrefs);
        try {
            const gameRes = new GameRes(this.getVersion(), modName || undefined, this.fsAccessLib, this.localPrefs, this.strings, this.createSplashScreenInterface(), this.config, "res/");
            const { configToPersist, cdnResLoader } = await gameRes.init(gameResConfig, (error, strings) => this.handleGameResLoadError(error, strings), (error, strings) => this.handleGameResImportError(error, strings));
            if (configToPersist) {
                if (configToPersist.isCdn()) {
                    this.localPrefs.removeItem(StorageKey.GameRes);
                }
                else {
                    this.localPrefs.setItem(StorageKey.GameRes, configToPersist.serialize());
                }
                gameResConfig = configToPersist;
            }
            this.gameResConfig = gameResConfig;
            this.cdnResourceLoader = cdnResLoader;
            ImageContext.cdnBaseUrl = this.gameResConfig?.isCdn()
                ? this.gameResConfig.getCdnBaseUrl()
                : undefined;
            ImageContext.vfs = Engine.vfs;
            try {
                Engine.loadRules();
            }
            catch (err) {
                console.error('[Application] Engine.loadRules() failed:', err);
            }
        }
        catch (e) {
            console.error("Failed to initialize GameRes:", e);
            await this.handleGameResLoadError(e as Error, this.strings, true);
            return;
        }
        // Without it the window would be empty until the first page stands.
        this.rootEl.dataset.splash = 'over';
        this.splashScreenUpdateCallback?.({
            width: this.viewport.value.width,
            height: this.viewport.value.height,
            parentElement: this.rootEl,
            loadingText: this.strings.get("gui:loadingex")
        });
        this.initRouting();
    }
    /** The first page stands behind it: it fades. */
    private endSplash(): void {
        const { dataset } = this.rootEl!;
        if (dataset.splash === 'over') {
            dataset.splash = 'end';
            setTimeout(() => {
                delete dataset.splash;
                this.splashScreenUpdateCallback?.(null);
            }, SPLASH_FADE_MS);
        }
    }
    private loadGameResConfig(prefs: LocalPrefs): GameResConfig | undefined {
        const serializedConfig = prefs.getItem(StorageKey.GameRes);
        if (serializedConfig) {
            try {
                const config = new GameResConfig(this.config.gameresBaseUrl || "");
                config.unserialize(serializedConfig);
                if (config.isCdn() && !config.getCdnBaseUrl()) {
                    return undefined;
                }
                return config;
            }
            catch (e) {
                console.error("Failed to load GameResConfig from preferences:", e);
            }
        }
        return undefined;
    }
    private createTestToolContext(): TestToolRuntimeContext {
        return {
            cdnResourceLoader: this.cdnResourceLoader,
            mapResourceLoader: new ResourceLoader(this.config.mapsBaseUrl ?? ''),
            rootElement: this.rootEl ?? undefined,
            strings: this.strings,
            generalOptions: this.generalOptions,
        };
    }
    /** Without this the window would stay empty, for example on an old device that has no WebGL 2. */
    private showStartError(error: unknown): void {
        if (error instanceof RendererError) {
            console.error(`[Application] The browser gives no picture: ${error.reason}`);
            const isShutOut = isBlock(error.reason);
            if (isShutOut || this.localPrefs.getBool(StorageKey.HadPicture)) {
                // The machine is good enough, so this is the end of an accident with the graphics card.
                this.showStop(`${this.strings.get('TS:GraphicsBlocked')}\n\n${this.strings.get('TS:GraphicsBlockedWhy')}`, {
                    // Chrome goes on refusing if the page reloads itself too early, see GraphicsNotice.ts.
                    error, canReload: false, steps: [...isShutOut ? [this.strings.get('TS:GraphicsWaitPage')] : [], ...listWaysOut(this.strings, isShutOut), this.strings.get('TS:GraphicsUpdate')],
                    onShown: isShutOut ? (page) => void openWhenAllowed(page.querySelector('.stop-what'), this.strings) : undefined,
                });
                return;
            }
        }
        else if (Engine.getActiveMod()) {
            // Its name in the address would bring every new start to the same end.
            void new BasicErrorBoxApi(this.strings).show(this.strings.get('TS:ModLoadError'), this.strings.get('GUI:UnloadMod')).then(() => {
                const url = new URL(window.location.href);
                url.searchParams.delete(RouteHelper.modQueryStringName);
                window.location.href = url.href;
            });
            return;
        }
        const message = error instanceof RendererError
            ? `${this.strings.get('TS:RendererInitError')}\n\n${this.strings.get('TS:RendererInitHint')}`
            : this.strings.get('TS:StartFailed');
        this.showStop(message, { error });
    }
    /** @returns when the player goes on without what is missing, if `other` offers that */
    private showStop(message: string, more: Parameters<typeof showStopPage>[2]): Promise<void> {
        return showStopPage(this.strings, message, { version: this.getVersion(), ...more });
    }
    private initRouting(): void {
        let currentHandler: any = null;
        /** Goes up with every page, so that a slow one notices that the visitor is gone. */
        let visit = 0;
        this.routing.addRoute("*", async () => {
            visit++;
            if (currentHandler && currentHandler.destroy) {
                await currentHandler.destroy();
                currentHandler = null;
            }
        });
        const openMenu = async (startRoute?: MenuRoute) => {
            this.followWindow();
            this.gui = new Gui(this.getVersion(), this.strings, this.config, this.viewport, this.rootEl!, this.cdnResourceLoader, this.gameResConfig, this.runtimeVars, this.generalOptions, this.fullScreen);
            try {
                await this.gui.init(startRoute);
            }
            catch (error) {
                console.error(error);
                this.showStartError(error);
            }
            this.endSplash();
            currentHandler = this;
        };
        /** Opens a test page. It is the current one from the start: whoever leaves while it loads closes it. */
        const openTester = async (name: string, run: (tester: any) => Promise<void>, needsFiles = true) => {
            if (needsFiles && !Engine.vfs) {
                throw new Error("Original game files must be provided.");
            }
            this.endSplash();
            const ownVisit = visit, tester = (await this.importOptionalDevModule(`./tools/${name}`))[name];
            if (ownVisit === visit) {
                currentHandler = tester;
                await run(tester);
            }
        };
        /** The models of units, buildings and pieces. */
        const openShowRoom = (page: string) => openTester('ShowRoomTester', (tester) => tester.main(page, this.runtimeVars, this.createTestToolContext()));
        this.routing.addRoute("/", () => openMenu());
        this.routing.addRoute(TEST_MENU_ROUTE, ([group, sheet]) => (group === 'parts'
            ? openTester('PartsTester', (tester) => tester.main(this.rootEl!, this.strings, sheet), false)
            : openMenu({ screenType: MainMenuScreenType.TestEntry, params: { group } })));
        this.routing.addRoute("/vxltest", () => openShowRoom('vxl'));
        this.routing.addRoute("/buildtest", () => openShowRoom('building'));
        this.routing.addRoute("/inftest", () => openShowRoom('infantry'));
        this.routing.addRoute("/airtest", () => openShowRoom('aircraft'));
        this.routing.addRoute("/vehicletest", () => openShowRoom('vehicle'));
        this.routing.addRoute("/lobbytest", () => openTester('LobbyFormTester', (tester) => tester.main(this.rootEl!, this.strings, this.createTestToolContext())));
        this.routing.addRoute("/soundtest", () => openTester('SoundTester', (tester) => tester.main(Engine.vfs, this.rootEl!, this.createTestToolContext())));
        this.routing.addRoute("/shptest", () => openTester('ShpTester', (tester) => tester.main(this.strings, this.createTestToolContext())));
        this.routing.addRoute("/worldscenetest", () => openTester('WorldSceneTester', (tester) => tester.main(this.strings, this.createTestToolContext())));
        this.routing.addRoute("/unitmovementtest", () => openTester('UnitMovementTester', (tester) => tester.main(this.strings, this.createTestToolContext())));
        this.routing.addRoute("/scenesandbox", () => openTester('SceneSandboxTester', (tester) => tester.main(this.strings, this.createTestToolContext())));
        this.routing.addRoute("/liveinteraction", () => openTester('LiveInteractionTester', (tester) => tester.main(this.strings, this.createTestToolContext())));
        this.routing.addRoute("/perftest", () => openTester('PerformanceTester', (tester) => tester.main(this.rootEl!, this.strings, this.runtimeVars, this.generalOptions, this.createTestToolContext())));
        this.routing.init();
    }
    /** Keeps the size of the picture right until destroy(). Test pages come in between and end it. */
    private followWindow(): void {
        if (!this.followsWindow) {
            this.followsWindow = true;
            this.fullScreen.init();
            this.runtimeVars.forceResolution.onChange.subscribe(this.handleForceResolutionChange);
            window.addEventListener('resize', this.handleViewportEnvironmentChange);
            window.addEventListener('orientationchange', this.handleViewportEnvironmentChange);
            window.visualViewport?.addEventListener('resize', this.handleViewportEnvironmentChange);
            this.stopWatchingRatio = watchPixelRatio(window, this.handleViewportEnvironmentChange);
            this.generalOptions.graphics.resolution.onChange.subscribe(this.handlePreferredResolutionChange);
        }
        this.updateViewportSize();
    }
    async destroy(): Promise<void> {
        this.followsWindow = false;
        window.removeEventListener('resize', this.handleViewportEnvironmentChange);
        window.removeEventListener('orientationchange', this.handleViewportEnvironmentChange);
        window.visualViewport?.removeEventListener('resize', this.handleViewportEnvironmentChange);
        this.stopWatchingRatio?.();
        this.stopWatchingRatio = undefined;
        this.generalOptions.graphics.resolution.onChange.unsubscribe(this.handlePreferredResolutionChange);
        this.runtimeVars.forceResolution.onChange.unsubscribe(this.handleForceResolutionChange);
        this.fullScreen.dispose();
        if (this.gui) {
            if (this.gui.destroy) {
                await this.gui.destroy();
            }
            this.gui = undefined;
        }
    }
    private createSplashScreenInterface() {
        return {
            setLoadingText: (text: string) => {
                if (this.splashScreenUpdateCallback) {
                    this.splashScreenUpdateCallback({
                        width: this.viewport.value.width,
                        height: this.viewport.value.height,
                        parentElement: this.rootEl,
                        loadingText: text
                    });
                }
            },
            setBackgroundImage: (url: string) => {
                if (this.splashScreenUpdateCallback) {
                    this.splashScreenUpdateCallback({
                        width: this.viewport.value.width,
                        height: this.viewport.value.height,
                        parentElement: this.rootEl,
                        backgroundImage: url
                    });
                }
            },
            destroy: () => {
                if (this.splashScreenUpdateCallback) {
                    this.splashScreenUpdateCallback(null);
                }
            },
            element: { style: { display: 'none' } }
        };
    }
    private async handleGameResLoadError(error: Error, strings: Strings, fatal: boolean = false): Promise<void> {
        let errorMessage = strings.get("ts:import_load_files_failed");
        if (error.name === "ChecksumError") {
            const fileField = (error as any).file || '';
            const template = strings.get("ts:import_checksum_mismatch");
            const replaced = template.indexOf("%s") >= 0 ?
                template.replace(/%s/g, fileField) :
                template + " " + fileField;
            errorMessage += "\n\n" + replaced;
        }
        else if (error.name === "FileNotFoundError") {
            const fileField = (error as any).file || '';
            const template = strings.get("ts:import_file_not_found");
            const replaced = template.indexOf("%s") >= 0 ?
                template.replace(/%s/g, fileField) :
                template + " " + fileField;
            errorMessage += "\n\n" + replaced;
        }
        else if (error.name === "DownloadError" || error.message?.match(/XHR error|Failed to fetch/i)) {
            errorMessage += "\n\n" + strings.get("ts:downloadfailed");
        }
        else if (error.name === "NoStorageError") {
            errorMessage += "\n\n" + strings.get("ts:import_no_storage");
        }
        else if (error.message?.match(/out of memory|allocation/i)) {
            errorMessage += "\n\n" + strings.get("ts:gameinitoom");
        }
        else if (error.name === "QuotaExceededError" || error.name === "StorageQuotaError") {
            errorMessage += "\n\n" + strings.get("ts:storage_quota_exceeded");
        }
        else if (error.name === "IOError") {
            errorMessage += "\n\n" + strings.get("ts:storage_io_error");
            fatal = true;
        }
        else {
            console.error("Unrecognized GameRes error:", error);
        }
        // Whoever has files of their own can choose them now.
        await this.showStop(errorMessage, { error, other: fatal ? undefined : strings.get("TS:ChooseFiles") });
    }
    private async handleGameResImportError(error: Error, strings: Strings): Promise<void> {
        let errorMessage = strings.get("ts:import_failed");
        if (error.name === "FilesNotKeptError") {
            errorMessage = strings.get("ts:import_not_kept");
        }
        else if (error.name === "FileNotFoundError") {
            const fileField = (error as any).file || '';
            const template = strings.get("ts:import_file_not_found");
            const replaced = template.indexOf("%s") >= 0 ?
                template.replace(/%s/g, fileField) :
                template + " " + fileField;
            errorMessage += "\n\n" + replaced;
        }
        else if (error.name === "InvalidArchiveError") {
            errorMessage += "\n\n" + strings.get("ts:import_invalid_archive");
        }
        else if (error.name === "ArchiveExtractionError") {
            if ((error as any).cause?.message?.match(/out of memory|allocation/i)) {
                errorMessage += "\n\n" + strings.get("ts:import_out_of_memory");
            }
            else {
                errorMessage += "\n\n" + strings.get("ts:import_archive_extract_failed");
                console.error("[Application] Game res import failed", error);
            }
        }
        else if (error.name === "NoWebAssemblyError") {
            errorMessage += "\n\n" + strings.get("ts:import_no_web_assembly");
        }
        else if (error.name === "ChecksumError") {
            const fileField = (error as any).file || '';
            const template = strings.get("ts:import_checksum_mismatch");
            const replaced = template.indexOf("%s") >= 0 ?
                template.replace(/%s/g, fileField) :
                template + " " + fileField;
            errorMessage += "\n\n" + replaced;
        }
        else if (error.name === "ArchiveDownloadError") {
            const urlField = (error as any).url || '';
            const template = strings.get("ts:import_archive_download_failed");
            const replaced = template.indexOf("%s") >= 0 ?
                template.replace(/%s/g, urlField) :
                template + " " + urlField;
            errorMessage = replaced;
        }
        else if (error.name === "DownloadError" || error.message?.match(/XHR error|Failed to fetch|CompileError: WebAssembly|SystemJS|NetworkError|Load failed/i)) {
            errorMessage += "\n\n" + strings.get("ts:downloadfailed");
        }
        else if (error.name === "NoStorageError") {
            errorMessage += "\n\n" + strings.get("ts:import_no_storage");
        }
        else if (error.message?.match(/out of memory|allocation/i) || error.name.match(/NS_ERROR_FAILURE|NS_ERROR_OUT_OF_MEMORY/)) {
            errorMessage += "\n\n" + strings.get("ts:import_out_of_memory");
        }
        else if (error.name === "QuotaExceededError" || error.name === "StorageQuotaError") {
            errorMessage += "\n\n" + strings.get("ts:storage_quota_exceeded");
        }
        else if (error.name !== "IOError" && error.name !== "FileNotFoundError" && error.name !== "AbortError") {
            console.error("[Application] Game res import failed", error);
        }
        if (this.gui && this.gui.getRootController()) {
            try {
                const messageBoxApi = this.gui.getMessageBoxApi();
                await messageBoxApi.alert(errorMessage, strings.get("GUI:OK"));
            }
            catch (e) {
                console.error("Failed to show error dialog:", e);
                const errorBox = new BasicErrorBoxApi(strings);
                await errorBox.show(errorMessage);
            }
        }
        else {
            const errorBox = new BasicErrorBoxApi(strings);
            await errorBox.show(errorMessage);
        }
    }
}
