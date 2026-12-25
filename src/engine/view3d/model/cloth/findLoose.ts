import { KIND_MASK, MaterialKind, POSITION_STEP, type Levels, type ModelDef, type PackIndex, type Range, type Vector } from '../ModelPack';
import { openUmbrella, standUp, type Stand } from './posts';
/** What a vertex that sways belongs to, the upper two bits of the last byte of `aPart`. 0 = leaves and awnings. */
export enum Loose {
    /** Hangs on a pole. Its first axis points away from the pole. */
    Flag = 1,
    /** An aerial that stands on one end, or hangs down from it, and every post that bends as a whole. */
    Mast = 2,
    /** Held at both ends. */
    Cable = 3
}
/** The other six bits: its length in steps of so many world units. */
export const FLAG_STEP = 8;
export const MAST_STEP = 8;
const MOST_STEPS = 63;
/** Share of the height of a post at which most of the wind takes hold of it. */
const POST_HEIGHT = 0.7;
/** What of a model the wind can move, and where it asks for the wind. World units, relative to its origin, everything at rest. */
export interface Airy {
    at: Vector;
    /** Lengths, 0 = it has none. */
    flag: number;
    mast: number;
    cable: number;
    /** It is a post, and `mast` is its height. */
    stand?: Stand;
}
/** The makers of the models let a flag sway by this power of the way from the axis of its pole, 255 at its end. */
const FLAG_POWER = 0.885;
const WHOLE = 255;
/** World units from the axis of a pole to the edge of its flag, at most: the models leave a gap there. */
const HOIST = 6;
/** Parts of the same flag or aerial are no further apart than this. */
const SAME_FLAG = 16;
const SAME_MAST = 26;
/** Something metal that sways more the higher it is stands on its foot, a cable hangs lowest where it sways most. Thinner things than this are no cables. */
const UPRIGHT = 0.5;
const THIN = 12;
const RIGID: readonly ModelDef['kind'][] = ['tree', 'person', 'animal', 'wall', 'bridge'];
/** Of these nothing but leaves sways, unless they have a flag, an aerial or a cable. */
const GROWING: readonly ModelDef['kind'][] = ['prop', 'overlay'];
interface Pole {
    part: number;
    x: number;
    z: number;
    dirX: number;
    dirZ: number;
    /** From the axis to the edge of the flag in the model, and to its end. */
    from: number;
    length: number;
}
interface Mast {
    part: number;
    x: number;
    z: number;
    low: number;
    high: number;
    vertices: number[];
}
/**
 * Finds flags, aerials and cables among all that sways, while a pack is read. A flag is turned until it flies along the first axis
 * from its pole, and is made flat: how it hangs and which waves it throws is up to the wind then. Writes into `position`, `normal` and
 * the last two bytes of `part`, and gives the models that have something loose an `airy`.
 */
