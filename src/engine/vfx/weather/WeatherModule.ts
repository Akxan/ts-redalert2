import type { MapLighting } from "@/data/map/MapLighting";
import { TheaterType } from "@/engine/TheaterType";
import { MudClimate } from "@/game/weather/MudClimate";
import { WeatherMode } from "@/performance/quality/VisualQuality";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { VfxRandom } from "../core/VfxRandom";
import type { Blast } from "../core/VfxSignals";
import { getTileParts } from "../terrain/TileParts";
import { currentWeather, WeatherKind } from "../WeatherInfo";
import type { Air } from "./climate";
import { DustDevils } from "./DustDevils";
import { Gale } from "./Gale";
import { GroundWeather } from "./GroundWeather";
import { HailFall } from "./HailFall";
import { HeatWave } from "./HeatWave";
import { IceCover } from "./IceCover";
import { Lightning } from "./Lightning";
import { NorthernLights } from "./NorthernLights";
import { isPosing, toPlace } from "./places";
import { RainSplashes } from "./RainSplashes";
import { getShare } from "./ranges";
import { Snowdrifts } from "./Snowdrifts";
import { SunShower } from "./SunShower";
import { Tornado } from "./Tornado";
import { WeatherDirector } from "./WeatherDirector";
import type { WeatherFrame, WeatherPart } from "./WeatherPart";
import { WeatherStage } from "./WeatherStage";
import { WeatherView } from "./WeatherView";
import { WindModel } from "./WindModel";
/** Wind that counts as full force for the display, units per second. */
const FULL_WIND = 900;
/** Wind that begins to take loose things along, and wind that takes everything. */
const LOOSENING_WIND = [380, 950] as const;
/** Share of a full gust that a gale does not fall below: one must see it at any moment. */
const LULL = 0.5;
/** The display is told about changes of this size. */
const DISPLAY_STEPS = 20;
/** How far something stirs the fog around it and how much, in units and from 0 to 1. */
const STIR = { vehicle: [430, 0.45], soldier: [300, 0.42], aircraft: [560, 0.7] } as const;
/** An aircraft above this height does not reach the fog. */
const HIGH_FLIGHT = 500;
/** Seconds in which the own light gives way to a light effect of the game. */
const YIELD_SECONDS = 1.2;
/** When the game changes a colour of the light by this share, nothing is left of the own light. */
const FULL_GAME_LIGHT = 0.4;
/** Colours below this are too dark to compare them by share. */
const DARK = 0.1;
/** Seconds in which drops and flakes come and go when the player switches them in a match whose weather is not his to choose. */
const FALLING_SECONDS = 2;
/** Seconds of wind that have blown over the map before the match, and their steps. */
const WIND_BEFORE = 90;
const WIND_STEP = 0.2;
const middle = { x: 0, z: 0 };
/** Rain, fog, snow, sand, wind and lightning, all of it at random. The ground belongs to the terrain module. */
export class WeatherModule implements VfxModule {
    readonly name = "weather";
    readonly comesLate = true;
    private ctx!: VfxContext;
    private director!: WeatherDirector;
    private wind!: WindModel;
    private ground!: GroundWeather;
    private soil!: MudClimate;
    private stage!: WeatherStage;
    private view!: WeatherView;
    private lightning!: Lightning;
    private splashes!: RainSplashes;
    private devils!: DustDevils;
    private parts: WeatherPart[] = [];
    private world?: VfxWorld;
    /** 0 to 1, how much a superweapon changes the light of the whole map. */
    private gameLight = 0;
    private ownLight = 1;
    /** 0 to 1, share of the drops and flakes that the player wants to see fall. */
    private falling = 1;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        const { random, source } = ctx;
        const { theater, settings, weather } = source;
        this.director = new WeatherDirector(random, theater, settings.weather.value, weather);
        // Everybody in a match has the wind from the same side.
        this.wind = new WindModel(weather ? new VfxRandom(weather.plan.seed) : random, this.director.air.wind);
        this.ground = new GroundWeather(theater);
        this.ground.settle(this.director.air);
        this.soil = new MudClimate(this.ground.isWinter);
        this.falling = this.wantedFalling;
        this.stage = new WeatherStage(ctx, this.wind.direction);
        // The water shows the same gusts at the same places.
        Object.assign(ctx.weather, { fronts: this.stage.shared });
        for (let seconds = 0; seconds < WIND_BEFORE; seconds += WIND_STEP) {
            this.blowOver(WIND_STEP, this.director.air);
        }
        this.view = new WeatherView(ctx, this.stage);
        this.lightning = new Lightning(ctx, this.view.bolt, this.stage.isGentle);
        this.splashes = new RainSplashes(ctx);
        this.devils = new DustDevils(ctx, this.stage);
        this.parts = [
            ...[Gale, HailFall, Snowdrifts, IceCover, HeatWave, SunShower, NorthernLights].map((Part) => new Part(ctx, this.stage)),
            new Tornado(ctx, this.stage, () => this.lightning.flash),
        ];
        settings.weather.onChange.subscribe(this.handleMode);
        ctx.signals.blast.on((blast) => this.blow(blast));
        ctx.signals.gust.on((gust) => this.blow(gust));
        this.publish();
    }
    connect(world: VfxWorld): void {
        this.world = world;
        for (const part of [this.lightning, this.splashes, this.devils, ...this.parts]) {
            part.connect?.(world);
        }
        const { lighting } = world;
        this.readTiles(world);
        const handleLight = world.guard(() => {
            this.gameLight = Math.min(1, compareLight(lighting.getBaseAmbient(), lighting.getAmbient()) / FULL_GAME_LIGHT);
        });
        lighting?.onChange.subscribe(handleLight);
        world.onDispose(() => lighting?.onChange.unsubscribe(handleLight));
    }
    /** Changes the weather at once or within some seconds. @param strength 0 to 1 */
    set(kind: WeatherKind, strength: number, seconds: number = 0.001): void {
        this.director.change(kind, strength, seconds);
    }
    /** A bolt hits this place. */
    strike(x: number, z: number, strength?: number): void {
        this.lightning.strike(x, z, strength);
    }
    /** A dust devil rises at this place. */
    whirl(x: number, z: number): void {
        this.devils.spawn(x, z);
    }
    /** An explosion blows fog and dust away. */
    blow({ x, z, power }: Pick<Blast, "x" | "z" | "power">): void {
        if (this.ctx.view.contains(x, this.ctx.ground.groundY(x, z), z, 400)) {
            this.view.blow(x, z, 400 + 560 * Math.sqrt(power));
        }
    }
    update({ dt, realDt }: VfxFrame): void {
        const { director, wind, ground, stage, ctx } = this;
        const { air } = director;
        director.update(dt);
        this.blowOver(dt, air);
        const { x, z } = toPlace(ctx.view.centerX, ctx.view.centerY, middle);
        wind.blow(stage.front.at(x, z));
        if (!director.readGround(ground, this.soil)) {
            ground.update(dt, air, wind.strength);
        }
        const change = dt / FALLING_SECONDS;
        this.falling += Math.min(change, Math.max(-change, this.wantedFalling - this.falling));
        this.publish();
        stage.update(dt, realDt, air.fog > 0, ground.isMarked || air.rain + air.hail + air.aurora + ctx.weather.gale > 0);
        // In proportion, or a weapon that hardly darkens the map would make a gloomy day bright.
        const step = realDt / YIELD_SECONDS;
        this.ownLight += Math.min(step, Math.max(-step, 1 - this.gameLight - this.ownLight));
        // The wind finds nothing to lift between a few patches, and rain and thaw bind the snow to the ground.
        const cover = ctx.source.theater === TheaterType.Snow ? 1 : Math.max(0, ground.snow * 1.5 - 0.5);
        const dryness = 1 - Math.min(1, Math.max(ground.wetness, air.rain * 4));
        if (this.view.update(dt, air, wind, cover * dryness)) {
            this.stir();
        }
        this.lightning.update(dt, realDt, this.gameLight ? 0 : air.lightning);
        this.view.updateSky(air, director.sunBreak, this.lightning.flash, this.ownLight);
        this.splashes.update(dt, air.rain * this.falling);
        this.devils.update(dt, air.sand, ground.wetness < 0.1 && ctx.source.theater === TheaterType.Desert);
        const frame: WeatherFrame = { dt, realDt, air, wind, ground, light: this.ownLight, sunlight: Math.max(director.sunBreak, air.rainbow) };
        this.parts.forEach((part) => part.update(frame));
    }
    rehearse(): void {
        this.view.rehearse();
    }
    onContextRestored(): void {
        this.stage.invalidate();
        this.view.onContextRestored();
    }
    dispose(): void {
        this.ctx.source.settings.weather.onChange.unsubscribe(this.handleMode);
        for (const part of [this.view, this.devils, ...this.parts, this.stage]) {
            part.dispose();
        }
        Object.assign(this.ctx.wind, { x: 0, z: 0 });
        Object.assign(this.ctx.weather, {
            kind: WeatherKind.Clear, intensity: 0, rain: 0, snowfall: 0, wetness: 0, snow: 0, hail: 0, ice: 0, heat: 0, parched: 0, gale: 0,
            whirl: undefined, gustAt: undefined, comb: undefined, fronts: undefined, soil: undefined, falling: undefined,
        });
        currentWeather.value = undefined;
    }
    /** Finds the shore within the tiles. Without it the weather treats a whole tile as land or water. */
    private readTiles({ theater, game }: VfxWorld): void {
        if (!theater?.tileSets) {
            return;
        }
        try {
            this.stage.setParts(getTileParts(this.ctx.ground, game.map.tiles.getAll(), theater.tileSets, theater.isoPalette));
        }
        catch (error) {
            console.warn("The pictures of the map tiles could not be read", error);
        }
    }
    private handleMode = (mode: WeatherMode): void => this.director.setMode(mode);
    /** Where the match decides about the weather, switching it off only takes away what falls: puddles belong to the rules. */
    private get wantedFalling(): number {
        return this.director.isShared && this.ctx.source.settings.weather.value === WeatherMode.Off ? 0 : 1;
    }
    private gustAt = (x: number, z: number): number => this.stage.front.at(x, z);
    private comb = (x: number, z: number, radius: number, strength: number, wayX: number, wayZ: number): void => this.stage.marks.comb(x, z, radius, strength, wayX, wayZ);
    private blowOver(seconds: number, air: Air): void {
        const { wind } = this;
        wind.update(seconds, air.wind, air.gusts);
        const speed = Math.hypot(wind.steadyX, wind.steadyZ);
        this.stage.front.update(seconds, Math.max(wind.gust, LULL * getShare(LOOSENING_WIND, speed)), speed);
    }
    /** Tells the other effects and the display what the weather is like. */
    private publish(): void {
        const { director, wind, ground, ctx } = this;
        const { kind, intensity, air } = director;
        ctx.wind.x = wind.x;
        ctx.wind.z = wind.z;
        ctx.weather.kind = kind;
        ctx.weather.intensity = intensity;
        ctx.weather.rain = air.rain;
        ctx.weather.snowfall = air.snowfall;
        ctx.weather.wetness = ground.wetness;
        ctx.weather.snow = ground.snow;
        ctx.weather.hail = air.hail;
        ctx.weather.ice = ground.ice;
        ctx.weather.heat = air.heat;
        ctx.weather.parched = ground.parched;
        ctx.weather.gustAt = this.gustAt;
        ctx.weather.comb = this.comb;
        ctx.weather.gale = getShare(LOOSENING_WIND, wind.strength);
        ctx.weather.soil = director.isShared ? this.soil : undefined;
        ctx.weather.falling = this.falling;
        if (!director.isOn) {
            currentWeather.value = undefined;
            return;
        }
        const shown = currentWeather.value;
        const steps = toSteps(intensity);
        const force = toSteps(Math.sign(ctx.view.toScreenX(wind.x, wind.z)) * Math.min(1, wind.strength / FULL_WIND));
        if (!shown || shown.kind !== kind || shown.intensity !== steps || shown.wind !== force) {
            currentWeather.value = { kind, intensity: steps, wind: force };
        }
    }
    /** Units push the fog aside, so that the player can make them out. */
    private stir(): void {
        const { scan } = this.world ?? {};
        if (!scan) {
            return;
        }
        const { view, ctx: { ground } } = this;
        for (const [objects, [radius, strength]] of [
            [scan.vehicles, STIR.vehicle], [scan.infantry, STIR.soldier], [scan.aircraft, STIR.aircraft],
        ] as const) {
            for (const object of objects) {
                const { x, y, z } = object.position.worldPosition;
                if (object.isSpawned && !isPosing(object) && y - ground.groundY(x, z) < HIGH_FLIGHT) {
                    view.stir(x, z, radius, strength);
                }
            }
        }
    }
}
/** Largest change of a colour, as a share. */
function compareLight(usual: MapLighting, now: MapLighting): number {
    return Math.max(...(["red", "green", "blue"] as const).map((color) => {
        const before = (usual.ambient + usual.ground) * usual[color];
        return Math.abs((now.ambient + now.ground) * now[color] - before) / Math.max(DARK, before);
    }));
}
function toSteps(value: number): number {
    return Math.round(value * DISPLAY_STEPS) / DISPLAY_STEPS;
}
