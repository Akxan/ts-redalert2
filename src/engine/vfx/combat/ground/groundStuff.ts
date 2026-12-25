import { Paving, Surface } from "../../core/GroundModel";
import type { VfxContext } from "../../core/VfxContext";
import { Layer, layerAt } from "../../terrain/crater/strata";
import { LAYERS, MUD_TONES, ROWS, Tone } from "../../terrain/terrainTones";
import { isHard, SPLASH_DEPTH, type GroundMatter } from "../GroundMatter";
/** What a shot meets on the ground, and what therefore flies around. */
export enum Stuff {
    Meadow = 0,
    Earth,
    Mud,
    Sand,
    Snow,
    Ice,
    Rock,
    Asphalt,
    Concrete,
    /** Rain water in a crater or puddle. */
    Pool,
    /** Water that one could stand in: the bottom comes up with it. */
    Shallows,
    Lake
}
/** The place of a hit as it was before. */
export interface Site {
    readonly x: number;
    readonly z: number;
    /** Level of the ground, or of the water on it. */
    readonly y: number;
    readonly stuff: Stuff;
    readonly surface: Surface;
    /** World units that shells before this one took away. */
    readonly dug: number;
    /** Snow on top, 0 to 1. */
    readonly snow: number;
    /** 0 to 1. */
    readonly wet: number;
    /** World units of standing water. */
    readonly depth: number;
    /** Whether something that is thrown up here can come down on the other side of a bank. */
    readonly isByWater: boolean;
}
/** World units around a place on the water within which a bank makes it shallow, and that things fly from the land into the water. */
const BANK = 170;
const FLIGHT = 420;
const SOAKED = 0.35;
const FROZEN = 0.5;
/** World units above the ground up to which a hit on a building is one on its yard. */
const SLAB = 26;
/** Earth that is bare to so much has no grass left to throw up. */
const BARE = 0.55;
/** Colours of water in the air, from its shadows to foam. */
const LAKE_TONES = [0x2f6f9c, 0x5e9fc4, 0x93c3da, 0xbcdce9, 0xd6ebf2, 0xe8f4f8, 0xf6fbfd, 0xffffff];
const MURKY_TONES = [0x32281e, 0x43372a, 0x5a4a39, 0x776550, 0x8f7c63, 0xa39079, 0xc4b49c, 0xe4d8c3];
const FOUL_TONES = [0x3d4a40, 0x5b6a58, 0x7d8b74, 0x9aa88f, 0xb7c3ab, 0xccd6c1, 0xe0e7d6, 0xf3f6ee];
export function inspect(ctx: VfxContext, matter: GroundMatter, x: number, y: number, z: number): Site {
    const { ground, terrain, weather } = ctx;
    const floor = ground.floorY(x, z, y), onDeck = floor > ground.groundY(x, z) + 8;
    const kind = onDeck ? Surface.Hard : terrain.kindAt(x, z) ?? ground.surfaceAt(x, z, y);
    const site = {
        x, z, y: floor, surface: kind, dug: onDeck ? 0 : Math.max(0, -terrain.reliefAt(x, z)), snow: onDeck ? 0 : terrain.snowAt(x, z),
        wet: Math.max(weather.wetness, terrain.waterAt(x, z) > 0.5 ? 1 : 0), depth: 0, isByWater: isByBank(ground, x, y, z, FLIGHT),
    };
    if (ground.isAwash(x, z, y)) {
        return { ...site, stuff: isByBank(ground, x, y, z, BANK) ? Stuff.Shallows : Stuff.Lake, depth: 100 };
    }
    if (onDeck || isSlab(ctx, x, y, z)) {
        return { ...site, y: onDeck ? floor : Math.max(floor, y), stuff: Stuff.Concrete, surface: Surface.Hard, dug: 0, snow: 0 };
    }
    if (terrain.iceAt(x, z) > FROZEN) {
        return { ...site, stuff: Stuff.Ice };
    }
    const depth = matter.getPoolDepth(x, z, y);
    if (depth > SPLASH_DEPTH) {
        return { ...site, y: floor + depth, stuff: Stuff.Pool, depth };
    }
    const surface = ground.surfaceAt(x, z, y);
    if (matter.isMuddy(x, z, surface)) {
        return { ...site, stuff: Stuff.Mud };
    }
    return { ...site, stuff: matter.isSnowy(x, z, surface) ? Stuff.Snow : findDry(ctx, kind, x, z) };
}
/** Concrete that nothing digs into: the deck of a bridge, or the yard around a building. */
export function isSlab({ ground }: VfxContext, x: number, y: number, z: number): boolean {
    const floor = ground.floorY(x, z, y);
    return y < floor + SLAB && (floor > ground.groundY(x, z) + 8 || (ground.pavingOf(ground.indexAt(x, z)) === Paving.Yard && !ground.isAwash(x, z, y)));
}
function findDry({ terrain }: VfxContext, surface: Surface, x: number, z: number): Stuff {
    switch (surface) {
        case Surface.Hard:
            return Stuff.Asphalt;
        case Surface.Rock:
            return Stuff.Rock;
        case Surface.Sand:
        case Surface.Water:
            return Stuff.Sand;
        case Surface.Grass:
            return terrain.soilAt(x, z) > BARE ? Stuff.Earth : Stuff.Meadow;
        default:
            return Stuff.Earth;
    }
}
export function isWet({ stuff }: Site): boolean {
    return stuff >= Stuff.Pool;
}
/** Colours from dark to light of what comes from a depth below the untouched ground. */
export function getTones({ stuff, surface, snow }: Site, depth: number): readonly number[] {
    switch (stuff) {
        case Stuff.Mud:
            return MUD_TONES;
        case Stuff.Ice:
            return depth > 14 ? LAYERS[Layer.FrozenEarth] : ROWS[Tone.Ice];
        case Stuff.Snow:
            return depth < 8 * snow ? ROWS[Tone.Snow] : LAYERS[layerAt(isHard(surface) ? surface : Surface.Snow, depth)];
        case Stuff.Concrete:
            // Yards have no asphalt on top.
            return LAYERS[depth < 26 ? Layer.Hardcore : layerAt(surface, depth)];
        case Stuff.Pool:
        case Stuff.Shallows:
            return MUD_TONES;
        default:
            return LAYERS[layerAt(surface, depth)];
    }
}
/** Colours of the water itself. @param isStirred Where it has the bottom in it */
export function getWaterTones({ stuff, surface }: Site, isStirred = false): readonly number[] {
    return stuff === Stuff.Lake ? LAKE_TONES : isStirred || (stuff === Stuff.Pool && !isHard(surface)) ? MURKY_TONES : FOUL_TONES;
}
export function isSoaked({ wet }: Site): boolean {
    return wet > SOAKED;
}
/** Whether water ends or begins in one of eight directions. */
function isByBank(ground: VfxContext["ground"], x: number, y: number, z: number, reach: number): boolean {
    const isAwash = ground.isAwash(x, z, y);
    for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        if (ground.isAwash(x + Math.cos(angle) * reach, z + Math.sin(angle) * reach, y) !== isAwash) {
            return true;
        }
    }
    return false;
}
