import type * as THREE from 'three';
import type { RenderableManager } from '@/engine/RenderableManager';
import { setSpare } from '@/engine/gfx/rehearsal/cues';
import type { WorldScene } from '@/engine/renderable/WorldScene';
import type { ModelQuality } from '@/engine/renderable/entity/unit/ModelQuality';
import { ShadowQuality } from '@/engine/renderable/entity/unit/ShadowQuality';
import { airLens } from '@/engine/vfx/air/AirLens';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import type { VfxSystem } from '@/engine/vfx/core/VfxSystem';
import type { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import type { BoxedVar } from '@/util/BoxedVar';
import { Ground3D } from './ground/Ground3D';
import { Shore3D } from './ground/shore/Shore3D';
import { findFirstGround } from './ground/rock/firstGround';
import { GemStones } from './ground/ore/GemStones';
import { OreStones } from './ground/ore/OreStones';
import { ShroudPicture, type ShroudSource } from './ground/ShroudPicture';
import { applyDayTime } from './light/dayTime';
import type { MatchModels } from './MatchModels';
import { getModelLibrary } from './model/ModelLibrary';
import { LeafPicture } from './plants/LeafPicture';
import { plantWind } from './plants/plantWind';
import { prepareModels } from './prepareModels';
import { Cover, readClimate } from './things/Cover';
import { SkinKeeper, type MapLayers } from './things/SkinKeeper';
import { Wardrobe, type Moment } from './things/Skin';
import { Surroundings } from './things/Surroundings';
import { View3D } from './View3D';
/** What of the map is drawn by the classic view. */
interface MapDrawing extends MapLayers {
    get3DObject(): THREE.Object3D | undefined;
}
interface Match {
    readonly map: { tiles: { getAll(): any[] } };
    readonly currentTick: number;
    readonly rules?: { general?: { buildupTime?: number } };
}
export interface BattlefieldParts {
    game: Match;
    worldScene: WorldScene;
    mapRenderable: MapDrawing;
    renderableManager: RenderableManager;
    vfx: VfxSystem;
    shadows: BoxedVar<ShadowQuality>;
    /** Cannot be changed during a match. */
    models?: BoxedVar<ModelQuality>;
    shroud?: ShroudSource;
}
const SHADOW_SIZES: Record<ShadowQuality, number> = {
    [ShadowQuality.Off]: 0, [ShadowQuality.Low]: 1024, [ShadowQuality.Medium]: 2048, [ShadowQuality.High]: 4096,
};
const TICKS_PER_MINUTE = 900;
/** Pixels of the picture per pixel of the game below which people are small enough to take turns, see `Crowd`. */
const SMALL = 2.6;
const USUAL_BUILDUP = 0.06;
/** Seconds between two looks at what is being built. */
const LOOK_INTERVAL = 0.5;
/** Pictures of the classic view that have a counterpart here: the tiles, the plane for shadows, the shroud, marks on the ground and ore. */
const REPLACED = ['tileLayer', 'mapSurface', 'shroudLayer', 'smudgeLayer', 'oreLayer'] as const;
/** How grey the sky is at the full strength of a weather. */
const OVERCAST: Partial<Record<WeatherKind, number>> = {
    [WeatherKind.Cloudy]: 0.2, [WeatherKind.Rain]: 0.75, [WeatherKind.Storm]: 0.92, [WeatherKind.Fog]: 0.7, [WeatherKind.Snow]: 0.6, [WeatherKind.Sand]: 0.4,
    [WeatherKind.Gale]: 0.3, [WeatherKind.Hail]: 0.8, [WeatherKind.Blizzard]: 0.85, [WeatherKind.FreezingRain]: 0.75, [WeatherKind.SunShower]: 0.12,
    [WeatherKind.Tornado]: 0.88,
};
/**
 * The 3D view of a match. The match, its effects and the classic things stay as they are. This hides their pictures
 * and shows the land, the water and models that follow them, seen from any side.
 */
export class Battlefield3D {
    readonly view: View3D;
    private readonly wardrobe: Wardrobe;
    private readonly ground: Ground3D;
    private readonly gems: GemStones;
    private readonly stones: OreStones;
    private readonly keeper: SkinKeeper;
    private readonly leaves: LeafPicture;
    private readonly shroud: ShroudPicture;
    private readonly quality = getVisualQuality();
    private readonly moment: Moment = { time: 0, dt: 0, tick: 0, progress: 1 };
    /** The weather on trees and everything else that has always stood there. */
    private readonly around: Cover;
    /** What the match will need, as soon as everything is there that it needs now. */
    private plan?: MatchModels;
    private sinceLook = 0;
    private isDisposed = false;
    /** @returns undefined if the effects of the terrain are not there, on which the 3D ground is built */
    static create(parts: BattlefieldParts): Battlefield3D | undefined {
        const terrain = parts.vfx.find('terrain') as TerrainModule | undefined;
        try {
            return terrain && new Battlefield3D(parts, terrain);
        }
        catch (error) {
            // The classic view needs the ground that the 3D view has taken over.
            terrain!.isDrawnIn3D = false;
            parts.vfx.ctx.covers = undefined;
            throw error;
        }
    }
    private constructor(private readonly parts: BattlefieldParts, private readonly terrain: TerrainModule) {
        const { worldScene, renderableManager, mapRenderable, vfx, game, shroud, shadows } = parts;
        const { ctx } = vfx, { ground } = ctx;
        const view = this.view = new View3D(worldScene, getModelLibrary());
        const { pipeline } = view;
        // On slow devices the values of the water, on which the banks are built, are only there once somebody asks for them.
        terrain.isDrawnIn3D = true;
        const shore = terrain.water.layer && new Shore3D(ctx, terrain.water.layer, pipeline);
        this.ground = new Ground3D(terrain, ground, ctx.ore, pipeline.uniforms, shore, findFirstGround(game, ground));
        pipeline.land.add(this.ground.group);
        pipeline.solids.add(this.ground.rocks.group);
        view.onContextRestored = () => this.ground.handleContextRestored();
        this.gems = new GemStones(ctx.ore, ground, pipeline.uniforms);
        pipeline.solids.add(this.gems.mesh, this.gems.loose.mesh);
        this.stones = new OreStones(ground, ctx.ore, this.ground.lots.texture, terrain.picture.uniforms, pipeline.uniforms, this.ground.press);
        pipeline.solids.add(this.stones.group);
        this.leaves = new LeafPicture(pipeline.uniforms);
        pipeline.solids.add(this.leaves.mesh);
        this.shroud = new ShroudPicture(ground.width, ground.height, game.map.tiles.getAll(), shroud);
        pipeline.setShroud(this.shroud.texture, ground.width, ground.height);
        this.shroud.onChange = () => this.ground.cover(this.shroud.unseen);
        this.shroud.onChange();
        pipeline.area.isDark = (x, z, reach) => this.shroud.isDark(x, z, reach);
        ground.onReshape.subscribe(this.shroud.expire);
        pipeline.uniforms.uWind = terrain.picture.uniforms.uWind as typeof pipeline.uniforms.uWind;
        this.wardrobe = new Wardrobe(view.figures, view.library, pipeline.lamps, shore?.shallows ?? ctx.terrain, this.ground.press, view.rotors, ctx.traction, ground);
        this.wardrobe.sinkAt = shore && ((x, z, floats) => shore.shallows.sinkAt(x, z, floats));
        this.wardrobe.area = pipeline.area;
        this.around = new Cover(this.wardrobe.climate, true);
        this.wardrobe.sites = this.ground.sites.works = view.sites;
        // Minutes at the slowest speed, as the match counts them.
        view.sites.ticks = Math.max(1, Math.floor((game.rules?.general?.buildupTime || USUAL_BUILDUP) * TICKS_PER_MINUTE));
        ctx.covers = this.wardrobe.covers;
        this.wardrobe.surroundings = new Surroundings(ctx);
        this.keeper = ctx.models.source = new SkinKeeper(this.wardrobe, renderableManager, mapRenderable);
        ctx.models.hangings = view.hangings;
        worldScene.pipeline = pipeline;
        worldScene.throwsShadows = false;
        viewFrame.isSolid = true;
        viewFrame.surfaces = pipeline.surfaceUniforms;
        viewFrame.stage = pipeline;
        airLens.attach(pipeline);
        this.applyQuality();
        this.quality.profile.onChange.subscribe(this.applyQuality);
        shadows.onChange.subscribe(this.applyQuality);
        worldScene.onCameraUpdate.subscribe(this.handleFrame);
        this.fetchModels().catch((error) => console.error('Some things keep their classic pictures', error));
    }
    /** @param shroud What the player has seen, undefined shows everything */
    setShroud(shroud: ShroudSource | undefined): void {
        this.shroud.setShroud(shroud);
        // The classic view may have made a new layer for it just now.
        this.hidePictures(true);
    }
    dispose(): void {
        if (this.isDisposed) {
            return;
        }
        this.isDisposed = true;
        const { worldScene, shadows } = this.parts;
        worldScene.onCameraUpdate.unsubscribe(this.handleFrame);
        shadows.onChange.unsubscribe(this.applyQuality);
        this.quality.profile.onChange.unsubscribe(this.applyQuality);
        this.parts.vfx.ctx.models.source = this.parts.vfx.ctx.models.hangings = undefined;
        this.parts.vfx.ctx.covers = undefined;
        this.keeper.dispose();
        this.wardrobe.surroundings.dispose();
        this.ground.dispose();
        this.parts.vfx.ctx.ground.onReshape.unsubscribe(this.shroud.expire);
        this.gems.dispose();
        this.stones.dispose();
        this.leaves.dispose();
        plantWind.clear();
        this.shroud.dispose();
        this.view.dispose();
        this.hidePictures(false);
        worldScene.pipeline = undefined;
        worldScene.throwsShadows = true;
        viewFrame.isSolid = false;
        viewFrame.surfaces = undefined;
        viewFrame.stage = undefined;
        airLens.detach();
        worldScene.rig.look(0);
    }
    /** Most of them are there already, unless the player has just turned to this view. The rest comes while the match is running. */
    private async fetchModels(): Promise<void> {
        const plan = await prepareModels(this.parts.game);
        if (!this.isDisposed) {
            this.plan = plan;
            await this.view.library.foresee(plan.listLater());
        }
    }
    /** The model of what somebody builds is there before the thing is ready. */
    private followProduction(dt: number): void {
        this.sinceLook += dt;
        if (this.plan && this.sinceLook > LOOK_INTERVAL) {
            this.sinceLook = 0;
            const names = this.plan.listBegun();
            if (names.size) {
                this.view.library.need(names).catch((error) => console.error('Models are missing', error));
            }
        }
    }
    private readonly applyQuality = (): void => {
        const profile = this.quality.profile.value;
        this.view.setQuality(profile, SHADOW_SIZES[this.parts.shadows.value], this.parts.models?.value);
        this.ground.setQuality(profile);
        this.gems.setQuality(profile);
        this.stones.setQuality(profile);
        this.keeper.quality = profile;
        this.leaves.mesh.castShadow = profile.tier >= EffectsQuality.High;
    };
    /** Everything has moved and the camera is where it will be. */
    private readonly handleFrame = (): void => {
        if (this.isDisposed) {
            return;
        }
        try {
            this.update();
        }
        catch (error) {
            console.error('The match goes on in the classic view after an error', error);
            this.dispose();
        }
    };
    private update(): void {
        const { view, moment, parts: { vfx, game, renderableManager } } = this, { frame } = vfx;
        moment.time = frame.time;
        moment.dt = frame.dt;
        moment.tick = game.currentTick;
        moment.progress = renderableManager.tickProgress;
        this.hidePictures(true);
        view.follow();
        this.updateSky(moment.dt);
        this.wardrobe.surroundings.update(moment.dt, this.wardrobe.climate);
        const { lamps } = view.pipeline;
        lamps.begin();
        view.sites.startFrame();
        this.wardrobe.crowd.begin(this.parts.worldScene.camera.zoom * view.pipeline.fineness < SMALL, moment.dt);
        view.figures.isCrowded = this.wardrobe.crowd.turns > 1;
        this.keeper.update(moment);
        view.sites.endFrame(moment.dt);
        this.wardrobe.isBeginning = false;
        for (const batch of vfx.ctx.lamps) {
            batch.light(lamps);
        }
        lamps.end();
        const { area } = view.pipeline, { weather, wind } = vfx.ctx;
        // The ground is seen from the side, so it reaches further into the picture than that is high.
        this.ground.breeze.update(weather, wind, area.focus, Math.hypot(area.halfWidth, area.halfHeight * 2), moment.dt);
        this.ground.update(area, moment.dt);
        this.leaves.update();
        this.shroud.update(frame.realDt);
        this.followProduction(frame.realDt);
        view.update(frame.time);
        this.gems.update(frame.time, frame.dt, view.pipeline.area, view.pipeline.uniforms.uPixel3.value.x);
        this.stones.update(view.pipeline.area, this.parts.worldScene.camera.zoom, moment.dt);
    }
    private updateSky(dt: number): void {
        const { weather, ground, wind } = this.parts.vfx.ctx, { lightState, uniforms } = this.view.pipeline, { around, wardrobe: { climate } } = this;
        this.wardrobe.night = applyDayTime(lightState, this.terrain.picture.uniforms.uAmbient.value);
        lightState.overcast = Math.max((OVERCAST[weather.kind] ?? 0) * weather.intensity, lightState.gloom);
        // Below the clouds of a storm it is dark as in the evening, whatever the hour.
        lightState.sun.multiplyScalar(1 - 0.5 * lightState.gloom);
        lightState.shade.multiplyScalar(1 - 0.28 * lightState.gloom);
        readClimate(climate, weather, ground.isSnowy, weather.kind === WeatherKind.Sand ? weather.intensity : 0, lightState.overcast, Math.hypot(wind.x, wind.z), dt);
        climate.time = this.moment.time;
        around.update(dt);
        uniforms.uClimate.value.set(around.snow, around.wet, weather.rain, weather.snowfall);
        uniforms.uFrost.value.set(around.ice, around.dust);
        plantWind.update(wind, around.ice, dt);
    }
    /** They come and go with the player who is watched, so this looks after them again and again. */
    private hidePictures(isHidden: boolean): void {
        for (const name of REPLACED) {
            const picture = (this.parts.mapRenderable as any)[name]?.get3DObject();
            if (picture) {
                picture.visible = !isHidden;
                setSpare(picture, isHidden);
            }
        }
    }
}
