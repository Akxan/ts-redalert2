import { TheaterType } from "@/engine/TheaterType";
import type { VfxWorld } from "../core/VfxContext";
import { WeatherKind } from "../WeatherInfo";
import type { SingleName } from "./levels";
import { findHouse, findTree, getDistance, type Spot } from "./lookAround";
import { LoopSet } from "./LoopSet";
import type { SoundTools } from "./SoundTools";
import { ramp } from "./WeatherSound";
const NAMES = ["windGale", "windWires", "snowDrift", "deepWaves"] as const;
/** Share of the view that sounds as if all of it was built up, and masts in the view that carry as many wires. */
const TOWN = 0.2;
const POWER_LINE = 4;
/** Wind in which it roars and sings as deep as in the recordings. It gets higher with every gust. */
const USUAL_WIND = 900;
const HIGHER = 0.16;
/** Wind that a tornado close to the middle of the view adds, and the tiles in which it does. */
const PULL = 900;
const PULL_REACH = [6, 18] as const;
/** Things that rattle, creak and flap per second in a full gale, and how many more while a gust sets in. */
const RATTLES = 0.8;
const GUST_RATTLES = 5;
/** Share of them that moves between the gusts. */
const BETWEEN = 0.3;
/** Seconds the ear takes to get used to a wind. */
const HABIT = 2;
/** What must not come late, and the strength in which it is loaded. */
const SUDDEN: readonly SingleName[] = ["gustGale", "shutterBang", "boughBreak"];
const RISING = 0.3;
/** What the wind shakes at a building. */
const LOOSE: readonly SingleName[] = ["clothFlap", "sheetRattle", "clothFlap", "sheetRattle", "shutterBang"];
const AT_HOUSES = 0.6;
/** Strength from which boughs break, how often a tree that is shaken loses one, and how often only its leaves are heard. */
const BREAKING = 0.5;
const BREAKAGE = 0.2;
const RUSTLING = 0.35;
/** Height of a crown and of a roof over the ground. */
const ALOFT = 90;
/** Ice that holds fast what hangs loose at the houses. */
const STUCK = 0.3;
/** Wind that is stronger than any rain needs, with or without snow: it roars, sings in the wires and shakes what hangs loose. */
export class Gale {
    readonly loops: LoopSet<(typeof NAMES)[number]>;
    scan?: VfxWorld["scan"];
    masts: readonly Spot[] = [];
    /** Strength the ear is used to. */
    private usual = 0;
    private isPrepared = false;
    constructor(private tools: SoundTools) {
        this.loops = new LoopSet(NAMES, tools, 1.2, ["windWires", "deepWaves"]);
    }
    listen(seconds: number): void {
        const { loops, loops: { wanted }, tools: { voices, ctx: { random, wind, weather: { kind, gale, snowfall } } } } = this;
        const pull = this.getPull();
        const speed = Math.hypot(wind.x, wind.z) + PULL * pull;
        const snow = ramp(snowfall, 0.45, 0.8);
        // Sand and snow have sounds of their own and swallow a part of the roar.
        const share = kind === WeatherKind.Sand ? 0.3 : 1 - 0.4 * snow;
        wanted.windGale = ramp(speed, 620, 1150) * share;
        const singing = ramp(speed, 620, 1050);
        wanted.windWires = singing && singing * (0.25 + 0.75 * Math.sqrt(this.getEdges()));
        wanted.snowDrift = ramp(speed, 330, 820) * snow;
        wanted.deepWaves = ramp(speed, 620, 1100) * (0.6 + 0.4 * snow);
        loops.rate = 1 + HIGHER * Math.max(-1, Math.min(1, speed / USUAL_WIND - 1));
        voices.haze = snow;
        const force = Math.max(gale, pull);
        const isRising = force > RISING;
        if (isRising && !this.isPrepared) {
            SUDDEN.forEach((name) => voices.prepare(name));
        }
        this.isPrepared = isRising;
        const rise = Math.max(0, force - this.usual);
        this.usual += (force - this.usual) * (1 - Math.exp(-seconds / HABIT));
        if (force > 0 && random.chance((RATTLES * force + GUST_RATTLES * rise) * seconds)) {
            this.shake(force);
        }
    }
    /** 0 to 1, how much there is around which the wind sings. */
    private getEdges(): number {
        const { surroundings, ctx: { view } } = this.tools;
        const masts = this.masts.filter(({ x, y, z }) => view.contains(x, y, z, 0)).length;
        return Math.min(1, surroundings.roofs / TOWN + masts / POWER_LINE);
    }
    /** One of the things in the view that the wind can move. */
    private shake(force: number): void {
        const { voices, ctx, ctx: { random, weather } } = this.tools;
        const house = weather.ice < STUCK && random.chance(AT_HOUSES) ? findHouse(ctx, this.scan) : undefined;
        const place = house ?? findTree(ctx);
        // Things along the way of a gust answer one after the other.
        if (!place || !random.chance(BETWEEN + (weather.gustAt?.(place.x, place.z) ?? 1))) {
            return;
        }
        const loudness = (0.35 + 0.65 * force) * random.range(0.6, 1.1);
        const aloft = { ...place, y: place.y + ALOFT };
        if (house) {
            voices.play(random.pick(LOOSE), aloft, loudness, { delay: random.range(0, 0.3) });
        }
        else if (random.chance(RUSTLING) && this.hasLeaves(place)) {
            voices.play("leafSwirl", place, loudness);
        }
        else {
            voices.play(force > BREAKING && random.chance(BREAKAGE * force) ? "boughBreak" : "treeCreak", aloft, loudness);
        }
    }
    /** Not in the winter, where they lie under the snow. */
    private hasLeaves({ x, z }: { x: number; z: number }): boolean {
        const { ctx: { ground, terrain, source: { theater } }, surroundings } = this.tools;
        return theater !== TheaterType.Snow && surroundings.snow < 0.3 && terrain.waterAt(x, z) <= 0 && !ground.isWater(x, z);
    }
    /** 0 to 1, how much of the air that runs to a tornado passes the middle of the view. */
    private getPull(): number {
        const { ctx, ctx: { weather: { whirl } } } = this.tools;
        return whirl ? whirl.strength * (1 - ramp(getDistance(ctx, whirl.x, whirl.z), ...PULL_REACH)) : 0;
    }
}
