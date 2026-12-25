import type { Hitter } from "../../core/BodyPool";
import type { Material, Thing } from "../../core/VfxSignals";
import type { SingleName } from "../levels";
/** How a thing sounds when it comes down. */
export interface ThingSound {
    /** On stone and asphalt. */
    readonly hard: SingleName;
    /** Another recording for earth. Without it that takes the high tones, see `dull`. */
    readonly soft?: SingleName;
    /** Hertz that earth leaves of it. */
    readonly dull?: number;
    readonly loudness?: number;
    readonly pitch?: number;
    /** World units from its middle to its ends as it was recorded. Larger ones are lower and louder. */
    readonly reach: number;
    /** Size of its splash, as in the signal. */
    readonly splash: number;
    /** So heavy that sand, snow and mud do not swallow it. */
    readonly isHeavy?: boolean;
    /** What else is heard of it, and how loud. */
    readonly also?: readonly [name: SingleName, loudness: number, pitch: number];
    /** How it slides on over hard ground. */
    readonly slide?: SingleName;
}
const LIGHT = 0.15;
/** Cloth, paper and grass come down without a sound. */
export const THING_SOUNDS: Readonly<Record<Exclude<Thing, "soft">, ThingSound>> = {
    tyre: { hard: "dropTyre", dull: 2600, reach: 26, splash: 1.2, isHeavy: true },
    wheel: { hard: "dropWheel", soft: "metalSoft", reach: 22, splash: 0.9, isHeavy: true },
    links: { hard: "dropLinks", dull: 2600, reach: 34, splash: 1, isHeavy: true, slide: "scrapeMetal" },
    engine: { hard: "metalHeavy", soft: "metalSoft", pitch: 1.05, reach: 42, splash: 2, isHeavy: true, slide: "scrapeMetal" },
    turret: { hard: "metalHeavy", soft: "metalSoft", loudness: 1.25, pitch: 0.78, reach: 70, splash: 3, isHeavy: true, also: ["hullBoom", 0.4, 1.05], slide: "scrapeMetal" },
    plate: { hard: "metalPlate", soft: "metalSoft", reach: 36, splash: 0.8 },
    sheet: { hard: "dropSheet", dull: 3000, reach: 42, splash: 0.9 },
    pipe: { hard: "metalPipe", soft: "metalSoft", reach: 34, splash: 0.6 },
    girder: { hard: "metalHeavy", soft: "metalSoft", pitch: 1.12, reach: 55, splash: 2, isHeavy: true, also: ["metalPipe", 0.8, 0.68], slide: "scrapeMetal" },
    drum: { hard: "dropDrum", dull: 2200, reach: 30, splash: 1.5, isHeavy: true },
    chunk: { hard: "stoneBig", dull: 1300, reach: 38, splash: 1.3, isHeavy: true, slide: "scrapeStone" },
    slab: { hard: "dropSlab", dull: 1500, reach: 50, splash: 2.4, isHeavy: true, slide: "scrapeStone" },
    brick: { hard: "dropBrick", dull: 1700, reach: 16, splash: 0.5 },
    tile: { hard: "dropTile", dull: 2400, reach: 15, splash: 0.35 },
    stone: { hard: "stoneSmall", dull: 1500, reach: 14, splash: 0.4 },
    plank: { hard: "woodPlank", dull: 1900, reach: 38, splash: 0.5 },
    splinter: { hard: "kickWood", dull: 2000, reach: 18, splash: LIGHT },
    log: { hard: "dropLog", dull: 1600, reach: 44, splash: 1.4, isHeavy: true },
    bough: { hard: "dropBough", dull: 6000, reach: 40, splash: 0.8 },
    goods: { hard: "dropGoods", dull: 2000, reach: 38, splash: 1, isHeavy: true },
    window: { hard: "shotGlass", dull: 7000, reach: 36, splash: 0.7 },
    helmet: { hard: "dropHelmet", dull: 2600, reach: 9, splash: 0.35 },
    rifle: { hard: "dropRifle", dull: 2400, reach: 22, splash: 0.5 },
    magazine: { hard: "dropRifle", dull: 2600, loudness: 0.55, pitch: 1.35, reach: 7, splash: LIGHT },
    shellCase: { hard: "dropCase", dull: 3000, reach: 15, splash: 0.3 },
    clod: { hard: "dropClod", soft: "dropClod", reach: 11, splash: 0.3 },
    sandbag: { hard: "dropClod", soft: "dropClod", loudness: 1.4, pitch: 0.68, reach: 24, splash: 1, isHeavy: true, also: ["sandPuff", 0.9, 0.9] },
    limb: { hard: "limbFall", dull: 2400, reach: 20, splash: 0.7 },
    scrap: { hard: "scrapeMetal", dull: 1900, loudness: 1.9, reach: 45, splash: 0.8, isHeavy: true, also: ["metalPlate", 0.35, 0.8] },
    rubble: { hard: "scrapeStone", dull: 1300, loudness: 1.8, reach: 40, splash: 0.9, isHeavy: true },
};
/** Models of the 3D view and sprites of the classic one, by parts of their names. The first that fits counts. */
const NAMES: readonly (readonly [RegExp, Thing])[] = [
    [/^TIRE/, "tyre"],
    [/WHEEL|GEAR/, "wheel"],
    [/TRACK|LINKS|SPRING|CABLE/, "links"],
    [/ENGINE/, "engine"],
    [/SHELLCASE|SHELLS|COMBATSHELL/, "shellCase"],
    [/SHEET|DUCT/, "sheet"],
    [/^PIECE|SKIRT|ARMOUR|PLATE|HATCH/, "plate"],
    [/GIRDER|TRUSS|WRECK\.BEAM/, "girder"],
    [/PIPE|AXLE|TUBE|ANGLE|LADDER|BLADE/, "pipe"],
    [/DRUM|JERRYCAN|STOVE|CANISTER|BUOY/, "drum"],
    [/CONCRETE|CHUNK|PILLAR|GRAVE|CROSS/, "chunk"],
    [/SLAB/, "slab"],
    [/BRICK/, "brick"],
    [/TILE/, "tile"],
    [/STONE|PEBBLE/, "stone"],
    [/PLANK|BOARD|OAR/, "plank"],
    [/SPLINTER/, "splinter"],
    [/LOG|BEAM/, "log"],
    [/BRANCH|WRECK\.TUFT/, "bough"],
    [/CHAIR|TABLE|_BED|CUPBOARD|SOFA|DOOR|CRATE|BARREL|PALLET|AMMOBOX|RAFT|LIFEBOAT|FURNITURE/, "goods"],
    [/WINDOW/, "window"],
    [/HELMET|HARDHAT/, "helmet"],
    [/RIFLE|WEAPON/, "rifle"],
    [/MAGAZINE/, "magazine"],
    [/CLOD/, "clod"],
    [/SANDBAG/, "sandbag"],
    [/GIB|LIMB/, "limb"],
    [/USHANKA|CAP$|HAT$|CLOTH|RAG|PAPER|LEAF|TUFT|TUMBLEWEED|MATTRESS|BOOT|LIFE|ROPE/, "soft"],
];
/** The second picture of a wheel that has come to rest is bare iron. */
const FALLEN_WHEEL = "wreck.fallenWheel";
const known = new Map<string, Thing | undefined>();
/** What it is that hits something. Undefined for what nobody has a name for. */
export function nameThing({ type, piece, variant }: Hitter): Thing | undefined {
    if (type.isFlesh) {
        return "limb";
    }
    const name = piece?.name ?? type.sprite.name;
    if (name === FALLEN_WHEEL) {
        return variant ? "wheel" : "tyre";
    }
    if (!known.has(name)) {
        const upper = name.toUpperCase();
        known.set(name, NAMES.find(([part]) => part.test(upper))?.[1]);
    }
    return known.get(name);
}
/** Parts of hulls and houses have no name, only a size: 1 = a small part, 3 = a whole wall. */
export function guessThing(material: Material, size: number, chance: number): Thing | undefined {
    switch (material) {
        case "metal":
            return size > 1.8 ? "engine" : size > 0.5 ? (chance < 0.5 ? "plate" : "sheet") : "pipe";
        case "stone":
            return size > 1.3 ? "slab" : size > 0.45 ? "chunk" : "brick";
        case "wood":
            return size > 1.6 ? "log" : size > 0.4 ? "plank" : "splinter";
        case "glass":
            return "window";
        default:
            return undefined;
    }
}
