import { AirModule } from "./air/AirModule";
import { WetAirModule } from "./air/wet/WetAirModule";
import { CombatModule } from "./combat/CombatModule";
import type { VfxModule, VfxSettings } from "./core/VfxContext";
import { VfxSystem, type MatchView } from "./core/VfxSystem";
import { EnergyModule } from "./energy/EnergyModule";
import { ExposureModule } from "./exposure/ExposureModule";
import { FireModule } from "./fire/FireModule";
import { GoreModule } from "./gore/GoreModule";
import { HitsModule } from "./hits/HitsModule";
import { HitSurfaces } from "./hits/HitSurfaces";
import { LifeModule } from "./life/LifeModule";
import { MotionModule } from "./motion/MotionModule";
import { OutdoorsModule } from "./outdoors/OutdoorsModule";
import { PatinaModule } from "./patina/PatinaModule";
import { ScreenModule } from "./screen/ScreenModule";
import { SeaModule } from "./sea/SeaModule";
import { VfxSoundModule } from "./sound/VfxSoundModule";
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
        new WeatherModule(),
        new PatinaModule(),
        new CombatModule(surfaces),
        new WreckModule(),
        new FireModule(),
        new GoreModule(),
        new SeaModule(),
        new TrafficModule(),
        new WetAirModule(),
        new EnergyModule(),
        motion,
        new HitsModule(surfaces, motion),
        new ExposureModule(),
        new LifeModule(),
        new OutdoorsModule(),
        new WarModule(),
        new VfxSoundModule(),
        new ScreenModule(),
    ];
}
export function createBattlefieldVfx(match: MatchView, settings: VfxSettings): VfxSystem {
    const system = new VfxSystem({
        map: match.game.map, theater: match.theater.type, lighting: match.lighting, scene: match.worldScene,
        speed: match.game.speed, settings,
    });
    createModules().forEach((module) => system.add(module));
    system.connect(match);
    return system;
}
