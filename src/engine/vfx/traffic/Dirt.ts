import type { VfxContext } from "../core/VfxContext";
import type { WeatherCover } from "../core/WeatherCover";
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
/** World units per second, faster than anything on the ground: whoever has come that far has not touched the mud in between. */
const FASTEST = 900;
/** Way over dry sand on which a unit gets most of the dust that it can carry, and how much that is. */
const DUSTING_WAY = 5200;
const MOST_DUST = 0.6;
/** Way through mud and puddles that wets it from below, and how wet it is then. */
const SPLASHING_WAY = 700;
const MOST_SPLASHES = 0.65;
/** Aircraft that are lower than this blow the ground into their own faces, as much as a drive of so many world units per second would. */
const DOWNWASH_HEIGHT = 220;
const DOWNWASH = 260;
interface Coat {
    amount: number;
    dampness: number;
    x: number;
    z: number;
    /** Match seconds of the last look, if there was one. */
    seenAt?: number;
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
/** A vehicle has become a building, or the other way round: the mud on it stays. */
export function passDirt(from: object, to: object): void {
    const coat = coats.get(from);
    if (coat) {
        coats.set(to, { ...coat });
    }
}
/** Somebody has just come out of the earth. */
export function coverInDirt(unit: { readonly position: { readonly worldPosition: { readonly x: number; readonly z: number } } }, amount: number, dampness: number): void {
    const { x, z } = unit.position.worldPosition;
    coats.set(unit, { amount: Math.max(amount, dirtOf(unit)), dampness, x, z });
}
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
                this.units = getUnits().filter((unit) => unit.isVehicle?.() || unit.isInfantry?.() || unit.isAircraft?.() || walls.has(unit));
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
        const seconds = time - (coat.seenAt ?? time);
        const moved = Math.hypot(x - coat.x, z - coat.z);
        const height = this.footing.heightOf(x, y, z);
        const isBlowing = height > 2 && height < DOWNWASH_HEIGHT && !!unit.isAircraft?.();
        const way = isBlowing ? DOWNWASH * Math.min(seconds, 1) : seconds > FORGOTTEN_SECONDS || moved > FASTEST * seconds + FORD ? 0 : moved;
        const before = coat.amount;
        if (!way && !before && !coat.dampness) {
            // Nobody gets dirty by standing around.
            coat.x = x;
            coat.z = z;
            coat.seenAt = time;
            walls.delete(unit);
            return;
        }
        this.change(coat, x, isBlowing ? y - height : y, z, way, Math.min(seconds, FORGOTTEN_SECONDS), walls.has(unit));
        const cover = this.ctx.covers?.get(unit);
        if (cover && way > 0 && (isBlowing || height <= FORD)) {
            this.splash(cover, way);
        }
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
    /** Dust and water from below, for the models of the 3D view: those lie on the whole of a unit, as what comes from above. */
    private splash(cover: WeatherCover, way: number): void {
        const { mud, dust, puddle, water, snow } = this.footing;
        if (water) {
            // The sea does more than that by itself.
            return;
        }
        // What flies up from snow is powder, and that is not brown.
        const wet = MOST_SPLASHES * (puddle ? 1 : mud) - cover.wet, dusty = snow ? 0 : MOST_DUST - cover.dust;
        cover.splash(wet > 0 ? wet * (1 - Math.exp(-way / SPLASHING_WAY)) : 0,
            dusty > 0 ? dusty * (1 - Math.exp((-way * dust * (1 - cover.wet)) / DUSTING_WAY)) : 0);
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
