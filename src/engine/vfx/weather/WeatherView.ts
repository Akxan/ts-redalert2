import * as THREE from "three";
import { TheaterType } from "@/engine/TheaterType";
import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { Mist } from "../air/mist/Mist";
import { PIXEL_RISE } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import type { Air } from "./climate";
import type { FogField } from "./FogField";
import { PACE } from "./GustFront";
import { BoltLayer } from "./layers/BoltLayer";
import { DriftLayer } from "./layers/DriftLayer";
import { FogLayer, type FogStyle } from "./layers/FogLayer";
import { HazeLayer } from "./layers/HazeLayer";
import { MoteLayer } from "./layers/MoteLayer";
import { RainLayer } from "./layers/RainLayer";
import { SkyLayer } from "./layers/SkyLayer";
import type { WeatherLayer } from "./layers/WeatherLayer";
import { toGroundAxis, toGroundPixels, toPlace, toViewPixels } from "./places";
import { getShare } from "./ranges";
import { DUST, EARTH, Order, SNOW, STEEL, type Tones, type WeatherStage } from "./WeatherStage";
import type { WindModel } from "./WindModel";
interface Bank extends Omit<FogStyle, "tones"> {
    /** Density and speed, relative to the lowest bank. */
    share: number;
    pace: number;
    /** How much faster than the ground it moves when the view does. */
    parallax: number;
}
/**
 * Fog from the ground up, a weaker device leaves out the upper banks. The highest one floats above trees and
 * houses: they fade into the fog from the top down to the foot instead of standing in front of it like cut-outs.
 * Every bank has as many slices as there are banks.
 */
