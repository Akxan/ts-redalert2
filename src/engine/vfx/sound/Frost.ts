import type { VfxWorld } from "../core/VfxContext";
import type { Underfoot } from "../core/Underfoot";
import type { Blast } from "../core/VfxSignals";
import { WeatherKind } from "../WeatherInfo";
import { pickPlace } from "../weather/places";
import type { SingleName } from "./levels";
import { findHouse } from "./lookAround";
import { LoopSet } from "./LoopSet";
import type { SoundTools } from "./SoundTools";
import { ramp } from "./WeatherSound";
const NAMES = ["iceRain", "coldNight"] as const;
/** Thickness from which on ice hangs down and carries weight. */
const THICK = 0.35;
/** Even a thin skin of ice breaks when a shell goes off on it. */
const THIN = 0.12;
/** What an explosion or a bough that carries too much brings down at once. */
const SUDDEN: readonly SingleName[] = ["icicleShatter", "iceCrack", "iceBreak", "boughBreak"];
/** Per second with thick ice: groans of the cover, icicles that fall by themselves. Wind breaks more of them. */
const GROANS = 0.05;
const FALLS = 0.035;
const FALLS_IN_WIND = 0.1;
/** Seconds between two trunks that burst in a clear cold night. */
const BURSTS = [22, 60] as const;
/** An icicle hangs that high and takes that long to the ground. */
const EAVES = 130;
const FALL = [0.3, 0.6] as const;
/** World units around an explosion of power 1 in which all icicles come down. */
const WAVE = 900;
/** Thickness from which on ice carries, and what becomes of soft and wet ground then. */
const FROZEN = 0.4;
const HARDENED: Partial<Record<Underfoot, Underfoot>> = { mud: "earth", puddle: "rock" };
export function freeze(on: Underfoot, ice: number): Underfoot {
    return (ice > FROZEN && HARDENED[on]) || on;
}
/** Freezing rain, the ice it leaves, and the silence of a frosty night. */
export class Frost {
    readonly loops: LoopSet<(typeof NAMES)[number]>;
    scan?: VfxWorld["scan"];
    private pause: number = BURSTS[0];
    private isPrepared = false;
    constructor(private tools: SoundTools) {
        this.loops = new LoopSet(NAMES, tools, 3);
    }
    listen(seconds: number): void {
        const { voices, ctx: { random, wind, weather: { kind, intensity, rain, ice } } } = this.tools;
        const { wanted } = this.loops;
        const isFreezing = kind === WeatherKind.FreezingRain;
        const calm = 1 - ramp(Math.hypot(wind.x, wind.z), 110, 260);
        wanted.iceRain = Math.sqrt(Math.min(1, 2.5 * rain)) * (isFreezing ? 0.5 + 0.5 * ice : ice);
        wanted.coldNight = kind === WeatherKind.Aurora ? intensity * calm : 0;
        const isThick = ice > THICK;
        if (isThick && !this.isPrepared) {
            SUDDEN.forEach((name) => voices.prepare(name));
        }
        this.isPrepared = isThick;
        if (isThick) {
            if (random.chance(GROANS * ice * seconds)) {
                this.groan(ice);
            }
            if (random.chance((FALLS + FALLS_IN_WIND * (1 - calm)) * seconds)) {
                this.dropIcicle(random.range(0.5, 1));
            }
        }
        if (kind === WeatherKind.Aurora && (this.pause -= seconds) <= 0) {
            this.pause = random.range(...BURSTS);
            voices.request("frostCrack", random.range(0.5, 1) * intensity, random.spread(0.6));
        }
    }
    /** The wave of an explosion takes the icicles down. */
    blast({ x, y, z, power }: Blast): void {
        const { voices, ctx: { random, ground, weather: { ice } } } = this.tools;
        if (ice < THIN) {
            return;
        }
        voices.play(power > 0.5 ? "iceBreak" : "iceCrack", { x, y, z }, Math.min(1.1, 0.45 + 0.3 * power) * Math.min(1, 0.4 + ice), { delay: random.range(0.03, 0.08), pitch: 1.25 - 0.3 * ice });
        if (ice < THICK) {
            return;
        }
        const reach = WAVE * Math.min(2, power);
        const place = { x: x + random.spread(reach), y, z: z + random.spread(reach) };
        if (ground.hasRoof(place.x, place.z)) {
            voices.play("icicleShatter", place, Math.min(1.2, 0.6 + 0.3 * power) * ice, { delay: random.range(0.15, 0.6) });
        }
    }
    private dropIcicle(loudness: number): void {
        const { voices, ctx, ctx: { random } } = this.tools;
        const house = findHouse(ctx, this.scan);
        if (house) {
            voices.play("icicleSnap", { ...house, y: house.y + EAVES }, loudness);
            voices.play("icicleShatter", house, loudness, { delay: random.range(...FALL) });
        }
    }
    /** Frozen puddles and ponds, else the skin of ice on the ground. */
    private groan(ice: number): void {
        const { voices, surroundings: { puddles, water }, ctx: { view, random, ground } } = this.tools;
        const { x, z } = pickPlace(view, random, 0.9);
        voices.play("iceGroan", { x, y: ground.groundY(x, z), z }, ice * (puddles + water > 0.02 ? 1 : 0.5) * random.range(0.5, 1));
    }
}
