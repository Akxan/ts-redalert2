import type { Rolling, Underfoot } from "../core/Underfoot";
import { freeze } from "./Frost";
import type { LoopName } from "./levels";
import { SoundLoop } from "./SoundLoop";
import type { SoundTools } from "./SoundTools";
/** Share of the messages from mud with which it lets go of a wheel. It always does when a vehicle gets going. */
const SQUELCH = 0.16;
/** Seconds without a message after which a unit stands still. */
const HOLD = 0.3;
/** Seconds to full loudness and back. A tank that stops for a moment to turn does not fall silent. */
const FADE_IN = 0.4;
const FADE_OUT = 0.9;
/** Pixels outside of the view. */
const REACH = 160;
/** World units per second of a usual tank. */
const USUAL_SPEED = 700;
/** Many tanks are louder than one, but only up to this. */
const LOUDEST = 1.7;
/** Seconds the common side and pitch take to follow. */
const FOLLOW = 0.25;
/** Speed from which on water splashes away from a wheel. */
const SPLASHING = 220;
/** Cosine of the turn between two messages that makes a track slide over the ground. */
const TURNING = Math.cos(0.42);
/** Which ground has a loop of its own. Water, wet roads and everything that is left are told below. */
const GROUNDS: Partial<Record<Underfoot, "Paved" | "Gravel" | "Sand" | "Wood" | "Snow" | "Mud">> = {
    paved: "Paved", metal: "Paved", rock: "Gravel", gravel: "Gravel", sand: "Sand", wood: "Wood", snow: "Snow", slush: "Snow", mud: "Mud",
};
/** Units that move less between two messages have no direction. */
const NUDGE = 12;
const WET_ROAD = 0.35;
/** Thickness from which on ice breaks under a unit with a noise. */
const GLAZE = 0.2;
/** Ways to move that break it. */
const BREAKING: ReadonlySet<Rolling["way"]> = new Set<Rolling["way"]>(["tracks", "wheels"]);
const WET: ReadonlySet<Underfoot> = new Set<Underfoot>(["water", "puddle"]);
const HARD: ReadonlySet<Underfoot> = new Set<Underfoot>(["paved", "rock", "metal", "wood"]);
interface Unit extends Rolling {
    age: number;
    isOnFrozenPuddle: boolean;
    dirX: number;
    dirZ: number;
}
/** All units that sound alike together. */
interface Choir {
    name: LoopName;
    loop: SoundLoop;
    /** Sums over the units. */
    power: number;
    side: number;
    pace: number;
    pan: number;
    rate: number;
}
/** What tracks, wheels, air cushions and hulls do to the ground and the water. The engine is a sound of the game. */
export class RollingSound {
    /** Different grounds that are heard at the same time. */
    limit = 4;
    private units = new Map<number, Unit>();
    private choirs = new Map<LoopName, Choir>();
    constructor(private tools: SoundTools) { }
    add(rolling: Rolling): void {
        const last = this.units.get(rolling.id);
        const { voices, ctx: { weather: { ice } } } = this.tools;
        const on = freeze(rolling.on, ice);
        const isOnFrozenPuddle = rolling.on === "puddle" && on !== "puddle";
        const unit: Unit = { ...rolling, on, isOnFrozenPuddle, age: 0, dirX: last?.dirX ?? 0, dirZ: last?.dirZ ?? 0 };
        if (isOnFrozenPuddle && last && !last.isOnFrozenPuddle && BREAKING.has(unit.way)) {
            voices.play("iceCrack", unit, 0.5 + 0.5 * unit.heft);
        }
        this.units.set(rolling.id, unit);
        if (last) {
            this.turn(unit, last);
        }
        this.enter(unit, last);
    }
    /** @param seconds Real seconds, the bus is silent in a paused match */
    update(seconds: number): void {
        const { choirs } = this;
        choirs.forEach((choir) => choir.power = choir.side = choir.pace = 0);
        for (const [id, unit] of this.units) {
            unit.age += seconds;
            if (unit.age > HOLD) {
                this.units.delete(id);
            }
            else {
                this.join(unit);
            }
        }
        const loudest = [...choirs.values()].sort((a, b) => b.power - a.power);
        loudest.forEach((choir, rank) => {
            const { power } = choir;
            const isHeard = power > 0 && rank < this.limit;
            if (power > 0) {
                const follow = choir.loop.isPlaying ? 1 - Math.exp(-seconds / FOLLOW) : 1;
                choir.pan += (choir.side / power - choir.pan) * follow;
                choir.rate += (0.8 + (0.32 * choir.pace) / power - choir.rate) * follow;
            }
            choir.loop.update(seconds, isHeard ? Math.min(LOUDEST, Math.sqrt(power)) : 0, isHeard ? FADE_IN : FADE_OUT, choir.pan, choir.rate);
        });
    }
    stop(): void {
        this.choirs.forEach(({ loop }) => loop.stop());
    }
    private join(unit: Unit): void {
        const { listener, ctx } = this.tools;
        const nearness = listener.getNearness(unit.x, unit.y, unit.z, REACH);
        if (nearness > 0) {
            const pace = Math.min(1.4, unit.speed / USUAL_SPEED);
            const power = Math.pow(nearness * Math.pow(pace, 0.7) * (0.5 + 0.5 * unit.heft), 2);
            const pan = listener.getPan(unit.x, unit.z);
            this.sing(this.getName(unit), power, pan, pace);
            const { ice } = ctx.weather;
            if (ice > GLAZE && BREAKING.has(unit.way) && unit.on !== "water" && unit.on !== "snow") {
                this.sing("rollIce", power * ice, pan, pace);
            }
        }
    }
    private sing(name: LoopName, power: number, pan: number, pace: number): void {
        const choir = this.getChoir(name);
        choir.power += power;
        choir.side += power * pan;
        choir.pace += power * pace;
    }
    private getChoir(name: LoopName): Choir {
        let choir = this.choirs.get(name);
        if (!choir) {
            choir = { name, loop: new SoundLoop(name, this.tools), power: 0, side: 0, pace: 0, pan: 0, rate: 1 };
            this.choirs.set(name, choir);
        }
        return choir;
    }
    private getName({ way, on }: Rolling): LoopName {
        const isWet = WET.has(on);
        if (way === "hull") {
            return "hullWater";
        }
        if (way === "hover") {
            return isWet ? "hoverWater" : "hoverGround";
        }
        if (way === "wheels" && HARD.has(on) && this.tools.ctx.weather.wetness > WET_ROAD) {
            return "wheelsWet";
        }
        return `${way}${isWet ? "Water" : GROUNDS[on] ?? "Earth"}`;
    }
    /** A heavy vehicle that turns drags its tracks sideways over a hard ground. */
    private turn(unit: Unit, last: Unit): void {
        const dx = unit.x - last.x;
        const dz = unit.z - last.z;
        const length = Math.hypot(dx, dz);
        if (length < NUDGE) {
            return;
        }
        const wasGoing = last.dirX || last.dirZ;
        unit.dirX = dx / length;
        unit.dirZ = dz / length;
        const { voices, ctx: { random } } = this.tools;
        if (wasGoing && unit.way === "tracks" && HARD.has(unit.on) && unit.dirX * last.dirX + unit.dirZ * last.dirZ < TURNING) {
            voices.play("trackSqueal", unit, 0.5 + 0.5 * unit.heft, { pitch: 1.1 - 0.15 * unit.heft, delay: random.next() * 0.1 });
        }
    }
    /** Water splashes away when somebody drives into it, and mud sticks to wheels. */
    private enter(unit: Unit, last: Unit | undefined): void {
        const { voices, ctx: { random } } = this.tools;
        const { way, on, speed, heft } = unit;
        if (way !== "tracks" && way !== "wheels") {
            return;
        }
        if (last && WET.has(on) && !WET.has(last.on) && speed > SPLASHING) {
            voices.play(way === "tracks" ? "splashTrack" : "splashWheel", unit, Math.min(1.3, speed / USUAL_SPEED) * (0.6 + 0.4 * heft));
        }
        if (on === "mud" && (!last || random.chance(SQUELCH))) {
            voices.play("squelch", unit, 0.5 + 0.5 * heft);
        }
    }
}
