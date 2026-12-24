import { VfxRandom } from "../../core/VfxRandom";
/** Three numbers per place on a model, in the coordinates of its voxels: x forwards, y across, z up. */
export interface HullShape {
    /** Places that rain can fall on, in a mixed order. */
    readonly deck: Float32Array;
    /** Places at the outline, where water runs down, in a mixed order. */
    readonly rims: readonly Rim[];
    /** Foremost place, the mouth of a barrel. */
    readonly tip: readonly [x: number, y: number, z: number];
    readonly front: number;
    readonly rear: number;
    readonly side: number;
    readonly top: number;
}
export interface Rim {
    readonly x: number;
    readonly y: number;
    /** Upper and lower end of the wall there. */
    readonly top: number;
    readonly bottom: number;
    /** Way out of the model. */
    readonly outX: number;
    readonly outY: number;
}
interface Bounds {
    x: number;
    y: number;
    z: number;
}
/** One part of a voxel file. */
export interface VoxelSection {
    readonly name: string;
    readonly sizeX: number;
    readonly sizeY: number;
    readonly minBounds: Bounds;
    readonly scale: Bounds;
    readonly spans: readonly { x: number; y: number; voxels: readonly { z: number }[] }[];
}
const MAX_DECK = 80;
const MAX_RIMS = 48;
/** Places on something that has no voxels. */
const DOME_PLACES = 32;
const DOME_RIMS = 16;
const shapes = new WeakMap<VoxelSection, HullShape>();
/** Looks a part of a model over, once for all units that have it. */
export function measureHull(section: VoxelSection): HullShape {
    let shape = shapes.get(section);
    if (!shape) {
        shape = measure(section);
        shapes.set(section, shape);
    }
    return shape;
}
const round = new Map<string, HullShape>();
/** The shape of something without voxels: a low dome over the ground that its model covers. @param bounds Of the model: x, y, z from .. to, y up */
export function roundHull(name: string, [minX, , minZ, maxX, maxY, maxZ]: readonly number[]): HullShape {
    let shape = round.get(name);
    if (!shape) {
        const random = VfxRandom.fromName(name), deck: number[] = [], rims: Rim[] = [];
        const middle = (minX + maxX) / 2, long = (maxX - minX) / 2, wide = (maxZ - minZ) / 2;
        for (let i = 0; i < DOME_PLACES; i++) {
            const angle = random.next() * Math.PI * 2, far = Math.sqrt(random.next()) * 0.75;
            deck.push(middle + Math.cos(angle) * far * long, Math.sin(angle) * far * wide, maxY * (0.85 - 0.5 * far * far));
        }
        for (let i = 0; i < DOME_RIMS; i++) {
            const angle = ((i * 5) % DOME_RIMS + random.next()) / DOME_RIMS * Math.PI * 2, x = Math.cos(angle), y = Math.sin(angle);
            rims.push({ x: middle + x * long * 0.7, y: y * wide * 0.7, top: maxY * 0.55, bottom: maxY * 0.25, outX: x, outY: y });
        }
        shape = { deck: new Float32Array(deck), rims, tip: [maxX, 0, maxY * 0.5], front: maxX, rear: -minX, side: wide, top: maxY };
        round.set(name, shape);
    }
    return shape;
}
/** The part with most voxels is the hull, the others are wheels, hatches and rotors. */
export function findMainSection(sections: readonly VoxelSection[]): VoxelSection | undefined {
    let best: VoxelSection | undefined;
    let most = 0;
    for (const section of sections) {
        const count = section.spans.reduce((sum, { voxels }) => sum + voxels.length, 0);
        if (count > most) {
            most = count;
            best = section;
        }
    }
    return best;
}
function measure({ name, sizeX, sizeY, minBounds, scale, spans }: VoxelSection): HullShape {
    const random = VfxRandom.fromName(name + spans.length);
    const tops = new Int16Array(sizeX * sizeY).fill(-1);
    const bottoms = new Int16Array(sizeX * sizeY);
    for (const { x, y, voxels } of spans) {
        if (voxels.length) {
            tops[x + y * sizeX] = voxels[voxels.length - 1].z + 1;
            bottoms[x + y * sizeX] = voxels[0].z;
        }
    }
    const isFilled = (x: number, y: number) => x >= 0 && y >= 0 && x < sizeX && y < sizeY && tops[x + y * sizeX] >= 0;
    const places: [number, number, number][] = [];
    const rims: Rim[] = [];
    let front = -Infinity;
    let rear = Infinity;
    let side = 0;
    let top = -Infinity;
    let tip: [number, number, number] = [0, 0, 0];
    for (let y = 0; y < sizeY; y++) {
        for (let x = 0; x < sizeX; x++) {
            if (!isFilled(x, y)) {
                continue;
            }
            const index = x + y * sizeX;
            const placeX = minBounds.x + (x + 0.5) * scale.x;
            const placeY = minBounds.y + (y + 0.5) * scale.y;
            const upper = minBounds.z + tops[index] * scale.z;
            const lower = minBounds.z + bottoms[index] * scale.z;
            places.push([placeX, placeY, upper]);
            if (placeX > front) {
                front = placeX;
                tip = [placeX, placeY, (upper + lower) / 2];
            }
            rear = Math.min(rear, placeX);
            side = Math.max(side, Math.abs(placeY));
            top = Math.max(top, upper);
            const outX = Number(isFilled(x - 1, y)) - Number(isFilled(x + 1, y));
            const outY = Number(isFilled(x, y - 1)) - Number(isFilled(x, y + 1));
            if (outX || outY) {
                const length = Math.hypot(outX, outY);
                rims.push({ x: placeX, y: placeY, top: upper, bottom: lower, outX: outX / length, outY: outY / length });
            }
        }
    }
    return {
        deck: new Float32Array(mix(places, MAX_DECK, random).flat()), rims: mix(rims, MAX_RIMS, random), tip,
        front: Math.max(0, front), rear: Math.max(0, -rear), side, top: Math.max(0, top),
    };
}
/** Some of them in a random order, so that any number from the start is spread all over the model. */
function mix<T>(items: T[], count: number, random: VfxRandom): T[] {
    for (let i = 0; i < Math.min(count, items.length - 1); i++) {
        const other = random.int(i, items.length - 1);
        [items[i], items[other]] = [items[other], items[i]];
    }
    return items.slice(0, count);
}
