import { BoxedVar } from '@/util/BoxedVar';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { getOutputScale } from '@/engine/gfx/OutputScale';
import { findStartZoom } from '@/engine/renderable/CameraZoom';
import { WorldScene } from '@/engine/renderable/WorldScene';
import { WorldViewportHelper } from '@/engine/util/WorldViewportHelper';
import { MapTileIntersectHelper } from '@/engine/util/MapTileIntersectHelper';
import { WorldSound } from '@/engine/sound/WorldSound';
import { Engine } from '@/engine/Engine';
import { MapPanningHelper } from '@/engine/util/MapPanningHelper';
import { IsoCoords } from '@/engine/IsoCoords';
import { ImageFinder } from '@/engine/ImageFinder';
import { MapRenderable } from '@/engine/renderable/entity/map/MapRenderable';
import { RenderableFactory } from '@/engine/renderable/entity/RenderableFactory';
import { RenderableManager } from '@/engine/RenderableManager';
import { PipMarks } from '@/engine/renderable/entity/pip/PipMarks';
import { ChronoFxHandler } from '@/engine/renderable/fx/handler/ChronoFxHandler';
import { Lighting } from '@/engine/Lighting';
import { LightingDirector } from '@/engine/gfx/lighting/LightingDirector';
import { WarheadDetonateFxHandler } from '@/engine/renderable/fx/handler/WarheadDetonateFxHandler';
import { SuperWeaponFxHandler } from '@/engine/renderable/fx/handler/SuperWeaponFxHandler';
import { CrateFxHandler } from '@/engine/renderable/fx/handler/CrateFxHandler';
import { TriggerActionFxHandler } from '@/engine/renderable/fx/handler/TriggerActionFxHandler';
import { BeaconFxHandler } from '@/engine/renderable/fx/handler/BeaconFxHandler';
import { SpriteSamples } from '@/engine/renderable/builder/SpriteSamples';
import { VxlBuilderFactory } from '@/engine/renderable/builder/VxlBuilderFactory';
import { Coords } from '@/game/Coords';
import { createBattlefieldVfx } from '@/engine/vfx/createBattlefieldVfx';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { controlLessons, Lesson, type LessonPage } from './ControlLessons';
import { getScreenRate } from '@/engine/gfx/ScreenRate';
import { getGraphicsHealth } from '@/engine/gfx/recovery/GraphicsHealth';
import { getMatchRecorder } from '@/performance/report/MatchRecorder';
import { PerformancePanel, type LineDelay } from './PerformancePanel';
import type { VfxSystem } from '@/engine/vfx/core/VfxSystem';
import { Battlefield3D } from '@/engine/view3d/Battlefield3D';
import { ViewMode } from '@/performance/quality/VisualQuality';
export class WorldView {
    private disposables = new CompositeDisposable();
    private worldScene?: WorldScene;
    private worldSound?: WorldSound;
    private mapRenderable?: MapRenderable;
    private renderableManager?: RenderableManager;
    private vfx?: VfxSystem;
    private battlefield3D?: Battlefield3D;
    /** Whose eyes the match is seen with. Cloaked and disguised units depend on it. Undefined shows everything. */
    private viewer = new BoxedVar<any>(undefined);
    /** Not only watching. */
    private isPlaying = false;
    /** Place for the view on the screen, as it is now. */
    private screen: any;
    constructor(private hudDimensions: {
        width: number;
        height: number;
    }, private game: any, private sound: any, private renderer: any, private runtimeVars: any, private minimap: any, private strings: any, private generalOptions: any, private vxlGeometryPool: any, private buildingImageDataCache: any, private getDelay: () => LineDelay | undefined = () => undefined, private hasPace = false) { }
    init(localPlayer: any, viewport: any, theater: any): any {
        this.viewer.value = localPlayer;
        this.screen = viewport;
        const mapScreenBounds = this.computeMapScreenBounds(this.game.map.mapBounds.getLocalSize());
        const worldViewport = this.computeWorldViewport(viewport, mapScreenBounds);
        const worldScene = WorldScene.factory(worldViewport, this.runtimeVars.freeCamera, this.generalOptions.graphics.shadows);
        this.disposables.add(worldScene);
        this.worldScene = worldScene;
        this.updateZoomLimits();
        this.isPlaying = !!localPlayer && !localPlayer.isObserver;
        controlLessons.begin(this.getLessons());
        this.disposables.add(() => controlLessons.end());
        const { cameraZoom } = worldScene;
        this.updateStartZoom();
        cameraZoom.setZoom(cameraZoom.home);
        this.updatePanLimits();
        cameraZoom.onChange.subscribe(this.updatePanLimits);
        worldScene.onTurn.subscribe(this.updatePanLimits);
        getVisualQuality().profile.onChange.subscribe(this.updateZoomLimits);
        this.disposables.add(() => {
            cameraZoom.onChange.unsubscribe(this.updatePanLimits);
            worldScene.onTurn.unsubscribe(this.updatePanLimits);
            getVisualQuality().profile.onChange.unsubscribe(this.updateZoomLimits);
        });
        const startLocationIndex = (!localPlayer || localPlayer.isObserver)
            ? this.game.getCombatants()[0].startLocation
            : localPlayer.startLocation;
        const startPos = this.game.map.startingLocations[startLocationIndex];
        const panningHelper = new MapPanningHelper(this.game.map);
        worldScene.cameraPan.setPan(panningHelper.computeCameraPanFromTile(startPos.x, startPos.y));
        const fullSize = this.game.map.mapBounds.getFullSize();
        const lightFocus = IsoCoords.screenTileToWorld(fullSize.width / 2, fullSize.height / 2);
        worldScene.setLightFocusPoint(lightFocus.x, lightFocus.y);
        // Include ramps and elevated bridge surfaces that receive voxel shadows.
        worldScene.setShadowReceiverHeights(
            Coords.tileHeightToWorld(this.game.map.tiles.getMinTileHeight()),
            Coords.tileHeightToWorld(this.game.map.tiles.getMaxTileHeight() + 4)
        );
        const viewportHelper = new WorldViewportHelper(worldScene);
        const tileIntersectHelper = new MapTileIntersectHelper(this.game.map, worldScene);
        const playerShroud = localPlayer ? this.game.mapShroudTrait.getPlayerShroud(localPlayer) : undefined;
        const worldSound = new WorldSound(this.sound, localPlayer, playerShroud, viewportHelper, tileIntersectHelper, this.game.getWorld(), worldScene as any, this.renderer);
        worldSound.init();
        this.disposables.add(worldSound, () => (this.worldSound = undefined));
        this.worldSound = worldSound;
        const lighting = new Lighting(this.game.mapLightingTrait);
        this.disposables.add(lighting);
        worldScene.applyLighting(lighting);
        const lightingDirector = new LightingDirector(lighting, this.renderer, this.game.speed);
        lightingDirector.init();
        this.disposables.add(lightingDirector);
        const images = Engine.getImages();
        const voxels = Engine.getVoxels();
        const voxelAnims = Engine.getVoxelAnims();
        const palettes = Engine.getPalettes();
        const imageFinder = new ImageFinder(images as any, theater);
        const mapRenderable = new MapRenderable(this.game.map, playerShroud, this.game.mapRadiationTrait, lighting, theater, this.game.rules, this.game.art, imageFinder, worldScene.camera, this.runtimeVars.debugWireframes, this.game.speed, worldSound, true);
        (worldScene as any).add(mapRenderable as any);
        const debugRoot = ((window as any).__ra2debug ??= {});
        debugRoot.worldView = this;
        debugRoot.worldScene = worldScene;
        debugRoot.mapRenderable = mapRenderable;
        debugRoot.game = this.game;
        debugRoot.theater = theater;
        this.disposables.add(mapRenderable, () => (this.mapRenderable = undefined));
        this.mapRenderable = mapRenderable;
        const useInstancing = this.renderer.supportsInstancing?.() ?? false;
        const vxlBuilderFactory = new VxlBuilderFactory(this.vxlGeometryPool, useInstancing, worldScene.camera);
        const renderableFactory = new RenderableFactory(this.viewer as any, this.game.getUnitSelection(), this.game.alliances, this.game.rules, this.game.art, mapRenderable, imageFinder, palettes, voxels, voxelAnims, theater, worldScene.camera, lighting, lightingDirector as any, this.runtimeVars.debugWireframes, this.runtimeVars.debugText, this.game.speed, worldSound, this.strings, this.generalOptions.flyerHelper, this.generalOptions.hiddenObjects, vxlBuilderFactory, this.buildingImageDataCache, true, useInstancing);
        const renderableManager = new RenderableManager(this.game.getWorld(), worldScene, worldScene.camera as any, renderableFactory, this.game);
        renderableManager.init();
        this.disposables.add(renderableManager, () => (this.renderableManager = undefined));
        this.renderableManager = renderableManager;
        const chronoFx = new ChronoFxHandler(this.game, renderableManager as any);
        chronoFx.init();
        this.disposables.add(chronoFx);
        const warheadFx = new WarheadDetonateFxHandler(this.game, renderableManager as any);
        warheadFx.init();
        this.disposables.add(warheadFx);
        const superWeaponFxHandler = new SuperWeaponFxHandler(this.game, renderableManager as any, lightingDirector as any);
        superWeaponFxHandler.init();
        this.disposables.add(superWeaponFxHandler);
        const crateFxHandler = new CrateFxHandler(this.game, renderableManager as any);
        crateFxHandler.init();
        this.disposables.add(crateFxHandler);
        const triggerFxHandler = new TriggerActionFxHandler(this.game, renderableManager as any);
        triggerFxHandler.init();
        this.disposables.add(triggerFxHandler);
        const beaconFxHandler = new BeaconFxHandler(this.game, this.viewer, renderableManager as any, this.renderer, worldSound);
        beaconFxHandler.init();
        this.disposables.add(beaconFxHandler);
        this.initEffects(localPlayer, { theater, worldScene, worldSound, lighting, lightingDirector, mapRenderable, renderableManager, imageFinder, palettes, voxels, voxelAnims, explosions: warheadFx });
        this.initView3D(playerShroud);
        // They stay as long as the world does. Otherwise the graphics card would forget and learn them again with every selection.
        const marks = PipMarks.acquire(worldScene.scene), samples = new SpriteSamples(worldScene.camera, useInstancing, !!this.battlefield3D);
        worldScene.scene.add(samples.group);
        this.disposables.add(() => marks?.release(), samples);
        const { view } = this.generalOptions.graphics;
        const handleViewChange = () => this.initView3D(this.viewer.value ? this.game.mapShroudTrait.getPlayerShroud(this.viewer.value) : undefined);
        view.onChange.subscribe(handleViewChange);
        this.disposables.add(() => {
            view.onChange.unsubscribe(handleViewChange);
            this.battlefield3D?.dispose();
            this.battlefield3D = undefined;
        });
        const handleLightingChange = (lightingData: any) => {
            worldScene.applyLighting(lighting);
            renderableManager.updateLighting();
            mapRenderable.updateLighting(lightingData);
        };
        lighting.onChange.subscribe(handleLightingChange);
        this.disposables.add(() => lighting.onChange.unsubscribe(handleLightingChange));
        this.disposables.add(new PerformancePanel(this.renderer.getCanvas(), this.generalOptions.performance.telemetry, this.strings, {
            countObjects: () => this.game.getWorld().getAllObjects().length,
            getDrawCalls: () => this.renderer.getDrawCalls(),
            getDelay: this.getDelay,
        }));
        this.recordMatch();
        this.minimap.initWorld(worldScene);
        this.game.map.mapBounds.onLocalResize.subscribe(this.onBoundsResize);
        this.disposables.add(() => this.game.map.mapBounds.onLocalResize.unsubscribe(this.onBoundsResize));
        return {
            worldScene,
            worldSound,
            renderableManager,
            superWeaponFxHandler,
            beaconFxHandler
        };
    }
    /** How smoothly it runs, for the page of the options about it. */
    private recordMatch(): void {
        const recorder = getMatchRecorder(), { renderer, game } = this, quality = getVisualQuality();
        recorder.begin({
            map: game.gameOpts.mapTitle || game.gameOpts.mapName, players: game.getCombatants().length,
            countObjects: () => game.getWorld().getAllObjects().length,
            countParticles: () => this.vfx?.ctx.particles.count ?? 0,
            getDrawCalls: () => renderer.getDrawCalls(),
            getGpuTime: () => renderer.getGpuTime(),
            getStepTimes: () => renderer.getStepTimes(),
            getPicture: () => {
                const { tier, load, isHalved } = quality.describe(), { width, height } = renderer.getCanvas();
                return { level: tier, load, isHalved, canvas: [width, height], picture: this.battlefield3D?.view.pipeline.pictureSize };
            },
            countLosses: () => getGraphicsHealth().losses,
            getScreenGap: () => getScreenRate().gap,
        });
        this.disposables.add(() => recorder.end());
    }
    /** The display teaches what a player would not find out alone. */
    private getLessons(): LessonPage[] {
        // They are about a wheel and keys, and lie where a touch screen has its two mouse buttons.
        if (window.matchMedia?.('(pointer: coarse)')?.matches) {
            return [];
        }
        const pages: LessonPage[] = [{ title: 'TS:HintCamera', lessons: [Lesson.Zoom, ...this.battlefield3D ? [Lesson.Turn] : [], Lesson.Reset, Lesson.Minimap, ...this.isPlaying ? [Lesson.LastEvent] : []] }];
        if (this.isPlaying) {
            pages.push({ title: 'TS:HintUnits', lessons: [Lesson.SameKind, Lesson.Roster, Lesson.AttackMove, Lesson.Queue, ...this.game.breachTrait ? [Lesson.Breach] : []] });
        }
        const match = [...this.isPlaying ? [] : [Lesson.PlayerView], ...this.hasPace ? [Lesson.Pause, Lesson.Speed] : [], ...this.isPlaying ? [Lesson.Repeat, Lesson.IdleMiner] : []];
        if (match.length) {
            pages.push({ title: 'TS:HintMatch', lessons: match });
        }
        return pages;
    }
    private initEffects(localPlayer: any, parts: any): void {
        try {
            const vfx = createBattlefieldVfx({ game: this.game, localPlayer, renderer: this.renderer, sound: this.sound, ...parts }, this.generalOptions.graphics);
            this.vfx = vfx;
            parts.worldScene.add(vfx);
            this.disposables.add(vfx, () => (this.vfx = undefined));
            parts.mapRenderable.showOreField(vfx.ctx.ore, vfx.ctx.ground);
        }
        catch (error) {
            console.error('The match runs without battlefield effects', error);
        }
    }
    /** Changes to the view the player has chosen. It is only another way to draw the same match. */
    private initView3D(shroud: any): void {
        const { graphics } = this.generalOptions, { worldScene, mapRenderable, renderableManager, vfx, game } = this;
        this.battlefield3D?.dispose();
        this.battlefield3D = undefined;
        if (graphics.view.value !== ViewMode.Classic && worldScene && mapRenderable && renderableManager && vfx) {
            try {
                this.battlefield3D = Battlefield3D.create({ game, worldScene, mapRenderable, renderableManager, vfx, shroud, shadows: graphics.shadows, models: graphics.models });
            }
            catch (error) {
                console.error('The match runs in the classic view', error);
            }
        }
        this.updateStartZoom();
        controlLessons.offer(this.getLessons());
        (window as any).__ra2debug.battlefield3D = this.battlefield3D;
    }
    handleViewportChange(viewport: any): void {
        this.screen = viewport;
        this.fitToScreen();
    }
    changeLocalPlayer(player: any): void {
        this.viewer.value = player;
        const shroud = player ? this.game.mapShroudTrait.getPlayerShroud(player) : undefined;
        this.worldSound?.changeLocalPlayer(player, shroud);
        this.mapRenderable?.setShroud(shroud);
        this.vfx?.changeLocalPlayer(player);
        this.battlefield3D?.setShroud(shroud);
    }
    /** The script of a map can open more land while the match runs. */
    private readonly onBoundsResize = (): void => {
        this.fitToScreen();
        this.minimap.forceRerender();
    };
    private fitToScreen(): void {
        if (!this.worldScene)
            return;
        const mapScreenBounds = this.computeMapScreenBounds(this.game.map.mapBounds.getLocalSize());
        const newViewport = this.computeWorldViewport(this.screen, mapScreenBounds);
        this.worldScene.updateViewport(newViewport);
        this.updateStartZoom();
        this.updateZoomLimits();
        this.updatePanLimits();
    }
    private computeWorldViewport(viewport: any, mapScreenBounds: {
        x: number;
        y: number;
        width: number;
        height: number;
    }) {
        const availWidth = Math.max(1, viewport.width - this.hudDimensions.width);
        const availHeight = Math.max(1, viewport.height - this.hudDimensions.height);
        const width = Math.max(1, Math.min(mapScreenBounds.width, availWidth));
        const height = Math.max(1, Math.min(mapScreenBounds.height, availHeight));
        return {
            x: viewport.x,
            y: viewport.y,
            width,
            height,
        };
    }
    private readonly updatePanLimits = (): void => {
        const { viewport, cameraPan, cameraZoom, rig } = this.worldScene!;
        const zoom = cameraZoom.getZoom();
        const mapScreenBounds = this.computeMapScreenBounds(this.game.map.mapBounds.getLocalSize());
        cameraPan.setPanLimits(new MapPanningHelper(this.game.map).computeCameraPanLimits(
            { ...viewport, width: viewport.width / zoom, height: viewport.height / zoom }, mapScreenBounds, rig));
    };
    /** One key leads back to it. */
    private updateStartZoom(): void {
        const { viewport, cameraZoom } = this.worldScene!;
        cameraZoom.home = findStartZoom(viewport.height, getOutputScale(), this.generalOptions.graphics.view.value !== ViewMode.Classic);
    }
    /** From far away the whole map would be in view, more than weak devices can draw. */
    private readonly updateZoomLimits = (): void => {
        const { viewport, cameraZoom } = this.worldScene!;
        const { width, height } = this.computeMapScreenBounds(this.game.map.mapBounds.getLocalSize());
        cameraZoom.setLimits(Math.max(getVisualQuality().profile.value.minZoom, viewport.width / (width - 1), viewport.height / (height - 1)));
    };
    private computeMapScreenBounds(localSize: {
        x: number;
        y: number;
        width: number;
        height: number;
    }) {
        const topLeft = IsoCoords.screenTileToScreen(localSize.x, localSize.y);
        const bottomRight = IsoCoords.screenTileToScreen(localSize.x + localSize.width, localSize.y + localSize.height - 1);
        return { x: topLeft.x, y: topLeft.y, width: bottomRight.x - topLeft.x, height: bottomRight.y - topLeft.y };
    }
    dispose(): void {
        this.disposables.dispose();
    }
}
