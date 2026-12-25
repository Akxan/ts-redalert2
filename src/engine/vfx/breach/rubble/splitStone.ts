/** What a face of a broken stone shows. */
export enum StoneFace {
    /** Where one layer lay on another one: flat and rather smooth. */
    Layer = 0,
    /** Broken right now: light and rough, all layers show. */
    Break = 1,
    /** Has been outside for ages. */
    Old = 2,
    /** The upper side of a sod. */
    Turf = 3,
    /** Bark, planks and the dark surface of a road. */
    Skin = 4,
    /** The cut end of wood. */
    Core = 5
}
export type Point = readonly [x: number, y: number, z: number];
export interface Face {
    /** Counterclockwise, seen from outside. */
    points: Point[];
    normal: Point;
    kind: StoneFace;
}
/** A stone without hollows: nothing but its faces. */
export type Block = readonly Face[];
const TINY = 1e-5;
export const dot = (a: Point, b: Point): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function unit(a: Point): Point {
    const length = Math.hypot(...a) || 1;
    return [a[0] / length, a[1] / length, a[2] / length];
}
export function createBox(x: number, y: number, z: number, side = StoneFace.Break, top = StoneFace.Layer): Block {
    const face = (normal: Point, kind: StoneFace, points: Point[]): Face => ({ normal, kind, points });
    return [
        face([1, 0, 0], side, [[x, -y, -z], [x, y, -z], [x, y, z], [x, -y, z]]),
        face([-1, 0, 0], side, [[-x, -y, z], [-x, y, z], [-x, y, -z], [-x, -y, -z]]),
        face([0, 1, 0], top, [[-x, y, -z], [-x, y, z], [x, y, z], [x, y, -z]]),
        face([0, -1, 0], StoneFace.Layer, [[-x, -y, z], [-x, -y, -z], [x, -y, -z], [x, -y, z]]),
        face([0, 0, 1], side, [[x, -y, z], [x, y, z], [-x, y, z], [-x, -y, z]]),
        face([0, 0, -1], side, [[-x, -y, -z], [-x, y, -z], [x, y, -z], [x, -y, -z]]),
    ];
}
/**
 * Splits a stone along a plane and gives back the part behind it, nothing if there is none.
 * @param normal Points out of the part that is left
 * @param distance Of the plane from the origin
 */
export function split(block: Block, normal: Point, distance: number, kind: StoneFace): Block {
    const faces: Face[] = [], rim: Point[] = [];
    let isCut = false;
    for (const face of block) {
        const points: Point[] = [], count = face.points.length;
        for (let i = 0; i < count; i++) {
            const a = face.points[i], b = face.points[(i + 1) % count];
            const above = dot(a, normal) - distance, next = dot(b, normal) - distance;
            if (above <= TINY) {
                points.push(a);
            }
            if (Math.abs(above) <= TINY) {
                rim.push(a);
            }
            isCut ||= above > TINY;
            if ((above > TINY && next < -TINY) || (above < -TINY && next > TINY)) {
                const share = above / (above - next);
                const between: Point = [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];
                points.push(between);
                rim.push(between);
            }
        }
        if (points.length > 2 && areaOf(points) > TINY) {
            faces.push({ ...face, points });
        }
    }
    if (!isCut) {
        return block;
    }
    const lid = closeRim(rim, normal);
    return lid.length > 2 ? [...faces, { points: lid, normal, kind }] : faces;
}
/** Puts the points of a cut in order around it. */
function closeRim(rim: readonly Point[], normal: Point): Point[] {
    const points = rim.filter((point, i) => rim.findIndex((other) => Math.hypot(point[0] - other[0], point[1] - other[1], point[2] - other[2]) < 1e-4) === i);
    const middle: Point = [0, 1, 2].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / Math.max(1, points.length)) as unknown as Point;
    const right = unit(cross(Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], normal)), up = cross(normal, right);
    const angle = (point: Point) => {
        const way: Point = [point[0] - middle[0], point[1] - middle[1], point[2] - middle[2]];
        return Math.atan2(dot(way, up), dot(way, right));
    };
    return points.sort((a, b) => angle(a) - angle(b));
}
function areaOf(points: readonly Point[]): number {
    let x = 0, y = 0, z = 0;
    for (let i = 2; i < points.length; i++) {
        const [a, b, c] = [points[0], points[i - 1], points[i]];
        const n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
        x += n[0];
        y += n[1];
        z += n[2];
    }
    return Math.hypot(x, y, z) / 2;
}
export function move(block: Block, [x, y, z]: Point): Block {
    return block.map((face) => ({ ...face, points: face.points.map((point): Point => [point[0] + x, point[1] + y, point[2] + z]) }));
}
/** Turns a stone around an axis of unit length. */
export function turn(block: Block, axis: Point, angle: number): Block {
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const apply = (point: Point): Point => {
        const side = cross(axis, point), along = dot(axis, point) * (1 - cos);
        return [point[0] * cos + side[0] * sin + axis[0] * along, point[1] * cos + side[1] * sin + axis[1] * along, point[2] * cos + side[2] * sin + axis[2] * along];
    };
    return block.map((face) => ({ ...face, normal: apply(face.normal), points: face.points.map(apply) }));
}
/** Room that a stone takes, from the volumes of the tetrahedrons between its faces and the origin. */
export function volumeOf(block: Block): number {
    let volume = 0;
    for (const { points } of block) {
        for (let i = 2; i < points.length; i++) {
            volume += dot(points[0], cross(points[i - 1], points[i])) / 6;
        }
    }
    return volume;
}
