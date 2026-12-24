import { METER } from "@/engine/view3d/things/proportions";
import type { BodyType } from "../../core/BodyPool";
import type { LoosePiece } from "../../core/pieces/LoosePiece";
/** What a loose thing is, as far as the wind and the ground care. */
export interface Matter {
    /** Kilograms. */
    readonly mass: number;
    /** On a hard and dry floor, 0 = ice, 1 = rubber. */
    readonly friction: number;
    readonly bounce: number;
    /** Share of the box around it that stands in the way of the wind. */
    readonly fill: number;
}
type Entry = readonly [kilograms: number, friction: number, bounce: number, fill?: number];
const STEEL = 0.45, WOOD = 0.5, STONE = 0.65, RUBBER = 0.85, CLOTH = 0.6, FLESH = 0.5;
/** The first pattern that fits counts. Weights are those of the real things. */
const THINGS: readonly (readonly [pattern: RegExp, entry: Entry])[] = [
    [/^PC_SHEET_RIBBED/, [9.5, STEEL, 0.2, 0.95]], [/^PC_SHEET/, [8.5, STEEL, 0.2, 0.95]],
    [/^PC_GIRDER/, [95, STEEL, 0.15, 0.6]], [/^PC_ANGLE/, [32, STEEL, 0.2, 0.5]], [/^PC_TRUSS/, [55, STEEL, 0.15, 0.35]], [/^PC_LADDER/, [14, STEEL, 0.25, 0.35]],
    [/^PC_PIPE/, [21, STEEL, 0.25, 0.75]], [/^PC_GEAR/, [45, STEEL, 0.2]], [/^PC_SPRING/, [18, STEEL, 0.4, 0.6]], [/^PC_CABLE/, [6, CLOTH, 0.1, 0.4]],
    [/^PC_DUCT/, [7, STEEL, 0.25]], [/^PC_TRACK3/, [45, STEEL, 0.1]], [/^PC_TRACK/, [100, STEEL, 0.1]], [/^TIRE/, [11, RUBBER, 0.6, 0.85]], [/^(PC_WHEEL|DWHEEL)/, [26, RUBBER, 0.5, 0.9]],
    [/^PC_AXLE/, [60, STEEL, 0.2, 0.7]], [/^PC_HATCH/, [35, STEEL, 0.2]], [/^PC_EMBERS/, [60, STONE, 0.05]],
    [/^PC_(BRICK_HALF|PEBBLE)/, [1.8, STONE, 0.25]], [/^PC_BRICKS/, [34, STONE, 0.15]], [/^PC_BRICK/, [3.2, STONE, 0.25]],
    [/^PC_TILES/, [13, STONE, 0.15, 0.9]], [/^PC_TILE/, [2.8, STONE, 0.2, 0.95]], [/^PC_CLOD/, [9, STONE, 0.05]], [/^PC_CONCRETE3/, [28, STONE, 0.2]],
    [/^PC_(CONCRETE|SLAB|PILLAR|STONE|GRAVE)/, [230, STONE, 0.12]],
    [/^PC_PLANK_SHORT/, [4, WOOD, 0.3, 0.95]], [/^PC_PLANK/, [11, WOOD, 0.3, 0.95]], [/^PC_BOARDS/, [15, WOOD, 0.25, 0.9]], [/^PC_BEAM/, [65, WOOD, 0.2]],
    [/^PC_SPLINTER/, [0.7, WOOD, 0.35, 0.7]], [/^PC_WINDOW/, [16, WOOD, 0.15, 0.6]], [/^PC_DOOR/, [21, WOOD, 0.2, 0.95]], [/^PC_CRATE/, [26, WOOD, 0.2, 0.85]],
    [/^PC_PALLET/, [18, WOOD, 0.2, 0.7]], [/^PC_CHAIR/, [5, WOOD, 0.3, 0.45]], [/^PC_TABLE/, [22, WOOD, 0.2, 0.5]], [/^PC_(BED|SOFA|CUPBOARD|STOVE)/, [55, WOOD, 0.1, 0.85]],
    [/^PC_(LOG|FIR)/, [150, WOOD, 0.15]], [/^PC_BRANCH_DRY/, [2.6, WOOD, 0.25, 0.35]], [/^PC_BRANCH/, [7, WOOD, 0.2, 0.55]],
    [/^PC_DRUM/, [17, STEEL, 0.35, 0.95]], [/^PC_JERRYCAN/, [4.4, STEEL, 0.3]], [/^PC_BARREL/, [38, WOOD, 0.3, 0.95]], [/^PC_BUOY/, [40, STEEL, 0.3, 0.7]],
    [/^PC_LEAF/, [0.003, CLOTH, 0]], [/^PC_TUFT/, [0.25, CLOTH, 0, 0.5]], [/^PC_TUMBLEWEED/, [1.1, CLOTH, 0.45, 0.6]], [/^PC_PAPERS/, [0.05, CLOTH, 0]], [/^PC_PAPER/, [0.02, CLOTH, 0]],
    [/^PC_HELMET/, [1.4, STEEL, 0.4, 0.85]], [/^PC_HARDHAT/, [0.42, STEEL, 0.45, 0.85]], [/^PC_USHANKA/, [0.3, CLOTH, 0.1, 0.8]], [/^PC_CAP/, [0.12, CLOTH, 0.1, 0.85]],
    [/^PC_RIFLE/, [3.8, STEEL, 0.25, 0.6]], [/^PC_TUBE/, [7, STEEL, 0.25, 0.8]], [/^PC_BOOT/, [0.9, RUBBER, 0.2, 0.8]], [/^PC_PACK/, [9, CLOTH, 0.05]],
    [/^PC_AMMOBOX/, [3.4, STEEL, 0.25]], [/^PC_SHELLCASE/, [2.3, STEEL, 0.4]], [/^PC_BRASS/, [0.02, STEEL, 0.45]], [/^PC_MAGAZINE/, [0.35, STEEL, 0.3]],
    [/^PC_SHELLS/, [30, STEEL, 0.2]], [/^PC_SANDBAG/, [18, CLOTH, 0]], [/^PC_(RAG|LIFEJACKET)/, [0.6, CLOTH, 0, 0.8]], [/^PC_CLOTH/, [5, CLOTH, 0, 0.8]],
    [/^PC_RIBS/, [2.4, WOOD, 0.15, 0.5]], [/^PC_(BONE|SKULL)/, [0.8, WOOD, 0.3, 0.7]], [/^PC_CROSS/, [14, WOOD, 0.2, 0.4]],
    [/^PC_RAFT/, [38, CLOTH, 0.2]], [/^PC_LIFERING/, [2.6, CLOTH, 0.3, 0.6]], [/^PC_MATTRESS/, [12, CLOTH, 0.1]], [/^PC_OAR/, [2.8, WOOD, 0.3, 0.6]], [/^PC_ROPE/, [4, CLOTH, 0]],
    [/^PC_HEAP/, [900, STONE, 0]], [/^PC_LIFEBOAT/, [260, WOOD, 0.1]], [/^DLINKS/, [70, STEEL, 0.1]], [/^DBLADE/, [38, STEEL, 0.3, 0.9]],
];
/**
 * Share of the box around a limb that counts as flesh: the models are thicker than people are, so that one can see them from above,
 * but a forearm weighs 1.7 kg all the same. And kilograms per cubic metre of flesh and of everything that is in no list.
 */
