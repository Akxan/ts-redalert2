import { Renderer } from "@/engine/gfx/Renderer";
import { Engine } from "@/engine/Engine";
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
import { rampHeights } from "@/game/theater/rampHeights";
import { ResourceType } from "@/engine/resourceConfigs";
import { TestToolSupport, type TestToolRuntimeContext } from "@/tools/TestToolSupport";
import { ToolList, ToolPanel, setRangeValue } from "@/tools/ToolPanel";
declare const THREE: any;
export class VehicleTester {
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
    private static currentVehicle: any;
    private static list?: ToolList;
    private static controlsEl: HTMLDivElement | undefined;
    private static hostElement?: HTMLElement;
    private static vxlGeometryPool: VxlGeometryPool;
    private static fixedDirection: number | undefined;
    private static animateTimer: number | undefined;
    private static currentVehicleType?: string;
    static async main(_args: any, context: TestToolRuntimeContext = {}): Promise<void> {
        await TestToolSupport.ensureTheater(TheaterType.Temperate, context.cdnResourceLoader, [ResourceType.Vxl, ResourceType.Anims]);
        const hostElement = this.hostElement = TestToolSupport.prepareHost(context, 1224, 600);
        const renderer = (this.renderer = new Renderer(800, 600));
        renderer.init(hostElement);
        TestToolSupport.placeRendererCanvas(renderer, 212, 0);
        renderer.initStats(document.body);
        TestToolSupport.addToolBar(context, "TS:TestVehicles", this.disposables);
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
        this.buildBrowser(rules["vehicleRules"] as Map<string, any>);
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
        mesh.position.y = 1;
        this.worldScene.scene.add(mesh);
    }
    static selectVehicle(vehicleType: string): void {
        if (this.currentVehicle && !this.currentVehicle.isDisposed) {
            this.world.removeObject(this.currentVehicle);
            this.currentVehicle.dispose();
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
        const vehicle = (this.currentVehicle = new ObjectFactory(tileCollection, tileOccupation, bridges, new BoxedVar(1)).create(ObjectType.Vehicle, vehicleType, this.rules as any, this.art as any));
        this.currentVehicleType = vehicleType;
        this.list?.mark(vehicleType);
        vehicle.owner = player;
        vehicle.position.tile = this.tile;
        const world = (this.world = new World());
        const renderableManager = new RenderableManager(world, this.worldScene, this.worldScene.camera, renderableFactory);
        renderableManager.init();
        this.disposables.add(renderableManager);
        world.spawnObject(vehicle);
        const renderable = (this.currentRenderable = renderableManager.getRenderableByGameObject(vehicle));
        renderable.selectionModel.setSelectionLevel(SelectionLevel.Selected);
        renderable.selectionModel.setControlGroupNumber(3);
        this.buildControls();
        this.startAutoAnimate();
        this.syncState();
    }
    private static startAutoAnimate(): void {
        if (this.animateTimer) {
            clearTimeout(this.animateTimer);
        }
        const step = () => {
            if (!this.currentVehicle)
                return;
            this.currentVehicle.direction = this.fixedDirection ?? ((this.currentVehicle.direction + 1) % 360);
            if (this.currentVehicle.turretTrait) {
                this.currentVehicle.turretTrait.facing = this.fixedDirection ?? ((this.currentVehicle.turretTrait.facing + 2) % 360);
            }
            this.animateTimer = window.setTimeout(step, 50);
        };
        this.animateTimer = window.setTimeout(step, 50);
    }
    static buildControls(): void {
        this.controlsEl?.remove();
        const vehicle = this.currentVehicle;
        const colors = new Map(this.rules.getMultiplayerColors());
        const currentColor = [...colors].find(([, color]) => color.asHex() === vehicle.owner.color.asHex())?.[0];
        const panel = new ToolPanel("TS:ToolControls", "vehicle-controls");
        this.controlsEl = panel.element;
        panel.addSelect("TS:ToolColor", "vehicle-color", [...colors.keys()].map((value) => ({ value })), currentColor, (name) => {
            vehicle.owner.color = colors.get(name);
            this.syncState();
        });
        panel.addSelect("TS:ToolSlope", "vehicle-ramp", rampHeights.map((_, index) => ({ value: String(index) })), String(this.tile.rampType), (value) => {
            this.tile.rampType = Number(value);
            vehicle.tilterTrait?.onTileChange?.(vehicle);
            this.syncState();
        });
        const turrets = Array.from({ length: vehicle.rules.turret ? vehicle.rules.turretCount || 0 : 0 }, (_, index) => ({ value: String(index) }));
        panel.addSelect("TS:ToolTurret", "vehicle-turret", turrets, String(vehicle.turretNo ?? 0), (value) => {
            vehicle.turretNo = Number(value);
            this.syncState();
        });
        panel.addChoice("TS:ToolSelection", [
            { value: SelectionLevel.None, label: "TS:ToolNone", testId: "vehicle-selection-none" },
            { value: SelectionLevel.Hover, label: "TS:ToolHover", testId: "vehicle-selection-hover" },
            { value: SelectionLevel.Selected, label: "TS:ToolSelected", testId: "vehicle-selection-selected" },
        ], this.currentRenderable.selectionModel.getSelectionLevel(), (level) => {
            this.currentRenderable.selectionModel.setSelectionLevel(level);
            this.syncState();
        });
        if (vehicle.veteranTrait) {
            panel.addChoice("TS:ToolRank", [
                { value: VeteranLevel.None, label: "TS:ToolNone", testId: "vehicle-veteran-none" },
                { value: VeteranLevel.Veteran, label: "TS:ToolVeteran", testId: "vehicle-veteran-veteran" },
                { value: VeteranLevel.Elite, label: "TS:ToolElite", testId: "vehicle-veteran-elite" },
            ], vehicle.veteranTrait.veteranLevel, (level) => {
                vehicle.veteranTrait.veteranLevel = level;
                this.syncState();
            });
        }
        panel.addCheck("TS:ToolMoving", "vehicle-moving", (checked) => {
            vehicle.moveTrait.moveState = checked ? MoveState.Moving : MoveState.Idle;
            if (vehicle.rules.consideredAircraft && checked) {
                vehicle.zone = ZoneType.Air;
            }
            else {
                vehicle.zone = vehicle.rules.naval ? ZoneType.Water : ZoneType.Ground;
            }
            this.syncState();
        });
        panel.addCheck("TS:ToolFiring", "vehicle-firing", (checked) => {
            vehicle.isFiring = checked;
            this.syncState();
        });
        panel.addCheck("TS:ToolRocking", "vehicle-rocking", (checked) => {
            if (checked)
                vehicle.applyRocking(360 * Math.random(), 1);
            else
                vehicle.rocking = undefined;
            this.syncState();
        });
        if (vehicle.airSpawnTrait) {
            panel.addCheck("TS:ToolSpawns", "vehicle-has-spawns", (checked) => {
                vehicle.airSpawnTrait.debugSetStorage(null, checked ? 1 : 0);
                this.syncState();
            }, { checked: !!vehicle.airSpawnTrait.availableSpawns });
        }
        panel.addCheck("TS:ToolWarped", "vehicle-warped", (checked) => {
            vehicle.warpedOutTrait?.debugSetActive(checked);
            this.syncState();
        });
        const turning = this.fixedDirection === undefined;
        panel.addCheck("TS:ToolAutoRotate", "vehicle-auto-rotate", (checked) => {
            this.fixedDirection = checked ? undefined : 0;
            direction.disabled = reset.disabled = checked;
            setRangeValue(direction, 0);
            this.syncState();
        }, { checked: turning });
        const direction = panel.addRange("TS:ToolDirection", "vehicle-direction", { min: -180, max: 180, value: this.fixedDirection, disabled: turning }, (value) => {
            this.fixedDirection = value;
            this.syncState();
        });
        const reset = panel.addButton("TS:ToolReset", "vehicle-direction-reset", () => {
            this.fixedDirection = 0;
            setRangeValue(direction, 0);
            this.syncState();
        });
        reset.disabled = turning;
        panel.addButton("TS:ToolDestroy", "vehicle-destroy", () => {
            vehicle.isDestroyed = true;
            this.world.removeObject(vehicle);
            vehicle.dispose();
            this.currentVehicle = undefined;
            this.currentVehicleType = undefined;
            this.list?.mark(undefined);
            this.controlsEl?.remove();
            this.controlsEl = undefined;
            this.syncState();
        }, true);
        this.hostElement?.appendChild(panel.element);
        this.syncState();
    }
    private static syncState(): void {
        const vehicle = this.currentVehicle;
        const renderable = this.currentRenderable;
        const selectionLevel = renderable?.selectionModel?.getSelectionLevel?.();
        const veteranLevel = vehicle?.veteranTrait?.veteranLevel ?? vehicle?.veteranLevel ?? VeteranLevel.None;
        const controlGroupTextureUuid = renderable?.pipOverlay?.controlGroupSprite?.material?.map?.uuid
            ?? renderable?.pipOverlay?.controlGroupSprite?.material?.uniforms?.map?.value?.uuid
            ?? null;
        const controlGroupColorHex = renderable?.pipOverlay?.lastOwnerColorHex !== undefined
            ? `#${Number(renderable.pipOverlay.lastOwnerColorHex).toString(16).padStart(6, "0")}`
            : null;
        const vxlExtraLightScalar = renderable?.vxlExtraLight?.x ?? null;
        TestToolSupport.setState('vehicle', {
            availableVehicles: this.list?.element.querySelectorAll('a').length ?? 0,
            selectedVehicle: this.currentVehicleType ?? null,
            rendered: Boolean(renderable?.get3DObject?.() ?? renderable),
            selectionLevelValue: selectionLevel ?? null,
            selectionLevel: TestToolSupport.enumLabel(SelectionLevel, selectionLevel),
            selectionLevelOptions: TestToolSupport.enumOptions(SelectionLevel, [SelectionLevel.None, SelectionLevel.Hover, SelectionLevel.Selected]),
            veteranLevelValue: vehicle ? veteranLevel : null,
            veteranLevel: vehicle ? TestToolSupport.enumLabel(VeteranLevel, veteranLevel) : null,
            veteranLevelOptions: TestToolSupport.enumOptions(VeteranLevel, [VeteranLevel.None, VeteranLevel.Veteran, VeteranLevel.Elite]),
            rampType: vehicle ? this.tile.rampType : null,
            rampOptions: rampHeights.map((_, index) => String(index)),
            turretNo: vehicle ? this.currentVehicle.turretNo ?? 0 : null,
            turretOptions: vehicle ? Array.from({ length: this.currentVehicle.rules.turretCount || 0 }, (_, index) => String(index)) : [],
            hasTurret: Boolean(vehicle?.turretTrait),
            moveState: vehicle?.moveTrait?.moveState ?? null,
            isMoving: vehicle?.moveTrait?.moveState === MoveState.Moving,
            zoneValue: vehicle?.zone ?? null,
            zone: TestToolSupport.enumLabel(ZoneType, vehicle?.zone),
            isFiring: Boolean(vehicle?.isFiring),
            isRocking: Boolean(vehicle?.rocking),
            hasSpawns: Boolean(vehicle?.airSpawnTrait),
            availableSpawns: vehicle?.airSpawnTrait?.availableSpawns ?? null,
            warpedOut: Boolean(vehicle?.warpedOutTrait?.isActive?.()),
            direction: vehicle?.direction ?? null,
            fixedDirection: this.fixedDirection ?? null,
            autoRotate: this.fixedDirection === undefined,
            ownerColor: vehicle?.owner?.color?.asHexString?.() ?? null,
            controlGroupTextureUuid,
            controlGroupColorHex,
            vxlExtraLightScalar,
        });
    }
    static buildBrowser(vehicleRules: Map<string, any>): void {
        const types = [...vehicleRules.keys()]
            .filter((name) => this.art.hasObject(name, ObjectType.Vehicle))
            .sort();
        this.list = new ToolList("TS:ToolTypes", types, "vehicleType", (name) => this.selectVehicle(name));
        this.hostElement?.appendChild(this.list.element);
        this.syncState();
        setTimeout(() => {
            if (types.length) {
                this.selectVehicle(types[0]);
            }
        }, 50);
    }
    static destroy(): void {
        this.renderer?.dispose?.();
        this.uiAnimationLoop?.destroy?.();
        this.list?.element.remove();
        this.list = undefined;
        if (this.controlsEl) {
            this.controlsEl.remove();
            this.controlsEl = undefined;
        }
        if (this.animateTimer) {
            clearTimeout(this.animateTimer);
            this.animateTimer = undefined;
        }
        this.currentVehicleType = undefined;
        this.disposables.dispose();
        TestToolSupport.clearState('vehicle');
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
            console.warn('[VehicleTester] Failed to clear caches during destroy:', err);
        }
    }
    private static tile: {
        rx: number;
        ry: number;
        z: number;
        rampType: number;
    } = { rx: 1, ry: 1, z: 0, rampType: 0 };
}