export function findLoose({ models }: PackIndex, indices: ArrayLike<number>, position: Int16Array, normal: Int8Array, part: Uint8Array): void {
    const markMast = (height: number): number => Loose.Mast << 6 | Math.min(MOST_STEPS, Math.ceil(height / MAST_STEP));
    for (const [name, def] of Object.entries(models)) {
        const post = standUp(name, def, indices, position, part, markMast), umbrella = post ? undefined : openUmbrella(name, def, indices, position, part, markMast);
        if (umbrella) {
            def.airy = { at: [umbrella.x, umbrella.height * POST_HEIGHT, umbrella.z], flag: 0, mast: umbrella.height, cable: 0, stand: umbrella.stand };
        }
        else if (post) {
            const { bounds: [left, , back, right, , front] } = def, { stand, height } = post;
            def.airy = { at: [(left + right) / 2, height * POST_HEIGHT, (back + front) / 2], flag: 0, mast: Math.min(MOST_STEPS * MAST_STEP, height), cable: 0, stand };
        }
        else if (!RIGID.includes(def.kind)) {
            const groups = gather(def, indices, position, part);
            const airy = groups.length ? sortOut(def, groups, position, normal, part) : undefined;
            if (airy && (airy.flag || airy.mast || airy.cable || !GROWING.includes(def.kind))) {
                def.airy = airy;
            }
        }
    }
}
const rangesOf = (list: Range | Levels): Range[] => Array.isArray(list) ? [list] : [list.core, list.detail, ...(list.fine ? [list.fine] : [])];
/** Vertices that sway, those that hang together in one list. */
function gather(def: ModelDef, indices: ArrayLike<number>, position: Int16Array, part: Uint8Array): number[][] {
    const ranges = [def.range, ...(def.levels ? rangesOf(def.levels) : []), ...Object.values(def.states ?? {}).flatMap(rangesOf)];
    const parents = new Map<number, number>(), spots = new Map<string, number>();
    const find = (vertex: number): number => {
        let root = vertex;
        while (parents.get(root) !== root) {
            root = parents.get(root)!;
        }
        parents.set(vertex, root);
        return root;
    };
    for (const [first, count] of ranges) {
        for (let i = first; i < first + count; i += 3) {
            let other = -1;
            for (let corner = 0; corner < 3; corner++) {
                const vertex = indices[i + corner], at = vertex * 4;
                if (!part[at + 2]) {
                    continue;
                }
                if (!parents.has(vertex)) {
                    // Faces do not share their corners, but these lie at the same place.
                    const spot = `${part[at]}/${position[at]}/${position[at + 1]}/${position[at + 2]}`, known = spots.get(spot);
                    parents.set(vertex, known === undefined ? vertex : find(known));
                    spots.set(spot, vertex);
                }
                if (other >= 0) {
                    parents.set(find(vertex), find(other));
                }
                other = vertex;
            }
        }
    }
    const groups = new Map<number, number[]>();
    for (const vertex of parents.keys()) {
        const root = find(vertex), group = groups.get(root);
        group ? group.push(vertex) : groups.set(root, [vertex]);
    }
    return [...groups.values()];
}
function sortOut(def: ModelDef, groups: readonly number[][], position: Int16Array, normal: Int8Array, part: Uint8Array): Airy {
    const poles: Pole[] = [], masts: Mast[] = [], airy: Airy = { at: [0, 0, 0], flag: 0, mast: 0, cable: 0 };
    let rank = 0;
    // The wind is asked where the largest flag is, or else an aerial, a cable, a leaf.
    const ask = (importance: number, index: number, x: number, y: number, z: number): void => {
        if (importance > rank) {
            rank = importance;
            airy.at = [x, y, z];
            for (let i = index; i >= 0; i = def.parts[i].parent) {
                def.parts[i].pivot.forEach((way, axis) => (airy.at[axis] += way));
            }
        }
    };
    for (const group of groups) {
        const { most, isUpright, low, high, x, z, index, wide } = measure(group, position, part), y = (low + high) / 2, known = part[group[0] * 4 + 3];
        if (known) {
            // Two models share it, and the other one came first.
            const steps = known & MOST_STEPS, isFlag = known >> 6 === Loose.Flag, isMast = known >> 6 === Loose.Mast;
            group.forEach((vertex) => (part[vertex * 4 + 3] ||= isFlag ? 0 : known));
            airy.flag = Math.max(airy.flag, isFlag ? steps * FLAG_STEP : 0);
            airy.mast = Math.max(airy.mast, isMast ? steps * MAST_STEP : 0);
            airy.cable = Math.max(airy.cable, isFlag || isMast ? 0 : steps * MAST_STEP);
            ask(isFlag ? 1000 + steps * FLAG_STEP : isMast ? 100 + steps : 10, index, x, y, z);
        }
        else if ((part[group[0] * 4 + 1] & KIND_MASK) !== MaterialKind.Metal || most === WHOLE) {
            if (most < WHOLE) {
                ask(1, index, x, y, z);
                continue;
            }
            const pole = findPole(group, poles, position, part), steps = Math.min(MOST_STEPS, Math.ceil((HOIST + pole.length - pole.from) / FLAG_STEP));
            fly(group, pole, steps, position, normal, part);
            airy.flag = Math.max(airy.flag, steps * FLAG_STEP);
            ask(1000 + pole.length, index, pole.x, y, pole.z);
        }
        else if (wide < SAME_MAST && (isUpright || wide < THIN)) {
            let mast = masts.find((other) => other.part === index && Math.hypot(other.x - x, other.z - z) < SAME_MAST);
            if (!mast) {
                masts.push((mast = { part: index, x, z, low, high, vertices: [] }));
            }
            mast.low = Math.min(mast.low, low);
            mast.high = Math.max(mast.high, high);
            mast.vertices.push(...group);
        }
        else {
            const steps = Math.min(MOST_STEPS, Math.max(1, Math.ceil((high - low) / MAST_STEP)));
            group.forEach((vertex) => (part[vertex * 4 + 3] = Loose.Cable << 6 | steps));
            airy.cable = Math.max(airy.cable, steps * MAST_STEP);
            ask(10, index, x, y, z);
        }
    }
    for (const { part: index, x, z, low, high, vertices } of masts) {
        const steps = Math.min(MOST_STEPS, Math.max(1, Math.ceil((high - low) / MAST_STEP)));
        vertices.forEach((vertex) => (part[vertex * 4 + 3] = Loose.Mast << 6 | steps));
        airy.mast = Math.max(airy.mast, steps * MAST_STEP);
        ask(100 + steps, index, x, (low + high) / 2, z);
    }
    return airy;
}
/** Of vertices that hang together: how far they sway at most, whether only the height decides about that, and where they are. */
function measure(group: readonly number[], position: Int16Array, part: Uint8Array) {
    let most = 0, low = Infinity, high = -Infinity, left = Infinity, right = -Infinity, front = Infinity, back = -Infinity, weights = 0, heights = 0;
    for (const vertex of group) {
        const at = vertex * 4, x = position[at] * POSITION_STEP, y = position[at + 1] * POSITION_STEP, z = position[at + 2] * POSITION_STEP, weight = part[at + 2];
        most = Math.max(most, weight);
        low = Math.min(low, y);
        high = Math.max(high, y);
        left = Math.min(left, x);
        right = Math.max(right, x);
        front = Math.min(front, z);
        back = Math.max(back, z);
        weights += weight / group.length;
        heights += y / group.length;
    }
    let both = 0, ofWeight = 0, ofHeight = 0;
    for (const vertex of group) {
        const weight = part[vertex * 4 + 2] - weights, height = position[vertex * 4 + 1] * POSITION_STEP - heights;
        both += weight * height;
        ofWeight += weight * weight;
        ofHeight += height * height;
    }
    return {
        most, low, high, x: (left + right) / 2, z: (front + back) / 2, index: part[group[0] * 4], wide: Math.max(right - left, back - front),
        isUpright: both > UPRIGHT * Math.sqrt(ofWeight * ofHeight),
    };
}
/** How far a vertex of a flag is from the axis of its pole, 1 = its end. */
const shareOf = (weight: number): number => (weight / WHOLE) ** (1 / FLAG_POWER);
/** Both sides of a flag hang on the same pole. */
function findPole(group: readonly number[], poles: Pole[], position: Int16Array, part: Uint8Array): Pole {
    let s = 0, x = 0, z = 0, ss = 0, sx = 0, sz = 0, least = 1;
    for (const vertex of group) {
        const at = vertex * 4, share = shareOf(part[at + 2]), px = position[at] * POSITION_STEP, pz = position[at + 2] * POSITION_STEP;
        s += share;
        x += px;
        z += pz;
        ss += share * share;
        sx += share * px;
        sz += share * pz;
        least = Math.min(least, share);
    }
    const n = group.length, down = Math.max(1e-6, n * ss - s * s), wayX = (n * sx - s * x) / down, wayZ = (n * sz - s * z) / down, length = Math.hypot(wayX, wayZ) || 1;
    const pole: Pole = { part: part[group[0] * 4], x: (x - wayX * s) / n, z: (z - wayZ * s) / n, dirX: wayX / length, dirZ: wayZ / length, from: least * length, length };
    const same = poles.find((other) => other.part === pole.part && Math.hypot(other.x - pole.x, other.z - pole.z) < SAME_FLAG && other.dirX * pole.dirX + other.dirZ * pole.dirZ > 0.8);
    if (!same) {
        poles.push(pole);
    }
    return same ?? pole;
}
function fly(group: readonly number[], pole: Pole, steps: number, position: Int16Array, normal: Int8Array, part: Uint8Array): void {
    const { x, z, dirX, dirZ, from } = pole, hoist = Math.min(HOIST, from);
    for (const vertex of group) {
        const at = vertex * 4, way = Math.max(0.5, (position[at] * POSITION_STEP - x) * dirX + (position[at + 2] * POSITION_STEP - z) * dirZ - from + hoist);
        // Exactly the place that the shader takes its way from the pole for.
        const weight = Math.max(1, Math.min(WHOLE, Math.round((way / (steps * FLAG_STEP)) * WHOLE)));
        position[at] = Math.round((x + (weight / WHOLE) * steps * FLAG_STEP) / POSITION_STEP);
        position[at + 2] = Math.round(z / POSITION_STEP);
        const side = normal[at + 2] * dirX - normal[at] * dirZ;
        normal[at] = normal[at + 1] = 0;
        normal[at + 2] = side < 0 ? -127 : 127;
        part[at + 2] = weight;
        part[at + 3] = Loose.Flag << 6 | steps;
    }
}
