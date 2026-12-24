import { ConsoleVars } from '@/ConsoleVars';
import { Engine } from '@/engine/Engine';
import { GameAnimationLoop } from '@/engine/GameAnimationLoop';
import { VxlGeometryCache } from '@/engine/gfx/geometry/VxlGeometryCache';
import { Renderer } from '@/engine/gfx/Renderer';
import { VxlGeometryPool } from '@/engine/renderable/builder/vxlGeometry/VxlGeometryPool';
import { ResourceType } from '@/engine/resourceConfigs';
import { TheaterType } from '@/engine/TheaterType';
import { MapPanningHelper } from '@/engine/util/MapPanningHelper';
import { prepareModels } from '@/engine/view3d/prepareModels';
import { OrderActionContext } from '@/game/action/OrderActionContext';
import { OrderUnitsAction } from '@/game/action/OrderUnitsAction';
import { GameSpeed } from '@/game/GameSpeed';
import { OrderFactory } from '@/game/order/OrderFactory';
import type { OrderType } from '@/game/order/OrderType';
import { CanvasMetrics } from '@/gui/CanvasMetrics';
import { Pointer } from '@/gui/Pointer';
import { Minimap } from '@/gui/screen/game/component/Minimap';
import { WheelSteps } from '@/gui/screen/game/worldInteraction/WheelSteps';
import { WorldInteractionFactory } from '@/gui/screen/game/worldInteraction/WorldInteractionFactory';
import { WorldView } from '@/gui/screen/game/WorldView';
import { GeneralOptions } from '@/gui/screen/options/GeneralOptions';
import { UiScene } from '@/gui/UiScene';
import { ViewMode } from '@/performance/quality/VisualQuality';
import { TestToolSupport, type TestToolRuntimeContext } from '@/tools/TestToolSupport';
import { createMatch, type StageMatch, type StagePlayer } from './createMatch';
import { createStageSound } from './createStageSound';
import { LoadingPlate, type Plate } from './LoadingPlate';
import '@/tools/page/toolPage.css';
import './worldStage.css';
/** Ticks per second of a page that runs at normal pace. */
const TICKS = 30;
/** Milliseconds of a frame that may go to ticks that are late. */
const TICK_BUDGET = 12;
/** Side of the small map as a share of the shorter side of the window, and its limits. Pixels of the page. */
const MINIMAP = { share: 0.22, least: 120, most: 200, margin: 12 };
const PLAYERS: readonly [StagePlayer, StagePlayer] = [
    { name: 'Player', countries: ['Americans', 'America', 'British'], colors: ['DarkBlue', 'Blue', 'SkyBlue'] },
    { name: 'Enemy', countries: ['Russians', 'Russia', 'Confederation'], colors: ['DarkRed', 'Red', 'Orange'] },
];
export interface StagePlan {
    context: TestToolRuntimeContext;
    strings: any;
    loadMap(): Promise<any>;
    mapName: string;
    players?: readonly [StagePlayer, StagePlayer];
    /** Smaller windows get a page of this size that is scaled down. */
    least?: { width: number; height: number };
    /** Lies over the map: bars and panels. */
    page?: HTMLElement;
    /** Pixels at the upper edge that the page covers. */
    getCovered?(): number;
    /** Pixels at the right edge that belong to a panel. The map ends there. */
    getMargin?(): number;
    /** The visitor has no side and only looks on. */
    isWatched?: boolean;
    /** Something better than the plain bar for the time of loading. */
    createPlate?(host: HTMLElement): Plate;
    /** The visitor has gone on while the page was loading. */
    isLeft(): boolean;
    /** Changes the choices of the player for this page, before anything is drawn with them. */
    adjust?(options: GeneralOptions): void;
    /** Puts something on the empty map before it is shown for the first time. */
    prepare?(match: StageMatch): void;
    /** The visitor gives the selected units an order. Without it they carry it out. */
    onOrder?(order: StageOrder): void;
    onError?(error: unknown): void;
}
export interface StageOrder {
    orderType: OrderType;
    target: any;
}
interface View {
    width: number;
    height: number;
    scale: number;
}
/**
 * A match on a test page, drawn and played like every other: the view the player has chosen, in the size of the window and as
 * sharp as the screen, with the mouse and the keys of a match. Nobody can win it, and there is no fog of war.
 */
