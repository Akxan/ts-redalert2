import { POSITION_STEP, type ModelDef } from './ModelPack';
import { isAround, type Piece, type PieceCutter } from './pieces';
/** The lower edge of a coat, a robe or a skirt. In the packs it is one tube around the hips and one around each thigh. */
export interface Hem {
    readonly part: number;
    /** World units from where the cloth hangs down to its edge. */
    readonly length: number;
}
export enum StrandKind { Scarf, Hair, Aerial }
/** Something long and thin that is held at one end. */
export interface Strand {
    readonly part: number;
    readonly kind: StrandKind;
}
/** What the wind can move on somebody. Most people wear nothing of the kind. */
export interface Clothes {
    readonly hems: readonly Hem[];
    /** Half the width of his coat at the hem, in world units. */
    readonly wideX: number;
    readonly wideZ: number;
    readonly strand?: Strand;
}
/** What such a tube is like, in steps of a stored position. It is open at both ends, so it has only two triangles for each of its eight sides. */
const ON = ['hips', 'thighL', 'thighR'] as const;
const SHORTEST = 30;
const NARROWEST = 24;
const TRIANGLES = 16;
/** The end of a scarf on the breast: the box around it, the same for all who wear one. */
const SCARF = { low: [16, 34, 6], high: [29, 74, 20] } as const;
const NEARLY = 3;
/** Long hair and aerials by model: the part they grow out of, their joint, and places that only they have inside. All in steps of a stored position. */
const LONG: Readonly<Record<string, readonly [kind: StrandKind, on: string, joint: readonly number[], ...places: (readonly number[])[]]>> = {
    TANY: [StrandKind.Hair, 'head', [-26, 41, 0], [-28, 41, 0], [-38, 18, 0]],
    CIV1: [StrandKind.Hair, 'head', [-10, 28, 0], [-11, -10, 0]],
    CIVBF: [StrandKind.Hair, 'head', [-10, 28, 0], [-11, -16, 0]],
    BORIS: [StrandKind.Aerial, 'gear', [-14, 6, -16], [-14, 60, -16]],
    LUNR: [StrandKind.Aerial, 'head', [-17, 38, 34], [-17, 60, 34]],
};
/**
 * Makes the hems of coats and skirts, the ends of scarves, long hair and aerials parts of their own. In the packs they are one piece with the
 * body. Without wind they stay where they were built. The new parts begin with the name of the one they hang on.
 */
export function giveClothes(cutter: PieceCutter): void {
    const { index: { models }, position } = cutter.pack;
    for (const [name, def] of Object.entries(models)) {
        if (def.kind !== 'person') {
            continue;
        }
        const hems: Hem[] = [], { parts } = def, held = findStrand(cutter, name, def), tubes = ON.map((on) => {
            const number = parts.findIndex((part) => part.name === on);
            return { on, number, tube: number < 0 ? undefined : cutter.find(def, number).find(isTube) };
        });
        const strand: Strand | undefined = held && { part: cutter.hang(def, held.vertices, `${held.on}Strand`, held.joint, held.parent), kind: held.kind };
        let wideX = 0, wideZ = 0;
        for (const { on, number, tube } of tubes) {
            if (tube) {
                const { low, high } = tube, middle = (low[1] + high[1]) / 2, joint = [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2];
                const lower = [...tube.vertices].filter((vertex) => position[vertex * 4 + 1] < middle);
                hems.push({ part: cutter.hang(def, lower, `${on}Hem`, joint, number), length: (high[1] - low[1]) * POSITION_STEP });
                wideX = Math.max(wideX, (high[0] - low[0]) / 2 * POSITION_STEP);
                wideZ = Math.max(wideZ, Math.abs(parts[number].pivot[2]) + Math.max(-low[2], high[2]) * POSITION_STEP);
            }
        }
        if (hems.length || strand) {
            def.clothes = { hems, wideX, wideZ, strand };
        }
    }
}
/** A belt is lower, and the legs of a body are closed at their ends. */
function isTube({ triangles, low, high }: Piece): boolean {
    return triangles <= TRIANGLES && high[1] - low[1] > SHORTEST && low[1] < -SHORTEST && low[0] < -NARROWEST && high[0] > NARROWEST;
}
function findStrand(cutter: PieceCutter, name: string, def: ModelDef): { vertices: number[]; kind: StrandKind; on: string; joint: readonly number[]; parent: number } | undefined {
    const [kind, on, joint, ...places] = LONG[name] ?? [StrandKind.Scarf, 'chest', [(SCARF.low[0] + SCARF.high[0]) / 2, SCARF.high[1], (SCARF.low[2] + SCARF.high[2]) / 2]] as const;
    const parent = def.parts.findIndex((part) => part.name === on), pieces = parent < 0 ? [] : cutter.find(def, parent);
    const own = kind === StrandKind.Scarf ? pieces.filter(isScarf) : pieces.filter((piece) => places.some((place) => isAround(piece, place)));
    return own.length ? { vertices: own.flatMap(({ vertices }) => [...vertices]), kind, on, joint, parent } : undefined;
}
function isScarf({ low, high }: Piece): boolean {
    return SCARF.low.every((at, axis) => Math.abs(low[axis] - at) < NEARLY) && SCARF.high.every((at, axis) => Math.abs(high[axis] - at) < NEARLY);
}
