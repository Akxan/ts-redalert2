import type { BodyType } from "../core/BodyPool";
import type { PieceModel } from "../core/pieces/LoosePiece";
import type { VfxContext } from "../core/VfxContext";
import type { DebrisTypes } from "../wreck/pieces/DebrisTypes";
import { findRamp, type Matter } from "./matter";
/** Torn off by a hit: nothing of it is clean any more. */
const torn = (model: string, soot: number, size = 1): PieceModel => ({ model, soot, size, rust: 0.6 });
/** Paints of roofs with red tiles, all others are of slate or felt. */
const RED_ROOFS: ReadonlySet<string | undefined> = new Set(["terracotta", "brick", "red", "orange", "copper"]);
/** What breaks out of things in the 3D view, by what they are made of at the place that was hit, see `Matter`. */
export class MatterPieces {
    /** What a shell knocks out of armour: nothing larger than a fist. */
    readonly bolts: BodyType;
    readonly plates: BodyType;
    readonly sheets: BodyType;
    readonly links: BodyType;
    /** Half a track that has run off its wheels. */
    readonly ribbon: BodyType;
    readonly clods: BodyType;
    readonly bricks: BodyType;
    readonly masonry: BodyType;
    readonly stones: BodyType;
    /** Lumps of concrete with the steel rods that held it together. */
    readonly concrete: BodyType;
    readonly slates: BodyType;
    readonly tiles: BodyType;
    readonly boards: BodyType;
    readonly splinters: BodyType;
    readonly frames: BodyType;
    readonly rags: BodyType;
    readonly bags: BodyType;
    readonly twigs: BodyType;
    /** Things that crews carry along on their vehicles, and the lid of a hatch. */
    readonly luggage: BodyType;
    readonly lid: BodyType;
    constructor({ palette }: VfxContext, debris: DebrisTypes) {
        const master = palette.row("master");
        const [plate, pipe, gear] = debris.metal, { links, chunk, brick, plank, splinter, tuft } = debris;
        const metal = (like: BodyType, radius: number, weight: number, models: readonly PieceModel[]) =>
            debris.create({ sprite: like.sprite, palette: like.palette, material: "metal" }, { radius, weight, models });
        const stone = (like: BodyType, radius: number, weight: number, models: readonly PieceModel[]) =>
            debris.create({ sprite: like.sprite, palette: master, material: "stone" }, { radius, weight, bounce: 0.25, friction: 0.55, models });
        const light = (radius: number, weight: number, models: readonly PieceModel[], drag = 0) =>
            debris.create({ sprite: splinter.sprite, palette: master, material: "wood" }, { radius, weight, drag, bounce: 0.15, floats: true, rest: 5, models });
        this.bolts = metal(gear, 12, 0.8, [{ model: "PC_GEAR", size: 0.4 }, { model: "PC_SPRING", size: 0.5 }, torn("PC_SHEET", 0.6, 0.35), { model: "PC_PIPE", size: 0.3 }]);
        this.plates = metal(plate, 34, 1, [torn("DPLATE", 0.4), torn("DARMOUR", 0.35), torn("DSKIRT", 0.4), torn("PIECE", 0.55, 0.8)]);
        this.sheets = metal(plate, 30, 0.45, [torn("PC_SHEET", 0.3), torn("PC_SHEET_RIBBED", 0.3, 0.7), torn("PC_SHEET", 0.5, 0.6)]);
        this.links = metal(links, 28, 1.3, ["PC_TRACK3", { model: "DLINKS", size: 0.7 }]);
        this.ribbon = debris.create({ sprite: links.sprite, palette: links.palette, material: "metal" }, { radius: 34, weight: 2.4, bounce: 0.04, friction: 0.9, models: ["PC_TRACK9", { model: "PC_TRACK9", size: 1.15 }] });
        this.clods = stone(brick, 10, 0.7, [{ model: "PC_CLOD", size: 0.7 }, "PC_PEBBLE", { model: "PC_CLOD_GRASS", size: 0.6 }]);
        this.bricks = stone(brick, 9, 0.9, ["PC_BRICK", "PC_BRICK_HALF", "PC_BRICK", { model: "PC_BRICK_HALF", size: 1.3 }]);
        this.masonry = stone(brick, 24, 1.2, ["PC_BRICKS", "PC_BRICKS_CORNER", { model: "PC_BRICKS", size: 0.8 }]);
        this.stones = stone(brick, 10, 1, ["PC_CONCRETE3", { model: "PC_PEBBLE", size: 1.6 }, { model: "PC_CONCRETE1", size: 0.5 }, { model: "PC_CONCRETE3", size: 0.7 }]);
        this.concrete = stone(chunk, 26, 1.5, ["PC_CONCRETE2", { model: "PC_SLAB", size: 0.75 }, "PC_CONCRETE4", { model: "PC_PILLAR", size: 0.55 }, "PC_CONCRETE2"]);
        this.slates = stone(brick, 14, 0.6, ["PC_TILE_GREY", { model: "PC_TILE_GREY", size: 0.8 }, "PC_TILE_GREY"]);
        this.tiles = stone(brick, 14, 0.6, ["PC_TILE_RED", "PC_TILE", { model: "PC_TILE_RED", size: 0.8 }]);
        this.boards = debris.create({ sprite: plank.sprite, palette: master, material: "wood" }, { radius: 26, weight: 0.5, bounce: 0.25, floats: true, rest: 5, models: ["PC_PLANK_SHORT", { model: "PC_PLANK", size: 0.8 }, { model: "PC_BOARDS", size: 0.7 }] });
        this.splinters = light(12, 0.3, ["PC_SPLINTER", { model: "PC_SPLINTER", size: 1.4 }, { model: "PC_PLANK_SHORT", size: 0.4 }]);
        this.frames = debris.create({ sprite: plank.sprite, palette: master, material: "glass" }, { radius: 26, weight: 0.5, bounce: 0.15, floats: true, rest: 5, models: ["PC_WINDOW", { model: "PC_WINDOW", size: 0.75 }] });
        this.rags = light(16, 0.12, ["PC_RAG", { model: "PC_RAG", size: 0.6 }, { model: "PC_CLOTH", size: 0.25 }], 2.2);
        this.bags = debris.create({ sprite: brick.sprite, palette: master, material: "wood" }, { radius: 16, weight: 1, bounce: 0.05, friction: 0.8, models: ["PC_SANDBAG", { model: "PC_SANDBAG", size: 0.8 }] });
        this.twigs = debris.create({ sprite: tuft.green.sprite, palette: master, material: "wood" }, { radius: 22, weight: 0.2, bounce: 0.1, drag: 1.6, floats: true, rest: 5, models: [{ model: "PC_BRANCH", size: 0.7 }, { model: "PC_BRANCH_DRY", size: 0.6 }] });
        this.luggage = metal(gear, 16, 0.8, ["PC_JERRYCAN", "PC_PACK", "PC_AMMOBOX", "PC_ROPE", { model: "PC_CABLE", size: 0.8 }, { model: "PC_PIPE", size: 0.45 }]);
        this.lid = metal(pipe, 18, 1.2, ["PC_HATCH"]);
    }
    /** What a solid hit knocks out of something, undefined if only dust and crumbs come. @param color Of the paint there */
    findSmall(matter: Matter, color = 0): BodyType | undefined {
        switch (matter) {
            case "armour":
                return this.bolts;
            case "track":
                return this.clods;
            case "brick":
                return this.bricks;
            case "plaster":
            case "concrete":
                return this.stones;
            case "tile":
                return RED_ROOFS.has(findRamp(color)) ? this.tiles : this.slates;
            case "wood":
            case "bark":
                return this.splinters;
            default:
                return undefined;
        }
    }
    /** What a heavy hit tears off. @param isUnit Vehicles have no window frames that could fall out */
    findLarge(matter: Matter, color: number | undefined, isUnit: boolean): BodyType | undefined {
        switch (matter) {
            case "armour":
                return this.plates;
            case "sheet":
                return this.sheets;
            case "track":
                return this.links;
            case "brick":
            case "plaster":
                return this.masonry;
            case "concrete":
                return this.concrete;
            case "wood":
                return this.boards;
            case "glass":
                return isUnit ? undefined : this.frames;
            case "cloth":
                return this.rags;
            case "earth":
                return this.bags;
            case "leaf":
            case "bark":
                return this.twigs;
            case "rubber":
                return undefined;
            default:
                return this.findSmall(matter, color);
        }
    }
}
