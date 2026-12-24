import type { Surface } from "./GroundModel";
export enum Fluid {
    Blood = 0,
    Oil = 1,
    Water = 2
}
/** How a shot ploughs into the ground. */
export interface Furrow {
    /** Direction of its flight on the map, a unit vector. */
    readonly dx: number;
    readonly dz: number;
    /** 0 = it came down steeply and the hole is round, 1 = it came in flat. */
    readonly graze: number;
}
/**
 * The ground as the fight changes it: craters, tracks, puddles, snow, blood. It exists only
 * on the screen, units of the match drive over a crater as over flat ground.
 * All lengths are world units, one tile is 256 and one screen pixel about 8.5.
 */
export interface TerrainSurface {
    /**
     * Digs a crater with a raised rim and thrown soil around it. Craters that overlap become one.
     * Nothing happens on water, cliffs, bridges and below buildings.
     * @param depth A third of the radius if left out
     * @param isOld From another time: cold, dry, at rest, with grass in it
     * @param furrow Without it the earth flies to all sides
     */
    dig(x: number, z: number, radius: number, depth?: number, isOld?: boolean, furrow?: Furrow): void;
    /** Soot and burnt grass without a hole. `strength` 0 to 1. */
    scorch(x: number, z: number, radius: number, strength: number): void;
    /**
     * Pours out a liquid: it spreads, runs downhill into craters, mixes with rain water, dries.
     * @param amount 1 = what a dead soldier loses, a pool about 20 pixels wide
     */
    spill(fluid: Fluid, x: number, z: number, amount: number): void;
    /**
     * Presses a groove into the ground: deep in snow and mud, faint on dry soil, none on roads.
     * `dirX, dirZ` is the direction of its length as a unit vector.
     */
    press(x: number, z: number, dirX: number, dirZ: number, halfLength: number, halfWidth: number, strength: number): void;
    /**
     * Puts weight on the ground: walls of a crater that would stand without it break off and slide down, the ice of a pool cracks.
     * @param weight 1 = a heavy tank
     */
    burden(x: number, z: number, radius: number, weight: number): void;
    /**
     * Something moves through the water of a pool and pushes it aside: waves run to the walls and come back, silt rises from the bottom.
     * @param depth World units that the water gives way
     */
    wade(x: number, z: number, radius: number, depth: number): void;
    /** Removes all blood at once, for players who switch it off. */
    wipeBlood(): void;
    /** How much the ground was lowered (negative, in a crater) or raised (its rim). */
    reliefAt(x: number, z: number): number;
    /** Depth of standing water in craters, tracks and puddles. 0 = none. Rivers and lakes of the map do not count. */
    waterAt(x: number, z: number): number;
    /** Ice on a pool or puddle that has frozen, 0 to 1. `reliefAt` tells its surface. */
    iceAt(x: number, z: number): number;
    /** How soaked the ground is, 0 = firm to 1 = liquid mud. Always 0 on roads, rock, sand and while it is frozen. */
    mudAt(x: number, z: number): number;
    /** Snow cover, 0 to 1. */
    snowAt(x: number, z: number): number;
    /** Liquid blood, 0 to 1. */
    bloodAt(x: number, z: number): number;
    /** Bare earth that shells and tracks have dug up, 0 to 1. Nothing grows there. */
    soilAt(x: number, z: number): number;
    /** What the ground is made of, as the picture of the tile shows it. Undefined if nobody has looked at it. */
    kindAt(x: number, z: number): Surface | undefined;
}
const UNTOUCHED: TerrainSurface = {
    dig: () => { },
    scorch: () => { },
    spill: () => { },
    press: () => { },
    burden: () => { },
    wade: () => { },
    wipeBlood: () => { },
    reliefAt: () => 0,
    waterAt: () => 0,
    iceAt: () => 0,
    mudAt: () => 0,
    snowAt: () => 0,
    bloodAt: () => 0,
    soilAt: () => 0,
    kindAt: () => undefined,
};
/** Passes everything on to the terrain module, and to nobody while there is none. */
export class Terrain implements TerrainSurface {
    private surface = UNTOUCHED;
    /** @param surface Leave out to go back to untouched ground */
    install(surface: TerrainSurface = UNTOUCHED): void {
        this.surface = surface;
    }
    dig(x: number, z: number, radius: number, depth?: number, isOld?: boolean, furrow?: Furrow): void {
        this.surface.dig(x, z, radius, depth, isOld, furrow);
    }
    scorch(x: number, z: number, radius: number, strength: number): void {
        this.surface.scorch(x, z, radius, strength);
    }
    spill(fluid: Fluid, x: number, z: number, amount: number): void {
        this.surface.spill(fluid, x, z, amount);
    }
    press(x: number, z: number, dirX: number, dirZ: number, halfLength: number, halfWidth: number, strength: number): void {
        this.surface.press(x, z, dirX, dirZ, halfLength, halfWidth, strength);
    }
    burden(x: number, z: number, radius: number, weight: number): void {
        this.surface.burden(x, z, radius, weight);
    }
    wade(x: number, z: number, radius: number, depth: number): void {
        this.surface.wade(x, z, radius, depth);
    }
    wipeBlood(): void {
        this.surface.wipeBlood();
    }
    reliefAt(x: number, z: number): number {
        return this.surface.reliefAt(x, z);
    }
    waterAt(x: number, z: number): number {
        return this.surface.waterAt(x, z);
    }
    iceAt(x: number, z: number): number {
        return this.surface.iceAt(x, z);
    }
    mudAt(x: number, z: number): number {
        return this.surface.mudAt(x, z);
    }
    snowAt(x: number, z: number): number {
        return this.surface.snowAt(x, z);
    }
    bloodAt(x: number, z: number): number {
        return this.surface.bloodAt(x, z);
    }
    soilAt(x: number, z: number): number {
        return this.surface.soilAt(x, z);
    }
    kindAt(x: number, z: number): Surface | undefined {
        return this.surface.kindAt(x, z);
    }
}
