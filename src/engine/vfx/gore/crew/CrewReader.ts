import * as THREE from "three";
import { DeathType } from "@/game/gameobject/common/DeathType";
import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import { EventType } from "@/game/event/EventType";
import type { WarheadData, WeaponData } from "../../combat/weaponClass";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import type { Place } from "../../core/VfxSignals";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import type { Vehicle } from "../CrushTrail";
import { Place as Where } from "../deathPlan";
import { findHarm, Harm } from "../dying/harm";
import type { Push } from "../Fragments";
import type { Attacker, CasualtyReader, Soldier } from "../readCasualty";
import { Ending, planByWeapon, type Plan } from "./ending";
import { countCrew, findSuit, hasDoors, type CrewRules, type Machine, type Suit } from "./occupants";
/** A vehicle as the 3D view has it. */
export interface Shown extends Place {
    readonly model: LoadedModel;
    readonly scale: number;
}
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
    harm: Harm;
    /** The shot or the bomb came down on it. */
    isFromAbove: boolean;
    /** Something went off below its tracks or wheels. */
    isFromBelow?: boolean;
    /** Places in the world of its hatches, or of its door. Only the 3D view knows them. */
    exits: readonly Place[];
    /** What rolled over it. */
    crusher?: Vehicle;
    /** What the 3D view showed in its place, and where. */
    shown?: Shown;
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
/** Whoever shoots from so much higher up, compared to how far away he is, hits the roof. */
const STEEP = 0.8;
const spot = new THREE.Vector3();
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
        const from = attacker?.obj?.position?.worldPosition;
        const isQuiet = deathType === DeathType.Sink;
        const isAfloat = isQuiet || (ground.isWater(x, z, y) && y - ground.groundY(x, z) < LOW);
        const ending = fall ? Ending.Crashed : deathType === DeathType.Crush ? Ending.Crushed : isAfloat ? Ending.Sunk : undefined;
        return {
            ...push, unit: vehicle, people, suit: findSuit(machine, owner?.country?.side), owner: owner?.color?.asHex() ?? DEFAULT_OWNER,
            size: Math.min(2, Math.max(0.6, Math.pow(strength / 300, 0.4))), headX: -Math.sin(direction * DEGREE), headZ: -Math.cos(direction * DEGREE),
            vx: fall?.vx ?? vx * TICKS_PER_SECOND, vz: fall?.vz ?? vz * TICKS_PER_SECOND, hasDoors: hasDoors(machine), force: Math.min(1, (weapon?.rules?.damage ?? strength / 4) / strength),
            plan: ending === undefined ? planByWeapon(weapon) : { ending, patience: isQuiet ? 2.2 : 0.5, stays: false }, isAfloat, isQuiet,
            harm: findHarm({ cause: weapon?.warhead?.rules?.infDeath ?? InfDeathType.None, way: DeathType.Normal, place: Where.Ground, human: true, machine: false, crashed: false },
                attacker?.weapon, attacker?.obj),
            isFromAbove: !!from && from.y - y > STEEP * Math.hypot(from.x - x, from.z - z), exits: this.findExits(vehicle),
            crusher: ending === Ending.Crushed ? attacker?.obj : undefined, shown: this.findShown(vehicle),
        };
    }
    /** Who sits in an aircraft that has just begun to fall. It is still in the match. */
    readFall(vehicle: MatchVehicle): Loss | undefined {
        const { x, y, z } = vehicle.position.worldPosition, { rules = {}, direction = 0, owner } = vehicle;
        const machine: Machine = { name: vehicle.name, rules, isAircraft: true }, people = countCrew(machine, this.ctx.random);
        const fall = this.falls.find(({ object }) => object === vehicle);
        return !people || !this.world.isRevealed(x, z) ? undefined : {
            x, y, z, dirX: 0, dirZ: 0, unit: vehicle, people, suit: findSuit(machine, owner?.country?.side), owner: owner?.color?.asHex() ?? DEFAULT_OWNER, size: 1,
            headX: -Math.sin(direction * DEGREE), headZ: -Math.cos(direction * DEGREE), vx: fall?.vx ?? 0, vz: fall?.vz ?? 0, hasDoors: true, force: 1, isAfloat: false,
            isQuiet: false, plan: { ending: Ending.Crashed, patience: 0.5, stays: false }, harm: Harm.Wreck, isFromAbove: false, exits: this.findExits(vehicle), shown: this.findShown(vehicle),
        };
    }
    private findShown(vehicle: object): Shown | undefined {
        const figure = this.ctx.models.find(vehicle);
        return figure && { model: figure.model, scale: figure.scale, x: figure.place.x, y: figure.place.y, z: figure.place.z };
    }
    private findExits(vehicle: object): readonly Place[] {
        const figure = this.ctx.models.find(vehicle), exits: Place[] = [];
        for (let i = 0; i < (figure?.count("hatch") ?? 0); i++) {
            const place = figure!.locate("hatch", spot, i);
            if (place) {
                exits.push({ x: place.x, y: place.y, z: place.z });
            }
        }
        return exits;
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
