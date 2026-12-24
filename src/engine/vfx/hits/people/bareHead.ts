import * as THREE from "three";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { POSITION_STEP, type Level, type Range } from "@/engine/view3d/model/ModelPack";
import { CornerList, joinCorners, type Corner } from "../../core/pieces/CornerList";
import { findPivots } from "../../core/pieces/PieceShape";
import { markPiece, Surface } from "../../wreck/skin/SkinModel";
import { readPicture, SKIN } from "./modelColors";
/** A soldier with and without what he wears on his head, and that alone, as it was on somebody who stands at the origin. */
export interface Bared {
    readonly whole: LoadedModel;
    readonly bare: LoadedModel;
    readonly helmet: LoadedModel;
}
/** Brown hair in the master palette. */
const HAIR = [137, 138, 139] as const;
/** What is worn has its middle above this share of the height of the head with everything on it, the strap of it is a small thing below that one. */
const WORN = 0.45;
const STRAP = 0.25;
const STRAP_TRIANGLES = 10;
/** So much of the height of the head has to be there without it, and so much of its width has the thing at least. */
const LEAST_SKULL = 0.5;
const LEAST_WIDTH = 0.85;
/** Nobody has painted what a helmet hides, there is a hole. It gets a crown, so much higher than its edge, as a share of the width of the head. */
const CROWN = 0.2;
/** Where a hole reaches down between these shares of the height of the skull, only the face is there. */
const FACE = [0.15, 0.5] as const;
/** Hair grows above these shares of the height of the skull: on the back and on the sides, and above the brow. It is so much thicker than the skin. */
const NAPE = 0.52;
const BROW = 0.8;
const THICKNESS = 1.07;
/** Stands for the vertex of the crown, which no model has. */
const TOP = -1;
const LEVELS: readonly Level[] = ["core", "detail", "fine"];
/** By the parts of a model, which it shares with the one without its helmet: nobody takes it off twice. */
const known = new WeakMap<object, Bared | null>();
/**
 * Takes the helmet or the hat off a model. It is done at once, and only the first time for each of them.
 * @returns Undefined if he has none, or one that is closed: there is no head below it
 */
