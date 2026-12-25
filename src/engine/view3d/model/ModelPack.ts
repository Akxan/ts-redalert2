import type { Airy } from './cloth/findLoose';
import type { Clothes } from './clothes';
/** Kinds of material for the weathering, the lower three bits of byte 7 of a vertex. */
export enum MaterialKind {
    /** Follows from the colour ramp of the texel. */
    ByRamp = 0,
    Metal = 1,
    Masonry = 2,
    Wood = 3,
    /** Never changes. */
    None = 4,
    /** Copper and bronze: brown with age, then green in runs. */
    Copper = 5,
    /** Steel that has been in a fire. The darker its paint, the more soot it has got; the renderer adds scale, rust and the colours of the heat. */
    Burnt = 6,
}

/** What a surface is made of, the upper five bits of byte 7. The renderer lays its fine structure over the picture. */
export enum Surface {
    None, Plate, Cast, Sheet, Tread, Concrete, Plaster, Brick, Stone, Felt, Tile, Planks, Canvas, Rubber, Glass, Cloth, Leather, Skin, Fur, Gravel,
}
export const KIND_MASK = 7;
export const SURFACE_SHIFT = 3;

export interface PackIndex {
    version: 1;
    atlas: [width: number, height: number];
    /** So many sizes of the picture, each half as large as the one before, keep the pictures of the models apart. Absent: 2. */
    pictureLevels?: number;
    vertices: number;
    indices: number;
    models: Record<string, ModelDef>;
    /** Skeletons that several models share, with their movements. */
    rigs?: Record<string, RigDef>;
}

export interface RigDef {
    parts: string[];
    clips: Record<string, ClipDef>;
}

/** A movement as single poses. */
export interface ClipDef {
    seconds: number;
    loop: boolean;
    /** World units the body gets ahead in one round, so that its feet do not slide. Only where it walks. */
    way?: number;
    /** Per pose: shift of the whole body in world units (3 numbers), then a quaternion x, y, z, w for every part, relative to its parent. */
    frames: number[][];
}

export type ModelKind = 'building' | 'vehicle' | 'ship' | 'aircraft' | 'person' | 'animal' | 'tree' | 'prop' | 'wall' | 'overlay' | 'projectile' | 'bridge';

export type Range = [first: number, count: number];
export type Vector = [x: number, y: number, z: number];
/** How near one has to be: `core` is for weak devices and shadows, `detail` for everybody, `fine` for those who look closely. */
export type Level = 'core' | 'detail' | 'fine';
/** The triangles of each level. All of them use the same vertices. */
export interface Levels {
    core: Range;
    detail: Range;
    /** Only where it differs from `detail`. */
    fine?: Range;
}
/** Places of one name in world units, relative to the pivot of a part. */
export interface PointDef {
    part: number;
    at: Vector[];
    /** Part of each place, where they are not all the same. */
    parts?: number[];
}

export interface ModelDef {
    kind: ModelKind;
    /** Built to the scale of life: drawn in its own size, without a correcting factor. */
    real?: boolean;
    /** Texels per unit of the model tools (6.4 world units) on most of its surfaces. */
    texels?: number;
    /** First index and number of indices. All parts of a model lie together: one draw call per model. */
    range: Range;
    /** Older packs: so many indices from the start of the range are enough for weak devices. */
    core?: number;
    /** Newer packs, for the model as it was built. */
    levels?: Levels;
    /** The same model in another state, complete in itself, with the same numbering of parts. Older packs have one list each. */
    states?: Record<string, Range | Levels>;
    /** World units, relative to the origin, everything at rest. */
    bounds: [minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number];
    /** Structures: cells along rx and ry. */
    foundation?: [number, number];
    parts: PartDef[];
    points?: Record<string, PointDef>;
    anims?: Record<string, AnimDef>;
    /** Skeleton: `parts` have the same order as those of the rig. */
    rig?: string;
    /** Movements only this model has, or has differently. */
    clips?: Record<string, ClipDef>;
    /** Flags, aerials and cables, found when the pack is read. */
    airy?: Airy;
    /** What the wind can move on somebody, found while the pack is read. */
    clothes?: Clothes;
    /** There are no holes in the picture of whatever throws its shadow, found while the pack is read. */
    isClosed?: boolean;
}

