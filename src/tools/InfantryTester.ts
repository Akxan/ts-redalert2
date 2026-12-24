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
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { SpeedType } from "@/game/type/SpeedType";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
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
import { Strings } from "@/data/Strings";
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
import { PipOverlay } from "@/engine/renderable/entity/PipOverlay";
import { TextureUtils } from "@/engine/gfx/TextureUtils";
import { ResourceType } from "@/engine/resourceConfigs";
import { Color } from "@/util/Color";
import { TestToolSupport, type TestToolRuntimeContext } from "@/tools/TestToolSupport";
import { ToolList, ToolPanel, createToolButton, type ToolSelectOption } from "@/tools/ToolPanel";
declare const THREE: any;
export class InfantryTester {
    private static disposables = new CompositeDisposable();
    private static renderer: Renderer;
    private static theater: any;
    private static rules: Rules;
    private static art: Art;
    private static images: any;
    private static uiAnimationLoop: UiAnimationLoop;
    private static worldScene: WorldScene;
    private static world: World;
    private static currentRenderable: any;
    private static currentInfantry: any;
    private static list?: ToolList;
    private static controlsEl: HTMLDivElement | undefined;
    private static hostElement?: HTMLElement;
    private static vxlBuilderFactory: VxlBuilderFactory;
    private static autoRotate: boolean = false;
    private static currentInfantryType?: string;
    private static currentInfantryColor?: Color;
    static async main(_args: any, context: TestToolRuntimeContext = {}): Promise<void> {
        await TestToolSupport.ensureTheater(TheaterType.Snow, context.cdnResourceLoader, [ResourceType.Anims]);
        const hostElement = this.hostElement = TestToolSupport.prepareHost(context, 1224, 600);
        const renderer = (this.renderer = new Renderer(800, 600));
        renderer.init(hostElement);
        TestToolSupport.placeRendererCanvas(renderer, 212, 0);
        renderer.initStats(document.body);
        TestToolSupport.addToolBar(context, "TS:TestInfantry", this.disposables);
        const worldScene = WorldScene.factory({ x: 0, y: 0, width: 800, height: 600 }, new BoxedVar(true), new BoxedVar(ShadowQuality.High));
        this.disposables.add(worldScene);
        (worldScene.scene.background as any) = new THREE.Color(TestToolSupport.stageColor);
        IsoCoords.init({ x: 0, y: 0 });
        this.theater = await Engine.loadTheater(TheaterType.Snow);
        const rules = new Rules(Engine.getRules());
        this.rules = rules;
        this.art = new Art(rules as any, Engine.getArt(), undefined as any, console);
        this.images = Engine.getImages();
        this.buildBrowser(rules["infantryRules"] as Map<string, any>);
        const canvasMetrics = new CanvasMetrics(renderer.getCanvas(), window);
        canvasMetrics.init();
        this.disposables.add(() => canvasMetrics.dispose());
        const pointerEvents = new PointerEvents(renderer as any, { x: 0, y: 0 }, document, canvasMetrics as any);
        const cameraZoomControls = new CameraZoomControls(pointerEvents, worldScene.cameraZoom);
        this.disposables.add(cameraZoomControls, pointerEvents);
        cameraZoomControls.init();
        renderer.addScene(worldScene);
        const uiAnimationLoop = (this.uiAnimationLoop = new UiAnimationLoop(renderer));
        uiAnimationLoop.start();
        this.worldScene = worldScene;
        this.vxlBuilderFactory = new VxlBuilderFactory(new VxlGeometryPool(new VxlGeometryCache(null, null)), false, worldScene.camera);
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
    static selectInfantry(infantryType: string): void {
        if (this.currentInfantry && !this.currentInfantry.isDisposed) {
            this.world.removeObject(this.currentInfantry);
            this.currentInfantry.dispose();
        }
        const player = new Player("Player");
        this.disposables.add(player);
        const playerList = new PlayerList();
        playerList.addPlayer(player);
        const alliances = new Alliances(playerList);
        const unitSelection = new UnitSelection();
        const lighting = new Lighting();
        this.disposables.add(lighting);
        const renderableFactory = new RenderableFactory(new BoxedVar(player) as any, unitSelection as any, alliances as any, this.rules as any, this.art as any, undefined as any, new ImageFinder(this.images, this.theater) as any, Engine.getPalettes() as any, Engine.getVoxels() as any, Engine.getVoxelAnims() as any, this.theater as any, this.worldScene.camera as any, new Lighting(), new LightingDirector(new Lighting().mapLighting as any, this.renderer as any, new BoxedVar(1) as any) as any, new BoxedVar(false) as any, new BoxedVar(false) as any, new BoxedVar(2) as any, null as any, new Strings({ TXT_PRIMARY: "Primary" }) as any, new BoxedVar(FlyerHelperMode.Selected) as any, new BoxedVar(false) as any, this.vxlBuilderFactory as any, new Map() as any);
        const tileCollection = new TileCollection([
            { rx: 0, ry: 0, dx: 0, dy: 0, z: 0, tileNum: 0, subTile: 0 },
            { rx: 1, ry: 0, dx: 1, dy: 0, z: 0, tileNum: 0, subTile: 0 },
            { rx: 0, ry: 1, dx: 0, dy: 1, z: 0, tileNum: 0, subTile: 0 },
            { rx: 1, ry: 1, dx: 1, dy: 1, z: 0, tileNum: 0, subTile: 0 },
        ] as any, this.theater.tileSets as any, this.rules.general as any, (_min: number, _max: number) => 0);
        const tileOccupation = new TileOccupation(tileCollection);
        const mapBounds = new MapBounds();
        const bridges = new Bridges(this.theater.tileSets, tileCollection, tileOccupation, mapBounds, this.rules);
        const infantry = (this.currentInfantry = new ObjectFactory(tileCollection, tileOccupation, bridges, new BoxedVar(1)).create(ObjectType.Infantry, infantryType, this.rules as any, this.art as any));
        this.currentInfantryType = infantryType;
        this.list?.mark(infantryType);
        const selectedColor = this.currentInfantryColor?.clone()
            ?? this.rules.getMultiplayerColors().get("DarkRed")?.clone()
            ?? new Color(255, 0, 0);
        player.color = selectedColor;
        this.currentInfantryColor = selectedColor.clone();
        infantry.owner = player;
        infantry.position.tile = { rx: 1, ry: 1, z: 0, rampType: 0 };
        const world = (this.world = new World());
        const renderableManager = new RenderableManager(world, this.worldScene, this.worldScene.camera, renderableFactory);
        renderableManager.init();
        this.disposables.add(renderableManager);
        world.spawnObject(infantry);
        const renderable = (this.currentRenderable = renderableManager.getRenderableByGameObject(infantry));
        renderable.selectionModel.setSelectionLevel(SelectionLevel.Selected);
        renderable.selectionModel.setControlGroupNumber(3);
        this.buildControls();
        this.syncState();
    }
    static buildControls(): void {
        this.controlsEl?.remove();
        const infantry = this.currentInfantry;
        const colors = new Map(this.rules.getMultiplayerColors());
        const currentColor = [...colors].find(([, color]) => color.asHex() === infantry.owner.color.asHex())?.[0];
        const panel = new ToolPanel("TS:ToolControls", "infantry-controls");
        this.controlsEl = panel.element;
        panel.addSelect("TS:ToolColor", "infantry-color", [...colors.keys()].map((value) => ({ value })), currentColor, (name) => {
            const nextColor = colors.get(name);
            if (nextColor && this.currentInfantryType) {
                this.currentInfantryColor = nextColor.clone();
                this.selectInfantry(this.currentInfantryType);
            }
        });
        panel.addSelect("TS:ToolZone", "infantry-zone", this.getZoneValues().map((zone) => ({ value: String(zone), label: ZoneType[zone] })), String(infantry.zone), (value) => {
            infantry.zone = Number(value);
            this.syncState();
        });
        panel.addSelect("TS:ToolSubCell", "infantry-subcell", ["0", "1", "2", "3", "4"].map((value) => ({ value })), String(infantry.position.subCell), (value) => {
            infantry.position.subCell = Number(value);
            this.syncState();
        });
        panel.addSelect("TS:ToolStance", "infantry-stance", this.getStanceValues().map((stance) => ({ value: String(stance), label: StanceType[stance] })), String(infantry.stance), (value) => {
            infantry.stance = Number(value);
            this.syncState();
        });
        panel.addChoice("TS:ToolSelection", [
            { value: SelectionLevel.None, label: "TS:ToolNone", testId: "infantry-selection-none" },
            { value: SelectionLevel.Hover, label: "TS:ToolHover", testId: "infantry-selection-hover" },
            { value: SelectionLevel.Selected, label: "TS:ToolSelected", testId: "infantry-selection-selected" },
        ], this.currentRenderable.selectionModel.getSelectionLevel(), (level) => {
            this.currentRenderable.selectionModel.setSelectionLevel(level);
            this.syncState();
        });
        panel.addChoice("TS:ToolRank", [
            { value: VeteranLevel.None, label: "TS:ToolNone", testId: "infantry-veteran-none", disabled: !infantry.veteranTrait },
            { value: VeteranLevel.Veteran, label: "TS:ToolVeteran", testId: "infantry-veteran-veteran", disabled: !infantry.veteranTrait },
            { value: VeteranLevel.Elite, label: "TS:ToolElite", testId: "infantry-veteran-elite", disabled: !infantry.veteranTrait },
        ], infantry.veteranTrait?.veteranLevel, (level) => {
            infantry.veteranTrait.veteranLevel = level;
            this.syncState();
        });
        panel.addCheck("TS:ToolMoving", "infantry-moving", (checked) => {
            infantry.moveTrait.moveState = checked ? MoveState.Moving : MoveState.Idle;
            this.syncState();
        });
        panel.addCheck("TS:ToolFiring", "infantry-firing", (checked) => {
            infantry.isFiring = checked;
            this.syncState();
        }, { disabled: !infantry.rules.primary });
        panel.addCheck("TS:ToolPanicked", "infantry-panic", (checked) => {
            infantry.isPanicked = checked;
            this.syncState();
        }, { disabled: !infantry.rules.fraidycat });
        panel.addCheck("TS:ToolWarped", "infantry-warped", (checked) => {
            infantry.warpedOutTrait.debugSetActive(checked);
            this.syncState();
        });
        panel.addCheck("TS:ToolAutoRotate", "infantry-auto-rotate", (checked) => {
            this.autoRotate = checked;
            this.syncState();
        }, { checked: this.autoRotate });
        this.addDirectionRows(panel);
        this.addDeathRows(panel);
        this.hostElement?.appendChild(panel.element);
        this.syncState();
    }
    private static addDirectionRows(panel: ToolPanel): void {
        const facings = ["\u2191", "\u2196", "\u2190", "\u2199", "\u2193", "\u2198", "\u2192", "\u2197"];
        panel.addSelect("TS:ToolFacing", "infantry-facing", facings.map((arrow, index) => ({ value: String(index), label: `${index} ${arrow}` })), undefined, (value) => {
            this.currentInfantry.direction = (45 + (360 * Number(value)) / 8) % 360;
            this.syncState();
        });
        const input = document.createElement("input");
        input.dataset.testid = "infantry-direction-input";
        input.type = "number";
        input.min = "0";
        input.max = "359";
        input.value = String(this.currentInfantry.direction ?? 0);
        const group = document.createElement("span");
        group.className = "tool-inline";
        group.append(input, createToolButton("TS:ToolApply", "infantry-direction-apply", () => {
            const direction = Math.floor(Number(input.value) || 0);
            this.currentInfantry.direction = ((direction % 360) + 360) % 360;
            this.syncState();
        }));
        panel.addRow("TS:ToolDirection", group);
    }
    private static addDeathRows(panel: ToolPanel): void {
        const types: ToolSelectOption[] = [];
        for (let type = 1; InfDeathType[type] !== undefined; type++) {
            types.push({
                value: String(type),
                label: InfDeathType[type],
                disabled: !this.currentInfantry.rules.isHuman && ![InfDeathType.Gunfire, InfDeathType.Explode].includes(type),
            });
        }
        const select = panel.addSelect("TS:ToolDeath", "infantry-death", types, undefined);
        panel.addButton("TS:ToolKill", "infantry-kill", () => {
            this.currentInfantry.isDestroyed = true;
            this.currentInfantry.infDeathType = Number(select.value);
            this.world.removeObject(this.currentInfantry);
            this.currentInfantry.dispose();
            this.currentInfantry = undefined;
            this.currentInfantryType = undefined;
            this.list?.mark(undefined);
            this.controlsEl?.remove();
            this.controlsEl = undefined;
            this.syncState();
        }, true);
    }
    private static getZoneValues(): ZoneType[] {
        const values = [ZoneType.Ground];
        if (this.currentInfantry?.rules.consideredAircraft) {
            values.push(ZoneType.Air);
        }
        if (this.currentInfantry?.rules.speedType === SpeedType.Amphibious) {
            values.push(ZoneType.Water);
        }
        return values;
    }
    private static getStanceValues(): StanceType[] {
        const values = [StanceType.None, StanceType.Guard, StanceType.Paradrop, StanceType.Cheer];
        if (!this.currentInfantry?.rules.fearless) {
            values.push(StanceType.Prone);
        }
        if (this.currentInfantry?.rules.deployer) {
            values.push(StanceType.Deployed);
        }
        return values;
    }
    private static syncState(): void {
        const infantry = this.currentInfantry;
        const renderable = this.currentRenderable;
        const selectionLevel = renderable?.selectionModel?.getSelectionLevel?.();
        const veteranLevel = infantry?.veteranTrait?.veteranLevel ?? infantry?.veteranLevel ?? VeteranLevel.None;
        TestToolSupport.setState('infantry', {
            availableInfantry: this.list?.element.querySelectorAll('a').length ?? 0,
            selectedInfantry: this.currentInfantryType ?? null,
            rendered: Boolean(renderable?.get3DObject?.() ?? renderable),
            selectionLevelValue: selectionLevel ?? null,
            selectionLevel: TestToolSupport.enumLabel(SelectionLevel, selectionLevel),
            selectionLevelOptions: TestToolSupport.enumOptions(SelectionLevel, [SelectionLevel.None, SelectionLevel.Hover, SelectionLevel.Selected]),
            veteranLevelValue: infantry ? veteranLevel : null,
            veteranLevel: infantry ? TestToolSupport.enumLabel(VeteranLevel, veteranLevel) : null,
            veteranLevelOptions: TestToolSupport.enumOptions(VeteranLevel, [VeteranLevel.None, VeteranLevel.Veteran, VeteranLevel.Elite]),
            subCell: infantry?.position?.subCell ?? null,
            subCellOptions: [0, 1, 2, 3, 4].map(String),
            zoneValue: infantry?.zone ?? null,
            zone: TestToolSupport.enumLabel(ZoneType, infantry?.zone),
            zoneOptions: TestToolSupport.enumOptions(ZoneType, this.getZoneValues()),
            stanceValue: infantry?.stance ?? null,
            stance: TestToolSupport.enumLabel(StanceType, infantry?.stance),
            stanceOptions: TestToolSupport.enumOptions(StanceType, this.getStanceValues()),
            moveState: infantry?.moveTrait?.moveState ?? null,
            isMoving: infantry?.moveTrait?.moveState === MoveState.Moving,
            isFiring: Boolean(infantry?.isFiring),
            isPanicked: Boolean(infantry?.isPanicked),
            warpedOut: Boolean(infantry?.warpedOutTrait?.isActive?.()),
            direction: infantry?.direction ?? null,
            autoRotate: this.autoRotate,
            ownerColor: infantry?.owner?.color?.asHexString?.() ?? null,
        });
    }
    static buildBrowser(infantryRules: Map<string, any>): void {
        const allTypes = [...infantryRules.keys()];
        const withArt = allTypes.filter((name) => this.art.hasObject(name, ObjectType.Infantry));
        const missingArt = allTypes.filter((name) => !this.art.hasObject(name, ObjectType.Infantry));
        console.info(`[InfantryTester] Rules infantry types: ${allTypes.length}, renderable (has art): ${withArt.length}, no-art: ${missingArt.length}`);
        if (missingArt.length) {
            const artIni = this.art.getIni?.() as any;
            const sample = missingArt.slice(0, 20).map((name) => {
                let imageName = "<unknown>";
                try {
                    imageName = (this.rules.getObject(name, ObjectType.Infantry) as any).imageName;
                }
                catch { }
                const hasName = !!artIni?.getSection?.(name);
                const hasImage = !!artIni?.getSection?.(imageName);
                return { name, imageName, hasName, hasImage };
            });
            console.warn('[InfantryTester] First missing-art infantry details:', sample);
        }
        const types = withArt.sort();
        this.list = new ToolList("TS:ToolTypes", types, "infantryType", (name) => this.selectInfantry(name));
        this.hostElement?.appendChild(this.list.element);
        this.syncState();
        setTimeout(() => {
            this.selectInfantry(types[0]);
            this.animateInfantry();
        }, 50);
    }
    private static animateInfantry(): void {
        if (!this.currentInfantry?.isDisposed && this.autoRotate) {
            this.currentInfantry.direction = (this.currentInfantry.direction + 1) % 360;
        }
        setTimeout(() => this.animateInfantry(), 50);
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
        this.currentInfantryType = undefined;
        this.currentInfantryColor = undefined;
        this.disposables.dispose();
        TestToolSupport.clearState('infantry');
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
            console.warn('[InfantryTester] Failed to clear caches during destroy:', err);
        }
    }
}