const LIMB_FILL = 0.22;
const FLESH_DENSITY = 1040;
const UNKNOWN_DENSITY = 420;
const LEAST_MASS = 0.05;
/** The table is for things in their usual size. Larger ones are heavier, though not thicker in the same way. */
const GROWTH = 2.6;
const known = new Map<string, Entry | undefined>();
function find(name: string): Entry | undefined {
    if (!known.has(name)) {
        known.set(name, THINGS.find(([pattern]) => pattern.test(name))?.[1]);
    }
    return known.get(name);
}
export function weigh({ isFlesh, weight, friction, bounce }: BodyType, piece: LoosePiece): Matter {
    const entry = find(piece.name), { tumbler: { shape: { half }, scale } } = piece;
    if (entry && !isFlesh) {
        const [kilograms, grip, spring, fill = 0.85] = entry;
        return { mass: kilograms * scale ** GROWTH, friction: grip, bounce: spring, fill };
    }
    const volume = (8 * half.x * half.y * half.z * scale ** 3) / METER ** 3;
    return isFlesh ? { mass: Math.max(LEAST_MASS, volume * LIMB_FILL * FLESH_DENSITY), friction: FLESH, bounce: 0.12, fill: 0.75 }
        : { mass: Math.max(LEAST_MASS, volume * UNKNOWN_DENSITY * Math.max(0.3, weight)), friction: Math.max(0.3, friction), bounce, fill: 0.85 };
}