export interface PartDef {
    name: string;
    /** Part this one moves with, -1 = the model itself. Parents come first. */
    parent: number;
    /** World units, relative to the pivot of the parent. Vertices are stored relative to the pivot of their part. */
    pivot: Vector;
    /** Structures: moment 0..1 at which the part begins to rise during construction. */
    rise?: number;
    /** Doors, hatches, gates: a turn around the pivot (radians) or a shift that opens them all the way. */
    open?: { axis: Vector; angle: number } | { way: Vector };
}

/** Blades of a rotor or propeller. At full speed they are hidden, and what the eye sees of them is drawn instead. */
export interface BladesDef {
    /** Part that holds nothing but the blades. It hangs on the one that turns. */
    part: number;
    count: number;
    /** Direction of the first blade at rest. */
    from: Vector;
    /** Length and width of a blade. */
    radius: number;
    width: number;
    /** Shares of the length where a blade begins, and its painted tip. */
    root: number;
    tip: number;
}
export type AnimDef =
    /** Shows exactly one of the parts at a time. */
    | { kind: 'frames'; parts: number[]; seconds: number }
    /** Turns the part around an axis through its pivot. */
    | { kind: 'spin'; part: number; axis: Vector; turnsPerSecond: number; blades?: BladesDef }
    /** Swings back and forth. */
    | { kind: 'swing'; part: number; axis: Vector; angle: number; seconds: number }
    /** Moves along a line and back. */
    | { kind: 'slide'; part: number; way: Vector; seconds: number }
    /** On and off. */
    | { kind: 'blink'; part: number; seconds: number; on: number; offset?: number }
    /** Tracks: shows one of the parts, the next one after each `way` driven (world units). */
    | { kind: 'tread'; parts: number[]; way: number }
    /**
     * Tracks made of links: after each `way` driven every part has moved on to the place of the next one, `angle` around -z,
     * and starts again. A part holds all links that move alike.
     */
    | { kind: 'belt'; parts: number[]; way: number; moves: [x: number, y: number, z: number, angle: number][] }
    /** Wheels: turn by the way driven. */
    | { kind: 'wheel'; parts: number[]; radius: number };

export interface ModelPack {
    name: string;
    index: PackIndex;
    /** `VERTEX_BYTES` per vertex, layout in `VertexOffset`. */
    vertices: Uint8Array;
    indices: Uint16Array | Uint32Array;
}

export const VERTEX_BYTES = 16;
/** Bytes from the start of a vertex: int16 x 3, uint8, uint8, int8 x 3, uint8, uint16 x 2. */
export enum VertexOffset {
    Position = 0,
    Part = 6,
    Kind = 7,
    Normal = 8,
    Sway = 11,
    Texel = 12,
}
/** World units per step of a stored position. */
export const POSITION_STEP = 0.4;
export const MAX_PARTS = 254;

const KINDS: readonly ModelKind[] = ['building', 'vehicle', 'ship', 'aircraft', 'person', 'animal', 'tree', 'prop', 'wall', 'overlay', 'projectile', 'bridge'];
/** Fields of an animation that hold one number, and whether it lists parts or names one. */
const ANIMS: Record<AnimDef['kind'], { numbers: string[]; list: boolean; vector?: string }> = {
    frames: { numbers: ['seconds'], list: true },
    spin: { numbers: ['turnsPerSecond'], list: false, vector: 'axis' },
    swing: { numbers: ['angle', 'seconds'], list: false, vector: 'axis' },
    slide: { numbers: ['seconds'], list: false, vector: 'way' },
    blink: { numbers: ['seconds', 'on'], list: false },
    tread: { numbers: ['way'], list: true },
    belt: { numbers: ['way'], list: true },
    wheel: { numbers: ['radius'], list: true },
};

class PackError extends Error {
    constructor(where: string, problem: string) {
        super(`Model pack ${where}: ${problem}`);
        this.name = 'PackError';
    }
}

const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const isVector = (v: unknown, length: number): v is number[] => Array.isArray(v) && v.length === length && v.every((n) => Number.isFinite(n));

/** Where the triangles of a state lie. Where a level does not exist it is the next one there is. Unknown states look as built. */
export function findRange(def: ModelDef, state = '', level: Level = 'detail'): Range {
    const list = def.states?.[state] ?? def.levels;
    if (!list) {
        return level === 'core' && def.core ? [def.range[0], def.core] : def.range;
    }
    return Array.isArray(list) ? list : list[level] ?? list.detail;
}

