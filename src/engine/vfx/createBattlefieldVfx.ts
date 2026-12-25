import { AirModule } from "./air/AirModule";
import { DustModule } from "./air/dust/DustModule";
import { BreachModule } from "./breach/BreachModule";
import { ChronoModule } from "./chrono/ChronoModule";
import { HazeModule } from "./air/HazeModule";
import { WetAirModule } from "./air/wet/WetAirModule";
import { CombatModule } from "./combat/CombatModule";
import type { VfxModule, VfxSettings } from "./core/VfxContext";
import { VfxSystem, type MatchView } from "./core/VfxSystem";
import { DropModule } from "./drop/DropModule";
import { GripModule } from "./grip/GripModule";
import { EnergyModule } from "./energy/EnergyModule";
import { ConductionModule } from "./energy/conduction/ConductionModule";
import { ExposureModule } from "./exposure/ExposureModule";
import { FireModule } from "./fire/FireModule";
import { FloraModule } from "./flora/FloraModule";
import { GarrisonModule } from "./garrison/GarrisonModule";
import { GoreModule } from "./gore/GoreModule";
import { HitsModule } from "./hits/HitsModule";
import { HordeModule } from "./horde/HordeModule";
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
import { SnowModule } from "./snow/SnowModule";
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
    const outdoors = new OutdoorsModule(), traffic = new TrafficModule();
    const radiation = new RadiationModule();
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
        traffic,
        new WetAirModule(),
        new OreModule(),
        new EnergyModule(),
        radiation,
        new ChronoModule(),
        new StormModule(),
        motion,
        new HitsModule(surfaces, motion),
        new ConductionModule(),
        new ExposureModule(),
        new DropModule(),
        new GripModule(),
        // After all others that move people: whoever comes out of the ground does nothing else.
        new HordeModule(radiation),
        new LifeModule(),
        // After everything that moves people: whoever comes out of a house is not where the match has him.
        new GarrisonModule(traffic),
        outdoors,
        new RegrowthModule(),
        new FloraModule(),
        new SnowModule(outdoors),
        new WarModule(),
        new DustModule(),
        new HazeModule(),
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
