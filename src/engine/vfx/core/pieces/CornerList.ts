import * as THREE from "three";
import type { LoadedPack } from "@/engine/view3d/model/ModelLibrary";
import { POSITION_STEP } from "@/engine/view3d/model/ModelPack";
/** Numbers of a corner: place in world units, normal (-127 to 127), place in the picture, how much the wind moves it. */
export type Corner = readonly number[];
export const NORMAL = 3, TEXEL = 6, SWAY = 8;
/** Corners of triangles that are cut out of a model, on their way to the graphics card. */
export class CornerList {
    /** In world units. */
    readonly places: number[] = [];
    readonly normals: number[] = [];
    readonly texels: number[] = [];
    readonly marks: number[] = [];
    top = 0;
    get count(): number {
        return this.places.length / 3;
    }
    /**
     * @param corners Of a face that bends nowhere
     * @param kind `MaterialKind`
     * @param mark See `markPiece`
     */
    add(corners: readonly Corner[], kind: number, mark: number): void {
        for (let i = 2; i < corners.length; i++) {
            for (const corner of [corners[0], corners[i - 1], corners[i]]) {
                this.places.push(corner[0], corner[1], corner[2]);
                this.normals.push(corner[NORMAL], corner[NORMAL + 1], corner[NORMAL + 2]);
                this.texels.push(corner[TEXEL], corner[TEXEL + 1]);
                this.marks.push(0, kind, corner[SWAY], mark);
                this.top = Math.max(this.top, corner[1]);
            }
        }
    }
    /** A triangle without normals of its own. */
    addFlat(corners: readonly Corner[], kind: number, mark: number): void {
        const [a, b, c] = corners.map(([x, y, z]) => new THREE.Vector3(x, y, z));
        const { x, y, z } = b.sub(a).cross(c.sub(a)).normalize().multiplyScalar(127);
        this.add(corners.map((corner) => [...corner.slice(0, NORMAL), x, y, z, ...corner.slice(TEXEL)]), kind, mark);
    }
}
/** A piece without any size. It lies in memory like all others, so the graphics card can learn from it how they are drawn. */
export function createSpeck(base: LoadedPack): LoadedPack {
    const list = new CornerList(), corner = [0, 0, 0, 0, 1, 0, 0, 0, 0];
    list.add([corner, corner, corner], 0, 0);
    return joinCorners(base, [list]);
}
/** Puts lists one after the other into a model of pieces that shares the picture of the one they were cut from. */
export function joinCorners(base: LoadedPack, lists: readonly CornerList[]): LoadedPack {
    const count = lists.reduce((sum, list) => sum + list.count, 0);
    const position = new Int16Array(count * 4), aPart = new Uint8Array(count * 4), aNormal = new Int8Array(count * 4), aTexel = new Float32Array(count * 2), index = new Uint32Array(count);
    let at = 0;
    for (const { places, normals, texels, marks, count: own } of lists) {
        for (let i = 0; i < own; i++, at++) {
            index[at] = at;
            for (let axis = 0; axis < 3; axis++) {
                position[at * 4 + axis] = Math.round(places[i * 3 + axis] / POSITION_STEP);
                aNormal[at * 4 + axis] = Math.round(normals[i * 3 + axis]);
            }
            aTexel.set(texels.slice(i * 2, i * 2 + 2), at * 2);
            aPart.set(marks.slice(i * 4, i * 4 + 4), at * 4);
        }
    }
    const parts = new THREE.BufferAttribute(aPart, 4);
    parts.gpuType = THREE.IntType;
    return {
        ...base, base: base.base ?? base, index: new THREE.BufferAttribute(index, 1),
        attributes: {
            position: new THREE.BufferAttribute(position, 4), aPart: parts, aNormal: new THREE.BufferAttribute(aNormal, 4, true), aTexel: new THREE.BufferAttribute(aTexel, 2),
        },
    };
}
