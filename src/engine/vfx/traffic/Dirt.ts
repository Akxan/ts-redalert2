import type { VfxContext } from "../core/VfxContext";
import type { Footing } from "./Footing";
/** Seconds between two looks at a unit. */
const LOOK_SECONDS = 0.4;
/** Way through deep mud in world units that covers most of the lower part of a unit. */
const SOILING_WAY = 1500;
/** Seconds until a cloudburst has washed most of it off, and until a ford or the sea has. */
const RINSE_SECONDS = 70;
const WASH_SECONDS = 2;
/** World units of water that reach the hull. */
const FORD = 12;
/** Seconds until mud has dried to light dust, and until rain has made it wet again. */
const DRY_SECONDS = 80;
const SOAK_SECONDS = 8;
/** Dry mud falls off: on the way in world units, and by itself in seconds. */
const CRUMBLE_WAY = 26000;
const CRUMBLE_SECONDS = 900;
/** Less than this is not worth a second look. */
const TRACE = 0.02;
/** Longer ago than this and nobody knows what the unit did in between. */
const FORGOTTEN_SECONDS = 20;
interface Coat {
    amount: number;
    dampness: number;
    x: number;
    z: number;
    /** Match seconds of the last look. */
    seenAt: number;
}
const coats = new WeakMap<object, Coat>();
/** Houses with mud on the foot of their walls. */
const walls = new WeakSet<object>();
/** How much of the lower part of a unit of the match is covered with mud, 0 to 1. */
export function dirtOf(unit: object): number {
    return coats.get(unit)?.amount ?? 0;
}
/** 1 = the mud on it is fresh and dark, 0 = it has dried to light dust. */
export function dampnessOf(unit: object): number {
    return coats.get(unit)?.dampness ?? 0;
}
/** Something has thrown fresh mud at it. @param share Of what is still clean of its lower part, 0 to 1 */
export function spatter(unit: object, share: number): void {
    const coat = coats.get(unit);
    if (coat) {
        coat.amount += (1 - coat.amount) * share;
        coat.dampness = 1;
    }
}
/** The same for a house. Its walls keep it until the rain has washed them. */
export function spatterWall(house: object, share: number): void {
    walls.add(house);
    spatter(house, share);
}
/** Shows the dirt of a unit in its picture. */
export type DirtPainter = (unit: any, amount: number, dampness: number) => void;
/**
 * Dirt on units. Looks at all of them by turns, also at those that nobody sees:
 * who comes into view has the mud of the way behind him on his tracks.
 */
export class Dirt {
    private units: any[] = [];
    private cursor = 0;
    private due = 0;
    constructor(private ctx: VfxContext, private footing: Footing, private paint: DirtPainter) { }
    /** @param getUnits All objects of the match, asked once per round */
    update(dt: number, time: number, getUnits: () => any[]): void {
        this.due += (Math.max(1, this.units.length) * dt) / LOOK_SECONDS;
        for (; this.due >= 1; this.due--) {
            if (this.cursor >= this.units.length) {
                this.cursor = 0;
                this.units = getUnits().filter((unit) => unit.isVehicle?.() || unit.isInfantry?.() || walls.has(unit));
            }
            const unit = this.units[this.cursor++];
            if (unit?.isSpawned) {
                this.look(unit, time);
            }
        }
    }
    private look(unit: any, time: number): void {
        const { x, y, z } = unit.position.worldPosition;
        let coat = coats.get(unit);
        if (!coat) {
            coats.set(unit, coat = { amount: 0, dampness: 0, x, z, seenAt: time });
        }
        const seconds = time - coat.seenAt;
        const way = seconds > FORGOTTEN_SECONDS ? 0 : Math.hypot(x - coat.x, z - coat.z);
        const before = coat.amount;
        this.change(coat, x, y, z, way, Math.min(seconds, FORGOTTEN_SECONDS), walls.has(unit));
        coat.x = x;
        coat.z = z;
        coat.seenAt = time;
        if (before || coat.amount) {
            this.paint(unit, coat.amount, coat.dampness);
        }
        else {
            walls.delete(unit);
        }
    }
    private change(coat: Coat, x: number, y: number, z: number, way: number, seconds: number, isWall: boolean): void {
        const { rain } = this.ctx.weather;
        // Only the rain gets to a wall.
        const inTheAir = isWall || this.footing.heightOf(x, y, z) > FORD;
        const { mud, water, puddle } = this.footing.read(x, y, z);
        const soiled = inTheAir ? 0 : 1 - Math.exp((-way * mud) / SOILING_WAY);
        coat.amount += (1 - coat.amount) * soiled;
        coat.dampness = soiled > TRACE ? 1 : coat.dampness;
        const washing = !inTheAir && (water || puddle > FORD) ? 1 / WASH_SECONDS : (rain * rain) / RINSE_SECONDS;
        const crumbling = (1 - coat.dampness) * (way / CRUMBLE_WAY + seconds / CRUMBLE_SECONDS);
        coat.amount *= Math.exp(-washing * seconds - crumbling);
        coat.dampness += rain > 0.1 ? (1 - coat.dampness) * (1 - Math.exp(-seconds / SOAK_SECONDS)) : -Math.min(coat.dampness, seconds / DRY_SECONDS);
        if (coat.amount < TRACE && !soiled) {
            coat.amount = 0;
        }
    }
}
