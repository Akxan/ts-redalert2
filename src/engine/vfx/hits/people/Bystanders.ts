import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { Budget } from "../../gore/Budget";
import { Force, getForceLevel } from "../hitTable";
import type { HitTools } from "../HitTools";
import type { HitTarget } from "../matchTypes";
import type { Blow } from "../MatchBlows";
import { Escape } from "./choose";
import type { PeopleHits } from "./PeopleHits";
/** World units around somebody who is hit in which others notice it, and in which they make room for him when he comes down. */
const NOTICED = 620;
const IN_THE_WAY = 120;
/** World units in which somebody feels that he himself could have been hit. */
const CLOSE = 340;
/** World units to where they look when they look for whoever has shot. */
const FAR = 3000;
/** Share of those who look for the shooter. The others look at the one who was hit. */
const WARY = 0.6;
/** Seconds between two looks at the tanks, and world units: ahead of one, behind its middle, and to each side of its way. */
const WATCH = 0.15;
const AHEAD = 440;
const BEHIND = 40;
const BESIDE = 190;
/** World units ahead of a tank at which even those who shoot think of nothing else. */
const LAST_MOMENT = 340;
/** World units to the side: up to there somebody stands right before it, and up to there a step is not enough to save him. */
const BEFORE_IT = 70;
const HARDLY = 145;
/** World units along the side of a tile. The match runs over whoever is on a tile that a tank enters. */
const TILE = 256;
/** Nobody minds a tank of his own side that goes past farther away. */
const FAMILIAR = 105;
/** Chance per look that somebody saves himself from the tank of an enemy, and from one of his own side. */
const FROM_ENEMY = 0.75;
const FROM_FRIEND = 0.12;
/** Those around somebody who is hit: they look at him or for the shooter, step aside when he falls, and save themselves from tanks that nearly run over them. */
export class Bystanders {
    private readonly glances = new Budget(10, 7);
    private readonly frights = new Budget(5, 4);
    /** Whoever saves himself from a tank does not have to wait for all the others. */
    private readonly moves = new Budget(5, 4);
    private wait = 0;
    /** Allies count as well: their tanks run over nobody. */
    areFriendly = (one: HitTarget, other: HitTarget): boolean => one.owner === other.owner;
    constructor(private readonly tools: HitTools, private readonly people: PeopleHits) { }
    /** Somebody was hit, and it was seen. */
    watch({ target, dx, dz, force, health }: Blow, others: readonly HitTarget[]): void {
        const { random } = this.tools.ctx, { x, y, z } = target.position.worldPosition, isFalling = health <= 0 || getForceLevel(force) === Force.Heavy;
        for (const other of others) {
            if (other === target || !isFree(other)) {
                continue;
            }
            const place = other.position.worldPosition, wayX = place.x - x, wayZ = place.z - z, distance = Math.hypot(wayX, wayZ);
            if (distance > NOTICED || Math.abs(place.y - y) > IN_THE_WAY) {
                continue;
            }
            if (isFalling && distance < IN_THE_WAY && distance > 1 && this.moves.take()) {
                this.evade(other, wayX / distance, wayZ / distance, Escape.Step);
            }
            else if (distance < CLOSE && random.chance((1 - distance / CLOSE) * (0.35 + 0.6 * force)) && this.frights.take()) {
                this.people.frighten(other, this.tools.hits.open(other), dx, dz, 0.25 * (1 - distance / CLOSE), false);
            }
            if (random.chance((1 - distance / NOTICED) * (0.4 + 0.6 * force)) && this.glances.take()) {
                const isWary = (dx !== 0 || dz !== 0) && random.chance(WARY);
                // Whoever was never hit himself has to be followed from here on.
                this.tools.hits.open(other);
                this.people.look(other, isWary ? place.x - dx * FAR : x, isWary ? place.z - dz * FAR : z, isWary ? random.range(1.4, 3.2) : random.range(0.8, 1.8), isWary);
            }
        }
    }
    update(dt: number, vehicles: readonly HitTarget[], others: readonly HitTarget[]): void {
        this.glances.refill(dt);
        this.frights.refill(dt);
        this.moves.refill(dt);
        this.wait -= dt;
        if (this.wait > 0 || dt <= 0) {
            return;
        }
        this.wait = WATCH;
        for (const vehicle of vehicles) {
            if (vehicle.isMoving && vehicle.isSpawned && (vehicle.zone ?? ZoneType.Ground) === ZoneType.Ground) {
                this.clear(vehicle, others);
            }
        }
    }
    /** Whoever stands in the way of a tank gets out of it, in the picture. Where he really is, the match decides. */
    private clear(vehicle: HitTarget, others: readonly HitTarget[]): void {
        const { random } = this.tools.ctx, { x, y, z } = vehicle.position.worldPosition, heading = ((vehicle.direction ?? 0) * Math.PI) / 180, aheadX = -Math.sin(heading), aheadZ = -Math.cos(heading);
        for (const other of others) {
            const place = other.position.worldPosition, wayX = place.x - x, wayZ = place.z - z, ahead = wayX * aheadX + wayZ * aheadZ, beside = wayX * aheadZ - wayZ * aheadX;
            if (ahead < -BEHIND || ahead > AHEAD || Math.abs(beside) > BESIDE || Math.abs(place.y - y) > IN_THE_WAY) {
                continue;
            }
            const isFriend = this.areFriendly(other, vehicle), off = Math.abs(beside);
            const isLost = !isFriend && isCrusher(vehicle) && isCrushable(other) && isSameTile(place, x + aheadX * ahead, z + aheadZ * ahead);
            if (!isFree(other, isLost || ahead < LAST_MOMENT) || this.people.isWary(other)) {
                continue;
            }
            if ((!isFriend || off < FAMILIAR) && random.chance(isFriend ? FROM_FRIEND : FROM_ENEMY) && this.moves.take()) {
                const side = beside < 0 ? -1 : 1;
                if (isLost && off < BEFORE_IT) {
                    // He cannot get away any more: he stays where the tracks will find him.
                    this.evade(other, aheadX, aheadZ, Escape.None);
                }
                else if (isLost) {
                    // He tries to get to the other side, and does not make it.
                    this.evade(other, -aheadZ * side, aheadX * side, Escape.Across);
                }
                else {
                    this.evade(other, aheadZ * side, -aheadX * side, isFriend || off > HARDLY ? Escape.Step : Escape.Leap);
                }
            }
        }
    }
    private evade(other: HitTarget, dx: number, dz: number, escape: Escape): void {
        this.people.evade(other, this.tools.hits.open(other), dx, dz, escape);
    }
}
function isCrusher({ rules }: HitTarget): boolean {
    return !!(rules as { crusher?: boolean } | undefined)?.crusher;
}
/** Heroes and people in heavy armour are too much for any tank. */
function isCrushable({ rules }: HitTarget): boolean {
    return (rules as { crushable?: boolean } | undefined)?.crushable !== false;
}
function isSameTile(place: { x: number; z: number }, x: number, z: number): boolean {
    return Math.floor(place.x / TILE) === Math.floor(x / TILE) && Math.floor(place.z / TILE) === Math.floor(z / TILE);
}
/** Nobody looks round or steps aside while he shoots, unless his life depends on it. */
function isFree({ isSpawned, isFiring, zone }: HitTarget, isUrgent = false): boolean {
    return !!isSpawned && (!isFiring || isUrgent) && (zone ?? ZoneType.Ground) === ZoneType.Ground;
}
