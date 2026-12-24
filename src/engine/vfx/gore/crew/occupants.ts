import { ArmorType } from "@/game/type/ArmorType";
import type { VfxRandom } from "../../core/VfxRandom";
/** What somebody in a vehicle wears. */
export enum Suit {
    Allied = 0,
    Soviet = 1,
    Third = 2,
    Pilot = 3,
    Sailor = 4,
    Civilian = 5
}
/** What the rules say about a vehicle, as far as its crew matters. All of it can be missing in modified data. */
export interface CrewRules {
    armor?: ArmorType;
    balloonHover?: boolean;
    civilian?: boolean;
    consideredAircraft?: boolean;
    harvester?: boolean;
    missileSpawn?: boolean;
    naval?: boolean;
    organic?: boolean;
    passengers?: number;
    primary?: string;
    strength?: number;
    techLevel?: number;
}
export interface Machine {
    readonly name: string;
    readonly rules?: CrewRules;
    readonly isAircraft: boolean;
}
/** Drones and robots. The rules do not tell them from vehicles with a driver. */
const UNMANNED = new Set(["DRON", "ROBO", "CAOS", "DEATHDUMMY"]);
const AIRSHIP_CREW = 8;
const MOST_SAILORS = 8;
/** From these hit points on there is one more in a tank, in a light vehicle and in an aircraft. */
const LARGE_TANK = 350;
const LARGE_CAR = 150;
const LARGE_PLANE = 200;
/** How many people drive, load and shoot. Passengers of transports do not count, the match knows them one by one. */
export function countCrew({ name, rules = {}, isAircraft }: Machine, random: VfxRandom): number {
    const { armor, strength = 0 } = rules;
    if (rules.missileSpawn || rules.organic || armor === ArmorType.Special_1 || UNMANNED.has(name.toUpperCase())) {
        return 0;
    }
    if (rules.balloonHover) {
        return AIRSHIP_CREW;
    }
    if (rules.naval) {
        return Math.min(MOST_SAILORS, Math.max(2, Math.round(strength / 150)));
    }
    if (isAircraft || rules.consideredAircraft) {
        return strength >= LARGE_PLANE ? 2 : 1;
    }
    if (rules.harvester || isTruck(rules)) {
        return 2;
    }
    if (armor === ArmorType.Medium || armor === ArmorType.Heavy) {
        return strength >= LARGE_TANK ? 4 : 3;
    }
    return strength >= LARGE_CAR ? 2 : 1 + (random.chance(0.35) ? 1 : 0);
}
/** @param side Of the country: 0 = Allies, 1 = Soviets, 2 = the third one, everything else is civilian */
export function findSuit({ rules = {}, isAircraft }: Machine, side: number | undefined): Suit {
    if (rules.civilian || side === undefined || side > 2 || isCivilCar(rules)) {
        return Suit.Civilian;
    }
    if (rules.naval) {
        return Suit.Sailor;
    }
    if (isAircraft || rules.consideredAircraft) {
        return Suit.Pilot;
    }
    return side === 0 ? Suit.Allied : side === 1 ? Suit.Soviet : Suit.Third;
}
/** They sit behind doors, all others climb out of a hatch on the roof. */
export function hasDoors({ rules = {}, isAircraft }: Machine): boolean {
    return isAircraft || !!rules.consideredAircraft || !!rules.harvester || isTruck(rules) || isCivilCar(rules);
}
function isTruck({ primary, passengers = 0, armor }: CrewRules): boolean {
    return !primary && !passengers && armor !== ArmorType.Heavy;
}
function isCivilCar({ techLevel = 0, primary }: CrewRules): boolean {
    return techLevel < 0 && !primary;
}
