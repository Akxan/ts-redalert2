import { DataStream } from '@/data/DataStream';
import { MapFile } from '@/data/MapFile';
import { MixFile } from '@/data/MixFile';
import { Engine } from '@/engine/Engine';
import { ResourceType, theaterSpecificResources } from '@/engine/resourceConfigs';
import { TheaterType } from '@/engine/TheaterType';
import { MapFileLoader } from '@/gui/screen/game/MapFileLoader';
import { Renderer } from '@/engine/gfx/Renderer';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { getTestMenuRoute } from '@/gui/screen/mainMenu/main/testTools';

type CdnLoader = {
    loadResources: (resources: ResourceType[], cancellationToken?: any, onProgress?: (progress: number) => void) => Promise<any>;
    getResourceFileName: (resourceType: ResourceType) => string;
};

type MapResourceLoader = {
    loadBinary: (fileName: string, cancellationToken?: any) => Promise<ArrayBuffer>;
};

type ToolStrings = {
    get: (key: string) => string;
};

export interface TestToolRuntimeContext {
    cdnResourceLoader?: CdnLoader;
    mapResourceLoader?: MapResourceLoader;
    rootElement?: HTMLElement;
    strings?: ToolStrings;
}

const TOOL_BAR_SIZE = 34;
/** The application follows the same events and gives the root element the size of its own screens. The page has the last word. */
const STAGE_EVENTS = ['resize', 'orientationchange', 'fullscreenchange'];

export class TestToolSupport {
    private static panel?: HTMLDivElement;
    private static panelBody?: HTMLPreElement;
    private static activeTool?: string;
    private static fallbackHost?: HTMLDivElement;
    private static strings?: ToolStrings;
    private static stage?: { element: HTMLElement; width: number; height: number; fillsWindow: boolean; };
    /** Backdrop of the pages that show a single model: dark enough for the interface, light enough for shadows. */
    static readonly stageColor = 0x66767f;

    static async ensureResourceTypes(resourceTypes: ResourceType[], cdnResourceLoader?: CdnLoader): Promise<string[]> {
        if (!Engine.vfs) {
            throw new Error('VFS not initialized');
        }
        const missingTypes: ResourceType[] = [];
        const loadedArchives: string[] = [];
        for (const resourceType of resourceTypes) {
            const fileName = cdnResourceLoader
                ? cdnResourceLoader.getResourceFileName(resourceType)
                : this.getResourceFileName(resourceType);
            loadedArchives.push(fileName);
            if (!Engine.vfs.hasArchive(fileName)) {
                missingTypes.push(resourceType);
            }
        }
        if (!missingTypes.length) {
            return loadedArchives;
        }
        if (cdnResourceLoader) {
            const resources = await cdnResourceLoader.loadResources(missingTypes);
            for (const resourceType of missingTypes) {
                const fileName = cdnResourceLoader.getResourceFileName(resourceType);
                if (Engine.vfs.hasArchive(fileName)) {
                    continue;
                }
                const bytes = resources.pop(resourceType);
                Engine.vfs.addArchive(new MixFile(new DataStream(bytes)), fileName);
            }
            return loadedArchives;
        }
        for (const resourceType of missingTypes) {
            const fileName = this.getResourceFileName(resourceType);
            await Engine.vfs.addMixFile(fileName);
        }
        return loadedArchives;
    }

    static async ensureTheater(theaterType: TheaterType, cdnResourceLoader?: CdnLoader, extraResources: ResourceType[] = []): Promise<void> {
        const theaterResources = theaterSpecificResources.get(theaterType) ?? [];
        await this.ensureResourceTypes([...extraResources, ...theaterResources], cdnResourceLoader);
    }

    static async ensureAudio(cdnResourceLoader?: CdnLoader): Promise<void> {
        await this.ensureResourceTypes([ResourceType.Sounds], cdnResourceLoader);
        if (!Engine.vfs) {
            throw new Error('VFS not initialized');
        }
        if (!Engine.vfs.hasArchive('audio.bag') && Engine.vfs.fileExists('audio.bag')) {
            await Engine.vfs.addBagFile('audio.bag');
        }
    }

