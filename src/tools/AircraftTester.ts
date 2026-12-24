import { Renderer } from "@/engine/gfx/Renderer";
import { Engine } from "@/engine/Engine";
import { Coords } from "@/game/Coords";
import { IsoCoords } from "@/engine/IsoCoords";
import { Player } from "@/game/Player";
import { WorldScene } from "@/engine/renderable/WorldScene";
import { Rules } from "@/game/rules/Rules";
import { MapGrid } from "@/engine/renderable/entity/map/MapGrid";
import { BoxedVar } from "@/util/BoxedVar";
import { UiAnimationLoop } from "@/engine/UiAnimationLoop";
import { ImageFinder } from "@/engine/ImageFinder";
import { Art } from "@/game/art/Art";
import { RenderableFactory } from "@/engine/renderable/entity/RenderableFactory";
import { TheaterType } from "@/engine/TheaterType";
import { Alliances } from "@/game/Alliances";
import { PlayerList } from "@/game/PlayerList";
import { SelectionLevel } from "@/game/gameobject/selection/SelectionLevel";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { PointerEvents } from "@/gui/PointerEvents";
import { CompositeDisposable } from "@/util/disposable/CompositeDisposable";
import { UnitSelection } from "@/game/gameobject/selection/UnitSelection";
import { CameraZoomControls } from "@/tools/CameraZoomControls";
import { Lighting } from "@/engine/Lighting";
import { ObjectFactory } from "@/game/gameobject/ObjectFactory";
import { TileCollection } from "@/game/map/TileCollection";
import { ObjectType } from "@/engine/type/ObjectType";
import { MoveState } from "@/game/gameobject/trait/MoveTrait";
import { TileOccupation } from "@/game/map/TileOccupation";
import { Bridges } from "@/game/map/Bridges";
import { RenderableManager } from "@/engine/RenderableManager";
import { World } from "@/game/World";
import { Strings } from "@/data/Strings";
import { MapBounds } from "@/game/map/MapBounds";
import { FlyerHelperMode } from "@/engine/renderable/entity/unit/FlyerHelperMode";
import { VxlBuilderFactory } from "@/engine/renderable/builder/VxlBuilderFactory";
import { VxlGeometryPool } from "@/engine/renderable/builder/vxlGeometry/VxlGeometryPool";
import { VxlGeometryCache } from "@/engine/gfx/geometry/VxlGeometryCache";
import { ShadowQuality } from "@/engine/renderable/entity/unit/ShadowQuality";
import { CanvasMetrics } from "@/gui/CanvasMetrics";
import { PipOverlay } from "@/engine/renderable/entity/PipOverlay";
import { TextureUtils } from "@/engine/gfx/TextureUtils";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { LightingDirector } from "@/engine/gfx/lighting/LightingDirector";
import { ResourceType } from "@/engine/resourceConfigs";
import { TestToolSupport, type TestToolRuntimeContext } from "@/tools/TestToolSupport";
import { ToolList, ToolPanel } from "@/tools/ToolPanel";
declare const THREE: any;
export class AircraftTester {
    private static disposables = new CompositeDisposable();
    private static renderer: Renderer;
    private static theater: any;
    private static rules: Rules;
    private static art: Art;
    private static images: any;
    private static voxels: any;
    private static voxelAnims: any;
    private static uiAnimationLoop: UiAnimationLoop;
    private static worldScene: WorldScene;
    private static world: World;
    private static currentRenderable: any;
    private static currentAircraft: any;
    private static list?: ToolList;
    private static controlsEl: HTMLDivElement | undefined;
    private static hostElement?: HTMLElement;
    private static vxlGeometryPool: VxlGeometryPool;
    private static currentAircraftType?: string;
    static async main(_args: any, context: TestToolRuntimeContext = {}): Promise<void> {
        await TestToolSupport.ensureTheater(TheaterType.Temperate, context.cdnResourceLoader, [ResourceType.Vxl, ResourceType.Anims]);
        const hostElement = this.hostElement = TestToolSupport.prepareHost(context, 1224, 600);
        const renderer = (this.renderer = new Renderer(800, 600));
        renderer.init(hostElement);
        TestToolSupport.placeRendererCanvas(renderer, 212, 0);
        renderer.initStats(document.body);
        TestToolSupport.addToolBar(context, "TS:TestAircraft", this.disposables);
        const worldScene = WorldScene.factory({ x: 0, y: 0, width: 800, height: 600 }, new BoxedVar(true), new BoxedVar(ShadowQuality.High));
        this.disposables.add(worldScene);
        (worldScene.scene.background as any) = new THREE.Color(TestToolSupport.stageColor);
        IsoCoords.init({ x: 0, y: 0 });
        this.theater = await Engine.loadTheater(TheaterType.Temperate);
        const rules = new Rules(Engine.getRules());
        this.rules = rules;
        this.art = new Art(rules as any, Engine.getArt(), undefined as any, console);
        this.images = Engine.getImages();
        this.voxels = Engine.getVoxels();
        this.voxelAnims = Engine.getVoxelAnims();
        this.buildBrowser(rules["aircraftRules"] as Map<string, any>);
        const canvasMetrics = new CanvasMetrics(renderer.getCanvas(), window);
        canvasMetrics.init();
        this.disposables.add(() => canvasMetrics.dispose());
        const pointerEvents = new PointerEvents(renderer as any, { x: 0, y: 0 }, document, canvasMetrics as any);
        const cameraZoomControls = new CameraZoomControls(pointerEvents, worldScene.cameraZoom);
        cameraZoomControls.init();
        this.disposables.add(pointerEvents, cameraZoomControls);
        renderer.addScene(worldScene);
        const uiAnimationLoop = (this.uiAnimationLoop = new UiAnimationLoop(renderer));
        uiAnimationLoop.start();
        this.worldScene = worldScene;
        this.vxlGeometryPool = new VxlGeometryPool(new VxlGeometryCache(null, null));
        this.addGrid();
        this.createFloor();
        this.syncState();
    }
    static addGrid(): void {
        const mapGrid = new MapGrid({ width: 10, height: 10 });
        const gridObject = mapGrid.get3DObject();
        const container = new THREE.Object3D();
        container.add(gridObject);
        this.worldScene.scene.add(container);
    }
    static createFloor(): void {
        const geometry = new THREE.PlaneGeometry(10000, 10000);
        const material = new THREE.ShadowMaterial();
        material.opacity = 0.5;
        const mesh = new THREE.Mesh(geometry, material);
        mesh.rotation.x = -Math.PI / 2;
        mesh.receiveShadow = true;
        mesh.renderOrder = 200000;
        this.worldScene.scene.add(mesh);
    }
    static selectAircraft(aircraftType: string): void {
        if (this.currentAircraft && !this.currentAircraft.isDisposed) {
            this.world.removeObject(this.currentAircraft);
            this.currentAircraft.dispose();
        }
        const player = new Player("Player");
        this.disposables.add(player);
        const desiredColor = this.rules.getMultiplayerColors().get("DarkRed")!;
        (player as any).color = desiredColor;
        const playerList = new PlayerList();
        playerList.addPlayer(player);
        const alliances = new Alliances(playerList);
        const unitSelection = new UnitSelection();
        const lighting = new Lighting();
        this.disposables.add(lighting);
        const renderableFactory = new RenderableFactory(new BoxedVar(player) as any, unitSelection as any, alliances as any, this.rules as any, this.art as any, undefined as any, new ImageFinder(this.images, this.theater) as any, Engine.getPalettes() as any, this.voxels as any, this.voxelAnims as any, this.theater as any, this.worldScene.camera as any, new Lighting(), new LightingDirector(new Lighting().mapLighting, this.renderer as any, new BoxedVar(1) as any) as any, new BoxedVar(false) as any, new BoxedVar(false) as any, new BoxedVar(2) as any, undefined as any, new Strings() as any, new BoxedVar(FlyerHelperMode.Selected) as any, new BoxedVar(false) as any, new VxlBuilderFactory(this.vxlGeometryPool, false, this.worldScene.camera) as any, new Map() as any);
        const tileCollection = new TileCollection([
            { rx: 0, ry: 0, dx: 0, dy: 0, z: 0, tileNum: 0, subTile: 0 },
            { rx: 1, ry: 0, dx: 1, dy: 0, z: 0, tileNum: 0, subTile: 0 },
            { rx: 0, ry: 1, dx: 0, dy: 1, z: 0, tileNum: 0, subTile: 0 },
            { rx: 1, ry: 1, dx: 1, dy: 1, z: 0, tileNum: 0, subTile: 0 },
        ] as any, this.theater.tileSets as any, this.rules.general as any, () => 0);
        const tileOccupation = new TileOccupation(tileCollection);
        const mapBounds = new MapBounds();
        const bridges = new Bridges(this.theater.tileSets, tileCollection, tileOccupation, mapBounds, this.rules);
        const aircraft = (this.currentAircraft = new ObjectFactory(tileCollection, tileOccupation, bridges, new BoxedVar(0)).create(ObjectType.Aircraft, aircraftType, this.rules as any, this.art as any));
        this.currentAircraftType = aircraftType;
        this.list?.mark(aircraftType);
        aircraft.owner = player;
        aircraft.position.tile = { rx: 1, ry: 1, z: 0, rampType: 0 };
        const world = (this.world = new World());
        const renderableManager = new RenderableManager(world, this.worldScene, this.worldScene.camera, renderableFactory);
        renderableManager.init();
        this.disposables.add(renderableManager);
        world.spawnObject(aircraft);
        const renderable = (this.currentRenderable = renderableManager.getRenderableByGameObject(aircraft));
        renderable.selectionModel.setSelectionLevel(SelectionLevel.None);
        renderable.selectionModel.setControlGroupNumber(3);
        this.buildControls();
        this.syncState();
    }
    static buildControls(): void {
        this.controlsEl?.remove();
        const aircraft = this.currentAircraft;
        const colors = new Map(this.rules.getMultiplayerColors());
        const currentColor = [...colors].find(([, color]) => color.asHex() === aircraft.owner.color.asHex())?.[0];
        const panel = new ToolPanel("TS:ToolControls", "aircraft-controls");
        this.controlsEl = panel.element;
        panel.addSelect("TS:ToolColor", "aircraft-color", [...colors.keys()].map((value) => ({ value })), currentColor, (name) => {
            aircraft.owner.color = colors.get(name);
            this.syncState();
        });
        panel.addChoice("TS:ToolSelection", [
            { value: SelectionLevel.None, label: "TS:ToolNone", testId: "aircraft-selection-none" },
            { value: SelectionLevel.Hover, label: "TS:ToolHover", testId: "aircraft-selection-hover" },
            { value: SelectionLevel.Selected, label: "TS:ToolSelected", testId: "aircraft-selection-selected", disabled: !aircraft.rules.selectable },
        ], this.currentRenderable.selectionModel.getSelectionLevel(), (level) => {
            this.currentRenderable.selectionModel.setSelectionLevel(level);
            this.syncState();
        });
        if (aircraft.veteranTrait) {
            panel.addChoice("TS:ToolRank", [
                { value: VeteranLevel.None, label: "TS:ToolNone", testId: "aircraft-veteran-none" },
                { value: VeteranLevel.Veteran, label: "TS:ToolVeteran", testId: "aircraft-veteran-veteran" },
                { value: VeteranLevel.Elite, label: "TS:ToolElite", testId: "aircraft-veteran-elite" },
            ], aircraft.veteranTrait.veteranLevel, (level) => {
                aircraft.veteranTrait.veteranLevel = level;
                this.syncState();
            });
        }
        const turn = { min: -180, max: 180 };
        panel.addRange("TS:ToolYaw", "aircraft-yaw", turn, (value) => {
            aircraft.yaw = value;
            this.syncState();
        });
        panel.addRange("TS:ToolPitch", "aircraft-pitch", turn, (value) => {
            aircraft.pitch = value;
            this.syncState();
        });
        panel.addRange("TS:ToolRoll", "aircraft-roll", turn, (value) => {
            aircraft.roll = value;
            this.syncState();
        });
        panel.addRange("TS:ToolHeight", "aircraft-height", { min: 0, max: 2560 }, (value) => {
            aircraft.position.tileElevation = Coords.worldToTileHeight(value);
            this.syncState();
        });
        panel.addCheck("TS:ToolMoving", "aircraft-moving", (checked) => {
            aircraft.moveTrait.moveState = checked ? MoveState.Moving : MoveState.Idle;
            aircraft.zone = checked ? ZoneType.Air : ZoneType.Ground;
            this.syncState();
        });
        panel.addCheck("TS:ToolWarped", "aircraft-warped", (checked) => {
            aircraft.warpedOutTrait.debugSetActive(checked);
            this.syncState();
        });
        panel.addButton("TS:ToolDestroy", "aircraft-destroy", () => {
            aircraft.isDestroyed = true;
            this.world.removeObject(aircraft);
            aircraft.dispose();
            this.currentAircraft = undefined;
            this.currentAircraftType = undefined;
            this.list?.mark(undefined);
            this.controlsEl?.remove();
            this.controlsEl = undefined;
            this.syncState();
        }, true);
        this.hostElement?.appendChild(panel.element);
        this.syncState();
    }
    private static syncState(): void {
        const aircraft = this.currentAircraft;
        const renderable = this.currentRenderable;
        const selectionLevel = renderable?.selectionModel?.getSelectionLevel?.();
        const veteranLevel = aircraft?.veteranTrait?.veteranLevel ?? aircraft?.veteranLevel ?? VeteranLevel.None;
        const vxlExtraLightScalar = renderable?.extraLight?.x ?? null;
        TestToolSupport.setState('aircraft', {
            availableAircraft: this.list?.element.querySelectorAll('a').length ?? 0,
            selectedAircraft: this.currentAircraftType ?? null,
            rendered: Boolean(renderable?.get3DObject?.() ?? renderable),
            selectionLevelValue: selectionLevel ?? null,
            selectionLevel: TestToolSupport.enumLabel(SelectionLevel, selectionLevel),
            selectionLevelOptions: TestToolSupport.enumOptions(SelectionLevel, [SelectionLevel.None, SelectionLevel.Hover, SelectionLevel.Selected]),
            veteranLevelValue: aircraft ? veteranLevel : null,
            veteranLevel: aircraft ? TestToolSupport.enumLabel(VeteranLevel, veteranLevel) : null,
            veteranLevelOptions: TestToolSupport.enumOptions(VeteranLevel, [VeteranLevel.None, VeteranLevel.Veteran, VeteranLevel.Elite]),
            yaw: aircraft?.yaw ?? null,
            pitch: aircraft?.pitch ?? null,
            roll: aircraft?.roll ?? null,
            tileElevation: aircraft?.position?.tileElevation ?? null,
            moveState: aircraft?.moveTrait?.moveState ?? null,
            isMoving: aircraft?.moveTrait?.moveState === MoveState.Moving,
            zoneValue: aircraft?.zone ?? null,
            zone: TestToolSupport.enumLabel(ZoneType, aircraft?.zone),
            warpedOut: Boolean(aircraft?.warpedOutTrait?.isActive?.()),
            ownerColor: aircraft?.owner?.color?.asHexString?.() ?? null,
            vxlExtraLightScalar,
        });
    }
    static buildBrowser(aircraftRules: Map<string, any>): void {
        const types = [...aircraftRules.keys()]
            .filter((name) => this.art.hasObject(name, ObjectType.Aircraft))
            .sort();
        this.list = new ToolList("TS:ToolTypes", types, "aircraftType", (name) => this.selectAircraft(name));
        this.hostElement?.appendChild(this.list.element);
        this.syncState();
        setTimeout(() => {
            if (types.length)
                this.selectAircraft(types[0]);
        }, 50);
    }
    static destroy(): void {
        this.renderer.dispose();
        this.uiAnimationLoop.destroy();
        this.list?.element.remove();
        this.list = undefined;
        if (this.controlsEl) {
            this.controlsEl.remove();
            this.controlsEl = undefined;
        }
        this.currentAircraftType = undefined;
        this.disposables.dispose();
        TestToolSupport.clearState('aircraft');
        try {
            if ((PipOverlay as any)?.clearCaches) {
                PipOverlay.clearCaches();
            }
            if ((TextureUtils as any)?.cache) {
                TextureUtils.cache.forEach((tex: any) => tex.dispose?.());
                TextureUtils.cache.clear();
            }
        }
        catch (err) {
            console.warn('[AircraftTester] Failed to clear caches during destroy:', err);
        }
    }
}
