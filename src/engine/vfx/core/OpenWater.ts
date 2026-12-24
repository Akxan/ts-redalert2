import type * as THREE from "three";
import type { BodyType } from "./BodyPool";
import type { LoosePiece } from "./pieces/LoosePiece";
import type { SpriteRef } from "./SpriteBank";
/** Liquids that spread on open water. */
export enum Film {
    Blood = 0,
    Oil = 1,
    /** What a squid lets go. */
    Ink = 2
}
/** Something that floats from now on. */
export interface Floater {
    sprite: SpriteRef;
    image: number;
    /** Images from `image` on that show it from all sides. Otherwise the picture is turned. */
    views?: number;
    palette: number;
    x: number;
    y: number;
    z: number;
    /** World units per second along the water. */
    vx: number;
    vz: number;
    /** Radians. */
    turn?: number;
    /** Screen pixels per sprite pixel. */
    size?: number;
    /** `SpriteFlag` of the picture. */
    flags?: number;
    /** 1 = a lump of metal, which goes down soon. Wood is below 0.6. */
    weight: number;
    /** Part of a creature: leaves blood behind, and is not there without the option for it. */
    isFlesh?: boolean;
    /** No blood comes out of it. */
    isDry?: boolean;
    /** Seconds until it goes down, by its weight if left out. */
    seconds?: number;
    /** What it was as long as it flew. Knows its models. */
    body?: BodyType;
    /** Its model in the 3D view, if it has one already. Goes over to whoever takes the thing. */
    solid?: LoosePiece;
}
/** Rivers, lakes and the sea, as far as things lie on them. All lengths are world units. */
export interface WaterSurface {
    /**
     * Pours out a liquid: in open water it spreads, drifts, is torn and fades.
     * From a bank only some of it runs there, the rest has to stay where it is.
     * @param amount 1 = what a dead soldier loses, or the tank of a small boat
     * @param vx, vz World units per second that carry it away from where it comes from
     * @returns Whether the place is open water
     */
    spill(film: Film, x: number, z: number, amount: number, vx?: number, vz?: number): boolean;
    /** Sets oil on open water on fire. `size` 1 = as wide as a small ship. */
    ignite(x: number, z: number, size: number, seconds: number): void;
    /** Water that air drives up runs off to all sides and pushes away what floats there. `reach` in world units. */
    well(x: number, z: number, reach: number, seconds: number): void;
    /** Hands something over to wind and waves. False if nobody takes it: then it has to go down where it is. */
    float(thing: Floater): boolean;
}
/** The smooth line of the coast, for shaders that paint on the ground. */
export interface ShoreMap {
    /** World units to the bank in red: positive on the water, negative on land. */
    texture: THREE.Texture;
    /** First point of the map in the texture, and its size, in world units. */
    area: THREE.Vector4;
    /** The same for one place. */
    distanceAt(x: number, z: number): number;
}
const EMPTY: WaterSurface = { spill: () => false, ignite: () => { }, well: () => { }, float: () => false };
/** Passes everything on to the sea module, and to nobody while there is none. */
export class OpenWater implements WaterSurface {
    /** Missing on a map without water, and as long as nobody has painted it. */
    shore?: ShoreMap;
    /** Where the rivers of the map run, 1 = their usual pace. Missing in the same cases. */
    current?: { readonly isStill: boolean; readonly ways: Float32Array; at(x: number, z: number, target: { x: number; z: number }): void };
    private surface = EMPTY;
    /** @param surface Leave out to go back to water that carries nothing */
    install(surface: WaterSurface = EMPTY): void {
        this.surface = surface;
    }
    spill(film: Film, x: number, z: number, amount: number, vx: number = 0, vz: number = 0): boolean {
        return this.surface.spill(film, x, z, amount, vx, vz);
    }
    ignite(x: number, z: number, size: number, seconds: number): void {
        this.surface.ignite(x, z, size, seconds);
    }
    well(x: number, z: number, reach: number, seconds: number): void {
        this.surface.well(x, z, reach, seconds);
    }
    float(thing: Floater): boolean {
        return this.surface.float(thing);
    }
}
