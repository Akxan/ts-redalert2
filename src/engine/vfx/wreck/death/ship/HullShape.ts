import * as THREE from "three";
import type { HullSkin } from "./HulkSkin";
import { toWorld } from "../VehicleWreck";
/** The object that the match draws for a ship, as far as it is read here. */
export interface DrawnShip {
    mainObj?: THREE.Object3D;
    /** Towers and barrels sit on the hull, a break does not go through them. */
    turret?: THREE.Object3D;
    barrel?: THREE.Object3D;
    /** The match stops to draw it. */
    handOver?(): void;
}
/** A model of the match with its place in the ship. */
export interface HullPart {
    readonly geometry: THREE.BufferGeometry;
    readonly place: THREE.Matrix4;
    readonly palette: THREE.Texture;
    readonly paletteCount: number;
    readonly paletteOffset: number;
    readonly extraLight: THREE.Vector3;
    readonly isOnDeck: boolean;
}
/** The outline of a ship at one place along its length, in world units. */
export interface Slice {
    readonly x: number;
    /** Half its width at the water. */
    readonly half: number;
    /** Height of what stands there above the water. */
    readonly top: number;
    /** Height of the deck, measured at its edge. */
    readonly deck: number;
}
/**
 * A ship in its own space: x runs forward, y up from the water, z to the right, in world units.
 * Its pictures are those of the match, so that nobody sees when it is taken over.
 */
export interface HullShape {
    readonly parts: readonly HullPart[];
    /** Its model, in the 3D view instead of the parts. */
    readonly skin?: HullSkin;
    readonly slices: readonly Slice[];
    readonly front: number;
    readonly rear: number;
    readonly half: number;
    readonly top: number;
    /** How it is drawn at the moment: see `Course` for the angles, and its height in the world. */
    readonly pitch: number;
    readonly roll: number;
    readonly y: number;
    /** Which way it points, if it is seen that closely. See `getYaw`. */
    readonly yaw?: number;
}
/** The materials of the match for models, with one row of colours for each player. */
interface PaletteMaterial extends THREE.Material {
    palette: THREE.Texture;
    paletteCount: number;
    paletteOffset: number;
    extraLight: THREE.Vector3;
}
interface PaletteMesh extends THREE.Mesh<THREE.BufferGeometry, PaletteMaterial> {
    /** Those that are drawn together keep these themselves. */
    paletteIndex?: number;
    extraLight?: THREE.Vector3;
}
const SLICES = 14;
/** Above and below the water, in world units: what counts for the width of a hull. */
const BELT: readonly [number, number] = [-14, 26];
/** So far from the middle, compared with its half width, is the edge of a deck. */
const EDGE_SHARE = 0.82;
/** Smaller than this or larger is no ship. */
const LENGTHS: readonly [number, number] = [70, 1500];
/** From the space of a ship to that of a model, which looks against its z axis. */
const TO_MODEL = new THREE.Matrix4().makeRotationY(Math.PI / 2);
/** Rotation about the vertical axis that makes the x axis of a ship point where it heads. */
export function getYaw(direction: number): number {
    const { x, z } = toWorld([1, 0, 0], direction);
    return Math.atan2(-z, x);
}
/**
 * Copies the way a ship is drawn at this moment, which can be some steps behind the match.
 * Undefined if it is not made of models, or if another effect shows it instead of the match.
 */
