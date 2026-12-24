import { HealthLevel } from "@/game/gameobject/unit/HealthLevel";
import type { VfxWorld } from "../../core/VfxContext";
import type { Ruin } from "../../core/VfxSignals";
import type { Flow } from "../../terrain/paint/LandAir";
import { pickPlace, type Place } from "../../weather/places";
import { findHouse, findMachine, type Spot } from "../lookAround";
import { LoopSet } from "../LoopSet";
import { SoundLoop } from "../SoundLoop";
import type { SoundTools } from "../SoundTools";
import { ramp } from "../WeatherSound";
import type { LooseThings } from "./LooseThings";
import type { WindSides } from "./WindSides";
const NAMES = ["breezeGrass", "driftSand", "woodRoar"] as const;
/** Share of the view that sounds as if all of it was that way. */
const PLENTY = { grass: 0.4, sand: 0.35, trees: 0.3 } as const;
/** Seconds from silence to full loudness: gusts come fast. */
const FADE = 1.2;
/** Wind in which it sounds as in the recordings, and how much higher it gets with every gust. */
const USUAL_WIND = 520;
const HIGHER = 0.1;
/** Wind in which an empty shell begins to whistle, and in which it cannot whistle any louder. */
const WHISTLE = [300, 900] as const;
/** Pixels outside of the view up to which it is heard. */
const REACH = 200;
/** Seconds its side and its pitch take to follow. */
const FOLLOW = 0.4;
/** Wrecks that are remembered. */
const MOST_WRECKS = 8;
/** Wrecks and ruins are looked up so often, their wind in every frame. */
const LOOK_SECONDS = 0.7;
/** Middle of a wreck and of the walls of a ruin over the ground. */
const HOLLOW = 40;
/** World units above the ground, as high as grass and small things stand, and wind that is a storm there. */
const LOW = 16;
const STORM = 1650;
/** Wind that begins to move loose things, places per second that are looked at, and how much stronger than usual a gust has to be there. */
const LOOSENING = [200, 800] as const;
const LOOKS = 1.6;
const GUST = 1.12;
/** How often it is a mast or a flag, a house or a vehicle in the view, if there is one: what sticks out into the wind is heard first. */
const AT_POLES = 0.2;
const AT_HOUSES = 0.45;
const AT_ARMOUR = 0.2;
interface Wreck extends Spot {
    ruin: Ruin;
    /** What still falls from the sky makes other sounds. */
    isLying: boolean;
}
/** The wind at the places in the view: grass and sand that hiss, a wood that roars, wrecks and ruins that whistle, and what a gust stirs just where it is. */
export class WindPlaces {
    scan?: VfxWorld["scan"];
    private readonly loops: LoopSet<(typeof NAMES)[number]>;
    private readonly whistle: SoundLoop;
    private readonly wrecks: Wreck[] = [];
    private readonly ruins: Spot[] = [];
    private readonly flow: Flow = { x: 0, y: 0, z: 0 };
    private look = 0;
    private side = 0;
    private rate = 1;
    constructor(private tools: SoundTools, private things: LooseThings) {
        this.loops = new LoopSet(NAMES, tools, FADE, ["breezeGrass"]);
        this.whistle = new SoundLoop("wreckWhistle", tools);
    }
    /** A vehicle or an aircraft becomes a wreck. */
    addWreck(ruin: Ruin): void {
        const { wrecks } = this;
        if (wrecks.length >= MOST_WRECKS) {
            wrecks.shift();
        }
        wrecks.push({ x: ruin.x, y: ruin.y, z: ruin.z, ruin, isLying: false });
    }
    /** @param seconds Match time, @param isOn False without weather */
    update(seconds: number, realSeconds: number, { pan, share, usual }: WindSides, isOn: boolean): void {
        const { loops, loops: { wanted }, tools: { surroundings: { grass, sand, trees }, ctx: { wind, weather: { wetness } } } } = this;
        const speed = isOn ? Math.hypot(wind.x, wind.z) : 0, low = speed * share;
        wanted.breezeGrass = ramp(low, 60, 420) * (1 - 0.5 * ramp(low, 620, 1100)) * Math.sqrt(Math.min(1, grass / PLENTY.grass));
        wanted.driftSand = ramp(low, 260, 800) * Math.sqrt(Math.min(1, sand / PLENTY.sand)) * (1 - wetness);
        wanted.woodRoar = ramp(speed, 450, 950) * Math.sqrt(Math.min(1, trees / PLENTY.trees));
        loops.rate = 1 + HIGHER * Math.max(-1, Math.min(1, speed / USUAL_WIND - 1));
        loops.pan = pan;
        loops.update(realSeconds);
        this.blowOverShells(seconds, realSeconds, speed);
        if (speed > LOOSENING[0] && this.tools.ctx.random.chance(LOOKS * ramp(speed, ...LOOSENING) * seconds)) {
            this.stir(usual * GUST);
        }
    }
    stop(): void {
        this.loops.stop();
        this.whistle.stop();
    }
    /** The one that whistles loudest is heard, with the wind that blows right there. */
    private blowOverShells(seconds: number, realSeconds: number, speed: number): void {
        const { wrecks, ruins, whistle, tools: { listener } } = this;
        let loudest = 0, side = 0, fastest = 0;
        const isWindy = speed > WHISTLE[0] * 0.8;
        if ((isWindy || wrecks.length) && (this.look -= seconds) <= 0) {
            this.look = LOOK_SECONDS;
            this.findWrecks();
            this.findRuins();
        }
        if (isWindy) {
            for (let i = 0; i < wrecks.length + ruins.length; i++) {
                const { x, y, z } = i < wrecks.length ? wrecks[i] : ruins[i - wrecks.length], near = listener.getNearness(x, y, z, REACH);
                if (near && (i >= wrecks.length || wrecks[i].isLying)) {
                    const there = this.getWind(x, y + HOLLOW, z), loudness = near * ramp(there, ...WHISTLE);
                    if (loudness > loudest) {
                        loudest = loudness;
                        fastest = there;
                        side = listener.getPan(x, z);
                    }
                }
            }
        }
        if (loudest) {
            const follow = whistle.isPlaying ? 1 - Math.exp(-realSeconds / FOLLOW) : 1;
            this.side += (side - this.side) * follow;
            this.rate += (0.86 + 0.24 * ramp(fastest, ...WHISTLE) - this.rate) * follow;
        }
        if (loudest || whistle.isPlaying) {
            whistle.update(realSeconds, loudest, FADE, this.side, this.rate);
        }
    }
    /** They slide, roll and burn out. What is in pieces does not whistle any more. */
    private findWrecks(): void {
        const { wrecks } = this;
        for (let i = wrecks.length - 1; i >= 0; i--) {
            const wreck = wrecks[i], { ruin } = wreck, place = ruin.locate?.(0, 0, 0);
            if (place) {
                wreck.x = place.x;
                wreck.y = place.y;
                wreck.z = place.z;
                wreck.isLying = !ruin.isFalling?.();
            }
            else {
                wrecks.splice(i, 1);
            }
        }
    }
    private findRuins(): void {
        const { ruins, scan } = this;
        ruins.length = 0;
        for (const building of scan?.buildings ?? []) {
            if (building.isSpawned && building.healthTrait?.level === HealthLevel.Red) {
                ruins.push(building.position.worldPosition);
            }
        }
    }
    /** What lies loose answers while the gust runs over it, and not all over the view. Nothing moves where the wind does not get to. */
    private stir(gust: number): void {
        const { things, tools: { ctx: { ground, air } } } = this, { x, z } = this.pickSpot();
        if (air.openAt(x, z) < gust) {
            return;
        }
        const there = this.getWind(x, Math.max(ground.mapY(x, z), ground.roofY(x, z)) + LOW, z);
        if (there > LOOSENING[0]) {
            things.stir(x, z, there / STORM);
        }
    }
    private pickSpot(): Place {
        const { scan, things, tools: { ctx, ctx: { view, random } } } = this;
        const place = random.chance(AT_POLES) ? things.pickPole() : random.chance(AT_HOUSES) ? findHouse(ctx, scan) : random.chance(AT_ARMOUR) ? findMachine(ctx, scan) : undefined;
        return place ?? pickPlace(view, random, 1);
    }
    private getWind(x: number, y: number, z: number): number {
        const { flow } = this;
        this.tools.ctx.air.at(x, y, z, flow);
        return Math.hypot(flow.x, flow.z);
    }
}
