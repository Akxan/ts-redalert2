import { Renderer } from "@/engine/gfx/Renderer";
import { Engine } from "@/engine/Engine";
import { IsoCoords } from "@/engine/IsoCoords";
import { TheaterType } from "@/engine/TheaterType";
import { Player } from "@/game/Player";
import { DamageType } from "@/engine/renderable/entity/building/DamageType";
import { AnimationType } from "@/engine/renderable/entity/building/AnimationType";
import { WorldScene } from "@/engine/renderable/WorldScene";
import { Rules } from "@/game/rules/Rules";
import { MapGrid } from "@/engine/renderable/entity/map/MapGrid";
import { BoxedVar } from "@/util/BoxedVar";
import { UiAnimationLoop } from "@/engine/UiAnimationLoop";
import { ImageFinder } from "@/engine/ImageFinder";
import { Art } from "@/game/art/Art";
import { RenderableFactory } from "@/engine/renderable/entity/RenderableFactory";
import { Color } from "@/util/Color";
import { SelectionLevel } from "@/game/gameobject/selection/SelectionLevel";
import { Alliances } from "@/game/Alliances";
import { PlayerList } from "@/game/PlayerList";
import { ObjectFactory } from "@/game/gameobject/ObjectFactory";
import { ObjectType } from "@/engine/type/ObjectType";
import { PointerEvents } from "@/gui/PointerEvents";
import { CompositeDisposable } from "@/util/disposable/CompositeDisposable";
import { UnitSelection } from "@/game/gameobject/selection/UnitSelection";
import { CameraZoomControls } from "@/tools/CameraZoomControls";
import { Infantry } from "@/game/gameobject/Infantry";
import { Lighting } from "@/engine/Lighting";
import { TileCollection } from "@/game/map/TileCollection";
import { TileOccupation } from "@/game/map/TileOccupation";
import { Bridges } from "@/game/map/Bridges";
import { Strings } from "@/data/Strings";
import { AutoRepairTrait } from "@/game/gameobject/trait/AutoRepairTrait";
import { MapBounds } from "@/game/map/MapBounds";
import { FlyerHelperMode } from "@/engine/renderable/entity/unit/FlyerHelperMode";
import { LightingDirector } from "@/engine/gfx/lighting/LightingDirector";
import { World } from "@/game/World";
import { RenderableManager } from "@/engine/RenderableManager";
import { VxlBuilderFactory } from "@/engine/renderable/builder/VxlBuilderFactory";
import { VxlGeometryPool } from "@/engine/renderable/builder/vxlGeometry/VxlGeometryPool";
import { VxlGeometryCache } from "@/engine/gfx/geometry/VxlGeometryCache";
import { ShadowQuality } from "@/engine/renderable/entity/unit/ShadowQuality";
import { CanvasMetrics } from "@/gui/CanvasMetrics";
import { getRandomInt } from "@/util/math";
import { PipOverlay } from "@/engine/renderable/entity/PipOverlay";
import { TextureUtils } from "@/engine/gfx/TextureUtils";
import { ResourceType } from "@/engine/resourceConfigs";
import { TestToolSupport, type TestToolRuntimeContext } from "@/tools/TestToolSupport";
import { ToolList, ToolPanel, createToolButton } from "@/tools/ToolPanel";
declare const THREE: any;
interface BuildingRule {
    techLevel: number;
    constructionYard: boolean;
    selectable: boolean;
    maxNumberOccupants: number;
}
interface GameObject {
    owner: Player;
    position: {
        tile: {
            rx: number;
            ry: number;
            z: number;
            rampType: number;
        };
        setCenterOffset(offset: any): void;
    };
    getFoundationCenterOffset(): any;
    isDisposed: boolean;
    dispose(): void;
    isDestroyed: boolean;
    healthTrait: {
        health: number;
    };
    garrisonTrait: {
        units: Infantry[];
    } | null;
    rules: BuildingRule;
    traits: Map<any, any>;
    warpedOutTrait: {
        debugSetActive(active: boolean): void;
    };
}
interface Renderable {
    selectionModel: {
        setSelectionLevel(level: SelectionLevel): void;
        setControlGroupNumber(number: number): void;
    };
    setAnimation(type: AnimationType, time: number): void;
    endCurrentAnimation(): void;
    hasAnimation(type: AnimationType): boolean;
    setPowered(powered: boolean): void;
}
export class BuildingTester {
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
    private static vxlGeometryPool: VxlGeometryPool;
    private static currentRenderable: Renderable | null = null;
    private static currentBuilding: GameObject | null = null;
    private static world: World;
    private static animButtonsWrap: HTMLDivElement;
    private static controlsElement: HTMLDivElement | undefined;
    private static list?: ToolList;
    private static hostElement?: HTMLElement;
    private static currentBuildingType?: string;
    private static currentBuildingColor?: Color;
    static async main(args: any[], context: TestToolRuntimeContext = {}): Promise<void> {
        await TestToolSupport.ensureTheater(TheaterType.Snow, context.cdnResourceLoader, [ResourceType.BuildGen, ResourceType.Anims]);
        const hostElement = this.hostElement = TestToolSupport.prepareHost(context, 1224, 600);
        const renderer = (this.renderer = new Renderer(800, 600));
        renderer.init(hostElement);
        TestToolSupport.placeRendererCanvas(renderer, 212, 0);
        renderer.initStats(document.body);
        TestToolSupport.addToolBar(context, "TS:TestBuildings", this.disposables);
        const worldScene = WorldScene.factory({ x: 0, y: 0, width: 800, height: 600 }, new BoxedVar(true), new BoxedVar(ShadowQuality.High));
        this.disposables.add(worldScene);
        (worldScene.scene.background as any) = new THREE.Color(TestToolSupport.stageColor);
        IsoCoords.init({ x: 0, y: 0 });
        this.theater = await Engine.loadTheater(TheaterType.Snow);
        const rules = new Rules(Engine.getRules());
        this.buildBrowser(rules.buildingRules);
        this.rules = rules;
        console.log('current all rules', rules);
        this.art = new Art(rules, Engine.getArt());
        this.images = Engine.getImages();
        this.voxels = Engine.getVoxels();
        this.voxelAnims = Engine.getVoxelAnims();
        const canvasMetrics = new CanvasMetrics(renderer.getCanvas(), window);
        canvasMetrics.init();
        this.disposables.add(canvasMetrics);
        const pointerEvents = new PointerEvents(renderer, { x: 0, y: 0 }, document, canvasMetrics);
        const cameraZoomControls = new CameraZoomControls(pointerEvents, worldScene.cameraZoom);
        this.disposables.add(cameraZoomControls, pointerEvents);
        cameraZoomControls.init();
        renderer.addScene(worldScene);
        const uiAnimationLoop = (this.uiAnimationLoop = new UiAnimationLoop(renderer));
        uiAnimationLoop.start();
        this.worldScene = worldScene;
        this.vxlGeometryPool = new VxlGeometryPool(new VxlGeometryCache());
        this.addGrid();
        this.syncState();
    }
    static addGrid(): void {
        const mapGrid = new MapGrid({ width: 10, height: 10 });
        const gridObject = mapGrid.get3DObject();
        const container = new THREE.Object3D();
        container.add(gridObject);
        this.worldScene.scene.add(container);
    }
    static selectBuilding(buildingType: string): void {
        if (this.currentRenderable && this.currentBuilding && !this.currentBuilding.isDisposed) {
            this.world.removeObject(this.currentBuilding);
            this.currentBuilding.dispose();
        }
        const buildingRule = this.rules.getBuilding(buildingType);
        const player = new Player("Player");
        this.disposables.add(player);
        const defaultColor = (buildingRule.techLevel !== -1 || buildingRule.constructionYard)
            ? this.rules.getMultiplayerColors().get("DarkRed")?.clone() ?? new Color(255, 0, 0)
            : new Color(255, 255, 255);
        const selectedColor = this.currentBuildingColor?.clone() ?? defaultColor;
        player.color = selectedColor;
        this.currentBuildingColor = selectedColor?.clone();
        const playerList = new PlayerList();
        playerList.addPlayer(player);
        const alliances = new Alliances(playerList);
        const unitSelection = new UnitSelection();
        const lighting = new Lighting();
        this.disposables.add(lighting);
        const renderableFactory = new RenderableFactory(new BoxedVar(player), unitSelection, alliances, this.rules, this.art, undefined, new ImageFinder(this.images, this.theater), Engine.getPalettes(), this.voxels, this.voxelAnims, this.theater, this.worldScene.camera, lighting, new LightingDirector(lighting, this.renderer, new BoxedVar(1)), new BoxedVar(false), new BoxedVar(false), new BoxedVar(2), undefined, new Strings({ TXT_PRIMARY: "Primary" }), new BoxedVar(FlyerHelperMode.Selected), new BoxedVar(false), new VxlBuilderFactory(this.vxlGeometryPool, false, this.worldScene.camera), new Map());
        const tileCollection = new TileCollection([], null as any, this.rules.general, (min: number, max: number) => getRandomInt(min, max));
        const tileOccupation = new TileOccupation(tileCollection);
        const mapBounds = new MapBounds();
        const bridges = new Bridges(this.theater.tileSets, tileCollection, tileOccupation, mapBounds, this.rules);
        const building = (this.currentBuilding = new ObjectFactory(tileCollection, tileOccupation, bridges, new BoxedVar(1)).create(ObjectType.Building, buildingType, this.rules, this.art) as GameObject);
        this.currentBuildingType = buildingType;
        this.list?.mark(buildingType);
        building.owner = player;
        building.position.tile = { rx: 1, ry: 1, z: 0, rampType: 0 };
        building.position.setCenterOffset(building.getFoundationCenterOffset());
        const world = (this.world = new World());
        const renderableManager = new RenderableManager(world, this.worldScene, this.worldScene.camera, renderableFactory);
        renderableManager.init();
        this.disposables.add(renderableManager);
        world.spawnObject(building);
        const renderable = (this.currentRenderable = renderableManager.getRenderableByGameObject(building) as Renderable);
        renderable.selectionModel.setSelectionLevel(SelectionLevel.Selected);
        this.currentRenderable.selectionModel.setControlGroupNumber(3);
        setTimeout(() => {
            this.buildBuildingControls();
            this.syncState();
        }, 50);
        this.syncState();
    }
    static selectAnimation(animationType: AnimationType): void {
        if (this.currentRenderable) {
            this.currentRenderable.setAnimation(animationType, performance.now());
            this.syncState();
        }
    }
    static stopCurrentAnimation(): void {
        if (this.currentRenderable) {
            this.currentRenderable.endCurrentAnimation();
            this.syncState();
        }
    }
    static setDamageType(damageType: DamageType | null): void {
        if (!this.currentBuilding)
            return;
        this.currentBuilding.healthTrait.health = damageType
            ? 100 * (damageType === DamageType.CONDITION_YELLOW
                ? this.rules.audioVisual.conditionYellow
                : this.rules.audioVisual.conditionRed)
            : 100;
        this.syncState();
    }
    static setActiveState(active: boolean): void {
        if (this.currentRenderable) {
            this.currentRenderable.setPowered(active);
            this.syncState();
        }
    }
    private static createAnimButtons(): HTMLElement {
        const container = this.animButtonsWrap = document.createElement("div");
        container.className = "tool-stack";
        const animationTypes = [
            AnimationType.IDLE,
            AnimationType.PRODUCTION,
            AnimationType.BUILDUP,
            AnimationType.UNBUILD,
            AnimationType.SUPER_CHARGE_START,
            AnimationType.SPECIAL_REPAIR_START,
            AnimationType.SPECIAL_SHOOT,
            AnimationType.SPECIAL_DOCKING,
            AnimationType.FACTORY_DEPLOYING,
            AnimationType.FACTORY_ROOF_DEPLOYING,
        ];
        for (const animType of animationTypes) {
            const name = AnimationType[animType];
            const button = createToolButton(name, `building-animation-${name.toLowerCase()}`, () => this.selectAnimation(animType));
            button.disabled = !this.currentRenderable?.hasAnimation(animType);
            container.append(button);
        }
        return container;
    }
    static buildBuildingControls(): void {
        this.controlsElement?.remove();
        const building = this.currentBuilding;
        const renderable = this.currentRenderable as any;
        if (!building || !renderable) {
            return;
        }
        const colors = new Map(this.rules.getMultiplayerColors());
        colors.set("None", new Color(255, 255, 255));
        const currentColor = [...colors].find(([, color]) => color.asHex() === building.owner.color.asHex())?.[0];
        const panel = new ToolPanel("TS:ToolControls", "building-controls");
        this.controlsElement = panel.element;
        panel.addSelect("TS:ToolColor", "building-color", [...colors.keys()].map((value) => ({ value })), currentColor, (name) => {
            const nextColor = colors.get(name);
            if (nextColor && this.currentBuildingType) {
                this.currentBuildingColor = nextColor.clone();
                this.selectBuilding(this.currentBuildingType);
            }
        });
        const occupants = building.garrisonTrait ? building.rules.maxNumberOccupants || 0 : 0;
        panel.addSelect("TS:ToolOccupants", "building-occupants", Array.from({ length: occupants + 1 }, (_, count) => ({ value: String(count) })), "0", (value) => {
            building.garrisonTrait.units = new Array(Number(value))
                .fill(0)
                .map(() => new Infantry("dummy", this.rules.getObject("E1", ObjectType.Infantry), null));
            this.syncState();
        });
        panel.addChoice("TS:ToolSelection", [
            { value: SelectionLevel.None, label: "TS:ToolNone", testId: "building-selection-none" },
            { value: SelectionLevel.Hover, label: "TS:ToolHover", testId: "building-selection-hover" },
            { value: SelectionLevel.Selected, label: "TS:ToolSelected", testId: "building-selection-selected", disabled: !building.rules.selectable },
        ], renderable.selectionModel.getSelectionLevel(), (level) => {
            renderable.selectionModel.setSelectionLevel(level);
            this.syncState();
        });
        panel.addChoice("TS:ToolDamage", [
            { value: DamageType.NORMAL, label: "TS:ToolIntact", testId: "building-damage-normal" },
            { value: DamageType.CONDITION_YELLOW, label: "TS:ToolDamaged", testId: "building-damage-yellow" },
            { value: DamageType.CONDITION_RED, label: "TS:ToolCritical", testId: "building-damage-red" },
        ], DamageType.NORMAL, (damageType) => this.setDamageType(damageType));
        panel.addChoice("TS:ToolPower", [
            { value: true, label: "TS:ToolPowerOn", testId: "building-power-active" },
            { value: false, label: "TS:ToolPowerOff", testId: "building-power-inactive" },
        ], true, (active) => this.setActiveState(active), false);
        panel.addCheck("TS:ToolWarped", "building-warped", (checked) => {
            building.warpedOutTrait.debugSetActive(checked);
            this.syncState();
        });
        panel.addRow("TS:ToolAnimation", this.createAnimButtons(), true);
        panel.addButton("TS:ToolStop", "building-animation-stop", () => this.stopCurrentAnimation());
        const autoRepair = building.traits.get(AutoRepairTrait);
        panel.addButton("TS:ToolRepair", "building-repair", () => {
            autoRepair.setDisabled(!autoRepair.isDisabled());
            this.syncState();
        }).disabled = !autoRepair;
        panel.addButton("TS:ToolDestroy", "building-destroy", () => {
            building.isDestroyed = true;
            building.healthTrait.health = 0;
            this.world.removeObject(building);
            building.dispose();
            this.currentBuilding = null;
            this.currentRenderable = null;
            this.currentBuildingType = undefined;
            this.list?.mark(undefined);
            this.controlsElement?.remove();
            this.controlsElement = undefined;
            this.syncState();
        }, true);
        this.hostElement?.appendChild(panel.element);
        this.syncState();
    }
    private static syncState(): void {
        const building = this.currentBuilding;
        const renderable = this.currentRenderable as any;
        const selectionLevel = renderable?.selectionModel?.getSelectionLevel?.();
        const health = building?.healthTrait?.health;
        const damageType = health === undefined
            ? null
            : health <= 100 * this.rules.audioVisual.conditionRed
                ? DamageType.CONDITION_RED
                : health <= 100 * this.rules.audioVisual.conditionYellow
                    ? DamageType.CONDITION_YELLOW
                    : DamageType.NORMAL;
        const animationButtons = this.animButtonsWrap
            ? Array.from(this.animButtonsWrap.querySelectorAll('button')).map((button) => ({
                label: button.textContent?.trim() ?? '',
                enabled: !button.disabled,
            }))
            : [];
        TestToolSupport.setState('building', {
            availableBuildings: this.list?.element.querySelectorAll('a').length ?? 0,
            selectedBuilding: this.currentBuildingType ?? null,
            rendered: Boolean(renderable?.get3DObject?.() ?? renderable),
            selectable: Boolean(building?.rules.selectable),
            maxOccupants: building?.rules.maxNumberOccupants ?? 0,
            occupantCount: building?.garrisonTrait?.units.length ?? 0,
            selectionLevelValue: selectionLevel ?? null,
            selectionLevel: TestToolSupport.enumLabel(SelectionLevel, selectionLevel),
            selectionLevelOptions: TestToolSupport.enumOptions(SelectionLevel, [SelectionLevel.None, SelectionLevel.Hover, SelectionLevel.Selected]),
            currentAnimationValue: renderable?.currentAnimType ?? null,
            currentAnimation: TestToolSupport.enumLabel(AnimationType, renderable?.currentAnimType),
            animationButtons,
            damageTypeValue: damageType,
            damageType: TestToolSupport.enumLabel(DamageType, damageType),
            damageTypeOptions: TestToolSupport.enumOptions(DamageType, [DamageType.NORMAL, DamageType.CONDITION_YELLOW, DamageType.CONDITION_RED]),
            powered: renderable?.powered ?? null,
            repairAvailable: Boolean(building?.traits?.get(AutoRepairTrait)),
            autoRepairDisabled: building?.traits?.get(AutoRepairTrait)?.isDisabled?.() ?? null,
            warpedOut: Boolean(building?.warpedOutTrait?.isActive?.()),
            ownerColor: building?.owner?.color?.asHexString?.() ?? null,
        });
    }
    static buildBrowser(buildingRules: Map<string, any>): void {
        const buildingTypes: string[] = [];
        buildingRules.forEach((rule, type) => {
            const excludedTypes = ["AMMOCRAT", "GADUMY", "GAGREEN", "CAARMR"];
            if (!excludedTypes.includes(type) &&
                !/^CASIN/.test(type) &&
                !/^CITY/.test(type)) {
                buildingTypes.push(type);
            }
        });
        buildingTypes.sort();
        this.list = new ToolList("TS:ToolTypes", buildingTypes, "buildingType", (type) => this.selectBuilding(type));
        this.hostElement?.appendChild(this.list.element);
        this.syncState();
        setTimeout(() => {
            this.selectBuilding(buildingTypes[0]);
        }, 50);
    }
    static destroy(): void {
        this.renderer.dispose();
        this.uiAnimationLoop.destroy();
        this.list?.element.remove();
        this.list = undefined;
        if (this.controlsElement) {
            this.controlsElement.remove();
            this.controlsElement = undefined;
        }
        this.currentBuildingType = undefined;
        this.currentBuildingColor = undefined;
        this.disposables.dispose();
        TestToolSupport.clearState('building');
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
            console.warn('[BuildingTester] Failed to clear caches during destroy:', err);
        }
    }
}
