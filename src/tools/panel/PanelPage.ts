import type { MapFile } from '@/data/MapFile';
import { Engine } from '@/engine/Engine';
import { getOutputScale } from '@/engine/gfx/OutputScale';
import { Renderer } from '@/engine/gfx/Renderer';
import { ObjectType } from '@/engine/type/ObjectType';
import { UiAnimationLoop } from '@/engine/UiAnimationLoop';
import { ObjectArt } from '@/game/art/ObjectArt';
import { CountdownTimer } from '@/game/CountdownTimer';
import { SideType } from '@/game/SideType';
import { StalemateDetectTrait } from '@/game/trait/StalemateDetectTrait';
import { CanvasMetrics } from '@/gui/CanvasMetrics';
import { ChatHistory } from '@/gui/chat/ChatHistory';
import { JsxRenderer } from '@/gui/jsx/JsxRenderer';
import { PointerEvents } from '@/gui/PointerEvents';
import type { Hud } from '@/gui/screen/game/component/Hud';
import { CommandBarButtonList } from '@/gui/screen/game/component/hud/commandBar/CommandBarButtonList';
import { commandButtonConfigs } from '@/gui/screen/game/component/hud/commandBar/commandButtonConfigs';
import { getSidebarIcons } from '@/gui/screen/game/component/hud/icons/SidebarIcons';
import { MessageList } from '@/gui/screen/game/component/hud/viewmodel/MessageList';
import { Minimap } from '@/gui/screen/game/component/Minimap';
import { HudFactory } from '@/gui/screen/game/HudFactory';
import type { Tooltip } from '@/gui/screen/game/worldInteraction/Tooltip';
import { TooltipHandler } from '@/gui/screen/game/worldInteraction/TooltipHandler';
import { UiScene } from '@/gui/UiScene';
import { choice, element, key, press, type Text } from '@/tools/models/elements';
import { BoxedVar } from '@/util/BoxedVar';
import { collectOwners, listIcons, type CatalogEntry, type IconOwner } from './iconCatalog';
import { IconGallery } from './IconGallery';
import { PanelMatch, type PanelEvent, type PanelSide } from './PanelMatch';
import { PanelNews } from './PanelNews';
import '@/tools/page/toolPage.css';
import './panelPage.css';
export interface PanelPageHost {
    text: Text;
    strings: any;
    map: MapFile;
    /** Brings the pictures of a side into the file system. Both sides use the same names. */
    mountSide(side: PanelSide): Promise<void>;
    /** Something else can be seen. */
    onChange?(state: Record<string, unknown>): void;
}
/** The panel cannot be put together in less room, in pixels of the game. Smaller windows get a smaller picture. */
const MIN_WIDTH = 420, MIN_HEIGHT = 440;
const MESSAGE_SECONDS = 16, MOST_MESSAGES = 4;
/** Text key for what the match reports. The name of the thing takes the place of `#1`. */
const NEWS: Record<Exclude<PanelEvent, 'refused'>, string> = {
    built: 'TS:PanelNewsBuilt', unit: 'TS:PanelNewsUnit', weapon: 'TS:PanelNewsWeapon', income: 'TS:PanelNewsIncome',
};
/** The interface of one side, with the match behind it. */
interface Screen {
    match: PanelMatch;
    factory: HudFactory;
    minimap: Minimap;
    news: PanelNews;
    others: IconOwner[];
    hud?: Hud;
    tips?: TooltipHandler;
}
/** The command panel of a match in the size of the window, and all its icons large beside it. */
export class PanelPage {
    readonly element = element('div', 'tool-page panel-page');
    readonly head = element('header', 'tool-head');
    private readonly stage = element('main', 'panel-stage');
    private readonly renderer: Renderer;
    private readonly scene: UiScene;
    private readonly loop: UiAnimationLoop;
    private readonly metrics: CanvasMetrics;
    private readonly jsx: JsxRenderer;
    private readonly gallery: IconGallery;
    private readonly hdIcons = new BoxedVar(true);
    /** The mouse, as the interface of a match knows it. It stays free here. */
    private readonly pointer: { pointerEvents: PointerEvents; getPosition(): { x: number; y: number } };
    private readonly mouse = { x: 0, y: 0 };
    private readonly states = { lowPower: false, radar: true, veterans: false };
    private readonly sideKeys: HTMLButtonElement[];
    private screen?: Screen;
    /** Pixels of the page per pixel of the game. */
    private fit = 1;
    private lastTime?: number;
    private visit = 0;
    private isDisposed = false;
    constructor(parent: HTMLElement, private readonly host: PanelPageHost) {
        const { text } = host, viewport = { x: 0, y: 0, width: MIN_WIDTH, height: MIN_HEIGHT };
        parent.append(this.element);
        this.sideKeys = choice([[text('TS:ShowAllied'), SideType.GDI as PanelSide], [text('TS:ShowSoviet'), SideType.Nod as PanelSide]], SideType.GDI as PanelSide, (side) => void this.open(side));
        this.head.append(element('nav', 'tool-tabs', ...this.sideKeys), element('div', 'tool-chips', ...this.createSwitches()));
        this.element.append(this.head, this.stage);
        this.renderer = new Renderer(viewport.width, viewport.height, getOutputScale());
        this.renderer.init(this.stage);
        this.scene = UiScene.factory(viewport);
        this.metrics = new CanvasMetrics(this.renderer.getCanvas(), window);
        this.metrics.init();
        const pointerEvents = new PointerEvents(this.renderer, this.mouse, document, this.metrics);
        this.pointer = { pointerEvents, getPosition: () => ({ ...this.mouse }) };
        this.renderer.getCanvas().addEventListener('mousemove', this.followMouse, true);
        this.jsx = new JsxRenderer(Engine.getImages(), Engine.getPalettes(), this.scene.getCamera() as any, pointerEvents);
        this.gallery = new IconGallery(text, { find: (cameo) => findImage(cameo), palette: Engine.getPalettes().get('cameo.pal')! }, (entry) => this.order(entry));
        this.renderer.addScene(this.scene);
        this.stage.append(this.scene.getHtmlContainer()!.getElement()!, this.gallery.element, element('p', 'panel-hint', text('TS:PanelHint')));
        this.renderer.onFrame.subscribe(this.animate);
        this.loop = new UiAnimationLoop(this.renderer);
        this.resize();
        this.loop.start();
    }
    async open(side: PanelSide): Promise<void> {
        const visit = ++this.visit, { host } = this;
        this.sideKeys.forEach((node, i) => press(node, i === side));
        await host.mountSide(side);
        const match = await PanelMatch.create(side, host.map);
        if (visit !== this.visit || this.isDisposed) {
            match.dispose();
            return;
        }
        this.closeScreen();
        this.screen = this.createScreen(match);
        this.applyStates();
        this.showHud();
        this.fillGallery();
        this.notify();
    }
    /** After a change of the window, also of its output scale. */
    readonly resize = (): void => {
        const { stage: { clientWidth, clientHeight }, renderer, scene } = this;
        if (!clientWidth || !clientHeight) {
            return;
        }
        const fit = this.fit = Math.min(1, clientWidth / MIN_WIDTH, clientHeight / MIN_HEIGHT);
        const viewport = { x: 0, y: 0, width: Math.round(clientWidth / fit), height: Math.round(clientHeight / fit) }, camera = UiScene.createCamera(viewport);
        renderer.setSize(viewport.width, viewport.height, getOutputScale());
        const { style } = renderer.getCanvas();
        style.width = style.height = '100%';
        scene.setCamera(camera);
        scene.setViewport(viewport);
        this.jsx.setCamera(camera as any);
        this.metrics.notifyViewportChange();
        this.showHud();
        const { hud } = this.screen ?? {};
        this.stage.style.setProperty('--panel-side', `${Math.ceil((hud?.sidebarWidth ?? 168) * fit)}px`);
        this.stage.style.setProperty('--panel-foot', `${Math.ceil((hud?.actionBarHeight ?? 32) * fit)}px`);
    };
    dispose(): void {
        this.isDisposed = true;
        this.loop.destroy();
        this.renderer.onFrame.unsubscribe(this.animate);
        this.closeScreen();
        this.renderer.getCanvas().removeEventListener('mousemove', this.followMouse, true);
        this.pointer.pointerEvents.dispose();
        this.metrics.dispose();
        this.scene.destroy();
        this.renderer.dispose();
        // The next match asks its own option again.
        getSidebarIcons().configure(undefined, !!Engine.getActiveMod());
        this.element.remove();
    }
    private createScreen(match: PanelMatch): Screen {
        const { host: { strings, text } } = this, { game, player, model, rules, art } = match;
        const messages = new MessageList(MESSAGE_SECONDS, MOST_MESSAGES, player);
        const bar = new CommandBarButtonList().fromIni(Engine.getUiIni().getOrCreateSection('AdvancedCommandBar') as any);
        const objects = [rules.buildingRules, rules.infantryRules, rules.vehicleRules, rules.aircraftRules].flatMap((all: Map<string, any>) => [...all.values()]);
        const others = collectOwners(objects, ({ name, type }: { name: string; type: ObjectType }) => art.hasObject(name, type) ? art.getObject(name, type).cameo : undefined, rules.superWeaponRules.values());
        const cameos = [ObjectArt['MISSING_CAMEO'], ...others.map(({ cameo }) => cameo), ...objects.flatMap(({ name, type }: any) => art.hasObject(name, type) ? [art.getObject(name, type).altCameo] : [])];
        const files = [...new Set(cameos.filter((cameo) => findImage(cameo)).map((cameo) => `${cameo}.shp`))];
        const factory = new HudFactory(match.side, this.scene.viewport, model, messages, new ChatHistory(), new BoxedVar(''), new BoxedVar(false), player, [], new StalemateDetectTrait(),
            new CountdownTimer(), files, this.jsx, strings, bar.buttons, new BoxedVar(false), this.hdIcons);
        const news = new PanelNews(messages, text, () => this.screen?.hud?.getTextColor() ?? '#fff');
        const minimap = new Minimap(game, player, '#fff', rules.general.radar);
        minimap.setPointerEvents(this.pointer.pointerEvents);
        match.onEvent = (event, about) => {
            if (event !== 'refused') {
                news.report(NEWS[event], typeof about === 'number' ? String(about) : strings.get(about?.uiName ?? ''));
            }
        };
        return { match, factory, minimap, news, others };
    }
    /** Builds the interface anew: it is made for one size of the window. */
    private showHud(): void {
        const { screen, scene, renderer, host: { strings } } = this;
        if (!screen) {
            return;
        }
        this.hideHud();
        const { match, factory, minimap, news } = screen, { model } = match;
        factory.setViewport(scene.viewport);
        const hud = screen.hud = factory.create();
        hud.setMinimap(minimap);
        scene.add(hud);
        hud.onSidebarSlotClick.subscribe((event: any) => match.click(event));
        hud.onRepairButtonClick.subscribe(() => {
            model.repairMode = !model.repairMode;
            model.sellMode = false;
        });
        hud.onSellButtonClick.subscribe(() => {
            model.sellMode = !model.sellMode;
            model.repairMode = false;
        });
        const openMenu = () => hud.showSidebarMenu([
            { label: strings.get('GUI:Options'), onClick: () => { } },
            { label: strings.get('GUI:AbortMission'), disabled: true, onClick: () => { } },
            { label: strings.get('GUI:ResumeMission'), isBottom: true, onClick: () => hud.hideSidebarMenu() },
        ]);
        hud.onOptButtonClick.subscribe(openMenu);
        hud.onDiploButtonClick.subscribe(openMenu);
        hud.onCommandBarButtonClick.subscribe((type) => {
            const name = commandButtonConfigs.find((config) => config.type === type)?.tooltip(strings);
            if (name) {
                news.report('TS:PanelNewsKey', name);
            }
        });
        screen.tips = new TooltipHandler({ getCurrentHover: () => undefined }, hud.getTextColor(), this.pointer, this.createTipLayer(), renderer, strings, { value: false });
        screen.tips.init();
    }
    /** The large icons would cover a tooltip in the picture of the panel. Here it lies above them. */
    private createTipLayer(): object {
        const { scene, stage } = this, canvasOf = (tip: Tooltip) => tip['layer'].ctx.canvas;
        return {
            viewport: scene.viewport,
            get3DObject: () => scene.get3DObject(),
            add: (tip: Tooltip) => {
                const { mesh: { position }, width, height } = tip['layer'], canvas = canvasOf(tip), toPage = (value: number) => `${value * this.fit}px`;
                canvas.className = 'panel-tip';
                Object.assign(canvas.style, { left: toPage(position.x), top: toPage(position.y), width: toPage(width), height: toPage(height) });
                stage.append(canvas);
            },
            remove: (tip: Tooltip) => canvasOf(tip).remove(),
        };
    }
    private hideHud(): void {
        const { screen, scene } = this;
        screen?.tips?.dispose();
        if (screen?.hud) {
            scene.remove(screen.hud);
            screen.hud.destroy();
            screen.hud = undefined;
        }
    }
    private closeScreen(): void {
        this.hideHud();
        this.screen?.minimap.destroy();
        this.screen?.match.dispose();
        this.screen = undefined;
    }
    /** @param time Milliseconds */
    private readonly animate = (time: number): void => {
        const seconds = Math.min(0.25, Math.max(0, time - (this.lastTime ?? time)) / 1000);
        this.lastTime = time;
        this.screen?.match.update(seconds);
        this.screen?.news.update(seconds);
        this.gallery.update(getOutputScale());
    };
    private readonly followMouse = ({ offsetX, offsetY }: MouseEvent): void => {
        Object.assign(this.mouse, this.metrics.toCanvasOffset(offsetX, offsetY));
    };
    private order({ rules }: CatalogEntry): void {
        this.screen?.match.order(rules);
        this.notify();
    }
    private fillGallery(): void {
        const { screen, host: { strings } } = this;
        if (screen) {
            this.gallery.fill(listIcons(screen.match.model.tabs as any, screen.others, strings));
        }
    }
    private createSwitches(): HTMLButtonElement[] {
        const { host: { text }, states } = this;
        const toggle = (name: string, isOn: () => boolean, change: () => void) => {
            const node = key(text(name), () => {
                change();
                press(node, isOn());
                this.notify();
            });
            press(node, isOn());
            return node;
        };
        const state = (name: string, entry: keyof typeof states, news?: readonly [on: string, off: string]) => toggle(name, () => states[entry], () => {
            states[entry] = !states[entry];
            this.applyStates();
            if (news) {
                this.screen?.news.report(news[states[entry] ? 0 : 1]);
            }
        });
        return [
            toggle('TS:PanelHd', () => this.hdIcons.value, () => (this.hdIcons.value = !this.hdIcons.value)),
            state('TS:PanelVeterans', 'veterans'),
            state('TS:PanelRadar', 'radar', ['TS:PanelNewsRadarOn', 'TS:PanelNewsRadarOff']),
            state('TS:PanelLowPower', 'lowPower', ['TS:PanelNewsLowPower', 'TS:PanelNewsPower']),
        ];
    }
    private applyStates(): void {
        const { screen, states: { lowPower, radar, veterans } } = this;
        screen?.match.setLowPower(lowPower);
        screen?.match.setRadar(radar && !lowPower);
        screen?.match.setVeterans(veterans);
    }
    private notify(): void {
        const { screen, states, hdIcons } = this;
        if (screen) {
            const { side, model } = screen.match;
            this.host.onChange?.({
                view: 'panel', side: side === SideType.GDI ? 'allied' : 'soviet', activeTab: model.activeTab.id, items: model.tabs.map(({ items }) => items.length), hdIcons: hdIcons.value, ...states,
            });
        }
    }
}
function findImage(cameo: string) {
    const name = `${cameo.toLowerCase()}.shp`, images = Engine.getImages();
    return images.has(name) ? images.get(name) : undefined;
}
