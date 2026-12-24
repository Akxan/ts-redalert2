import type * as THREE from 'three';
import type { RenderableManager } from '@/engine/RenderableManager';
import type { WorldScene } from '@/engine/renderable/WorldScene';
import { ShadowQuality } from '@/engine/renderable/entity/unit/ShadowQuality';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import type { VfxSystem } from '@/engine/vfx/core/VfxSystem';
import type { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import type { BoxedVar } from '@/util/BoxedVar';
import { Ground3D } from './ground/Ground3D';
import { GemStones } from './ground/ore/GemStones';
import { OreStones } from './ground/ore/OreStones';
import { ShroudPicture, type ShroudSource } from './ground/ShroudPicture';
import { applyDayTime } from './light/dayTime';
import { getModelLibrary } from './model/ModelLibrary';
import { Cover, readClimate } from './things/Cover';
import { SkinKeeper, type MapLayers } from './things/SkinKeeper';
import { Wardrobe, type Moment } from './things/Skin';
import { View3D } from './View3D';
/** What of the map is drawn by the classic view. */
interface MapDrawing extends MapLayers {
    get3DObject(): THREE.Object3D | undefined;
}
interface Match {
    readonly map: { tiles: { getAll(): any[] } };
    readonly currentTick: number;
}
export interface BattlefieldParts {
    game: Match;
    worldScene: WorldScene;
    mapRenderable: MapDrawing;
    renderableManager: RenderableManager;
    vfx: VfxSystem;
    shadows: BoxedVar<ShadowQuality>;
    shroud?: ShroudSource;
}
const SHADOW_SIZES: Record<ShadowQuality, number> = {
    [ShadowQuality.Off]: 0, [ShadowQuality.Low]: 1024, [ShadowQuality.Medium]: 2048, [ShadowQuality.High]: 4096,
};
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
    private readonly shroud: ShroudPicture;
    private readonly quality = getVisualQuality();
    private readonly moment: Moment = { time: 0, dt: 0, tick: 0, progress: 1 };
    /** The weather on trees and everything else that has always stood there. */
    private readonly around: Cover;
    private isDisposed = false;
    /** @returns undefined if the effects of the terrain are not there, on which the 3D ground is built */
    static create(parts: BattlefieldParts): Battlefield3D | undefined {
        const terrain = parts.vfx.find('terrain') as TerrainModule | undefined;
        return terrain && new Battlefield3D(parts, terrain);
    }
    private constructor(private readonly parts: BattlefieldParts, private readonly terrain: TerrainModule) {
        const { worldScene, renderableManager, mapRenderable, vfx, game, shroud, shadows } = parts;
        const { ctx } = vfx, { ground } = ctx;
        const library = getModelLibrary();
        library.open().catch((error) => console.error('The match goes on with the classic pictures', error));
        const view = this.view = new View3D(worldScene, library);
        const { pipeline } = view;
        this.ground = new Ground3D(terrain, ground, ctx.ore, pipeline.uniforms);
        pipeline.land.add(this.ground.group);
        view.onContextRestored = () => this.ground.handleContextRestored();
        this.gems = new GemStones(ctx.ore, ground, pipeline.uniforms);
        pipeline.solids.add(this.gems.mesh, this.gems.loose.mesh);
        this.stones = new OreStones(ground, ctx.ore, this.ground.lots.texture, terrain.picture.uniforms, pipeline.uniforms, this.ground.press);
        pipeline.solids.add(this.stones.group);
        this.shroud = new ShroudPicture(ground.width, ground.height, game.map.tiles.getAll(), shroud);
        pipeline.setShroud(this.shroud.texture, ground.width, ground.height);
        pipeline.uniforms.uWind = terrain.picture.uniforms.uWind as typeof pipeline.uniforms.uWind;
        this.wardrobe = new Wardrobe(view.figures, view.library, pipeline.lamps, ctx.terrain, this.ground.press, view.rotors, ctx.traction);
        this.around = new Cover(this.wardrobe.climate, true);
        ctx.covers = this.wardrobe.covers;
        this.keeper = ctx.models.source = new SkinKeeper(this.wardrobe, renderableManager, mapRenderable);
        worldScene.pipeline = pipeline;
        worldScene.throwsShadows = false;
        viewFrame.isSolid = true;
        viewFrame.surfaces = pipeline.surfaceUniforms;
        this.applyQuality();
        this.quality.profile.onChange.subscribe(this.applyQuality);
        shadows.onChange.subscribe(this.applyQuality);
        worldScene.onCameraUpdate.subscribe(this.handleFrame);
    }
    /** @param shroud What the player has seen, undefined shows everything */
    setShroud(shroud: ShroudSource | undefined): void {
        this.shroud.setShroud(shroud);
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
        this.parts.vfx.ctx.models.source = undefined;
        this.parts.vfx.ctx.covers = undefined;
        this.keeper.dispose();
        this.ground.dispose();
        this.gems.dispose();
        this.stones.dispose();
        this.shroud.dispose();
        this.view.dispose();
        this.hidePictures(false);
        worldScene.pipeline = undefined;
        worldScene.throwsShadows = true;
        viewFrame.isSolid = false;
        viewFrame.surfaces = undefined;
        worldScene.rig.look(0);
    }
    private readonly applyQuality = (): void => {
        const profile = this.quality.profile.value;
        this.view.setQuality(profile, SHADOW_SIZES[this.parts.shadows.value]);
        this.ground.setQuality(profile);
        this.gems.setQuality(profile);
        this.stones.setQuality(profile);
        this.keeper.quality = profile;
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
        this.updateSky(moment.dt);
        const { lamps } = view.pipeline;
        lamps.begin();
        this.keeper.update(moment);
        this.wardrobe.isBeginning = false;
        for (const batch of vfx.ctx.lamps) {
            batch.light(lamps);
        }
        lamps.end();
        this.ground.update(view.pipeline.area.focus, moment.dt);
        this.shroud.update(frame.realDt);
        view.update(frame.time);
        this.gems.update(frame.time, frame.dt, view.pipeline.area, view.pipeline.uniforms.uPixel3.value.x);
        this.stones.update(view.pipeline.area, this.parts.worldScene.camera.zoom, moment.dt);
    }
    private updateSky(dt: number): void {
        const { weather, ground, wind } = this.parts.vfx.ctx, { lightState, uniforms } = this.view.pipeline, { around, wardrobe: { climate } } = this;
        this.wardrobe.night = applyDayTime(lightState, this.terrain.picture.uniforms.uAmbient.value);
        lightState.overcast = (OVERCAST[weather.kind] ?? 0) * weather.intensity;
        readClimate(climate, weather, ground.isSnowy, weather.kind === WeatherKind.Sand ? weather.intensity : 0, lightState.overcast, Math.hypot(wind.x, wind.z), dt);
        around.update(dt);
        uniforms.uClimate.value.set(around.snow, around.wet, weather.rain, weather.snowfall);
        uniforms.uFrost.value.set(around.ice, around.dust);
    }
    /** They come and go with the player who is watched, so this looks after them again and again. */
    private hidePictures(isHidden: boolean): void {
        for (const name of REPLACED) {
            const picture = (this.parts.mapRenderable as any)[name]?.get3DObject();
            if (picture) {
                picture.visible = !isHidden;
            }
        }
    }
}
