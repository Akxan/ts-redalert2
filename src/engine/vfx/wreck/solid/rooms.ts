import { createNoise } from "../../core/IndexedCanvas";
import type { VfxRandom } from "../../core/VfxRandom";
import { encodeDirection } from "./directions";
import { CHAR, PAINT, type PaintSet } from "./paints";
import { createGrain, createPart, range, type Part } from "./Solid";
import { Silhouette } from "./Silhouette";
/** Width of a room and height of a floor in voxels. */
const ROOM = 19;
const FLOOR = 17;
/** Voxels of a slab between two floors and of a wall between two rooms. */
const SLAB = 2;
/** Tones of whatever is bare: slabs catch the light, the backs of the rooms are dark. */
const SLAB_TONE = CHAR + 3;
const WALL_TONE = CHAR + 2;
const DARK_TONE = CHAR;
/** Steps along a wall and upwards, one pixel each. */
const ALONG = Math.SQRT2;
const RISE = 2 / Math.sqrt(3);
const PAINTED_ROOMS = 0.4;
const FURNISHED_ROOMS = 0.6;
const BURNING_ROOMS = 0.3;
const UPWARDS = encodeDirection(0, 0, 1);
/** Most floors are bare concrete. */
const PAINTED_FLOORS = 0.12;
/** Noise from which on a floor is dirty, 0 to 1. */
const DIRT = 0.56;
/** Part of the height that can be missing at the broken upper edge. */
const RAGGED = 0.34;
/** An upright plane through a building that shows its rooms towards the viewer. Lengths in voxels. */
export interface RoomPlane {
    /** 0: it stands across the axis to the front, 1: across the axis to the left. */
    axis: 0 | 1;
    at: number;
    /** Ends along the other axis. */
    from: number;
    to: number;
}
interface Room {
    /** Paint of its back wall. */
    paint: number;
    isBurning: boolean;
    furniture?: { start: number; width: number; height: number; paint: number };
}
/**
 * The rooms of a building as they show once the walls in front of them are gone.
 * @param shell What stands in front of them now, they do not look out anywhere
 */
export function createRooms(planes: readonly RoomPlane[], height: number, shell: Part, random: VfxRandom): Part | undefined {
    const { set } = shell.solid;
    const cover = new Silhouette(shell);
    const noise = createNoise(random);
    const places: number[] = [];
    const facings: number[] = [];
    const paints: number[] = [];
    const glow: number[] = [];
    planes.forEach(({ axis, at, from, to }, plane) => {
        const facing = axis ? encodeDirection(0, -1, 0) : encodeDirection(-1, 0, 0);
        const rooms = new Map<number, Room>();
        for (let along = from; along < to; along += ALONG) {
            const top = height * (1 - RAGGED * noise(along * 0.13 + 40 * plane, 7));
            for (let up = 0; up < top; up += RISE) {
                const front = axis ? along : at;
                const left = axis ? at : along;
                if (!cover.hides(front, left, up)) {
                    continue;
                }
                const column = Math.floor((along - from) / ROOM);
                const floor = Math.floor(up / FLOOR);
                const key = column * 100 + floor;
                let room = rooms.get(key);
                if (!room) {
                    rooms.set(key, (room = furnish(set, random)));
                }
                const x = (along - from) % ROOM;
                const z = up % FLOOR;
                places.push(front, left, up);
                facings.push(facing);
                paints.push(getPaint(room, x, z));
                glow.push(room.isBurning && x >= SLAB && z >= SLAB ? Math.max(0, 255 - z * 15 - noise(along * 0.4, up * 0.3 + 60) * 90) : 0);
            }
        }
    });
    return places.length ? createPart({ places, facings, paints, grain: createGrain(places, random), glow, set }, range(facings.length)) : undefined;
}
/**
 * The floor of a building as it shows once the roof is gone. Lengths in voxels, to the front and to the left.
 * @param shell What stands on it now, it does not look out anywhere
 */
export function createFloor(length: number, width: number, shell: Part, random: VfxRandom): Part | undefined {
    const { set } = shell.solid;
    const cover = new Silhouette(shell);
    const noise = createNoise(random);
    const places: number[] = [];
    const paints: number[] = [];
    const slabs = new Map<number, number>();
    const reach = (length + width) / 2;
    // One voxel for each pixel of the screen, column by column.
    for (let aside = -reach; aside < reach; aside += ALONG) {
        for (let away = -reach; away < reach; away += ALONG * 2) {
            const x = (away + aside + length) / 2;
            const y = (away - aside + width) / 2;
            if (x < 0 || y < 0 || x > length || y > width || !cover.hides(x - length / 2, y - width / 2, 0)) {
                continue;
            }
            const key = Math.floor(x / ROOM) * 100 + Math.floor(y / ROOM);
            if (!slabs.has(key)) {
                slabs.set(key, random.chance(PAINTED_FLOORS) ? pickPaint(set, random) : WALL_TONE + random.int(0, 1));
            }
            places.push(x - length / 2, y - width / 2, 0);
            paints.push(x % ROOM < SLAB || y % ROOM < SLAB ? DARK_TONE : noise(x * 0.11, y * 0.11) > DIRT ? DARK_TONE + 1 : slabs.get(key)!);
        }
    }
    const count = paints.length;
    return count ? createPart({ places, facings: new Uint8Array(count).fill(UPWARDS), paints, grain: createGrain(places, random), glow: new Uint8Array(count), set }, range(count)) : undefined;
}
function furnish(set: PaintSet, random: VfxRandom): Room {
    const width = random.int(4, 9);
    return {
        paint: random.chance(PAINTED_ROOMS) ? pickPaint(set, random) : DARK_TONE + random.int(0, 1), isBurning: random.chance(BURNING_ROOMS),
        furniture: random.chance(FURNISHED_ROOMS) ? { start: random.int(SLAB, ROOM - width), width, height: random.int(4, 8), paint: pickPaint(set, random) } : undefined,
    };
}
function pickPaint({ colors, steps }: PaintSet, random: VfxRandom): number {
    return PAINT + random.int(0, colors.length - 1) * steps;
}
function getPaint({ paint, furniture }: Room, x: number, z: number): number {
    if (z < SLAB) {
        return SLAB_TONE - z;
    }
    if (x < SLAB) {
        return WALL_TONE - x;
    }
    if (furniture && x >= furniture.start && x < furniture.start + furniture.width && z < furniture.height) {
        return furniture.paint;
    }
    // Shade below the ceiling and beside the wall.
    return z > FLOOR - 4 || x < SLAB + 2 ? DARK_TONE : paint;
}
