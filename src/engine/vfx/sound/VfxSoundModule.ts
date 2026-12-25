import { TheaterType } from "@/engine/TheaterType";
import { EventType } from "@/game/event/EventType";
import { EffectsQuality, type QualityProfile, type QualityTier } from "@/performance/quality/VisualQuality";
import type { Signal } from "../core/Signal";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { Bodies } from "./Bodies";
import { viewFrame } from "../core/ViewFrame";
import { AirSound } from "./air/AirSound";
import { Blows } from "./Blows";
import { EnergySound } from "./EnergySound";
import { isWeatherOn } from "../WeatherInfo";
import { Conduction } from "./Conduction";
import { Fires } from "./Fires";
import { Fallout } from "./Fallout";
import { Gusts } from "./Gusts";
import { HitSounds } from "./hits/HitSounds";
import { HordeSound } from "./horde/HordeSound";
import { Impacts } from "./Impacts";
import { IronSound } from "./IronSound";
import type { SingleName } from "./levels";
import { VERSION } from "./library";
import { Listener } from "./Listener";
import { Masking } from "./Masking";
import { Nature } from "./Nature";
import { OreSound } from "./OreSound";
import { RareWeather } from "./RareWeather";
import { RockSound } from "./rock/RockSound";
import { RollingSound } from "./RollingSound";
import { downloadFrom, SoundBank } from "./SoundBank";
import { SoundDesk, type AudioOutput } from "./SoundDesk";
import type { SoundTools } from "./SoundTools";
import { Steps } from "./Steps";
import { isTree, Surroundings } from "./Surroundings";
import { Thunder } from "./Thunder";
import { Trees } from "./Trees";
import { Voices } from "./Voices";
import { WeatherSound } from "./WeatherSound";
/** Kept from match to match, nothing has to be loaded twice. */
const sharedBank = new SoundBank(downloadFrom("/res/sound/", VERSION));
/** Milliseconds without a frame after which the tab must have been in the background, where the match goes on. */
const BACKGROUND = 1500;
/** Seconds after which the match has settled and sounds that will surely be needed are loaded. */
const PRELOAD_DELAY = 3;
const LIKELY: readonly SingleName[] = [
    "stepPaved", "stepRock", "brassOnStone", "brassOnSoil", "magazineClick", "breechClack", "stoneSmall", "metalPlate", "metalPipe", "metalSoft", "flesh",
    "bulletLight", "bulletHard", "fallSoft", "helmetRing", "whipCrack", "airPush", "airPull",
];
const LIKELY_ON_SNOW: readonly SingleName[] = ["stepSnow", "snowPuff", ...LIKELY];
const LIKELY_ON_SAND: readonly SingleName[] = ["stepSand", "sandPuff", ...LIKELY];
const LIKELY_ON_GRASS: readonly SingleName[] = ["stepGrass", "stepEarth", ...LIKELY];
interface Limits {
    /** Single sounds at the same time. */
    voices: number;
    /** Loops of weather and nature at the same time. */
    beds: number;
    /** Loops of tracks and wheels. */
    grounds: number;
    /** Recordings of each kind. */
    variety: number;
    /** Megabytes of decoded sounds. */
    room: number;
}
const LIMITS: Record<QualityTier, Limits> = {
    [EffectsQuality.Minimal]: { voices: 5, beds: 3, grounds: 1, variety: 3, room: 32 },
    [EffectsQuality.Low]: { voices: 8, beds: 4, grounds: 1, variety: 3, room: 48 },
    [EffectsQuality.Medium]: { voices: 12, beds: 6, grounds: 2, variety: 5, room: 80 },
    [EffectsQuality.High]: { voices: 18, beds: 8, grounds: 3, variety: Infinity, room: 112 },
    [EffectsQuality.Ultra]: { voices: 24, beds: 10, grounds: 4, variety: Infinity, room: 128 },
};
/**
 * The sounds of what the effects show and the game has no recordings for: weather, steps, tracks, hits, falling pieces, fire, water, nature.
 * They stay below the sounds of the game.
 */
