import type { OutdoorsTypes } from "../OutdoorsTypes";
import type { LooseKind } from "./Flyers";
export type LooseName = "sheet" | "tile" | "board" | "paper" | "cloth" | "greenLeaf" | "dryLeaf" | "greenTuft" | "dryTuft" | "snowyTuft" | "stick";
/** Everything the wind can tear off. Sizes and weights as they look best, not as they were weighed. */
export function describeLoose({ loose, nature: { leaf, tuft, splinter } }: OutdoorsTypes): Readonly<Record<LooseName, LooseKind>> {
    const aLeaf = { sink: 150, lift: 0.5, tumble: 2.2, hold: 210, bounce: 0, seconds: [5, 9] as const };
    const aTuft = { sink: 400, lift: 0.45, tumble: 1.6, hold: 330, bounce: 0.15, shadow: 5, seconds: [8, 14] as const };
    return {
        sheet: {
            sprite: loose.sheet, sink: 520, lift: 0.8, tumble: 2.6, hold: 390, bounce: 0.34, material: "metal", shadow: 14, seconds: [14, 24],
            models: ["PC_SHEET_RIBBED", "PC_SHEET", "PC_SHEET_RIBBED"],
        },
        tile: {
            sprite: loose.tile, sink: 860, lift: 0.55, tumble: 4, hold: 900, bounce: 0.28, material: "stone", seconds: [8, 14],
            models: ["PC_TILE", "PC_TILE_GREY", "PC_TILE_RED"],
        },
        board: {
            sprite: loose.board, sink: 640, lift: 0.7, tumble: 3, hold: 460, bounce: 0.3, material: "wood", shadow: 11, seconds: [12, 20],
            models: ["PC_PLANK_SHORT", "PC_PLANK", { model: "PC_BOARDS", size: 0.8 }],
        },
        paper: { sprite: loose.paper, sink: 170, lift: 0.6, tumble: 1.8, hold: 190, bounce: 0, seconds: [6, 12], models: [{ model: "PC_PAPER", isFine: true }] },
        cloth: {
            sprite: loose.cloth, sink: 240, lift: 0.6, tumble: 0.9, hold: 260, bounce: 0, shadow: 14, seconds: [10, 16],
            models: [{ model: "PC_CLOTH", size: 0.42 }, { model: "PC_RAG", size: 1.6 }],
        },
        greenLeaf: { sprite: leaf.green, ...aLeaf, models: [{ model: "PC_LEAF", isFine: true }] },
        dryLeaf: { sprite: leaf.dry, ...aLeaf, models: [{ model: "PC_LEAF_DRY", isFine: true }] },
        greenTuft: { sprite: tuft.green, ...aTuft, models: [{ model: "PC_TUFT", isFine: true }] },
        dryTuft: { sprite: tuft.dry, ...aTuft, models: [{ model: "PC_TUFT_DRY", isFine: true }] },
        snowyTuft: { sprite: tuft.snowy, ...aTuft, models: [{ model: "PC_TUFT_DRY", isFine: true, cover: { snow: 0.7, ice: 0, wet: 0, dust: 0 } }] },
        stick: {
            sprite: splinter, sink: 700, lift: 0.5, tumble: 3.4, hold: 480, bounce: 0.25, material: "wood", seconds: [8, 14],
            models: ["PC_SPLINTER", { model: "PC_BRANCH_DRY", size: 0.7 }, { model: "PC_SPLINTER", size: 1.5 }],
        },
    };
}
