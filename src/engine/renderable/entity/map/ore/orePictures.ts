import { OreKind, type OreField } from "@/engine/view3d/ground/ore/OreField";
import { gemColorAt } from "@/engine/view3d/ground/ore/gemPlaces";
import { noiseAt, smoothstep } from "@/engine/view3d/ground/ore/oreNoise";
import { hash } from "@/engine/view3d/things/hash";
const TILE = 256;
/** What a patch below the stones is made of. */
enum Patch {
    /** Earth coloured by the metal. */
    Rust,
    /** Dark rock of the crystals. */
    Rock,
    /** Earth without any ore: dug out, or worn bare around the field. */
    Earth,
    /** Sand coloured by the metal. */
    Sand,
}
const KINDS_OF_PATCH = 4;
/**
 * What the file `orefield` holds: groups of golden stones, groups of crystals, and patches of every kind, from dark to light.
 * Every variant of a group has twelve pictures from its first stone to all of them, every patch six from single clods to all of it.
 */
const VARIANTS = 24, STEPS = 12, PATCHES = 6, LEVELS = 6;
const FIRST_PATCH = 2 * VARIANTS * STEPS;
export const ORE_PICTURES = FIRST_PATCH + KINDS_OF_PATCH * PATCHES * LEVELS;
/** Variants of crystals that have mostly one of the four colours. */
const VARIANTS_OF_COLOR = VARIANTS / 4;
/** World units from one group to the next, and the direction of their rows, at an odd angle to the cells. */
const STEP = 84, COS = Math.cos(0.47), SIN = Math.sin(0.47);
/** How far a group may lie off its place, as a share of the step. */
const LOOSE = 0.62;
/** Richness from which on the ground is all earth, and how strongly bare earth without ore counts. */
const EARTHY = 0.42, BARE = 0.85;
/**
 * Feet and belts have worn the ground around the ore: from which share on single clods lie in the grass, the most that is bare
 * there, and how far chance moves it from place to place. Noise of this size opens and closes it, so that earth and grass reach
 * into each other in tongues.
 */
const FRINGE = { from: 0.25, most: 0.62, luck: 0.55, size: 2900, closed: 0.36, open: 0.6 } as const;
/** Size of the broad light and dark places on the ground, and how strongly they stand out. */
const SHADES = { size: 5200, strength: 1.9 } as const;
/** Above 1 the lodes stand out more against what lies between them. */
const CONTRAST = 1.45;
export const NO_PICTURE = -1;
/** The place of a group of stones and of the patch of earth below it. */
export interface OrePlace {
    readonly x: number;
    readonly z: number;
    /** Which stones lie there, 0 to 1. */
    readonly luck: number;
}
/** All places in a cell. The lattice belongs to the map, so no picture tells where a cell ends. */
export function listOrePlaces(rx: number, ry: number): OrePlace[] {
    const x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE, u = (x * COS + z * SIN) / STEP, v = (z * COS - x * SIN) / STEP;
    const reach = TILE / 2 * (COS + SIN) / STEP + 1, places: OrePlace[] = [];
    for (let j = Math.floor(v - reach); j <= v + reach; j++) {
        for (let i = Math.floor(u - reach); i <= u + reach; i++) {
            const along = (i + 0.5 + (hash(i, j, 1) - 0.5) * LOOSE) * STEP, across = (j + 0.5 + (hash(i, j, 2) - 0.5) * LOOSE) * STEP;
            const place = { x: along * COS - across * SIN, z: along * SIN + across * COS, luck: hash(i, j, 3) };
            if (Math.floor(place.x / TILE) === rx && Math.floor(place.z / TILE) === ry) {
                places.push(place);
            }
        }
    }
    return places;
}
/**
 * Finds out what is to be seen at a place now, `NO_PICTURE` if there is nothing.
 * @param isSand Whether the ground there is sand
 */
export function choosePictures(field: OreField, { x, z, luck }: OrePlace, chosen: { stones: number; patch: number }, isSand = false): void {
    const gold = field.richnessAt(x, z, OreKind.Gold), gems = field.richnessAt(x, z, OreKind.Gems), isGems = gems > gold, rich = Math.max(gold, gems);
    const step = Math.min(STEPS, Math.ceil(Math.pow(rich, CONTRAST) * STEPS - 0.15));
    const variant = isGems ? VARIANTS + gemColorAt(x, z) * VARIANTS_OF_COLOR + Math.floor(luck * VARIANTS_OF_COLOR) : Math.floor(luck * VARIANTS);
    chosen.stones = step > 0 ? variant * STEPS + step - 1 : NO_PICTURE;
    const tongue = smoothstep(FRINGE.closed, FRINGE.open, noiseAt(x + 640, z + 210, FRINGE.size, 1));
    const fringe = tongue * smoothstep(FRINGE.from, 1, field.wornAt(x, z)) * (1 - FRINGE.luck * (luck * 31 % 1)) * FRINGE.most;
    const dusty = smoothstep(0, EARTHY, rich), bare = Math.max(field.bareAt(x, z) * BARE, fringe), level = Math.min(LEVELS, Math.ceil(Math.max(dusty, bare) * LEVELS - 0.2));
    const kind = dusty >= bare && isGems ? Patch.Rock : isSand ? Patch.Sand : dusty >= bare ? Patch.Rust : Patch.Earth;
    const shade = 0.5 + (noiseAt(x, z + 480, SHADES.size, 2) - 0.5) * SHADES.strength + (luck * 97 % 1 - 0.5) * 0.4, patch = Math.min(PATCHES - 1, Math.max(0, Math.floor(shade * PATCHES)));
    chosen.patch = level > 0 ? FIRST_PATCH + (kind * PATCHES + patch) * LEVELS + level - 1 : NO_PICTURE;
}