export class VfxSoundModule implements VfxModule {
    readonly name = "sound";
    private desk: SoundDesk;
    private tools!: SoundTools & { surroundings: Surroundings };
    private weather!: WeatherSound;
    private rare!: RareWeather;
    private gusts!: Gusts;
    private thunder!: Thunder;
    private steps!: Steps;
    private rolling!: RollingSound;
    private impacts!: Impacts;
    private blows!: Blows;
    private bodies!: Bodies;
    private rock!: RockSound;
    private hits!: HitSounds;
    private trees!: Trees;
    private fires!: Fires;
    private fallout!: Fallout;
    private nature!: Nature;
    private iron!: IronSound;
    private energy!: EnergySound;
    private conduction!: Conduction;
    private ore!: OreSound;
    private air!: AirSound;
    private horde!: HordeSound;
    private lastUpdate = 0;
    private preloadDelay = PRELOAD_DELAY;
    private isOver = false;
    /** @param audio Replaces the audio system of the match, for the lab and tests */
    constructor(audio?: AudioOutput, private bank: SoundBank = sharedBank) {
        this.desk = new SoundDesk(audio);
    }
    init(ctx: VfxContext): void {
        const { desk, bank } = this;
        const listener = new Listener(ctx.view);
        const voices = new Voices(desk, bank, listener, ctx.random);
        const tools = (this.tools = { ctx, desk, bank, voices, listener, masking: new Masking(), surroundings: new Surroundings(ctx, listener) });
        this.weather = new WeatherSound(tools);
        this.rare = new RareWeather(tools);
        this.trees = new Trees(tools);
        this.gusts = new Gusts(tools, this.trees);
        this.thunder = new Thunder(tools);
        this.steps = new Steps(tools);
        this.rolling = new RollingSound(tools);
        this.impacts = new Impacts(tools);
        this.blows = new Blows(tools);
        this.bodies = new Bodies(tools);
        this.rock = new RockSound(tools);
        this.hits = new HitSounds(tools, this.impacts);
        this.fires = new Fires(tools);
        this.fallout = new Fallout(tools);
        this.nature = new Nature(tools);
        this.iron = new IronSound(tools);
        this.energy = new EnergySound(tools);
        this.conduction = new Conduction(tools);
        this.ore = new OreSound(tools);
        this.air = new AirSound(tools);
        this.horde = new HordeSound(tools);
        this.onQualityChange(ctx.quality);
        this.listen();
        globalThis.document?.addEventListener("visibilitychange", this.handleVisibility);
    }
    connect(world: VfxWorld): void {
        const { listener } = this.tools;
        this.desk.connect(world.sound?.audioSystem);
        this.rare.connect(world);
        this.conduction.connect(world);
        this.air.connect(world);
        this.horde.connect(world);
        if (world.worldSound) {
            world.worldSound.throughAir = ({ x, z }: { x: number; z: number }) => this.air.getWay(x, z);
            world.onDispose(() => world.worldSound.throughAir = undefined);
        }
        listener.isRevealed = world.isRevealed;
        this.nature.connect(world.sound);
        this.nature.isCovered = () => !!world.worldSound?.hasAmbience;
        world.on(EventType.ObjectDestroy, ({ target }) => {
            if (isTree(target)) {
                this.hits.downfalls.fell(target.position.worldPosition);
            }
        });
    }
    update({ dt, realDt }: VfxFrame): void {
        const { desk, tools: { voices, surroundings, masking } } = this;
        const now = performance.now();
        if (now - this.lastUpdate > BACKGROUND) {
            voices.clear();
            this.conduction.clear();
            this.hits.clear();
            this.horde.clear();
        }
        this.lastUpdate = now;
        const isPaused = dt === 0;
        desk.update(realDt, !isPaused);
        if (!desk.context || isPaused) {
            this.nature.hush();
            return;
        }
        this.preload(realDt);
        surroundings.update(realDt);
        masking.update();
        if (this.hasWeather) {
            this.gusts.update(dt);
            this.thunder.update(dt);
        }
        this.weather.windPan = this.rare.windPan = this.air.windPan;
        this.weather.windWave = this.air.windWave;
        this.weather.windShare = this.air.windShare;
        this.weather.update(realDt);
        this.rare.update(dt, realDt, this.hasWeather);
        this.air.update(dt, realDt, this.hasWeather);
        this.horde.update(dt, realDt);
        if (this.air.isStartling || this.horde.isStartling) {
            this.nature.frighten(0);
        }
        this.steps.update(dt);
        this.impacts.update(dt);
        this.blows.update(dt);
        this.hits.update(dt);
        this.fires.update(dt);
        this.fallout.update(dt);
        this.nature.update(dt);
        this.iron.update(dt);
        this.energy.update(dt);
        this.conduction.update(dt, realDt);
        this.rolling.update(realDt);
        this.ore.update(realDt);
        voices.update(realDt);
    }
    onQualityChange({ tier }: QualityProfile): void {
        const { voices, beds, grounds, variety, room } = LIMITS[tier];
        Object.assign(this.tools.voices, { limit: voices, variety });
        this.tools.masking.limit = beds;
        this.rolling.limit = this.air.limit = grounds;
        this.bank.room = room * 1e6;
        this.bank.isMono = tier <= EffectsQuality.Low;
    }
    dispose(): void {
        this.isOver = true;
        globalThis.document?.removeEventListener("visibilitychange", this.handleVisibility);
        this.tools?.voices.stop();
        [this.weather, this.rare, this.rolling, this.ore, this.fires, this.fallout, this.nature, this.iron, this.energy, this.air, this.horde].forEach((loops) => loops?.stop());
        this.desk.dispose();
    }
    private listen(): void {
        const { signals } = this.tools.ctx;
        this.hear(signals.step, (step) => this.steps.add(step));
        this.hear(signals.roll, (rolling) => this.rolling.add(rolling));
        this.hear(signals.clatter, (clatter) => this.rare.clatter(clatter) || this.hits.clatter(clatter) || this.impacts.clatter(clatter));
        this.hear(signals.splash, (splash) => this.hits.splash(splash));
        this.hear(signals.reload, ({ x, y, z, heavy }) => this.impacts.reload(x, y, z, heavy));
        this.hear(signals.strike, (strike) => this.hits.strike(strike) || this.blows.strike(strike));
        this.hear(signals.body, (noise) => this.bodies.hear(noise));
        this.hear(signals.shot, (shot) => this.hits.shot(shot));
        this.hear(signals.downfall, (fall) => this.hits.downfalls.begin(fall));
        this.hear(signals.creak, (creak) => this.hits.downfalls.creak(creak, creak.size, creak.fabric));
        this.hear(signals.mend, (work) => this.hits.mend(work));
        this.hear(signals.rock, (note) => this.rock.note(note));
        this.hear(signals.jolt, (jolt) => this.blows.jolt(jolt));
        this.hear(signals.ore, (event) => this.ore.hear(event));
        this.hear(signals.farAction, (action) => this.blows.farAction(action));
        this.hear(signals.iron, (iron) => this.iron.play(iron));
        this.hear(signals.sputter, (spark) => this.conduction.sputter(spark));
        this.hear(signals.fire, ({ x, y, z, seconds, size }) => this.fires.burn(x, y, z, seconds, size));
        this.hear(signals.corrode, ({ x, y, z, strength }) => this.fallout.corrode(x, y, z, strength));
        this.hear(signals.energy, (noise) => this.energy.play(noise));
        this.hear(signals.shock, (gun) => this.air.shoot(gun, gun.strength));
        this.hear(signals.launch, (rocket) => this.air.launch(rocket, rocket.strength));
        this.hear(signals.ruin, (ruin) => this.air.ruin(ruin));
        this.hear(signals.lightning, ({ x, z, strength, isMade }) => {
            if (this.hasWeather || isMade) {
                this.thunder.strike(x, z, strength);
            }
        });
        this.hear(signals.blast, (blast) => {
            this.impacts.blast(blast);
            this.hits.blast(blast);
            this.fires.blast(blast);
            this.air.blast(blast);
            if (!viewFrame.isSolid) {
                this.trees.shake(blast.x, blast.z, blast.power);
            }
            this.nature.frighten(blast.power);
            this.rare.blast(blast);
        });
    }
    /**
     * Without audio nothing may pile up and come out at once when it starts, and nothing at all after the end.
     * A gun that hits itself sends places that are no numbers: the browser refuses such a pitch, and that would silence the whole match.
     */
    private hear<T extends object>(signal: Signal<T>, handler: (message: T) => void): void {
        signal.on((message) => {
            if (this.desk.context && !this.isOver && !Object.values(message).some(Number.isNaN)) {
                handler(message);
            }
        });
    }
    /** What will surely be needed. Everything else is loaded when it is heard for the first time. */
    private preload(seconds: number): void {
        if (this.preloadDelay > 0 && (this.preloadDelay -= seconds) <= 0) {
            const { voices, ctx: { source: { theater } } } = this.tools;
            const names = theater === TheaterType.Snow ? LIKELY_ON_SNOW : theater === TheaterType.Desert ? LIKELY_ON_SAND : LIKELY_ON_GRASS;
            names.forEach((name) => voices.prepare(name));
        }
    }
    private get hasWeather(): boolean {
        return isWeatherOn(this.tools.ctx.source);
    }
    /** No frames come from a hidden tab, so nothing else would end the loops. */
    private handleVisibility = (): void => {
        if (document.hidden) {
            this.desk.mute();
            this.nature.hush();
        }
    };
}