export function readHull({ mainObj, turret, barrel }: DrawnShip): HullShape | undefined {
    if (!mainObj?.parent || isHiddenByOthers(mainObj)) {
        return undefined;
    }
    mainObj.updateWorldMatrix(true, true);
    const position = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    mainObj.matrixWorld.decompose(position, turn, new THREE.Vector3());
    const place = new THREE.Matrix4().makeRotationFromQuaternion(turn).setPosition(position).multiply(TO_MODEL);
    const { x: roll, z: pitch } = new THREE.Euler().setFromRotationMatrix(place, "YZX");
    const toShip = place.invert();
    const parts: HullPart[] = [];
    const collect = (object: THREE.Object3D, isOnDeck: boolean) => {
        if (!object.visible) {
            return;
        }
        const { geometry, material, matrixWorld, paletteIndex, extraLight } = object as PaletteMesh;
        const isLifted = isOnDeck || object === turret || object === barrel;
        if (geometry && material?.palette) {
            parts.push({
                geometry, place: toShip.clone().multiply(matrixWorld), palette: material.palette, paletteCount: material.paletteCount,
                paletteOffset: paletteIndex ?? material.paletteOffset, extraLight: (extraLight ?? material.extraLight).clone(), isOnDeck: isLifted,
            });
        }
        object.children.forEach((child) => collect(child, isLifted));
    };
    collect(mainObj, false);
    const outline = parts.some(({ isOnDeck }) => !isOnDeck) ? measure(collectPoints(parts)) : undefined;
    return outline && { ...outline, parts, pitch, roll, y: position.y };
}
/** The same for the model that the 3D view shows. */
export function readFigure(skin: HullSkin): HullShape | undefined {
    const { art: { corners }, figure: { place, turn } } = skin;
    const { x: roll, y: yaw, z: pitch } = new THREE.Euler().setFromQuaternion(turn, "YZX");
    const outline = measure([corners]);
    return outline && { ...outline, parts: [], skin, pitch, roll, yaw, y: place.y };
}
function isHiddenByOthers(object: THREE.Object3D): boolean {
    let isHidden = false;
    object.traverseAncestors(({ visible }) => {
        isHidden ||= !visible;
    });
    return isHidden;
}
/** Corners of the hull in the space of the ship. */
function collectPoints(parts: readonly HullPart[]): Float32Array[] {
    return parts.filter(({ isOnDeck }) => !isOnDeck).map(({ geometry, place }) => {
        const positions = geometry.getAttribute("position");
        const result = new Float32Array(positions.count * 3);
        const point = new THREE.Vector3();
        for (let i = 0; i < positions.count; i++) {
            point.fromBufferAttribute(positions, i).applyMatrix4(place).toArray(result, i * 3);
        }
        return result;
    });
}
function measure(points: readonly Float32Array[]): Pick<HullShape, "slices" | "front" | "rear" | "half" | "top"> | undefined {
    let front = -Infinity;
    let rear = Infinity;
    for (const list of points) {
        for (let i = 0; i < list.length; i += 3) {
            front = Math.max(front, list[i]);
            rear = Math.min(rear, list[i]);
        }
    }
    const length = front - rear;
    if (!(length > LENGTHS[0] && length < LENGTHS[1])) {
        return undefined;
    }
    const halves = new Float32Array(SLICES);
    const widest = new Float32Array(SLICES);
    const tops = new Float32Array(SLICES);
    const decks = new Float32Array(SLICES);
    const forEachPoint = (visit: (slice: number, y: number, out: number) => void) => {
        for (const list of points) {
            for (let i = 0; i < list.length; i += 3) {
                visit(Math.min(SLICES - 1, Math.floor(((list[i] - rear) / length) * SLICES)), list[i + 1], Math.abs(list[i + 2]));
            }
        }
    };
    forEachPoint((slice, y, out) => {
        tops[slice] = Math.max(tops[slice], y);
        widest[slice] = Math.max(widest[slice], out);
        if (y > BELT[0] && y < BELT[1]) {
            halves[slice] = Math.max(halves[slice], out);
        }
    });
    forEachPoint((slice, y, out) => {
        if (out > widest[slice] * EDGE_SHARE) {
            decks[slice] = Math.max(decks[slice], y);
        }
    });
    const slices = Array.from(halves, (half, i) => ({ x: rear + ((i + 0.5) * length) / SLICES, half, top: tops[i], deck: decks[i] }));
    return { slices, front, rear, half: Math.max(...halves), top: Math.max(...tops) };
}
