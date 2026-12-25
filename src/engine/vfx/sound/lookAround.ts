import { Coords } from "@/game/Coords";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { isPosing, pickPlace, toPlace } from "../weather/places";
import { isTree } from "./Surroundings";
const TILE = Coords.LEPTONS_PER_TILE;
/** Places that are looked at to find a tree. */
const ATTEMPTS = 20;
/** Masts of power lines. */
export const MAST = /^(POLE|CAPOL\d)/i;
/** With so many houses or machines on the screen one of them is found in two cases of three. */
const MANY = 2;
export interface Spot {
    x: number;
    y: number;
    z: number;
}
type Scan = VfxWorld["scan"];
/** One of the trees, or none if they are rare. @param pickSpot Somewhere where they are looked for, usually in the view */
export function findTree({ view, random, ground, source: { map } }: VfxContext, pickSpot = () => pickPlace(view, random, 1)): Spot | undefined {
    for (let i = 0; i < ATTEMPTS; i++) {
        const { x, z } = pickSpot();
        const tile = map.tiles.getByMapCoords(Math.floor(x / TILE), Math.floor(z / TILE));
        if (tile && map.tileOccupation.getObjectsOnTile(tile).some(isTree)) {
            return { x, y: ground.groundY(x, z), z };
        }
    }
    return undefined;
}
/** Everything on the map that holds wires. */
export function findMasts({ game }: VfxWorld): readonly Spot[] {
    const objects: any[] = game?.getWorld?.()?.getAllObjects() ?? [];
    return objects.filter(({ name }) => MAST.test(name ?? "")).map(({ position }) => position.worldPosition);
}
/** One of the houses on the screen, or none if there are only a few. Walls and lamps are not meant. */
export function findHouse({ random, ground }: VfxContext, scan?: Scan): Spot | undefined {
    const spot = pick(random, scan?.buildings);
    return spot && ground.hasRoof(spot.x, spot.z) ? spot : undefined;
}
/** One of the machines on the screen, or none if there are only a few. A tank that poses as a tree must not be heard. */
export function findMachine({ random }: VfxContext, scan?: Scan): Spot | undefined {
    return pick(random, scan?.vehicles.filter((vehicle) => !isPosing(vehicle) && !vehicle.rules.organic));
}
/** Tiles between the middle of the view and a place. */
export function getDistance({ view }: VfxContext, x: number, z: number): number {
    const center = toPlace(view.centerX, view.centerY);
    return Math.hypot(x - center.x, z - center.z) / TILE;
}
function pick(random: VfxContext["random"], objects: readonly any[] = []): Spot | undefined {
    const object = objects.length && random.chance(1 - Math.exp(-objects.length / MANY)) ? random.pick(objects) : undefined;
    return object?.isSpawned ? object.position.worldPosition : undefined;
}