/** Reads a pack and checks everything the renderer relies on, so that a broken file is found here and not on the graphics card. */
export function parseModelPack(name: string, json: string | PackIndex, bin: ArrayBuffer): ModelPack {
    const index = typeof json === 'string' ? parseIndex(name, json) : json;
    if (index.version !== 1) {
        throw new PackError(name, `version ${index.version} is unknown, expected 1`);
    }
    if (!isVector(index.atlas, 2) || !isCount(index.vertices) || !isCount(index.indices) || !index.models) {
        throw new PackError(name, 'atlas, vertices, indices or models are missing');
    }
    const wide = index.vertices > 65535;
    const start = index.vertices * VERTEX_BYTES;
    const size = start + index.indices * (wide ? 4 : 2);
    if (bin.byteLength !== size) {
        throw new PackError(name, `the .bin has ${bin.byteLength} bytes, ${index.vertices} vertices and ${index.indices} indices need ${size}`);
    }
    const pack: ModelPack = {
        name,
        index,
        vertices: new Uint8Array(bin, 0, start),
        indices: wide ? new Uint32Array(bin, start, index.indices) : new Uint16Array(bin, start, index.indices),
    };
    for (const [id, rig] of Object.entries(index.rigs ?? {})) {
        checkClips(`${name}, rig ${id}`, rig.clips, rig.parts.length);
    }
    for (const [id, model] of Object.entries(index.models)) {
        checkModel(`${name}, model ${id}`, model, pack);
    }
    return pack;
}

function parseIndex(name: string, text: string): PackIndex {
    try {
        return JSON.parse(text) as PackIndex;
    }
    catch (error) {
        throw new PackError(name, `the .json cannot be read (${(error as Error).message})`);
    }
}

function checkModel(where: string, model: ModelDef, pack: ModelPack): void {
    if (!KINDS.includes(model.kind)) {
        throw new PackError(where, `unknown kind "${model.kind}"`);
    }
    if (!isVector(model.bounds, 6)) {
        throw new PackError(where, 'bounds must be six numbers');
    }
    checkParts(where, model.parts);
    checkRange(where, 'range', model.range, model.parts.length, pack);
    if (model.core !== undefined && (!isCount(model.core) || model.core % 3 !== 0 || model.core > model.range[1])) {
        throw new PackError(where, `core (${model.core}) must be a number of whole triangles within the range`);
    }
    const lists = Object.entries(model.states ?? {}).map(([state, list]): [string, Range | Levels] => [`state ${state}`, list]);
    for (const [what, list] of model.levels ? [['levels', model.levels] as const, ...lists] : lists) {
        if (Array.isArray(list)) {
            checkRange(where, what, list, model.parts.length, pack);
            continue;
        }
        for (const level of ['core', 'detail', ...(list.fine ? ['fine'] : [])] as Level[]) {
            checkRange(where, `${what}, ${level}`, list[level]!, model.parts.length, pack);
        }
    }
    for (const [point, { part, parts, at }] of Object.entries(model.points ?? {})) {
        if (!model.parts[part] || !at.length || !at.every((p) => isVector(p, 3))) {
            throw new PackError(where, `point ${point} needs an existing part and at least one place`);
        }
        if (parts && (parts.length !== at.length || parts.some((one) => !model.parts[one]))) {
            throw new PackError(where, `point ${point} has ${at.length} places and needs an existing part for each`);
        }
    }
    for (const [anim, def] of Object.entries(model.anims ?? {})) {
        checkAnim(where, anim, def, model.parts.length);
    }
    if (model.rig !== undefined) {
        const rig = pack.index.rigs?.[model.rig];
        if (!rig) {
            throw new PackError(where, `rig ${model.rig} does not exist`);
        }
        if (rig.parts.length !== model.parts.length || rig.parts.some((part, i) => part !== model.parts[i].name)) {
            throw new PackError(where, `its parts are not those of the rig ${model.rig}`);
        }
    }
    checkClips(where, model.clips ?? {}, model.parts.length);
}

