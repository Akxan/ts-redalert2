import { POSITION_STEP, type Levels, type ModelDef, type Range } from '../ModelPack';
/** Something that stands on one foot and bends as a whole: signs, street lamps, traffic lights, masts, light fences. */
export interface Stand {
    /** Way of its top in a storm of 32 m/s, as a share of its height. */
    bend: number;
    /** Swings per second, and how soon they end. */
    pace: number;
    damping: number;
    /** Share of its height from which on it does not come all the way back, and up to which it can be bent for good. */
    yields: number;
    most: number;
    /** A fence only gives way across: the axis of the map along which it can lean, 0 = to all sides. */
    across: 0 | 1 | 2;
    /** Storms at once from which on it is bent for good, 1.7 if left out: steel stands more than the strongest gusts of a gale. */
    gives?: number;
}
/** By the names of the models. A sign flutters on a thin tube, a wooden mast hardly moves. */
const STANDS: readonly (readonly [RegExp, Omit<Stand, 'across'>])[] = [
    [/^(SIGN\d|LT_SGN|CASIN|CASTRT)/, { bend: 0.036, pace: 3.4, damping: 0.045, yields: 0.075, most: 0.42 }],
    [/^(LT_|CALIT|TRFF|CATS)/, { bend: 0.024, pace: 1.7, damping: 0.03, yields: 0.06, most: 0.17 }],
    [/^(POLE|CAPOL)/, { bend: 0.013, pace: 1.1, damping: 0.05, yields: 0.05, most: 0.1 }],
    [/^(CAFNC|FENCE)/, { bend: 0.024, pace: 4.2, damping: 0.09, yields: 0.09, most: 0.3 }],
];
/** An umbrella above a table, stuck into the sand: it leans over, swings, and stands crooked after a storm or a helicopter. */
const UMBRELLA: Stand = { bend: 1.1, pace: 1.5, damping: 0.16, yields: 0.16, most: 0.62, across: 0, gives: 0.12 };
const SHADED = /^CAMSC0[23]$/;
/** World units: the pole of an umbrella is thinner and higher than this, and its cloth wider. */
const STICK = [9, 40] as const;
const ROOF = 50;
/** World units: what is lower does not bend in the eye. */
const LOW = 60;
/** The foot is thinner than this share of the height, or it is no post but a bench or a billboard. */
const THIN_FOOT = 0.6;
const FOOT = 0.12;
/** How much weaker a corner of a fence gives way than its straight parts. */
const CORNER = 0.25;
/** Weight at the top: the shader takes half of what a byte holds for all the way, see `moveLoose`. */
const TOP_WEIGHT = 128;
/** Sum of the pivots of a part and all that carry it, upwards. */
function liftOf(def: ModelDef, part: number): number {
    let lift = 0;
    for (let i = part; i >= 0; i = def.parts[i].parent) {
        lift += def.parts[i].pivot[1];
    }
    return lift;
}
/** Pole and cloth of the only umbrella of a model. @returns Its height, and where it stands */
export function openUmbrella(name: string, def: ModelDef, indices: ArrayLike<number>, position: Int16Array, part: Uint8Array, mark: (height: number) => number): { stand: Stand; height: number; x: number; z: number } | undefined {
    if (!SHADED.test(name)) {
        return undefined;
    }
    const [first, count] = def.range, place = (vertex: number, axis: number): number => position[vertex * 4 + axis] * POSITION_STEP;
    let height = 0, x = 0, z = 0;
    for (let i = first; i < first + count; i++) {
        if (place(indices[i], 1) > height) {
            height = place(indices[i], 1);
        }
    }
    // The top of the cloth is right above the pole.
    let tops = 0;
    for (let i = first; i < first + count; i++) {
        if (place(indices[i], 1) > height - 1) {
            x += place(indices[i], 0);
            z += place(indices[i], 2);
            tops++;
        }
    }
    x /= tops;
    z /= tops;
    if (height < STICK[1]) {
        return undefined;
    }
    const code = mark(height);
    for (let i = first; i < first + count; i += 3) {
        const corners = [indices[i], indices[i + 1], indices[i + 2]], isCloth = corners.every((vertex) => place(vertex, 1) > height * 0.66 && Math.hypot(place(vertex, 0) - x, place(vertex, 2) - z) < ROOF);
        if (!isCloth && !corners.every((vertex) => Math.hypot(place(vertex, 0) - x, place(vertex, 2) - z) < STICK[0])) {
            continue;
        }
        for (const vertex of corners) {
            const weight = Math.round((place(vertex, 1) / height) * TOP_WEIGHT);
            part[vertex * 4 + 2] = weight;
            part[vertex * 4 + 3] = weight ? code : 0;
        }
    }
    return { stand: UMBRELLA, height, x, z };
}
const rangesOf = (list: Range | Levels): Range[] => Array.isArray(list) ? [list] : [list.core, list.detail, ...(list.fine ? [list.fine] : [])];
/**
 * Lets a model that is a post bend like an aerial: the higher a vertex, the more. Only touches vertices that do not sway already.
 * @param mark Last byte of `aPart` for what bends, for a height in world units
 * @returns Its height, undefined if it is no post
 */
export function standUp(name: string, def: ModelDef, indices: ArrayLike<number>, position: Int16Array, part: Uint8Array, mark: (height: number) => number): { stand: Stand; height: number } | undefined {
    const kind = STANDS.find(([pattern]) => pattern.test(name))?.[1], [left, , back, right, height, front] = def.bounds;
    if (!kind || height < LOW) {
        return undefined;
    }
    const isFence = kind === STANDS[3][1], wideX = right - left, wideZ = front - back;
    const lifts = def.parts.map((_, i) => liftOf(def, i)), ranges = [def.range, ...(def.levels ? rangesOf(def.levels) : []), ...Object.values(def.states ?? {}).flatMap(rangesOf)];
    const highOf = (vertex: number): number => position[vertex * 4 + 1] * POSITION_STEP + lifts[part[vertex * 4]];
    if (!isFence) {
        let footLeft = Infinity, footRight = -Infinity, footBack = Infinity, footFront = -Infinity;
        for (let i = def.range[0]; i < def.range[0] + def.range[1]; i++) {
            const vertex = indices[i];
            if (highOf(vertex) < height * FOOT) {
                footLeft = Math.min(footLeft, position[vertex * 4] * POSITION_STEP);
                footRight = Math.max(footRight, position[vertex * 4] * POSITION_STEP);
                footBack = Math.min(footBack, position[vertex * 4 + 2] * POSITION_STEP);
                footFront = Math.max(footFront, position[vertex * 4 + 2] * POSITION_STEP);
            }
        }
        if (!(Math.min(footRight - footLeft, footFront - footBack) < height * THIN_FOOT)) {
            return undefined;
        }
    }
    const code = mark(height);
    for (const [first, count] of ranges) {
        for (let i = first; i < first + count; i++) {
            const vertex = indices[i], at = vertex * 4;
            if (!part[at + 2]) {
                const weight = Math.round(Math.min(1, Math.max(0, highOf(vertex) / height)) * TOP_WEIGHT);
                part[at + 2] = weight;
                part[at + 3] = weight ? code : 0;
            }
        }
    }
    const isCorner = isFence && Math.min(wideX, wideZ) > 40 && Math.max(wideX, wideZ) > 100;
    return { height, stand: { ...kind, bend: kind.bend * (isCorner ? CORNER : 1), across: !isFence || Math.max(wideX, wideZ) < 100 ? 0 : wideX > wideZ ? 2 : 1 } };
}
