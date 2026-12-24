import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import type { PieceModel } from "../core/pieces/LoosePiece";
import { INK } from "../core/VfxPalette";
import { VoxelCloud } from "../wreck/cut/VoxelCloud";
import { drawCloud, getGameView } from "../wreck/cut/voxelView";
import { RUSTY, STEEL, WOOD, type Tones } from "../wreck/sprites/drawing";
/** Sides from which everything is drawn. */
export const FLOTSAM_VIEWS = 16;
/** Something that swims after a ship went down. */
export interface FlotsamKind {
    readonly sprite: SpriteRef;
    /** 0 = a sheet of paper, 1 = iron. Decides how long it swims. */
    readonly weight: number;
    /** Share of the wind that it catches. */
    readonly sail: number;
    /** Its longer side in pixels. */
    readonly width: number;
}
const { ink, steel, olive, earth, red, fire, snow, smoke, amber } = INK;
const PALE_WOOD: Tones = [earth[1], earth[2], earth[3], earth[4]];
const RED_PAINT: Tones = [red[1], red[2], red[2], red[3]];
const WHITE: Tones = [steel[1], steel[2], steel[3], steel[4]];
const ORANGE: Tones = [fire[1], fire[2], fire[3], fire[4]];
const OLIVE: Tones = [olive[1], olive[2], olive[3], olive[4]];
const ROPE: Tones = [earth[2], earth[3], earth[4], earth[5]];
const BLACK: Tones = [ink[0], ink[1], ink[2], ink[3]];
const PAPER: Tones = [snow[1], snow[2], snow[3], snow[4]];
const CREAM: Tones = [smoke[4], smoke[5], smoke[6], amber[5]];
interface Model {
    size: readonly [number, number, number];
    materials: readonly Tones[];
    /** Number of the material at a place, 0 = nothing. x runs along its length, z up from the water. */
    at(x: number, y: number, z: number): number;
    weight: number;
    sail: number;
}
/** Distance to the axis of something round that lies along x, compared with its radius. */
const roundness = (y: number, z: number, radius: number, middle: number) => Math.hypot(y, z - middle) / radius;
const MODELS: Record<string, Model> = {
    plank: {
        size: [15, 3, 1], materials: [WOOD, PALE_WOOD], weight: 0.4, sail: 0.012,
        at: (x, y) => (Math.abs(x) === 7 && y !== 0 ? 0 : (x + 20) % 7 === 0 ? 1 : 2),
    },
    brokenPlank: {
        size: [10, 4, 1], materials: [PALE_WOOD, WOOD], weight: 0.4, sail: 0.012,
        at: (x, y) => (x > 1 + ((y * 5 + 13) % 4) ? 0 : y < -1 ? 2 : 1),
    },
    raft: {
        size: [16, 11, 2], materials: [WOOD, PALE_WOOD], weight: 0.45, sail: 0.014,
        at: (x, y, z) => (z > 1 ? (Math.abs(Math.abs(x) - 4) < 1 && Math.abs(y) < 5 ? 1 : 0)
            : (y + 6) % 4 === 0 || x > 5 + ((y + 9) % 3) || x < -5 - ((y + 8) % 4) ? 0 : 2),
    },
    crate: {
        size: [9, 9, 5], materials: [PALE_WOOD, WOOD], weight: 0.55, sail: 0.022,
        at: (x, y, z) => (Math.abs(x) === 4 || Math.abs(y) === 4 ? (z === 5 || z === 1 || (Math.abs(x) === 4 && Math.abs(y) === 4) ? 2 : 1) : x === 0 || y === 0 ? 2 : 1),
    },
    ammoBox: {
        size: [11, 6, 4], materials: [OLIVE, BLACK, WHITE], weight: 0.75, sail: 0.015,
        at: (x, y, z) => (z === 4 && (Math.abs(x) === 5 || Math.abs(y) >= 3) ? 2 : z === 4 && y === 0 && Math.abs(x) < 3 ? 3 : 1),
    },
    barrel: {
        size: [11, 7, 5], materials: [STEEL, BLACK], weight: 0.6, sail: 0.02,
        at: (x, y, z) => (roundness(y, z, 3.6, 1.5) > 1 ? 0 : Math.abs(x) === 3 || Math.abs(x) === 5 ? 2 : 1),
    },
    drum: {
        size: [11, 7, 5], materials: [RED_PAINT, WHITE, RUSTY], weight: 0.6, sail: 0.02,
        at: (x, y, z) => (roundness(y, z, 3.6, 1.5) > 1 ? 0 : Math.abs(x) === 5 ? 3 : Math.abs(x) <= 1 ? 2 : 1),
    },
    hatch: {
        size: [13, 10, 2], materials: [STEEL, BLACK, WHITE], weight: 0.85, sail: 0.012,
        at: (x, y, z) => (Math.abs(x) === 6 && Math.abs(y) >= 4 ? 0 : z === 1 ? 1
            : Math.abs(Math.hypot(x, y) - 2.4) < 0.7 ? 2 : Math.abs(x) === 6 || Math.abs(y) >= 4 ? 3 : 0),
    },
    lifeRing: {
        size: [12, 12, 2], materials: [RED_PAINT, WHITE], weight: 0.15, sail: 0.024,
        at: (x, y) => {
            const distance = Math.hypot(x, y);
            return distance > 5.6 || distance < 2.7 ? 0 : Math.abs(Math.abs(x) - Math.abs(y)) < 2.4 ? 2 : 1;
        },
    },
    lifeJacket: {
        size: [8, 7, 2], materials: [ORANGE, WHITE], weight: 0.15, sail: 0.02,
        at: (x, y) => (x > 1 && Math.abs(y) < 2 ? 0 : Math.abs(x) === 4 && Math.abs(y) === 3 ? 0 : x === -1 ? 2 : 1),
    },
    lifeboat: {
        size: [31, 12, 6], materials: [WHITE, ORANGE, WOOD, BLACK], weight: 0.3, sail: 0.03,
        at: (x, y, z) => {
            const outline = (Math.abs(x) / 15.5) ** 2.6 + (Math.abs(y) / (4.6 + z * 0.25)) ** 2.2;
            if (outline > 1) {
                return 0;
            }
            const inner = (Math.abs(x) / 13.8) ** 2.6 + (Math.abs(y) / (3.3 + z * 0.25)) ** 2.2;
            return inner > 1 ? (z === 6 ? 2 : 1) : z <= 2 ? 4 : z === 4 && (x + 30) % 7 < 2 ? 3 : 0;
        },
    },
    papers: {
        size: [21, 17, 1], materials: [PAPER], weight: 0.02, sail: 0.008,
        at: (x, y) => ([[-8, -3], [-1, 5], [6, -6], [7, 3], [-3, -7]].some(([px, py]) => x >= px && x < px + 3 && y >= py && y < py + 2) ? 1 : 0),
    },
    oar: {
        size: [18, 3, 1], materials: [ROPE, RED_PAINT], weight: 0.35, sail: 0.01,
        at: (x, y) => (x < 4 ? (y === 0 ? 1 : 0) : x > 7 ? 2 : 1),
    },
    mattress: {
        size: [12, 7, 2], materials: [CREAM, STEEL], weight: 0.3, sail: 0.018,
        at: (x, y) => (Math.abs(x) === 6 && Math.abs(y) === 3 ? 0 : (x + 12) % 4 === 0 ? 2 : 1),
    },
    buoy: {
        size: [8, 8, 6], materials: [ORANGE, WHITE, BLACK], weight: 0.12, sail: 0.036,
        at: (x, y, z) => (z === 6 ? (x === 0 && y === 0 ? 3 : 0) : Math.hypot(x, y, z - 2) > 3.8 ? 0 : z === 3 ? 2 : 1),
    },
    cap: {
        size: [6, 6, 2], materials: [WHITE, BLACK], weight: 0.1, sail: 0.014,
        at: (x, y, z) => (Math.hypot(x, y) > (z === 2 ? 2.9 : 2.3) ? 0 : z === 1 ? 2 : 1),
    },
    rope: {
        size: [13, 11, 1], materials: [ROPE], weight: 0.5, sail: 0.004,
        at: (x, y) => (Math.abs(Math.hypot(x * 0.85, y) - 4) < 0.75 || (x > 2 && y === -4) ? 1 : 0),
    },
    plane: {
        size: [23, 19, 6], materials: [WHITE, BLACK, RED_PAINT], weight: 1.1, sail: 0.012,
        at: (x, y, z) => {
            const side = Math.abs(y);
            if (z >= 2 && z <= 4 && x > -11 && side <= (x > 7 ? 0 : z === 4 ? 1 : 2)) {
                return z === 4 && x > 2 && x < 7 ? 2 : 1;
            }
            const isWing = z === 2 && x < 4 - side * 0.6 && x > -4 - side * 0.3;
            const isTail = z === 3 && side <= 4 && x < -7 && x > -11 - side * 0.2;
            const isFin = z > 4 && Math.abs(side - 1) < 1 && x < -6 && x > -11;
            return isWing ? (side > 7 ? 3 : 1) : isTail || isFin ? 1 : z === 1 && ((x === 5 && y === 0) || (x === -3 && side === 2)) ? 2 : 0;
        },
    },
    plate: {
        size: [14, 10, 3], materials: [STEEL, RED_PAINT, BLACK], weight: 1.2, sail: 0.01,
        at: (x, y, z) => {
            const isRagged = Math.abs(x) + Math.abs(y) * 0.7 > 7 + ((x * 7 + y * 11 + 90) % 5) * 0.6;
            return isRagged || z !== 1 + Math.round((x + 7) / 7) ? 0 : (x + 14) % 5 === 0 ? 3 : y < -2 ? 2 : 1;
        },
    },
};
export type FlotsamName = keyof typeof MODELS;
/** What it is in the 3D view. */
export const FLOTSAM_MODELS: Record<FlotsamName, readonly PieceModel[]> = {
    plank: ["PC_PLANK", "PC_BOARDS", "PC_BEAM"],
    brokenPlank: ["PC_PLANK_SHORT", "PC_SPLINTER", "PC_CRATE_BROKEN"],
    raft: ["PC_RAFT", "PC_PALLET"],
    crate: ["PC_CRATE", "PC_CRATE_BROKEN"],
    ammoBox: ["PC_AMMOBOX"],
    barrel: ["PC_BARREL", "PC_DRUM_STEEL"],
    drum: ["PC_DRUM_RED", "PC_DRUM_BLUE", "PC_DRUM_OLIVE", "PC_JERRYCAN"],
    hatch: ["PC_HATCH"],
    lifeRing: ["PC_LIFERING"],
    lifeJacket: ["PC_LIFEJACKET"],
    lifeboat: ["PC_LIFEBOAT"],
    papers: ["PC_PAPERS"],
    oar: ["PC_OAR"],
    mattress: ["PC_MATTRESS"],
    buoy: ["PC_BUOY"],
    cap: ["PC_CAP"],
    rope: ["PC_ROPE"],
    plane: ["HORNET"],
    plate: ["PC_SHEET", { model: "PIECE", soot: 0.55, rust: 0.7 }, "PC_SHEET_RIBBED"],
};
/** Every kind by the name of its sprite. The pictures are for the row "master". */
export function defineFlotsam(bank: SpriteBank): ReadonlyMap<string, FlotsamKind> {
    return new Map(Object.keys(MODELS).map((name) => {
        const { size: [length, width], weight, sail } = MODELS[name];
        const spriteName = `sea.${name}`;
        const sprite = bank.has(spriteName) ? bank.get(spriteName) : drawModel(bank, spriteName, MODELS[name]);
        return [name, { sprite, weight, sail, width: Math.max(length, width) }];
    }));
}
function drawModel(bank: SpriteBank, name: string, model: Model): SpriteRef {
    const cloud = carve(model);
    const images = Array.from({ length: FLOTSAM_VIEWS }, (_, i) =>
        drawCloud(cloud, getGameView((i * 360) / FLOTSAM_VIEWS), (voxel, light) => {
            const tones = model.materials[cloud.colors[voxel] - 1];
            return tones[Math.min(tones.length - 1, Math.max(0, Math.floor((light - 0.4) * 4.6)))];
        }, [0, 0, 0]));
    return bank.capture(name, images) ?? bank.leaveOut(name, images.length);
}
/** Voxels of a model with the directions in which their surface looks. */
function carve({ size: [sizeX, sizeY, sizeZ], at }: Model): VoxelCloud {
    const halfX = Math.ceil(sizeX / 2);
    const halfY = Math.ceil(sizeY / 2);
    const materials = new Map<string, number>();
    for (let z = 1; z <= sizeZ; z++) {
        for (let y = -Math.floor(sizeY / 2); y < halfY; y++) {
            for (let x = -Math.floor(sizeX / 2); x < halfX; x++) {
                const material = at(x, y, z);
                if (material) {
                    materials.set(`${x},${y},${z}`, material);
                }
            }
        }
    }
    const isFilled = (x: number, y: number, z: number) => (materials.has(`${x},${y},${z}`) ? 1 : 0);
    const cloud = new VoxelCloud(materials.size);
    let i = 0;
    for (const [key, material] of materials) {
        const [x, y, z] = key.split(",").map(Number);
        const normal = [isFilled(x - 1, y, z) - isFilled(x + 1, y, z), isFilled(x, y - 1, z) - isFilled(x, y + 1, z), isFilled(x, y, z - 1) - isFilled(x, y, z + 1)];
        // The top counts more: it is what one sees from above.
        normal[2] = isFilled(x, y, z + 1) ? 0 : Math.max(normal[2], 0.9);
        const length = Math.hypot(...normal) || 1;
        cloud.positions.set([x, y, z - 0.5], i * 3);
        cloud.normals.set(normal.map((part) => part / length), i * 3);
        cloud.colors[i++] = material;
    }
    return cloud;
}