export class WorldStage {
    readonly game: any;
    readonly player: any;
    readonly enemy: any;
    /** Those of the player, but changes stay on this page. */
    readonly options: GeneralOptions;
    readonly renderer: Renderer;
    readonly canvas: HTMLCanvasElement;
    readonly metrics: CanvasMetrics;
    readonly pointer: Pointer;
    readonly uiScene: UiScene;
    readonly minimap: Minimap;
    readonly worldView: WorldView;
    readonly worldScene: any;
    readonly renderableManager: any;
    readonly interaction: any;
    private readonly viewport: { x: number; y: number; width: number; height: number };
    /** What the panel takes from the map. */
    private readonly margin = { width: 0, height: 0 };
    private readonly orders = new OrderActionContext();
    /** Steps that take the page apart, in the order in which it was put together. */
    private readonly undo: (() => void)[] = [];
    /** @returns undefined if the visitor has left the page meanwhile */
    static async open(plan: StagePlan): Promise<WorldStage | undefined> {
        const { context, isLeft } = plan;
        let stage: WorldStage | undefined, view: View = { width: 0, height: 0, scale: 1 };
        const host = TestToolSupport.fillWindow(context, (width, height, scale) => {
            view = { width, height, scale };
            stage?.resize(view);
        }, plan.least);
        const plate: Plate = plan.createPlate?.(host) ?? new LoadingPlate(TestToolSupport.text('TS:ShowLoading'));
        host.append(...plan.page ? [plan.page, plate.element] : [plate.element]);
        await plate.ready;
        const map = await plan.loadMap(), theaterType = map.theaterType ?? TheaterType.Temperate;
        await TestToolSupport.ensureTheater(theaterType, context.cdnResourceLoader, [ResourceType.UiAlly, ResourceType.BuildGen, ResourceType.Vxl, ResourceType.Anims]);
        if (isLeft()) {
            return undefined;
        }
        const theater = await Engine.loadTheater(theaterType);
        if (isLeft()) {
            return undefined;
        }
        const options = new GeneralOptions();
        if (context.generalOptions) {
            options.unserialize(context.generalOptions.serialize());
        }
        // The left button gives orders, the right one moves the map.
        options.rightClickMove.value = false;
        options.rightClickScroll.value = true;
        plan.adjust?.(options);
        const match = createMatch(map, plan.mapName, plan.players ?? PLAYERS, plan.isWatched);
        plan.prepare?.(match);
        if (options.graphics.view.value !== ViewMode.Classic) {
            await prepareModels(match.game, (share) => plate.show(share));
            if (isLeft()) {
                return undefined;
            }
        }
        stage = new WorldStage(host, view, match, theater, options, plan);
        plate.leave();
        return stage;
    }
    private constructor(host: HTMLElement, view: View, match: StageMatch, theater: any, options: GeneralOptions, private readonly plan: StagePlan) {
        const { game, player, enemy } = match, { strings } = plan, vars = new ConsoleVars(), viewer = plan.isWatched ? undefined : player;
        this.game = game;
        this.player = player;
        this.enemy = enemy;
        this.options = options;
        const viewport = this.viewport = { x: 0, y: 0, width: view.width, height: view.height };
        const renderer = this.renderer = new Renderer(view.width, view.height, view.scale);
        renderer.init(host);
        this.undo.push(() => {
            const gl = renderer.getWebGLRenderer();
            renderer.dispose();
            // The browser keeps only a few of them alive, and every visit of a page needs one.
            gl.forceContextLoss();
        });
        const canvas = this.canvas = TestToolSupport.placeRendererCanvas(renderer, 0, 0);
        canvas.addEventListener('contextmenu', (event) => event.preventDefault());
        // Whoever has just typed a number goes on with the keys of the map.
        canvas.addEventListener('pointerdown', () => (document.activeElement as HTMLElement | null)?.blur());
        const metrics = this.metrics = new CanvasMetrics(canvas, window);
        metrics.init();
        this.undo.push(() => metrics.dispose());
        const pointer = this.pointer = Pointer.factory(Engine.getImages().get('mouse.shp'), Engine.getPalettes().get('mousepal.pal'), renderer, document, metrics, options.mouseAcceleration);
        pointer.init();
        pointer.unlock();
        this.undo.push(() => pointer.dispose());
        const uiScene = this.uiScene = UiScene.factory(viewport);
        uiScene.add(pointer.getSprite());
        // With everything on it, the small map too.
        this.undo.push(() => uiScene.destroy());
        const minimap = this.minimap = new Minimap(game, viewer, 0xffd84a, game.rules.general.radar);
        minimap.setPointerEvents(pointer.pointerEvents);
        this.margin.width = plan.getMargin?.() ?? 0;
        this.placeMinimap();
        uiScene.add(minimap);
        const sound = createStageSound(plan.context);
        this.undo.push(() => sound.dispose());
        const worldView = this.worldView = new WorldView(this.margin, game, sound, renderer, vars, minimap, strings, options, new VxlGeometryPool(new VxlGeometryCache(null, null)), new Map());
        const { worldScene, renderableManager } = worldView.init(viewer, viewport, theater);
        this.worldScene = worldScene;
        this.renderableManager = renderableManager;
        worldScene.create3DObject?.();
        this.undo.push(() => worldView.dispose());
        const interaction = this.interaction = new WorldInteractionFactory(viewer, game, game.unitSelection, renderableManager, uiScene, worldScene, pointer, renderer, { getCommandType: () => undefined }, options,
            vars.freeCamera, vars.debugPaths, true, document, minimap, strings, '#ffd84a', game.debugText, undefined).create();
        interaction.init();
        this.undo.push(() => interaction.dispose());
        interaction.defaultActionHandler.onOrder.subscribe(this.takeOrder);
        this.undo.push(() => interaction.defaultActionHandler.onOrder.unsubscribe(this.takeOrder));
        this.zoomWithPlainWheel();
        renderer.addScene(worldScene);
        renderer.addScene(uiScene);
        const labels = uiScene.getHtmlContainer()!.getElement()!;
        host.append(labels);
        this.undo.push(() => labels.remove());
        const loop = new GameAnimationLoop(viewer, renderer as any, sound as any, {
            getTurnMillis: () => 1000 / (GameSpeed.BASE_TICKS_PER_SECOND * game.speed.value),
            doGameTurn: () => {
                game.update();
                return true;
            },
            setErrorState: () => { },
        }, {
            skipFrames: true, skipBudgetMillis: TICK_BUDGET,
            onError: (error) => {
                console.error('The match of the page has stopped', error);
                plan.onError?.(error);
            },
        });
        this.setPace(1);
        loop.start();
        this.undo.push(() => loop.destroy());
    }
    /** @param pace 1 = normal */
    setPace(pace: number): void {
        this.game.speed.value = pace * TICKS / GameSpeed.BASE_TICKS_PER_SECOND;
    }
    /** Brings a tile into the middle of the view. */
    lookAt(tile: { rx: number; ry: number }): void {
        this.worldScene.cameraPan.setPan(new MapPanningHelper(this.game.map).computeCameraPanFromTile(tile.rx, tile.ry));
    }
    /** The same for a unit, however high it flies. */
    lookAtUnit(unit: any): void {
        this.worldScene.cameraPan.setPan(new MapPanningHelper(this.game.map).computeCameraPanFromWorld(unit.position.worldPosition));
    }
    select(units: any[]): void {
        const { unitSelection } = this.game;
        unitSelection.deselectAll();
        units.forEach((unit) => unitSelection.addToSelection(unit));
    }
    /** @returns How many of the units do something now */
    order(units: any[], { orderType, target }: StageOrder): number {
        const { game, player, orders } = this;
        orders.getOrCreateSelection(player).update(units);
        const action = new OrderUnitsAction(game, game.map, orders, new OrderFactory(game, game.map));
        action.player = player;
        action.orderType = orderType;
        action.target = target;
        action.process();
        return units.filter((unit) => !unit.unitOrderTrait?.isIdle?.()).length;
    }
    /** Pixels at the upper edge that lie under the bar of the page. */
    get covered(): number {
        return this.plan.getCovered?.() ?? 0;
    }
    getSelectedUnits(): any[] {
        return this.game.unitSelection.getSelectedUnits().filter((unit: any) => unit.owner === this.player && !unit.rules.spawned);
    }
    /** @param release Called before the page is taken apart */
    own(release: () => void): void {
        this.undo.push(release);
    }
    dispose(): void {
        this.undo.splice(0).reverse().forEach((step) => step());
    }
    /** The bars and panels of the page have another size now. */
    layOut(): void {
        this.margin.width = this.plan.getMargin?.() ?? 0;
        this.worldView.handleViewportChange(this.viewport);
        this.placeMinimap();
    }
    private readonly takeOrder = (order: StageOrder): void => {
        if (this.plan.onOrder) {
            this.plan.onOrder(order);
            return;
        }
        const units = this.getSelectedUnits();
        if (units.length) {
            this.order(units, order);
        }
    };
    /** Nothing else on the page needs the wheel. In a match the zoom key has to be held. */
    private zoomWithPlainWheel(): void {
        const { pointerEvents } = this.pointer, steps = new WheelSteps(), { worldScene } = this;
        let isZoomKeyDown = false;
        const followKey = ({ key, type }: KeyboardEvent) => {
            isZoomKeyDown = key === 'Tab' ? type === 'keydown' : isZoomKeyDown;
        };
        const release = () => {
            isZoomKeyDown = false;
        };
        const turn = (event: any) => {
            if (!isZoomKeyDown) {
                const { x, y, width, height } = worldScene.viewport;
                steps.turn(worldScene.cameraZoom, event, { x: event.pointer.x - x - width / 2, y: event.pointer.y - y - height / 2 });
            }
        };
        pointerEvents!.addEventListener('canvas', 'wheel', turn);
        document.addEventListener('keydown', followKey);
        document.addEventListener('keyup', followKey);
        window.addEventListener('blur', release);
        this.undo.push(() => {
            pointerEvents!.removeEventListener('canvas', 'wheel', turn);
            document.removeEventListener('keydown', followKey);
            document.removeEventListener('keyup', followKey);
            window.removeEventListener('blur', release);
        });
    }
    private placeMinimap(): void {
        const { width, height } = this.viewport, size = Math.round(Math.min(MINIMAP.most, Math.max(MINIMAP.least, Math.min(width, height) * MINIMAP.share)));
        this.minimap.setFitSize({ width: size, height: size });
        this.minimap.setPosition(width - this.margin.width - size - MINIMAP.margin, this.covered + MINIMAP.margin);
        this.minimap.setZIndex(20);
    }
    private resize({ width, height, scale }: View): void {
        const { viewport, uiScene } = this;
        Object.assign(viewport, { width, height });
        this.renderer.setSize(width, height, scale);
        this.metrics.notifyViewportChange();
        uiScene.setCamera(UiScene.createCamera(viewport));
        uiScene.setViewport(viewport);
        this.layOut();
    }
}
