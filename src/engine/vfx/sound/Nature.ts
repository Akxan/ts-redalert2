import { TheaterType } from "@/engine/TheaterType";
import { WeatherKind } from "../WeatherInfo";
import { Lapping } from "./Lapping";
import type { LoopName } from "./levels";
import { OriginalLoop, type GameSound } from "./OriginalLoop";
import { SoundLoop } from "./SoundLoop";
import type { SoundTools } from "./SoundTools";
import { ramp } from "./WeatherSound";
/** Seconds from silence to full loudness. Nature takes its time, but falls silent all at once. */
const FADE = 6;
const FADE_SCARED = 1;
type Name = Extract<LoopName, "birdsDay" | "birdsRain" | "heatAir" | "crickets" | "frogs" | "river" | "shore" | "openSea">;
const NAMES: readonly Name[] = ["birdsDay", "birdsRain", "heatAir", "crickets", "frogs", "river", "shore", "openSea"];
const ANIMALS: ReadonlySet<Name> = new Set<Name>(["birdsDay", "birdsRain", "heatAir", "crickets", "frogs"]);
const WAVES = "_Amb_OceanLight";
const SURF = "_Amb_OceanHeavy";
/**
 * Recordings of the game that show the same, from left to right. Only maps that place them play them, so most maps are silent without this.
 * Maps let waves roll in at several places at once, and so does this. Frogs and cicadas the game has none.
 */