const BANKS: readonly Bank[] = [
    { rise: [2, 26], scale: [900, 2300], cover: 0.24, haze: 0.05, share: 1, pace: 0.8, parallax: 0 },
    { rise: [26, 74], scale: [1240, 2700], cover: 0.16, haze: 0.03, share: 0.85, pace: 1.2, parallax: 0 },
    { rise: [74, 140], scale: [1500, 3100], cover: 0.15, haze: 0.05, share: 0.8, pace: 1.7, parallax: 0.04 },
];
/** Light at its strongest: below thunder clouds, in a sandstorm, between clouds and when the sun comes out after rain. */
const GLOOM = new THREE.Vector3(0.54, 0.625, 0.78);
const SANDY = new THREE.Vector3(1, 0.84, 0.6);
const SUNNY = new THREE.Vector3(1.04, 1.02, 0.96);
const SUN_BREAK = new THREE.Vector3(1.16, 1.08, 0.9);
/** The same for the 3D view, where the sun shines on real surfaces already: more would bleach sand and concrete. */
const SOFT_SUN_BREAK = new THREE.Vector3(1.08, 1.04, 0.95);
const SOFT_HOT = new THREE.Vector3(1.09, 1.02, 0.88);
/** Share of the warm light that a white country can take there, it is almost as bright as a screen gets. */
const ON_WHITE = 0.45;
/** Clouds full of ice look green from below. */
const GREENISH = new THREE.Vector3(0.56, 0.7, 0.66);
/** The cold dim light in a blizzard, so that white flakes and white ground do not look the same, and how much of it there is. Freezing rain has a little of it. */
const ICY = new THREE.Vector3(0.64, 0.72, 0.84);
const ICINESS = 0.55;
const FREEZING_ICINESS = 0.3;
const HOT = new THREE.Vector3(1.18, 1.05, 0.78);
const NIGHT = new THREE.Vector3(0.36, 0.47, 0.7);
/** What a flash of lightning adds to it. */
const FLASH = new THREE.Vector3(0.52, 0.66, 0.9);
/** For a million pixels of the map, at full strength on a good device. */
const DROPS = 5200;
/** World units per second at which the drops of a drizzle and of a downpour fall in life: 5.5 and 8.5 m/s. */
const FALLING = [282, 435] as const;
/** How far rain leans in the strongest wind, sideways compared with down. */
const MOST_LEAN = 2.4;
const FLAKES = 4200;
const GRAINS = 1800;
/** More flakes in the waves of a blizzard, and share of them that is missing between these. */
const BLOWN_FLAKES = 2.7;
const SNOW_GAPS = 0.8;
/** Length of the strokes that blown flakes draw, compared to their size. */
const SNOW_STROKE = 3.4;
/** Share of a hole in the fog that closes per second in calm air, and the wind that doubles it. Blown sand fills it at once. */
const FOG_CLOSING = 0.1;
const CLOSING_WIND = 100;
const SAND_CLOSING = 1.2;
/** How easily the wind takes snow from soil, grass, roads, rock, sand and deep snow. */
const LOOSE_POWDER = [0.6, 0.6, 0.85, 0.5, 0.7, 1];
/** Wind in units per second that starts to lift loose snow, and that lifts all of it. */
const LOOSE_SNOW = [170, 460] as const;
/** Wind that starts to blow falling snow along the ground, and that makes strokes of the flakes. */
const BLOWING_WIND = [360, 620] as const;
/** Wind that starts to tear the clouds, and that leaves only rags. */
const TEARING_WIND = [380, 700] as const;
const FEW_CLOUDS = 0.3;
/** Draws everything that is in the air. Follows the view, so it needs an update while the match is paused too. */
export class WeatherView {
    readonly bolt = new BoltLayer(Order.Bolt);
    /** Where fog and dust are thin. */
    readonly field: FogField;
    private sky: SkyLayer;
    private haze = new HazeLayer(Order.Fog);
    /** Fog and blown sand of the 3D view. The banks below are those of the classic view. */
    private mist: Mist;
    private banks: FogLayer[];
    private dust: FogLayer;
    private sand: DriftLayer;
    private powder: DriftLayer;
    private rain: RainLayer;
    private flakes: MoteLayer;
    private grains: MoteLayer;
    private layers: WeatherLayer[];
    private fogTones: Tones;
    private time = 0;
    /** How far steady wind and wind with gusts have carried things, in pixels seen from straight above. */
    private drift = new THREE.Vector2();
    private rush = new THREE.Vector2();
    constructor(private ctx: VfxContext, private stage: WeatherStage) {
        const { view, source } = ctx;
        const { shared, highest } = stage;
        this.field = stage.field;
        this.mist = new Mist(ctx, stage.veil, stage.front.direction, Order.Fog);
        this.fogTones = source.theater === TheaterType.Snow ? SNOW : STEEL;
        this.banks = BANKS.map((bank) => new FogLayer(view, highest, { ...bank, tones: this.fogTones }, shared, Order.Fog));
        this.dust = new FogLayer(view, highest,
            { rise: [4, 90], tones: DUST, scale: [760, 2100], cover: 0.3, haze: 0 }, shared, Order.Fog);
        this.sand = new DriftLayer(view, highest, { rise: 7, tones: [EARTH[1], EARTH[2], EARTH[3]], cover: [0.14, 0.17], softCover: [0.16, 0.24] }, shared, Order.Sheet, stage.veil);
        this.powder = new DriftLayer(view, highest,
            { rise: 5, tones: [SNOW[1], SNOW[2], SNOW[3]], cover: [0.09, 0.46], loose: LOOSE_POWDER }, shared, Order.Pale, stage.paleVeil);
        this.rain = new RainLayer(view, highest, shared, Order.Rain);
        this.flakes = new MoteLayer(view, highest, { tones: SNOW, ceiling: 300, sway: 9, sizes: [1, 2, 4] }, shared, Order.Pale);
        this.grains = new MoteLayer(view, highest, { tones: EARTH, ceiling: 70, sway: 3, sizes: [1, 1, 2] }, shared, Order.Motes);
        this.layers = [this.haze, ...this.banks, this.dust, this.sand, this.powder, this.rain, this.flakes, this.grains, this.bolt];
        for (const layer of this.layers) {
            ctx.root.add(layer.mesh);
        }
        const { x, y } = toGroundAxis(stage.front.direction);
        this.sky = new SkyLayer(ctx.root, new THREE.Vector2(x, y), shared, Order.Sky);
    }
    /**
     * @param seconds Match time, 0 while paused
     * @param looseSnow 0 to 1, dry snow on the ground that the wind can lift
     * @returns True if whatever moves should stir the fog now
     */
    update(seconds: number, air: Air, wind: WindModel, looseSnow: number): boolean {
        const { quality, weather: { falling = 1 } } = this.ctx;
        this.time += seconds;
        const steady = toGroundPixels(wind.steadyX, wind.steadyZ);
        const windX = steady.x * PACE;
        const windY = steady.y * PACE;
        this.drift.x += windX * seconds;
        this.drift.y += windY * seconds;
        this.rush.x += windX * wind.force * seconds;
        this.rush.y += windY * wind.force * seconds;
        this.updateBanks(air, quality);
        const seen = toViewPixels(wind.steadyX, wind.steadyZ), speed = 700 + 240 * air.rain, slant = viewFrame.isSolid ? this.getSlant(wind, air.rain, speed) : PACE;
        this.rain.update(seconds, air.rain * falling * DROPS * quality.weatherDensity, speed, seen.x * slant, seen.y * slant, wind.gusts, air.rainbow);
        this.updateLoose(seconds, air, windX * wind.force, windY * wind.force, wind, looseSnow, quality);
        const isStirred = this.mist.update(seconds, air, wind);
        if (!air.fog && !air.sand) {
            return false;
        }
        if (air.sand > air.fog) {
            return this.field.update(seconds, SAND_CLOSING, 0, 0) || isStirred;
        }
        if (viewFrame.isSolid) {
            return isStirred;
        }
        // Holes float away with the lowest bank. Strong wind must close them soon, or everything would trail a long clear strip.
        const pace = BANKS[0].pace * PACE * seconds;
        return this.field.update(seconds, FOG_CLOSING * (1 + wind.strength / CLOSING_WIND), wind.steadyX * pace, wind.steadyZ * pace);
    }
    /**
     * @param sunBreak 0 to 1, warm light between the clouds
     * @param flash 0 to 1, light of a bolt
     * @param share How much of the own light to show, less while the game itself changes the light
     */
    updateSky(air: Air, sunBreak: number, flash: number, share: number): void {
        const { sun, shade } = this.sky;
        const { clouds, gloom, sand } = air;
        const hasPatches = this.ctx.quality.fogLayers > 0;
        const isSolid = viewFrame.isSolid, warmth = Math.max(sunBreak, air.rainbow);
        const warm = isSolid && this.ctx.source.theater === TheaterType.Snow ? share * ON_WHITE : share;
        sun.set(1, 1, 1).lerp(SUNNY, hasPatches ? Math.min(1, clouds * 4) * warm : 0).lerp(isSolid ? SOFT_SUN_BREAK : SUN_BREAK, warmth * warm)
            .lerp(isSolid ? SOFT_HOT : HOT, air.heat * share);
        shade.set(1, 1, 1).lerp(GLOOM, gloom * share).lerp(GREENISH, Math.max(air.hail, air.whirl) * 0.45 * share);
        shade.lerp(ICY, Math.max(air.snowfall * getShare(BLOWING_WIND, air.wind) * ICINESS, air.freezing * FREEZING_ICINESS) * share);
        for (const light of [sun, shade]) {
            light.lerp(NIGHT, air.aurora * share).lerp(SANDY, sand * share);
            light.set(light.x + flash * FLASH.x, light.y + flash * FLASH.y, light.z + flash * FLASH.z);
        }
        // Without patches a few clouds would cost a pass over the screen that nobody notices.
        this.sky.update(hasPatches || clouds > FEW_CLOUDS ? clouds : 0, getShare(TEARING_WIND, air.wind), this.drift.x, this.drift.y, hasPatches);
    }
    /** Something stands or moves in the fog, for as long as `update` asks for it. See `FogField` and `MistField`. */
    stir(x: number, z: number, radius: number, strength: number): void {
        this.field.stir(x, z, radius, strength);
        this.mist.stir(x, z, radius, strength);
    }
    /** An explosion tears a hole. */
    blow(x: number, z: number, radius: number): void {
        this.field.blow(x, z, radius);
        this.mist.blow(x, z, radius);
    }
    rehearse(): void {
        this.mist.rehearse();
    }
    onContextRestored(): void {
        this.mist.onContextRestored();
    }
    dispose(): void {
        this.mist.dispose();
        this.sky.dispose();
        this.layers.forEach((layer) => layer.dispose());
    }
    /**
     * Drops fall many times faster here than in life, or one would see each of them come. The wind has to take them along so much faster
     * too, then they lean as in life: 20 degrees in a breeze, 50 in a storm.
     * @param speed Pixels per second at which they fall
     */
    private getSlant({ steadyX, steadyZ }: WindModel, rain: number, speed: number): number {
        const falling = FALLING[0] + (FALLING[1] - FALLING[0]) * Math.min(1, rain), lean = Math.hypot(steadyX, steadyZ) / falling;
        return (speed * PIXEL_RISE) / falling / Math.hypot(1, lean / MOST_LEAN);
    }
    private updateBanks({ fog, sand }: Air, { fogLayers }: QualityProfile): void {
        const { view } = this.ctx;
        const { x, z } = toPlace(view.centerX, view.centerY);
        // In the 3D view everything stays where it is on the map, or the fog would seem to slide when the camera moves.
        const lag = viewFrame.isSolid ? 0 : 1;
        const center = toGroundPixels(x * lag, z * lag);
        const breath = 1 + 0.12 * Math.sin(this.time * 0.16) + 0.06 * Math.sin(this.time * 0.41);
        const layers = viewFrame.isSolid ? 0 : fogLayers;
        for (let i = 0; i < BANKS.length; i++) {
            const { share, pace, parallax } = BANKS[i];
            this.banks[i].update(i < layers ? fog * share * breath : 0,
                this.drift.x * pace - center.x * parallax, this.drift.y * pace - center.y * parallax, Math.max(1, fogLayers));
        }
        this.dust.update(layers > 1 ? Math.max(0, sand - 0.25) * 0.66 : 0, this.rush.x, this.rush.y, Math.max(1, fogLayers));
        const isFoggy = fog > sand;
        this.haze.update(isFoggy ? this.fogTones[2] : EARTH[1], this.stage.shared.uLight.value, fogLayers ? 0 : isFoggy ? fog * 0.3 : sand * 0.24);
    }
    /**
     * Flakes, grains and what the wind lifts from the ground.
     * @param windX Pixels per second, seen from straight above
     */
    private updateLoose(seconds: number, { snowfall, sand }: Air, windX: number, windY: number, { strength, force, steadyX, steadyZ }: WindModel, looseSnow: number,
        { weatherDensity, fogLayers }: QualityProfile): void {
        const blownX = steadyX * PACE * force, blownZ = steadyZ * PACE * force;
        const blown = getShare(BLOWING_WIND, Math.hypot(steadyX, steadyZ));
        this.flakes.update(seconds, snowfall * (this.ctx.weather.falling ?? 1) * FLAKES * weatherDensity * (1 + (BLOWN_FLAKES - 1) * blown), 58 + 34 * snowfall,
            blownX, blownZ, blown * SNOW_STROKE, blown * SNOW_GAPS);
        this.grains.update(seconds, sand * GRAINS * weatherDensity, 10, blownX, blownZ, 1 + Math.min(2, strength / 300));
        this.sand.update(seconds, fogLayers && sand ? 0.25 + sand * 0.65 : 0, windX, windY);
        // Nobody would see white snow run through yellow air.
        const seen = viewFrame.isSolid ? 1 - Math.min(1, sand * 1.2) : 1;
        this.powder.update(seconds, fogLayers ? getShare(LOOSE_SNOW, strength) * looseSnow * (0.6 + 0.16 * blown) * seen : 0, windX, windY);
    }
}
