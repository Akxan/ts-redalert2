import { MASTER_COLORS, RAMP_START, type RampName } from "@/engine/view3d/model/MasterPalette";
import { KIND_MASK, MaterialKind, Surface, SURFACE_SHIFT, type ModelDef } from "@/engine/view3d/model/ModelPack";
import type { SpotPaint } from "@/engine/view3d/model/ModelSurface";
import { MATERIAL_KINDS } from "@/engine/view3d/material/PaletteTexture";
import { ArmorType } from "@/game/type/ArmorType";
import type { VfxPalette } from "../core/VfxPalette";
import type { Material } from "../core/VfxSignals";
import type { SmallFabric } from "../wreck/death/fabric";
/** What a thing is made of at one place of its model. */
export type Matter = "armour" | "sheet" | "track" | "rubber" | "glass" | "cloth" | "wood" | "bark" | "brick" | "concrete" | "plaster" | "tile" | "earth" | "leaf";
/** How it answers to a hit. */
export interface MatterRow {
    readonly sound: Material;
    /** 0 to 1, how many sparks a bullet strikes out of it. */
    readonly sparks: number;
    /** The same for chips that fly off, and for dust. */
    readonly chips: number;
    readonly dust: number;
    /** 0 to 1, how much of the way of a shot it takes: soft things let it through, hard ones throw it back. */
    readonly hardness: number;
    /** Colours of its chips and of its dust, see `VfxPalette.row`. */
    readonly chipRow: string;
    readonly dustRow: string;
}
const METAL = { sound: "metal" as const, chipRow: "smoke", dustRow: "smoke" };
const STONE = { sound: "stone" as const, sparks: 0.12, chips: 1, dust: 1 };
export const MATTERS: Record<Matter, MatterRow> = {
    armour: { ...METAL, sparks: 1, chips: 0.25, dust: 0, hardness: 1 },
    sheet: { ...METAL, sparks: 0.55, chips: 0.35, dust: 0.05, hardness: 0.35 },
    track: { ...METAL, sparks: 0.8, chips: 0.6, dust: 0.35, hardness: 0.9, chipRow: "dust", dustRow: "dust" },
    rubber: { sound: "wood", sparks: 0, chips: 0.7, dust: 0.15, hardness: 0.1, chipRow: "oil", dustRow: "smoke" },
    glass: { sound: "glass", sparks: 0, chips: 0.2, dust: 0, hardness: 0.1, chipRow: "smoke", dustRow: "smoke" },
    cloth: { sound: "wood", sparks: 0, chips: 0.15, dust: 0.5, hardness: 0, chipRow: "dust", dustRow: "dust" },
    wood: { sound: "wood", sparks: 0, chips: 1, dust: 0.35, hardness: 0.3, chipRow: "hits.wood", dustRow: "wreck.plaster" },
    // The trunk of a tree that lives: wet, tough and hardly any dust.
    bark: { sound: "wood", sparks: 0, chips: 1, dust: 0.12, hardness: 0.5, chipRow: "hits.wood", dustRow: "wreck.plaster" },
    brick: { ...STONE, hardness: 0.75, chipRow: "hits.brick", dustRow: "hits.brickdust" },
    concrete: { ...STONE, sparks: 0.2, hardness: 0.85, chipRow: "wreck.concrete", dustRow: "wreck.concrete" },
    plaster: { ...STONE, sparks: 0, hardness: 0.4, chipRow: "hits.plaster", dustRow: "hits.plaster" },
    tile: { ...STONE, sparks: 0, dust: 0.5, hardness: 0.45, chipRow: "hits.brick", dustRow: "hits.brickdust" },
    earth: { sound: "stone", sparks: 0, chips: 0.6, dust: 1, hardness: 0, chipRow: "sand", dustRow: "sand" },
    leaf: { sound: "wood", sparks: 0, chips: 0, dust: 0, hardness: 0, chipRow: "hits.wood", dustRow: "smoke" },
};
/** Everything that rings when it is hit and gives sparks. */
export function isMetal(matter: Matter): boolean {
    return matter === "armour" || matter === "sheet" || matter === "track";
}
export function isWooden(matter: Matter): boolean {
    return matter === "wood" || matter === "bark";
}
export function isMasonry(matter: Matter): boolean {
    return matter === "brick" || matter === "concrete" || matter === "plaster" || matter === "tile";
}
/** Colours that the dust of the usual fabrics does not have: red brick, white plaster, the light inside of wood. */
export function addMatterColors(palette: VfxPalette): void {
    const tones = (name: RampName, picks: readonly number[]) => picks.map((tone) => MASTER_COLORS[RAMP_START[name] + tone]);
    palette.addRamp("hits.brick", tones("brick", [1, 2, 3, 3, 4, 4, 5, 6]));
    palette.addRamp("hits.brickdust", tones("brick", [3, 4, 5, 5, 6, 6, 7, 7]));
    palette.addRamp("hits.plaster", tones("cream", [2, 3, 4, 5, 5, 6, 6, 7]));
    palette.addRamp("hits.wood", tones("timber", [1, 2, 3, 4, 5, 5, 6, 7]));
}
const SURFACES: Partial<Record<Surface, Matter>> = {
    [Surface.Cast]: "armour", [Surface.Sheet]: "sheet", [Surface.Tread]: "track", [Surface.Concrete]: "concrete", [Surface.Plaster]: "plaster",
    [Surface.Brick]: "brick", [Surface.Stone]: "concrete", [Surface.Felt]: "tile", [Surface.Tile]: "tile", [Surface.Planks]: "wood", [Surface.Canvas]: "cloth",
    [Surface.Rubber]: "rubber", [Surface.Glass]: "glass", [Surface.Cloth]: "cloth", [Surface.Leather]: "cloth", [Surface.Gravel]: "earth",
};
/** Masonry of these colours, anything else of it is concrete. */
const MASONRY: Partial<Record<RampName, Matter>> = { brick: "brick", terracotta: "tile", cream: "plaster", white: "plaster", red: "brick", orange: "plaster" };
/** What has no colour of metal or stone on things that stand around. */
const SOFT: Partial<Record<RampName, Matter>> = {
    glass: "glass", cloth: "cloth", leaf: "leaf", conifer: "leaf", field: "leaf", wood: "wood", timber: "wood", sand: "earth", brick: "brick", terracotta: "tile",
    stone: "concrete", skin: "cloth",
};
const LAMPS = [240, 247] as const;
const TRACKS = /^(track|belt|idler|sprocket|roller)/i;
const WHEELS = /^(wheel|steer|tyre|tire)/i;
const PANES = /window|glass|pane|canopy|screen/i;
const TARPS = /tarp|canvas|cover|flag|awning/i;
const RAMPS = Object.entries(RAMP_START) as [RampName, number][];
/** @param color Index in the master palette */
export function findRamp(color: number): RampName | undefined {
    return RAMPS.find(([, first]) => color >= first && color < first + 8)?.[0];
}
export function isGlass(color: number): boolean {
    return findRamp(color) === "glass" || (color >= LAMPS[0] && color <= LAMPS[1]);
}
/** How far a roof looks up: more than a wall, less than a floor. */
const ROOF = [0.18, 0.97] as const;
/** What roofs are covered with, unless they are metal or somebody has said otherwise. */
const ROOFING: ReadonlySet<Matter> = new Set<Matter>(["concrete", "brick", "plaster", "tile"]);
/** Colours of bricks and tiles: nobody builds steel towers of them. */
const KILN: ReadonlySet<RampName> = new Set<RampName>(["brick", "terracotta", "red", "orange"]);
/** Paints of wood that is not a roof made of something else. */
const BOARDS: ReadonlySet<RampName | undefined> = new Set<RampName>(["wood", "timber"]);
/** Units with this armour are welded out of thick plates, all others out of thin sheets. */
function isArmoured(armor: ArmorType | undefined): boolean {
    return armor === ArmorType.Heavy || armor === ArmorType.Medium || armor === ArmorType.Steel || armor === ArmorType.Concrete;
}
/**
 * What a place on a model is made of. New models say so themselves, for the older ones it follows from the name of the part and the colour.
 * @param paint What the ray has met there
 * @param fabric Of the whole structure, left out for units
 * @param rise Upward share of the direction out of the surface
 */