    static async loadMap(mapResourceLoader: MapResourceLoader, filename: string): Promise<MapFile> {
        const loader = new MapFileLoader(mapResourceLoader, Engine.vfs);
        const mapFile = await loader.load(filename);
        return new MapFile(mapFile);
    }

    static getExistingFiles(fileNames: string[]): string[] {
        if (!Engine.vfs) {
            return [];
        }
        return fileNames.filter((fileName) => Engine.vfs?.fileExists(fileName));
    }

    static prepareHost(context: TestToolRuntimeContext, width: number, height: number, fillsWindow: boolean = false): HTMLElement {
        this.strings = context.strings;
        const rootElement = context.rootElement;
        if (rootElement) {
            rootElement.replaceChildren();
            rootElement.classList.add('tool-stage');
            rootElement.style.position = 'relative';
            rootElement.style.display = 'block';
            rootElement.style.overflow = 'visible';
            rootElement.style.transformOrigin = '';
            rootElement.style.willChange = '';
            rootElement.style.flex = '0 0 auto';
            this.fitStage(rootElement, width, height, fillsWindow);
            return rootElement;
        }
        if (!this.fallbackHost) {
            const host = document.createElement('div');
            host.style.position = 'fixed';
            host.style.left = '50%';
            host.style.top = '50%';
            host.style.transform = 'translate(-50%, -50%)';
            host.style.zIndex = '1';
            document.body.appendChild(host);
            this.fallbackHost = host;
        }
        this.fallbackHost.replaceChildren();
        this.fallbackHost.style.width = `${width}px`;
        this.fallbackHost.style.height = `${height}px`;
        return this.fallbackHost;
    }

    /**
     * Size of a page that fills the window. Small windows get a page of at least the given size, which is then scaled down.
     * Even numbers keep the tiles of a map on whole pixels.
     */
    static getWindowStage(minWidth: number, minHeight: number): { width: number; height: number; } {
        const scale = Math.min(1, window.innerWidth / minWidth, window.innerHeight / minHeight) || 1;
        const roundToEven = (value: number) => 2 * Math.floor(value / 2);
        return {
            width: Math.max(minWidth, roundToEven(window.innerWidth / scale)),
            height: Math.max(minHeight, roundToEven(window.innerHeight / scale)),
        };
    }

    /**
     * Gives the page its size and scales it down in windows that are smaller, now and after every resize.
     * Pages that do not fill the window leave a corner free for the tool bar.
     */
    static fitStage(element: HTMLElement, width: number, height: number, fillsWindow: boolean = false): void {
        if (!this.stage) {
            STAGE_EVENTS.forEach((type) => window.addEventListener(type, this.updateStage));
            window.visualViewport?.addEventListener('resize', this.updateStage);
        }
        this.stage = { element, width, height, fillsWindow };
        this.updateStage();
    }

    private static readonly updateStage = (): void => {
        if (!this.stage) {
            return;
        }
        const { element, width, height, fillsWindow } = this.stage;
        const fit = (left: number, above: number) => Math.min((window.innerWidth - 2 * left) / width, (window.innerHeight - 2 * above) / height);
        let scale = fit(0, 0);
        if (scale < 1 && !fillsWindow) {
            scale = Math.max(fit(TOOL_BAR_SIZE, 0), fit(0, TOOL_BAR_SIZE));
        }
        element.style.width = `${width}px`;
        element.style.height = `${height}px`;
        element.style.transform = scale < 1 ? `scale(${scale})` : '';
    };

    private static releaseStage(): void {
        if (!this.stage) {
            return;
        }
        STAGE_EVENTS.forEach((type) => window.removeEventListener(type, this.updateStage));
        window.visualViewport?.removeEventListener('resize', this.updateStage);
        this.stage.element.classList.remove('tool-stage');
        this.stage.element.style.overflow = '';
        this.stage = undefined;
    }

    /** Names of the engine have no colon and stay as they are. */
    static text(key: string): string {
        return key.includes(':') ? this.strings?.get(key) ?? key : key;
    }

