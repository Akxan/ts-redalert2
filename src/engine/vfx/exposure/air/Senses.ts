import { airField, AirKind, type AirSource, type Flow } from "../../air/AirField";
import { getPressure, type Elements } from "../Elements";
import type { Feeling } from "./Feeling";
/** World units above the ground at which somebody feels the air. */
const BREAST = 62;
/** Pressure below which nobody notices that the air moves, and from which on he feels all of it. */
const UNNOTICED = 0.08;
const NOTICED = 0.16;
/** So much stronger than in the middle of the view the wind can be anywhere else, and its speed from which on it may be noticed there. */
const MOST_GUST = 1.95;
const LIGHT_WIND = 185;
/** Speed at which air comes down through the blades of a strong rotor. */
const DOWNWASH = 900;
/** Height of the blades above the ground at which nobody ducks yet, and on how much of the way down from there he does it more and more. */
const HIGH = 620;
const SINKING = 380;
/** Shorter blades are none: that is the cushion of a hovercraft or the pack of a jetpack trooper. */
const SHORTEST = 75;
/** How far around the blades people duck, in lengths of a blade, and how far a rotor is felt. */
const BELOW = 1.9;
const REACH = 5.2;
const MOST_ROTORS = 48;
const MOST_FIRES = 48;
/** World units per second of a wind that carries what stings. */
const STINGING = 600;
/** Speed of the air above a burning house, and radii of a fire at which one can hardly stand its heat. */
const HOUSE_FIRE = 700;
const TOO_HOT = 2.2;
/** Radius of an explosion whose flash blinds, seconds in which it goes out, and world units up to which it does. */
const BLINDING = 900;
const FLASH_SECONDS = 2.6;
const FLASH_REACH = 11000;
/** World units per second from which on something that passes is a jet or a rocket, radius from which on it is not just a shell, and up to where it is loud. */
const FAST = 700;
const THICK = 12;
const LOUD_REACH = 620;
/** Its engine is a rocket that rises if its nozzle is as wide as this and blows down as fast as this. How far one hears and feels its fire. */
const NOZZLE = 8;
const THRUST = 4000;
const START_REACH = 1250;
const FLAME = { radius: 110, power: 0.7 };
const MOST_PASSERS = 16;
/** The blades of a helicopter that turn right now. */
export interface Rotor {
    x: number;
    /** Of the blades. */
    y: number;
    z: number;
    radius: number;
    power: number;
}
interface Glow {
    x: number;
    y: number;
    z: number;
    radius: number;
    /** 1 = a burning house. */
    power: number;
}
interface Passer {
    x: number;
    y: number;
    z: number;
    /** Where it flies, of unit length. Both 0 for a rocket that starts. */
    dirX: number;
    dirZ: number;
    /** World units up to which it is loud. */
    reach: number;
}
const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** What living things notice of the air, from the one field that all effects share. */
export class Senses {
    private readonly rotors: Rotor[] = [];
    private readonly glows: Glow[] = [];
    private readonly passers: Passer[] = [];
    private count = 0;
    private fires = 0;
    private passing = 0;
    private elements?: Elements;
    private isWindy = false;
    /** What falls or flies in the wind everywhere, 0 to 1. */
    private drift = 0;
    /** The last explosion that has blinded everybody: seconds since then. */
    private readonly flash = { x: 0, z: 0, age: FLASH_SECONDS };
    private readonly flow: Flow = { x: 0, y: 0, z: 0 };
    /** Once per frame, before anybody asks. */
    begin(elements: Elements): void {
        this.elements = elements;
        this.isWindy = !!elements.whirl || elements.hail > 0.05 || elements.windSpeed * MOST_GUST > LIGHT_WIND;
        this.drift = clamp(Math.max(elements.sand, elements.snowfall, 0.45 * elements.rain));
        this.count = this.fires = this.passing = 0;
        this.flash.age += elements.dt;
        airField.forEachWash(this.noteRotor);
        airField.forEachOf(AirKind.Heat, this.noteFire);
        airField.forEachBlast(this.noteFlash);
        airField.forEachOf(AirKind.Wake, this.notePasser);
        airField.forEachOf(AirKind.Jet, this.noteStart);
    }
    /** The match is over: nothing of it is felt in the next one. */
    end(): void {
        this.elements = undefined;
        this.isWindy = false;
        this.drift = this.count = this.fires = this.passing = 0;
        this.flash.age = FLASH_SECONDS;
    }
    /** Whether the air there is so still that nobody would notice it. The quick question, for whoever sleeps. */
    isStill(x: number, z: number): boolean {
        return !this.isWindy && !!this.elements && this.flash.age >= FLASH_SECONDS && airField.isCalm(x, z);
    }
    /** @param y Of the ground below him */
    feel(x: number, y: number, z: number, out: Feeling): Feeling {
        const { flow, elements } = this, isCalm = airField.isCalm(x, z);
        airField.at(x, y + BREAST, z, flow);
        const speed = Math.hypot(flow.x, flow.z), pressure = getPressure(speed);
        if (speed > 1) {
            out.x = flow.x / speed;
            out.z = flow.z / speed;
        }
        out.pressure = pressure >= NOTICED ? pressure : Math.max(0, pressure - UNNOTICED) * (NOTICED / (NOTICED - UNNOTICED));
        out.down = clamp(-flow.y / DOWNWASH);
        out.shock = isCalm ? 0 : airField.shockAt(x, y + BREAST, z);
        out.whirl = elements?.whirlAt(x, z) ?? 0;
        out.hail = elements?.hail ?? 0;
        out.blades = out.wash = 0;
        for (let i = 0; i < this.count; i++) {
            const { x: middleX, y: top, z: middleZ, radius, power } = this.rotors[i], far = Math.hypot(x - middleX, z - middleZ) / radius;
            if (far < REACH) {
                out.wash = Math.max(out.wash, clamp(power * (1 - far / REACH) * 3));
                if (radius > SHORTEST) {
                    out.blades = Math.max(out.blades, power * Math.max(0, 1 - far / BELOW) * clamp((HIGH - (top - y)) / SINKING));
                }
            }
        }
        out.grit = Math.max(this.drift * clamp(speed / STINGING), out.wash * Math.min(0.6, speed / 2200));
        this.feelHeat(x, y, z, isCalm, out);
        this.hear(x, y, z, out);
        return out;
    }
    /** 0 to 1, how much of the air there comes from the nearest rotor. */
    washAt(x: number, z: number): number {
        let most = 0;
        for (let i = 0; i < this.count; i++) {
            const { x: middleX, z: middleZ, radius, power } = this.rotors[i], far = Math.hypot(x - middleX, z - middleZ) / radius;
            most = Math.max(most, clamp(power * (1 - far / REACH) * 1.6));
        }
        return most;
    }
    /** The nearest helicopter that somebody hears. */
    findRotor(x: number, z: number, within: number): Readonly<Rotor> | undefined {
        let nearest: Rotor | undefined, best = within * within;
        for (let i = 0; i < this.count; i++) {
            const rotor = this.rotors[i], far = (x - rotor.x) ** 2 + (z - rotor.z) ** 2;
            if (far < best && rotor.radius > SHORTEST) {
                best = far;
                nearest = rotor;
            }
        }
        return nearest;
    }
    /** Fire and flashes burn in the face of whoever stands close. Heat gets less with the square of the distance. */
    private feelHeat(x: number, y: number, z: number, isCalm: boolean, out: Feeling): void {
        const { glows, flash } = this;
        out.glow = 0;
        if (!isCalm) {
            for (let i = 0; i < this.fires; i++) {
                const { x: middleX, y: high, z: middleZ, radius, power } = glows[i], dx = x - middleX, dz = z - middleZ, far = dx * dx + dz * dz;
                const glow = Math.min(1, (power * (TOO_HOT * radius) ** 2) / (far + (0.5 * (high - y)) ** 2 + 1));
                if (glow > out.glow) {
                    this.turnFrom(dx, dz, far, glow, out);
                }
            }
        }
        if (flash.age < FLASH_SECONDS) {
            const dx = x - flash.x, dz = z - flash.z, far = dx * dx + dz * dz;
            const glow = Math.min(1, 1.6 * (1 - Math.sqrt(far) / FLASH_REACH)) * Math.min(1, 2.5 * (1 - flash.age / FLASH_SECONDS));
            if (glow > out.glow) {
                this.turnFrom(dx, dz, far, glow, out);
            }
        }
    }
    /** Jets and rockets that pass right above. */
    private hear(x: number, y: number, z: number, out: Feeling): void {
        out.roar = 0;
        for (let i = 0; i < this.passing; i++) {
            const { x: middleX, y: high, z: middleZ, dirX, dirZ, reach } = this.passers[i], dx = middleX - x, dz = middleZ - z;
            const roar = 1.25 * (1 - Math.hypot(dx, (high - y) * 0.8, dz) / reach);
            if (roar > out.roar) {
                const isStarting = !dirX && !dirZ, way = Math.hypot(dx, dz) || 1;
                out.roar = Math.min(1, roar);
                out.roarX = isStarting ? dx / way : dirX;
                out.roarZ = isStarting ? dz / way : dirZ;
            }
        }
    }
    private turnFrom(dx: number, dz: number, far: number, glow: number, out: Feeling): void {
        const way = Math.sqrt(far) || 1;
        out.glow = glow;
        out.glowX = dx / way;
        out.glowZ = dz / way;
    }
    private readonly noteRotor = ({ x, y, z, radius, strength }: Readonly<AirSource>): void => {
        if (this.count < MOST_ROTORS) {
            const rotor = this.rotors[this.count] ??= { x: 0, y: 0, z: 0, radius: 0, power: 0 };
            this.count++;
            rotor.x = x;
            rotor.y = y;
            rotor.z = z;
            rotor.radius = radius;
            rotor.power = strength;
        }
    };
    private readonly noteFire = ({ x, y, z, radius, speed, strength }: Readonly<AirSource>): void => {
        // The air above a fire gets faster with the fourth root of its power.
        this.addGlow(x, y, z, radius, strength * (speed / HOUSE_FIRE) ** 4);
    };
    private addGlow(x: number, y: number, z: number, radius: number, power: number): void {
        if (this.fires < MOST_FIRES) {
            const fire = this.glows[this.fires] ??= { x: 0, y: 0, z: 0, radius: 0, power: 0 };
            this.fires++;
            fire.x = x;
            fire.y = y;
            fire.z = z;
            fire.radius = radius;
            fire.power = power;
        }
    }
    private readonly notePasser = ({ x, y, z, dirX, dirY, dirZ, radius, patience }: Readonly<AirSource>): void => {
        const level = Math.hypot(dirX, dirZ);
        // What has stopped to speak is gone, only its trail is left.
        if (radius > THICK && patience > 0 && level > 1 && Math.hypot(level, dirY) > FAST) {
            this.addPasser(x, y, z, dirX / level, dirZ / level, LOUD_REACH);
        }
    };
    private readonly noteStart = ({ x, y, z, dirY, radius, speed, strength }: Readonly<AirSource>): void => {
        if (radius > NOZZLE && speed > THRUST && dirY < -0.4) {
            this.addPasser(x, y, z, 0, 0, START_REACH);
            this.addGlow(x, y, z, FLAME.radius, FLAME.power * strength);
        }
    };
    private addPasser(x: number, y: number, z: number, dirX: number, dirZ: number, reach: number): void {
        if (this.passing < MOST_PASSERS) {
            const passer = this.passers[this.passing] ??= { x: 0, y: 0, z: 0, dirX: 1, dirZ: 0, reach: 0 };
            this.passing++;
            passer.x = x;
            passer.y = y;
            passer.z = z;
            passer.dirX = dirX;
            passer.dirZ = dirZ;
            passer.reach = reach;
        }
    }
    private readonly noteFlash = ({ x, z, radius, age }: Readonly<AirSource>): void => {
        if (radius > BLINDING && age < FLASH_SECONDS && age < this.flash.age) {
            this.flash.x = x;
            this.flash.z = z;
            this.flash.age = age;
        }
    };
}
/** One battlefield at a time. The exposure of units to the weather tells it when a frame begins. */
export const senses = new Senses();
