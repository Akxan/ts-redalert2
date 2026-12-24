import { DeathType } from "@/game/gameobject/common/DeathType";
import { EventType } from "@/game/event/EventType";
import type { WarheadData, WeaponData } from "../../combat/weaponClass";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import type { Push } from "../Fragments";
import type { Attacker, CasualtyReader, Soldier } from "../readCasualty";
import { Ending, planByWeapon, type Plan } from "./ending";
import { countCrew, findSuit, hasDoors, type CrewRules, type Machine, type Suit } from "./occupants";
/** A vehicle with people in it is gone. `dirX, dirZ` points away from the attacker. */
export interface Loss extends Push {
    /** The vehicle in the match. */
    unit: object;
    people: number;
    suit: Suit;
    /** Player colour, 0xRRGGBB. */
    owner: number;
    /** 1 = a tank. */
    size: number;
    /** Heading as a unit vector. */
    headX: number;
    headZ: number;
    /** World units per second along the ground. */
    vx: number;
    vz: number;
    hasDoors: boolean;
    /** Damage of the last hit compared to the hit points, 0 to 1. */
    force: number;
    /** On open water or just above it. */
    isAfloat: boolean;
    /** It goes down without having been hit. */
    isQuiet: boolean;
    plan: Plan;
}
/** Vehicles, ships and aircraft of the match. Whatever is optional can be missing. */
export interface MatchVehicle extends Omit<Soldier, "owner" | "rules"> {
    crewedTrait?: unknown;
    /** World units per tick. */
    moveTrait?: { velocity?: { x: number; z: number } };
    /** Degrees. */
    direction?: number;
    owner?: { color?: { asHex(): number }; country?: { side?: number } };
    rules?: CrewRules;
    isVehicle?(): boolean;
    isAircraft?(): boolean;
}
interface Weapon {
    rules?: Partial<WeaponData["rules"]>;
    warhead?: { rules?: WarheadData };
}
interface Fall {
    object: MatchVehicle;
    x: number;
    z: number;
    vx: number;
    vz: number;
}
const DEFAULT_OWNER = 0xd8432f;
const DEGREE = Math.PI / 180;
/** At the usual match speed. */
const TICKS_PER_SECOND = 30;
const MAX_FALLS = 12;
/** The match puts a survivor on the place of the vehicle. */
const BESIDE = 260;
/** Whatever dies less high than this above the water falls into it at once. */
const LOW = 150;
/** Reads from the match who was in a vehicle and how it died. */
export class CrewReader {
    private falls: Fall[] = [];
    private survivor?: Soldier;
    private survivorTick = -1;
    constructor(private ctx: VfxContext, private world: VfxWorld, private reader: CasualtyReader) {
        world.on(EventType.ObjectSpawn, ({ gameObject }: { gameObject: Soldier }) => {
            if (gameObject.isInfantry()) {
                this.survivor = gameObject;
                this.survivorTick = world.game.currentTick;
            }
        });
        world.on(EventType.ObjectCrashing, ({ gameObject }: { gameObject: MatchVehicle }) => this.follow(gameObject));
    }
    /** Undefined when nobody was inside or the player must not see it. */
    read(vehicle: MatchVehicle, attacker: Attacker | undefined): Loss | undefined {
        const fall = this.land(vehicle);
        const { deathType = DeathType.Normal, rules = {}, direction = 0, owner, moveTrait } = vehicle;
        const { x: vx = 0, z: vz = 0 } = moveTrait?.velocity ?? {};
        if (!vehicle.isSpawned || deathType === DeathType.Temporal || deathType === DeathType.None) {
            return undefined;
        }
        const machine: Machine = { name: vehicle.name, rules, isAircraft: vehicle.isAircraft?.() ?? false };
        const people = countCrew(machine, this.ctx.random) - this.countSurvivors(vehicle);
        const push = people > 0 ? this.reader.readPush(vehicle as Soldier, attacker) : undefined;
        if (!push) {
            return undefined;
        }
        const { ground } = this.ctx;
        const { x, y, z } = push;
        const weapon = attacker?.weapon as Weapon | undefined;
        const strength = rules.strength || 300;
        const isQuiet = deathType === DeathType.Sink;
        const isAfloat = isQuiet || (ground.isWater(x, z, y) && y - ground.groundY(x, z) < LOW);
        const ending = fall ? Ending.Crashed : deathType === DeathType.Crush ? Ending.Crushed : isAfloat ? Ending.Sunk : undefined;
        return {
            ...push, unit: vehicle, people, suit: findSuit(machine, owner?.country?.side), owner: owner?.color?.asHex() ?? DEFAULT_OWNER,
            size: Math.min(2, Math.max(0.6, Math.pow(strength / 300, 0.4))), headX: -Math.sin(direction * DEGREE), headZ: -Math.cos(direction * DEGREE),
            vx: fall?.vx ?? vx * TICKS_PER_SECOND, vz: fall?.vz ?? vz * TICKS_PER_SECOND, hasDoors: hasDoors(machine), force: Math.min(1, (weapon?.rules?.damage ?? strength / 4) / strength),
            plan: ending === undefined ? planByWeapon(weapon) : { ending, patience: isQuiet ? 2.2 : 0.5, stays: false }, isAfloat, isQuiet,
        };
    }
    update(dt: number): void {
        for (let i = this.falls.length - 1; i >= 0; i--) {
            const fall = this.falls[i];
            const { isSpawned, position: { worldPosition: { x, z } } } = fall.object;
            if (!isSpawned) {
                this.falls.splice(i, 1);
                continue;
            }
            const share = Math.min(1, dt * 6);
            fall.vx += ((x - fall.x) / dt - fall.vx) * share;
            fall.vz += ((z - fall.z) / dt - fall.vz) * share;
            fall.x = x;
            fall.z = z;
        }
    }
    private follow(object: MatchVehicle): void {
        if (!object.isInfantry() && this.falls.length < MAX_FALLS) {
            const { x, z } = object.position.worldPosition;
            this.falls.push({ object, x, z, vx: 0, vz: 0 });
        }
    }
    private land(object: MatchVehicle): Fall | undefined {
        const index = this.falls.findIndex((fall) => fall.object === object);
        return index < 0 ? undefined : this.falls.splice(index, 1)[0];
    }
    /** The match lets one of the crew escape now and then, just before it reports the end of the vehicle. */
    private countSurvivors({ crewedTrait, position }: MatchVehicle): number {
        const { survivor } = this;
        if (!crewedTrait || !survivor || this.survivorTick !== this.world.game.currentTick) {
            return 0;
        }
        this.survivor = undefined;
        const { x, z } = survivor.position.worldPosition;
        return Math.hypot(x - position.worldPosition.x, z - position.worldPosition.z) < BESIDE ? 1 : 0;
    }
}
