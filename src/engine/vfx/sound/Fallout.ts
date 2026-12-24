import { Coords } from "@/game/Coords";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { landPoison } from "../terrain/paint/LandPoison";
import { pickPlace, toPlace } from "../weather/places";
import type { LoopName } from "./levels";
import { SoundLoop } from "./SoundLoop";
import type { SoundTools } from "./SoundTools";
import { ramp } from "./WeatherSound";
const TILE = Coords.LEPTONS_PER_TILE;
/** Tiles from the middle of the view within which the counter notices something. */
const REACH = 14;
/** Seconds between two looks at the land, and in which what is heard follows them. */
const LOOK = 0.25;
const FOLLOW = 0.6;
/** Seconds from silence to full loudness: of the clicks, and of the ground. */
const FADE = 0.7;
const SLOW_FADE = 3;
type Counter = Extract<LoopName, "geigerSlow" | "geigerFast" | "geigerWild">;
/** Doses at which a counter sets in, is at its full loudness, gives way to the next one and falls silent. */
const COUNTERS: Record<Counter, readonly [number, number, number, number]> = {
    geigerSlow: [0.015, 0.07, 0.3, 0.55],
    geigerFast: [0.22, 0.45, 0.72, 0.95],
    geigerWild: [0.62, 0.92, 2, 3],
};
/** Pools that boil over, per second in the middle of the worst, and what rain adds to them. */
const FIZZES = 0.35;
const FIZZES_IN_RAIN = 1.6;
/** Light of the land from which on a pool lies there. */
const POOL = 0.35;
/** From this strength on it is no drop, but the whole land. */
const ERUPTION = 1;
/** Land that radiates: a counter that clicks faster the closer the middle of the view is to it, the hum of the ground, and what seethes in its cracks. */
export class Fallout {
    private readonly counters: Record<Counter, SoundLoop>;
    private readonly hum: SoundLoop;
    private readonly brew: SoundLoop;
    /** What the counter would show, 0 to 1, and the place from where most of it comes. */
    private dose = 0;
    private goal = 0;
    private readonly source = { x: 0, z: 0 };
    private pan = 0;
    private look = 0;
    constructor(private readonly tools: SoundTools) {
        const create = (name: LoopName) => new SoundLoop(name, tools);
        this.counters = { geigerSlow: create("geigerSlow"), geigerFast: create("geigerFast"), geigerWild: create("geigerWild") };
        this.hum = create("radiationHum");
        this.brew = create("radiationBrew");
    }
    /** Radiation eats into something. @param strength As in the signal */
    corrode(x: number, y: number, z: number, strength: number): void {
        const { voices, ctx: { random } } = this.tools;
        voices.play(strength >= ERUPTION ? "acidErupt" : "acidFizz", { x, y, z }, strength >= ERUPTION ? 1 : strength * random.range(0.7, 1.1));
    }
    /** @param seconds Match time */
    update(seconds: number): void {
        const { ctx: { view, quality }, listener } = this.tools;
        this.look -= seconds;
        if (this.look <= 0) {
            this.look = LOOK;
            this.measure();
        }
        if (!this.goal && this.dose < 0.001) {
            this.dose = 0;
            // Most of the time there is nothing, and then nothing plays.
            if (!this.isPlaying) {
                return;
            }
        }
        this.dose += (this.goal - this.dose) * (1 - Math.exp(-seconds / FOLLOW));
        const { dose, source, counters } = this, loudness = Math.min(1, view.zoom);
        if (this.goal) {
            this.pan += (listener.getPan(source.x, source.z) * 0.6 - this.pan) * (1 - Math.exp(-seconds / FOLLOW));
        }
        for (const name in counters) {
            const [silent, full, next, over] = COUNTERS[name as Counter];
            counters[name as Counter].update(seconds, loudness * ramp(dose, silent, full) * (1 - ramp(dose, next, over)), FADE, this.pan);
        }
        this.hum.update(seconds, loudness * ramp(dose, 0.03, 0.6), SLOW_FADE, this.pan * 0.5);
        // Weak devices have room for a few loops only, and the counter says more.
        this.brew.update(seconds, quality.tier > EffectsQuality.Low ? loudness * ramp(dose, 0.2, 0.9) : 0, SLOW_FADE, this.pan);
        this.boil(seconds);
    }
    stop(): void {
        this.loops.forEach((loop) => loop.stop());
    }
    private get loops(): readonly SoundLoop[] {
        return [...Object.values(this.counters), this.hum, this.brew];
    }
    private get isPlaying(): boolean {
        const { counters: { geigerSlow, geigerFast, geigerWild }, hum, brew } = this;
        return geigerSlow.isPlaying || geigerFast.isPlaying || geigerWild.isPlaying || hum.isPlaying || brew.isPlaying;
    }
    /** What lies under the shroud stays secret. */
    private measure(): void {
        this.goal = 0;
        if (!landPoison.isHot) {
            return;
        }
        const { ctx: { view }, listener } = this.tools, center = toPlace(view.centerX, view.centerY);
        for (let dx = 1 - REACH; dx < REACH; dx++) {
            for (let dz = 1 - REACH; dz < REACH; dz++) {
                const x = center.x + dx * TILE, z = center.z + dz * TILE, glow = landPoison.glowAt(x, z);
                if (glow > this.goal) {
                    const dose = glow * Math.max(0, 1 - Math.hypot(dx, dz) / REACH) ** 1.4;
                    if (dose > this.goal && listener.isRevealed(x, z)) {
                        this.goal = dose;
                        Object.assign(this.source, { x, z });
                    }
                }
            }
        }
    }
    /** A pool boils over somewhere, and every drop of rain that falls into one hisses. */
    private boil(seconds: number): void {
        const { voices, ctx: { random, view, ground, weather: { rain } } } = this.tools;
        if (random.chance(this.dose * (FIZZES + FIZZES_IN_RAIN * rain) * seconds)) {
            const { x, z } = pickPlace(view, random, 0.9), glow = landPoison.glowAt(x, z);
            if (glow > POOL) {
                voices.play("acidFizz", { x, y: ground.groundY(x, z), z }, glow * random.range(0.35, 0.8));
            }
        }
    }
}