export function findMatter(def: ModelDef, paint: SpotPaint, armor: ArmorType | undefined, fabric?: SmallFabric, rise = 0): Matter {
    const matter = readMatter(def, paint, armor, fabric), isRoof = fabric && fabric !== "steel" && def.kind !== "wall" && rise > ROOF[0] && rise < ROOF[1];
    return isRoof && (ROOFING.has(matter) || matter === "wood" && !BOARDS.has(findRamp(paint.color))) ? "tile" : matter;
}
/** Leaves are all that is lit from both sides on a tree. @param kind Of a `SpotPaint` */
export function isLeaf(kind: number): boolean {
    return (kind & KIND_MASK) === MaterialKind.None;
}
function readMatter({ kind: modelKind, parts, anims }: ModelDef, { part, color, kind }: SpotPaint, armor: ArmorType | undefined, fabric?: SmallFabric): Matter {
    const isUnit = modelKind === "vehicle" || modelKind === "ship" || modelKind === "aircraft", plate: Matter = isUnit && modelKind !== "aircraft" && isArmoured(armor) ? "armour" : "sheet";
    const name = parts[part]?.name ?? "", ramp = findRamp(color), own = SURFACES[(kind >> SURFACE_SHIFT) as Surface];
    if (modelKind === "tree") {
        return isLeaf(kind) ? "leaf" : "bark";
    }
    if (isUnit && TRACKS.test(name)) {
        return "track";
    }
    if (isUnit && WHEELS.test(name)) {
        const hasTracks = Object.values(anims ?? {}).some((anim) => anim.kind === "tread" || anim.kind === "belt");
        return hasTracks ? "track" : ramp === "asphalt" || ramp === "gun" || ramp === undefined ? "rubber" : "sheet";
    }
    if (own) {
        // The road over a bridge has the same tar as a roof.
        return own === "armour" && !isArmoured(armor) ? "sheet" : own === "tile" && modelKind === "bridge" ? "concrete" : own;
    }
    if (isGlass(color) || PANES.test(name)) {
        return "glass";
    }
    if (TARPS.test(name)) {
        return "cloth";
    }
    if (fabric === "sand") {
        return "earth";
    }
    const material = kind & KIND_MASK || MATERIAL_KINDS[color];
    if (isUnit) {
        // Everything else on a vehicle is paint on metal, but for boxes and tarpaulins.
        return material === MaterialKind.Wood ? "wood" : ramp === "cloth" || (kind & KIND_MASK) === MaterialKind.None && ramp !== undefined && SOFT[ramp] === "cloth" ? "cloth" : plate;
    }
    switch (material) {
        case MaterialKind.Wood:
            return "wood";
        case MaterialKind.Masonry:
            // The windings of a coil have the colour of bricks, light boards of a wooden house that of stone.
            return fabric === "steel" && ramp && KILN.has(ramp) ? "sheet" : ramp && MASONRY[ramp] || (fabric === "wood" ? "wood" : "concrete");
        case MaterialKind.Metal:
        case MaterialKind.Copper:
        case MaterialKind.Burnt:
            // White and cream walls of houses look like painted metal to those who only know the colour.
            return (kind & KIND_MASK) === MaterialKind.ByRamp && fabric !== "steel" && (ramp === "cream" || ramp === "white") ? "plaster" : plate;
        default:
            return ramp && (ramp !== "stone" || fabric !== "wood") && SOFT[ramp] || (fabric === "wood" ? "wood" : fabric === "steel" ? "sheet" : "concrete");
    }
}
