import { AirModule } from "./air/AirModule";
import { BreachModule } from "./breach/BreachModule";
import { ChronoModule } from "./chrono/ChronoModule";
import { CombatModule } from "./combat/CombatModule";
import type { VfxModule, VfxSettings } from "./core/VfxContext";
import { VfxSystem, type MatchView } from "./core/VfxSystem";
import { DropModule } from "./drop/DropModule";
import { GripModule } from "./grip/GripModule";
import { EnergyModule } from "./energy/EnergyModule";
import { ConductionModule } from "./energy/conduction/ConductionModule";
import { ExposureModule } from "./exposure/ExposureModule";
import { FireModule } from "./fire/FireModule";
import { GoreModule } from "./gore/GoreModule";
import { HitsModule } from "./hits/HitsModule";
import { HitSurfaces } from "./hits/HitSurfaces";
import { IronModule } from "./iron/IronModule";
import { LifeModule } from "./life/LifeModule";
import { MotionModule } from "./motion/MotionModule";
import { OreModule } from "./ore/OreModule";
import { OutdoorsModule } from "./outdoors/OutdoorsModule";
import { PatinaModule } from "./patina/PatinaModule";
import { RadiationModule } from "./radiation/RadiationModule";
import { RegrowthModule } from "./regrowth/RegrowthModule";
import { ScreenModule } from "./screen/ScreenModule";
import { SeaModule } from "./sea/SeaModule";
import { VfxSoundModule } from "./sound/VfxSoundModule";
import { StormModule } from "./storm/StormModule";
import { TerrainModule } from "./terrain/TerrainModule";
import { TrafficModule } from "./traffic/TrafficModule";
import { WarModule } from "./war/WarModule";
import { WeatherModule } from "./weather/WeatherModule";
import { WreckModule } from "./wreck/WreckModule";
/** In update order: the air, the ground, the weather on it, everything that happens there, and at last what one hears and sees of it. */
function createModules(): VfxModule[] {
    const surfaces = new HitSurfaces();
    const motion = new MotionModule();
    return [
        new AirModule(),
        new TerrainModule(),
        new BreachModule(),
        new WeatherModule(),
        new PatinaModule(),
        new CombatModule(surfaces),
        new WreckModule(),
        new FireModule(),
        new IronModule(),
        new GoreModule(),
        new SeaModule(),
        new TrafficModule(),
        new OreModule(),
        new EnergyModule(),
        new RadiationModule(),
        new ChronoModule(),
        new StormModule(),
        motion,
        new HitsModule(surfaces, motion),
        new ConductionModule(),
        new ExposureModule(),
        new DropModule(),
        new GripModule(),
        new LifeModule(),
        new OutdoorsModule(),
        new RegrowthModule(),
        new WarModule(),
        new VfxSoundModule(),
        new ScreenModule(),
    ];
}
export function createBattlefieldVfx(match: MatchView, settings: VfxSettings): VfxSystem {
    const { game } = match;
    const system = new VfxSystem({
        map: game.map, theater: match.theater.type, lighting: match.lighting, scene: match.worldScene,
        speed: game.speed, settings, weather: game.weather && { plan: game.weather, get tick() { return game.currentTick; } },
    });
    createModules().forEach((module) => system.add(module));
    system.connect(match);
    return system;
}