const ORIGINALS: Partial<Record<Name, readonly string[]>> = {
    birdsDay: ["_Amb_BirdsTemperate1", "_Amb_BirdsTemperate2"],
    birdsRain: ["_Amb_BirdsMorning", "_Amb_BirdsTemperate1", "_Amb_BirdsMorning"],
    crickets: ["_Amb_CricketBed", "_Amb_CricketChirps", "_Amb_CricketBed"],
    river: ["_Amb_River", "_Amb_River"],
    shore: [WAVES, WAVES, WAVES],
    openSea: [SURF, SURF, SURF],
};
const TOWN_BIRDS: readonly string[] = ["_Amb_BirdsPark", "_Amb_BirdsPark"];
const PLAINS_WIND: readonly string[] = ["_Amb_WindPlains", "_Amb_WindPlains"];
const COLD_WIND: readonly string[] = ["_Amb_WindCold", "_Amb_WindCold"];
/** Each wave of the game is a recording of its own, with silence around it. This much of the own loop is the water between them. */
const BETWEEN_WAVES: Partial<Record<Name, number>> = { shore: 0.35, openSea: 0.35 };
/** Loudness of the light wind where nothing else can be heard, and beside birds, insects or water. */
const LIGHT_WIND = [0.7, 0.3] as const;
/** Average light of a map below which it is night, and from which on it is day. */
const NIGHT = 0.4;
const DAY = 0.7;
/** Seconds that animals are silent after an explosion, and for each unit of its power. */
const FRIGHT = 7;
const FRIGHT_BY_POWER = 6;
const LONGEST_FRIGHT = 40;
/** Mood of a single frog at the water when there is no choir. */
const LONE_FROG = 0.25;
/** Animals and water in the view, and a light wind. */
export class Nature {
    /** Whether the game itself plays a recording of the surroundings here. Then this is silent. */
    isCovered: () => boolean = () => false;
    private fright = 0;
    private lapping: Lapping;
    private loops: Record<Name, SoundLoop>;
    private originals: Partial<Record<Name, OriginalLoop>> = {};
    /** Single gusts of the game. `WeatherSound` has the wind between them, and everything that is stronger. */
    private lightWind?: OriginalLoop;
    private wanted = Object.fromEntries(NAMES.map((name) => [name, 0])) as Record<Name, number>;
    constructor(private tools: SoundTools) {
        this.lapping = new Lapping(tools);
        this.loops = Object.fromEntries(NAMES.map((name) => [name, new SoundLoop(name, tools)])) as Record<Name, SoundLoop>;
    }
    /** The recordings of the game go first, the own ones stand in for files that the player does not have. */
    connect(sound: GameSound | undefined): void {
        if (sound) {
            const { theater } = this.tools.ctx.source;
            const isTown = theater === TheaterType.Urban || theater === TheaterType.NewUrban;
            for (const [name, originals] of Object.entries({ ...ORIGINALS, ...(isTown && { birdsDay: TOWN_BIRDS }) })) {
                this.originals[name as Name] = new OriginalLoop(originals, sound);
            }
            this.lightWind = new OriginalLoop(theater === TheaterType.Snow ? COLD_WIND : PLAINS_WIND, sound);
        }
    }
    /** @param power As in `Blast` */
    frighten(power: number): void {
        this.fright = Math.min(LONGEST_FRIGHT, Math.max(this.fright, FRIGHT + FRIGHT_BY_POWER * power));
    }
    /** @param seconds Match time */
    update(seconds: number): void {
        this.fright = Math.max(0, this.fright - seconds);
        this.listenToAnimals();
        this.listenToWater();
        this.lapping.update(seconds, this.fright > 0 || this.tools.ctx.ground.isSnowy ? 0 : LONE_FROG + this.wanted.frogs);
        const isCovered = this.isCovered();
        for (const name of NAMES) {
            const isScared = this.fright > 0 && ANIMALS.has(name);
            const wanted = isCovered ? 0 : this.wanted[name];
            const fade = isScared ? FADE_SCARED : FADE;
            const isOriginal = !!this.originals[name]?.update(seconds, wanted, fade);
            this.loops[name].update(seconds, isOriginal ? wanted * (BETWEEN_WAVES[name] ?? 0) : wanted, fade);
        }
        this.lightWind?.update(seconds, isCovered ? 0 : this.listenToLightWind(), FADE);
    }
    /** The match is paused or out of sight. What goes through the desk fades out there. */
    hush(): void {
        Object.values(this.originals).forEach((original) => original.hush());
        this.lightWind?.hush();
    }
    stop(): void {
        NAMES.forEach((name) => {
            this.loops[name].stop();
            this.originals[name]?.stop();
        });
        this.lightWind?.stop();
    }
    private listenToAnimals(): void {
        const { wanted, fright, tools: { ctx: { ground, source: { theater }, weather: { kind, intensity, rain, snowfall, wetness, heat }, wind }, surroundings } } = this;
        const isAlive = fright <= 0 && !ground.isSnowy && theater !== TheaterType.Lunar && surroundings.snow < 0.2;
        const calm = isAlive ? (1 - ramp(Math.hypot(wind.x, wind.z), 150, 350)) * (1 - ramp(snowfall, 0, 0.15)) : 0;
        const day = ramp(surroundings.light, NIGHT, DAY);
        const trees = Math.sqrt(Math.min(1, surroundings.trees * 8));
        const water = ramp(surroundings.water + surroundings.beach, 0.01, 0.12);
        // A shower out of a bright sky does not silence them, and in the heat only the insects go on.
        const shower = kind === WeatherKind.SunShower ? intensity : 0;
        const noon = ramp(heat, 0.2, 0.6);
        wanted.birdsDay = calm * day * trees * (1 - ramp(rain, 0.02, 0.12)) * (1 - 0.8 * noon);
        // They are what tells a shower from a rain, so some also sing beyond the view.
        wanted.birdsRain = calm * day * (0.5 + 0.5 * trees) * Math.sqrt(shower) * ramp(rain + wetness, 0.05, 0.2);
        wanted.heatAir = isAlive ? noon * day * (0.45 + 0.55 * trees) : 0;
        wanted.crickets = calm * (1 - day) * (theater === TheaterType.Desert ? 0.7 : 0.4 + 0.6 * trees) * (1 - ramp(rain, 0.02, 0.12));
        wanted.frogs = calm * water * (1 - 0.6 * day) * ramp(wetness, 0.15, 0.4) * (1 - ramp(rain, 0.1, 0.25));
    }
    private listenToWater(): void {
        const { wanted, tools: { ctx: { wind, weather: { kind, intensity } }, surroundings: { water, beach } } } = this;
        // A frosty night is so still that the sea only laps.
        const stillness = kind === WeatherKind.Aurora ? intensity : 0;
        const waves = (0.75 + 0.45 * ramp(Math.hypot(wind.x, wind.z), 100, 500)) * (1 - 0.6 * stillness);
        const sea = ramp(water, 0.55, 0.95);
        const coast = ramp(beach, 0.004, 0.05) * ramp(water, 0.01, 0.12);
        wanted.openSea = sea * waves;
        wanted.shore = coast * (1 - 0.7 * sea) * waves;
        wanted.river = Math.max(0, 1 - 2 * coast) * (1 - sea) * ramp(water, 0.01, 0.2);
    }
    private listenToLightWind(): number {
        const { wanted, tools: { ctx: { wind, weather: { rain }, source: { theater } } } } = this;
        const speed = Math.hypot(wind.x, wind.z);
        const [alone, beside] = LIGHT_WIND;
        const level = alone + (beside - alone) * Math.min(1, Math.max(...Object.values(wanted)));
        return theater === TheaterType.Lunar ? 0 : level * ramp(speed, 15, 60) * (1 - ramp(speed, 110, 260)) * (1 - ramp(rain, 0.02, 0.12));
    }
}