    /** Name of the page and the way back, in the corner of the window. */
    static addToolBar(context: TestToolRuntimeContext, titleKey: string, disposables: CompositeDisposable): HTMLElement {
        this.strings = context.strings;
        const bar = document.createElement('div');
        bar.className = 'tool-bar';
        const menuRoute = getTestMenuRoute(window.location.hash.slice(1));
        if (menuRoute) {
            bar.append(this.createLink('tool-back', this.text('TS:TestBack'), menuRoute));
        }
        bar.append(this.createLink('tool-home', this.text('TS:BackToMenu'), '/'));
        const title = document.createElement('span');
        title.className = 'tool-title';
        title.textContent = this.text(titleKey);
        bar.append(title);
        document.body.appendChild(bar);
        disposables.add(() => bar.remove());
        return bar;
    }

    private static createLink(name: string, label: string, route: string): HTMLButtonElement {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = name;
        button.dataset.testid = name;
        button.textContent = button.title = label;
        button.addEventListener('click', () => {
            window.location.hash = route;
        });
        return button;
    }

    static placeRendererCanvas(renderer: Renderer, left: number = 0, top: number = 0): HTMLCanvasElement {
        const canvas = renderer.getCanvas();
        canvas.style.position = 'absolute';
        canvas.style.left = `${left}px`;
        canvas.style.top = `${top}px`;
        canvas.style.display = 'block';
        return canvas;
    }

    static setState(tool: string, state: Record<string, unknown>): void {
        const snapshot = {
            tool,
            state,
            archives: Engine.vfs?.listArchives?.() ?? [],
            updatedAt: Date.now(),
        };
        (window as any).__ra2test = snapshot;
        if (this.panel) {
            this.panel.remove();
            this.panel = undefined;
            this.panelBody = undefined;
            this.activeTool = undefined;
        }
    }

    static enumOptions(enumType: Record<string, string | number>, values: number[]): Array<{ value: number; label: string; }> {
        return values.map((value) => ({
            value,
            label: this.enumLabel(enumType, value) ?? String(value),
        }));
    }

    static enumLabel(enumType: Record<string, string | number>, value: number | undefined | null): string | null {
        if (value === undefined || value === null) {
            return null;
        }
        const label = enumType[value];
        return typeof label === 'string' ? label : String(value);
    }

    static clearState(tool: string): void {
        const currentState = (window as any).__ra2test;
        if (currentState?.tool === tool) {
            delete (window as any).__ra2test;
        }
        if (this.activeTool === tool) {
            this.panel?.remove();
            this.panel = undefined;
            this.panelBody = undefined;
            this.activeTool = undefined;
        }
        this.releaseStage();
    }

    private static getResourceFileName(resourceType: ResourceType): string {
        switch (resourceType) {
            case ResourceType.IsoSnow:
                return 'isosnow.mix';
            case ResourceType.IsoTemp:
                return 'isotemp.mix';
            case ResourceType.IsoUrb:
                return 'isourb.mix';
            case ResourceType.BuildGen:
                return 'build-gen.mix';
            case ResourceType.TheaterSnow:
                return 'snow.mix';
            case ResourceType.TheaterTemp:
                return 'temperat.mix';
            case ResourceType.TheaterUrb:
                return 'urban.mix';
            case ResourceType.TheaterSnow2:
                return 'sno.mix';
            case ResourceType.TheaterTemp2:
                return 'tem.mix';
            case ResourceType.TheaterUrb2:
                return 'urb.mix';
            case ResourceType.Ui:
                return 'ui.mix';
            case ResourceType.UiAlly:
                return 'sidec01.mix';
            case ResourceType.UiSov:
                return 'sidec02.mix';
            case ResourceType.Anims:
                return 'anims.mix';
            case ResourceType.Vxl:
                return 'vxl.mix';
            case ResourceType.Cameo:
                return 'cameo.mix';
            case ResourceType.Ini:
                return 'ini.mix';
            case ResourceType.Strings:
                return 'strings.mix';
            case ResourceType.EvaAlly:
                return 'eva-ally.mix';
            case ResourceType.EvaSov:
                return 'eva-sov.mix';
            case ResourceType.Sounds:
                return 'sounds.mix';
            case ResourceType.HalloweenMix:
                return 'expandspawn09.mix';
            case ResourceType.XmasMix:
                return 'expandspawn10.mix';
            default:
                throw new Error(`Unsupported resource type ${resourceType}`);
        }
    }
}