function checkParts(where: string, parts: PartDef[]): void {
    if (!parts?.length || parts.length > MAX_PARTS) {
        throw new PackError(where, `${parts?.length ?? 0} parts, allowed are 1 to ${MAX_PARTS}`);
    }
    parts.forEach((part, i) => {
        if (!Number.isInteger(part.parent) || part.parent < -1 || part.parent >= i) {
            throw new PackError(where, `part ${part.name} must come after its parent (${part.parent})`);
        }
        if (!isVector(part.pivot, 3)) {
            throw new PackError(where, `part ${part.name} has no pivot`);
        }
        if (part.open && !('way' in part.open ? isVector(part.open.way, 3) : isVector(part.open.axis, 3) && Number.isFinite(part.open.angle))) {
            throw new PackError(where, `part ${part.name} opens around an axis by an angle, or along a way`);
        }
    });
}

function checkRange(where: string, what: string, range: Range, parts: number, pack: ModelPack): void {
    const [first, count] = range ?? [];
    if (!isCount(first) || !isCount(count) || count % 3 !== 0 || first + count > pack.indices.length) {
        throw new PackError(where, `${what} [${range}] must be whole triangles within ${pack.indices.length} indices`);
    }
    const [width, height] = pack.index.atlas;
    const { vertices, indices } = pack;
    for (let i = first; i < first + count; i++) {
        const at = indices[i] * VERTEX_BYTES;
        if (at >= vertices.length) {
            throw new PackError(where, `${what} uses vertex ${indices[i]} of ${pack.index.vertices}`);
        }
        if (vertices[at + VertexOffset.Part] >= parts) {
            throw new PackError(where, `${what} uses part ${vertices[at + VertexOffset.Part]} of ${parts}`);
        }
        const kind = vertices[at + VertexOffset.Kind];
        if ((kind & KIND_MASK) > MaterialKind.Burnt || kind >> SURFACE_SHIFT > Surface.Gravel) {
            throw new PackError(where, `${what} uses the unknown material ${kind & KIND_MASK} with the surface ${kind >> SURFACE_SHIFT}`);
        }
        const x = vertices[at + VertexOffset.Texel] | (vertices[at + VertexOffset.Texel + 1] << 8);
        const y = vertices[at + VertexOffset.Texel + 2] | (vertices[at + VertexOffset.Texel + 3] << 8);
        if (x > width || y > height) {
            throw new PackError(where, `${what} reads the picture at ${x}, ${y}, outside of ${width} x ${height}`);
        }
    }
}

function checkAnim(where: string, anim: string, def: AnimDef, parts: number): void {
    const shape = ANIMS[def.kind];
    if (!shape) {
        throw new PackError(where, `animation ${anim} is of the unknown kind "${def.kind}"`);
    }
    const fields = def as unknown as Record<string, unknown>;
    const used = shape.list ? fields.parts : [fields.part];
    if (!Array.isArray(used) || !used.length || used.some((part) => !isCount(part) || part >= parts)) {
        throw new PackError(where, `animation ${anim} moves parts that do not exist`);
    }
    if (shape.numbers.some((key) => !Number.isFinite(fields[key])) || (shape.vector && !isVector(fields[shape.vector], 3))) {
        throw new PackError(where, `animation ${anim} (${def.kind}) needs ${[...shape.numbers, ...(shape.vector ? [shape.vector] : [])].join(', ')}`);
    }
    if (def.kind === 'belt' && (def.way <= 0 || def.moves?.length !== used.length || !def.moves.every((move) => isVector(move, 4)))) {
        throw new PackError(where, `animation ${anim} needs a way and for each of its ${used.length} parts a move of four numbers`);
    }
    const blades = def.kind === 'spin' ? def.blades : undefined;
    if (blades && !(isCount(blades.part) && blades.part < parts && blades.count >= 1 && blades.radius > 0 && blades.width > 0 && isVector(blades.from, 3))) {
        throw new PackError(where, `animation ${anim} has blades that cannot be drawn`);
    }
}

function checkClips(where: string, clips: Record<string, ClipDef>, parts: number): void {
    const size = 3 + 4 * parts;
    for (const [name, clip] of Object.entries(clips)) {
        if (!(clip.seconds > 0) || !clip.frames?.length || !clip.frames.every((frame) => isVector(frame, size))) {
            throw new PackError(where, `movement ${name} needs a length and poses of ${size} numbers`);
        }
    }
}