export function takeOffHelmet(model: LoadedModel): Bared | undefined {
    const { def: { parts } } = model;
    let bared = known.get(parts);
    if (bared === undefined) {
        known.set(parts, (bared = cut(model) ?? null));
    }
    return bared ?? undefined;
}
/** Triangles of the head that hang together. */
interface Piece {
    readonly corners: number[];
    low: number;
    high: number;
    left: number;
    right: number;
    /** Sum over all corners. */
    height: number;
    skin: number;
}
function cut(model: LoadedModel): Bared | undefined {
    const { def: { parts, states }, source, range } = model, { position, aTexel } = source.attributes, index = source.index.array;
    const head = parts.findIndex(({ name }) => name === "head"), read = readPicture(source.picture);
    if (head < 0 || !read) {
        return undefined;
    }
    const pieces = findPieces(model, head, (vertex) => read.at(aTexel.array[vertex * 2], aTexel.array[vertex * 2 + 1]));
    const top = Math.max(...pieces.map(({ high }) => high)), isSkin = ({ skin, corners }: Piece) => skin > corners.length / 2;
    const skull = pieces.filter(isSkin).sort((a, b) => b.corners.length - a.corners.length)[0];
    if (!skull || skull.high < top * LEAST_SKULL) {
        return undefined;
    }
    const rim = findRim(skull, position), share = (vertex: number) => (position.array[vertex * 4 + 1] - skull.low) / (skull.high - skull.low);
    if (rim.some((ends) => ends.every((vertex) => share(vertex) > FACE[0]) && ends.some((vertex) => share(vertex) < FACE[1]))) {
        return undefined;
    }
    const isAbove = (piece: Piece) => !isSkin(piece) && piece.height / piece.corners.length > top * WORN;
    const isStrap = (piece: Piece) => !isSkin(piece) && piece.high < top * STRAP && piece.corners.length <= STRAP_TRIANGLES * 3 && piece.low > 0;
    const worn = pieces.filter((piece) => isAbove(piece) || isStrap(piece)), hats = worn.filter(isAbove);
    if (!hats.length || Math.max(...hats.map(({ right }) => right)) - Math.min(...hats.map(({ left }) => left)) < (skull.right - skull.left) * LEAST_WIDTH) {
        return undefined;
    }
    const gone = new Set(worn.flatMap(({ corners }) => corners)), scalp = findScalp(skull, position), hair = read.find(HAIR), edge = findEdge(skull, scalp, position);
    // The head without it: vertices of its own, so that hair can grow where there was skin.
    const vertices: number[] = [], hairy: boolean[] = [], numbers = new Map<number, number>(), order: number[] = [];
    const take = (vertex: number, isHair: boolean) => {
        const key = vertex * 2 + +isHair;
        let number = numbers.get(key);
        if (number === undefined) {
            numbers.set(key, (number = vertices.length));
            vertices.push(vertex);
            hairy.push(isHair);
        }
        order.push(number);
    };
    const ranges = new Map<string, Range>(), copied = new Map<string, Range>();
    for (const state of ["", ...Object.keys(states ?? {})]) {
        for (const level of LEVELS) {
            const [first, count] = range(state, level), key = `${first}:${count}`;
            let own = copied.get(key);
            if (!own) {
                const begin = order.length;
                for (let i = first; i < first + count; i += 3) {
                    if (!gone.has(index[i])) {
                        const isHair = !!hair && [0, 1, 2].every((k) => scalp.has(index[i + k]));
                        [0, 1, 2].forEach((k) => take(index[i + k], isHair));
                    }
                }
                for (const [a, b] of rim) {
                    if (hair && share(a) > FACE[1] && share(b) > FACE[1]) {
                        [b, a, TOP].forEach((vertex) => take(vertex, true));
                    }
                }
                copied.set(key, (own = [begin, order.length - begin]));
            }
            ranges.set(`${state}:${level}`, own);
        }
    }
    const [ahead, up] = [0, (skull.low + skull.high) / 2];
    const attributes = copy(vertices.map((vertex) => vertex === TOP ? skull.corners[0] : vertex), source.attributes, (at, places, texels, normals) => {
        if (vertices[at] === TOP) {
            places.set([Math.round(skull.right * -0.08), Math.round(skull.high + skull.right * CROWN), 0], at * 4);
            normals.set([0, 127, 0], at * 4);
        }
        if (hairy[at]) {
            if (vertices[at] !== TOP && !edge.has(name(position.array, vertices[at]))) {
                places[at * 4] = Math.round(ahead + (places[at * 4] - ahead) * THICKNESS);
                places[at * 4 + 1] = Math.round(up + (places[at * 4 + 1] - up) * THICKNESS);
                places[at * 4 + 2] = Math.round(places[at * 4 + 2] * THICKNESS);
            }
            texels[at * 2] = hair![0];
            texels[at * 2 + 1] = hair![1];
        }
    });
    const whole = ranges.get(":detail")!, bare: LoadedModel = {
        name: model.name, tops: model.tops, clip: model.clip, range: (state, level) => ranges.get(`${state}:${level}`) ?? ranges.get(`:${level}`)!,
        def: { ...model.def, range: whole, core: undefined, levels: undefined, states: Object.fromEntries(Object.keys(states ?? {}).map((state) => [state, ranges.get(`${state}:detail`)!])) },
        source: { pack: source.pack, picture: source.picture, twin: source.twin ?? source, attributes, index: new THREE.BufferAttribute(new Uint32Array(order), 1) },
    };
    return { whole: model, bare, helmet: loosen(model, head, worn) };
}
/** What was worn as a thing of its own, open below like any other piece. */
function loosen({ name, def: { parts, kind, bounds }, source }: LoadedModel, head: number, worn: readonly Piece[]): LoadedModel {
    const { position, aPart, aNormal, aTexel } = source.attributes, pivot = findPivots(parts).subarray(head * 3, head * 3 + 3), list = new CornerList(), mark = markPiece(Surface.Clean, 0);
    const read = (vertex: number): Corner => [
        ...[0, 1, 2].map((axis) => position.array[vertex * 4 + axis] * POSITION_STEP + pivot[axis]), ...[0, 1, 2].map((axis) => aNormal.array[vertex * 4 + axis]),
        aTexel.array[vertex * 2], aTexel.array[vertex * 2 + 1], 0,
    ];
    for (const { corners } of worn) {
        for (let i = 0; i < corners.length; i += 3) {
            list.add([0, 1, 2].map((k) => read(corners[i + k])), aPart.array[corners[i] * 4 + 1], mark);
        }
    }
    const range: Range = [0, list.count];
    return {
        name: `${name} helmet`, tops: new Float32Array(1), clip: () => undefined, range: () => range, source: joinCorners(source, [list]),
        def: { kind, range, bounds, parts: [{ name: "body", parent: -1, pivot: [0, 0, 0] }] },
    };
}
function findPieces({ source: { attributes: { position, aPart }, index }, range }: LoadedModel, head: number, colorOf: (vertex: number) => number): Piece[] {
    const [first, count] = range("", "detail"), place = position.array, joints = new Map<string, string>(), triangles: [string, number, number, number][] = [];
    const find = (key: string): string => {
        let root = key;
        while (joints.get(root) !== root) {
            root = joints.get(root)!;
        }
        joints.set(key, root);
        return root;
    };
    for (let i = first; i < first + count; i += 3) {
        const [a, b, c] = [index.array[i], index.array[i + 1], index.array[i + 2]];
        if (aPart.array[a * 4] === head) {
            // Whatever touches corner to corner belongs together, even if its vertices are not the same.
            const keys = [a, b, c].map((vertex) => name(place, vertex));
            keys.forEach((key) => joints.has(key) || joints.set(key, key));
            joints.set(find(keys[1]), find(keys[0]));
            joints.set(find(keys[2]), find(keys[0]));
            triangles.push([keys[0], a, b, c]);
        }
    }
    const pieces = new Map<string, Piece>();
    for (const [key, ...corners] of triangles) {
        const root = find(key);
        let piece = pieces.get(root);
        if (!piece) {
            pieces.set(root, (piece = { corners: [], low: Infinity, high: -Infinity, left: Infinity, right: -Infinity, height: 0, skin: 0 }));
        }
        for (const vertex of corners) {
            const y = place[vertex * 4 + 1], z = place[vertex * 4 + 2], color = colorOf(vertex);
            piece.corners.push(vertex);
            piece.low = Math.min(piece.low, y);
            piece.high = Math.max(piece.high, y);
            piece.left = Math.min(piece.left, z);
            piece.right = Math.max(piece.right, z);
            piece.height += y;
            piece.skin += color >= SKIN[0] && color < SKIN[1] ? 1 : 0;
        }
    }
    return [...pieces.values()];
}
/** Edges of the skull with nothing on their other side, in the order in which their triangle has them. */
function findRim({ corners }: Piece, { array }: THREE.BufferAttribute): (readonly [number, number])[] {
    const edges = new Map<string, readonly [number, number] | null>();
    for (let i = 0; i < corners.length; i += 3) {
        for (let k = 0; k < 3; k++) {
            const a = corners[i + k], b = corners[i + ((k + 1) % 3)], key = [name(array, a), name(array, b)].sort().join("|");
            edges.set(key, edges.has(key) ? null : [a, b]);
        }
    }
    return [...edges.values()].filter((edge) => !!edge);
}
/** The corners of the skull between which hair grows. */
function findScalp({ corners, low, high, right }: Piece, { array }: THREE.BufferAttribute): ReadonlySet<number> {
    const tall = high - low;
    return new Set(corners.filter((vertex) => {
        const share = (array[vertex * 4 + 1] - low) / tall, ahead = array[vertex * 4] / Math.max(1, right);
        return share > (ahead > 0.35 ? BROW : NAPE);
    }));
}
/** Where hair and skin meet. Nothing may be moved there, or one would look into the head. */
function findEdge({ corners }: Piece, scalp: ReadonlySet<number>, { array }: THREE.BufferAttribute): ReadonlySet<string> {
    const edge = new Set<string>();
    for (let i = 0; i < corners.length; i += 3) {
        const triangle = corners.slice(i, i + 3);
        if (!triangle.every((vertex) => scalp.has(vertex))) {
            triangle.forEach((vertex) => edge.add(name(array, vertex)));
        }
    }
    return edge;
}
/** Vertices with the same name are at the same place. */
function name(places: ArrayLike<number>, vertex: number): string {
    return `${places[vertex * 4]},${places[vertex * 4 + 1]},${places[vertex * 4 + 2]}`;
}
type Attributes = LoadedModel["source"]["attributes"];
/** Copies vertices, and lets somebody change each of them. */
function copy(vertices: readonly number[], { position, aPart, aNormal, aTexel }: Attributes, change: (at: number, places: Int16Array, texels: Float32Array, normals: Int8Array) => void): Attributes {
    const places = new Int16Array(vertices.length * 4), pieces = new Uint8Array(vertices.length * 4), normals = new Int8Array(vertices.length * 4), texels = new Float32Array(vertices.length * 2);
    vertices.forEach((vertex, at) => {
        for (let i = 0; i < 4; i++) {
            places[at * 4 + i] = position.array[vertex * 4 + i];
            pieces[at * 4 + i] = aPart.array[vertex * 4 + i];
            normals[at * 4 + i] = aNormal.array[vertex * 4 + i];
        }
        texels[at * 2] = aTexel.array[vertex * 2];
        texels[at * 2 + 1] = aTexel.array[vertex * 2 + 1];
        change(at, places, texels, normals);
    });
    const parts = new THREE.BufferAttribute(pieces, 4);
    // Whole numbers in the shader.
    parts.gpuType = THREE.IntType;
    return { position: new THREE.BufferAttribute(places, 4), aPart: parts, aNormal: new THREE.BufferAttribute(normals, 4, true), aTexel: new THREE.BufferAttribute(texels, 2) };
}
