import * as THREE from 'three';
import { Figure } from '@/engine/view3d/model/Figure';
import type { LoadedModel, LoadedPack } from '@/engine/view3d/model/ModelLibrary';
import { POSITION_STEP } from '@/engine/view3d/model/ModelPack';
import { Cover, createClimate } from '@/engine/view3d/things/Cover';
import { ModelPlaces, type ModelSource, type Whirl } from '@/engine/vfx/core/ModelPlaces';

/** Half its length along x, y and z, its middle and the number of its part. */
export interface Box {
    half: [number, number, number];
    at?: [number, number, number];
    part?: number;
}
const FACES = [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1], [3, 2, 6], [3, 6, 7], [0, 3, 7], [0, 7, 4], [1, 5, 6], [1, 6, 2]];

/** Lengths in world units, triangles with three numbers for each corner. */
export function boxCorners({ half: [a, b, c], at = [0, 0, 0] }: Box): number[] {
    const points = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]
        .map(([x, y, z]) => [at[0] + x * a, at[1] + y * b, at[2] + z * c]);
    return FACES.flatMap((face) => face.flatMap((corner) => points[corner]));
}
/** A round thing around the axis z. */
export function drumCorners(radius: number, halfWidth: number, count = 24): number[] {
    const corners: number[] = [];
    for (let i = 0; i < count; i++) {
        const [a, b] = [i, i + 1].map((n) => (n / count) * Math.PI * 2).map((angle) => [Math.cos(angle) * radius, Math.sin(angle) * radius]);
        corners.push(...a, halfWidth, ...b, halfWidth, 0, 0, halfWidth, ...a, -halfWidth, 0, 0, -halfWidth, ...b, -halfWidth);
        corners.push(...a, halfWidth, ...a, -halfWidth, ...b, halfWidth, ...b, halfWidth, ...a, -halfWidth, ...b, -halfWidth);
    }
    return corners;
}
/** As if it had come out of a pack. */
export function createModel(name: string, corners: readonly number[], parts: LoadedModel['def']['parts'] = [{ name: 'body', parent: -1, pivot: [0, 0, 0] }],
    partOf: (triangle: number) => number = () => 0): LoadedModel {
    const count = corners.length / 3, position = new Int16Array(count * 4), aPart = new Uint8Array(count * 4), aNormal = new Int8Array(count * 4), aTexel = new Uint16Array(count * 2);
    const bounds = new THREE.Box3();
    for (let i = 0; i < count; i++) {
        const part = partOf(Math.floor(i / 3)), pivot = parts[part].pivot;
        bounds.expandByPoint(new THREE.Vector3(...corners.slice(i * 3, i * 3 + 3) as [number, number, number]));
        for (let axis = 0; axis < 3; axis++) {
            position[i * 4 + axis] = Math.round((corners[i * 3 + axis] - pivot[axis]) / POSITION_STEP);
        }
        aPart[i * 4] = part;
    }
    const source = {
        pack: { name: 'test', index: { version: 1, atlas: [8, 8], vertices: count, indices: count, models: {} } },
        picture: new THREE.DataTexture(null, 8, 8, THREE.RGFormat), findColor: () => 0,
        attributes: {
            position: new THREE.BufferAttribute(position, 4), aPart: new THREE.BufferAttribute(aPart, 4),
            aNormal: new THREE.BufferAttribute(aNormal, 4, true), aTexel: new THREE.BufferAttribute(aTexel, 2),
        },
        index: new THREE.BufferAttribute(Uint16Array.from({ length: count }, (_, i) => i), 1),
    } as LoadedPack;
    return {
        name, source, tops: new Float32Array(parts.length), clip: () => undefined, range: () => [0, count],
        def: { kind: 'prop', range: [0, count], bounds: [...bounds.min.toArray(), ...bounds.max.toArray()], parts },
    };
}
/** The boxes above look inwards, those of real models look out. */
export function turnOutwards(model: LoadedModel): LoadedModel {
    const { index } = model.source, turned = Array.from(index.array);
    for (let i = 0; i < turned.length; i += 3) {
        [turned[i + 1], turned[i + 2]] = [turned[i + 2], turned[i + 1]];
    }
    index.array.set(turned);
    return model;
}
/** Name, name of the part that carries it, its joint relative to that of the other one, and boxes relative to the joint. */
export type Limb = [name: string, parent: string | undefined, pivot: [number, number, number], ...boxes: Omit<Box, 'part'>[]];
/** Something with parts that can move, made of boxes that look out. */
export function createMachine(name: string, limbs: readonly Limb[], def: Partial<LoadedModel['def']> = {}): LoadedModel {
    const parts = limbs.map(([part, parent, pivot]) => ({ name: part, parent: limbs.findIndex(([other]) => other === parent), pivot }));
    const boxes = limbs.flatMap(([, , pivot, ...own], part) => own.map(({ half, at = [0, 0, 0] }) => ({ half, at: at.map((value, axis) => value + pivot[axis]) as [number, number, number], part })));
    const model = turnOutwards(createModel(name, boxes.flatMap(boxCorners), parts, (triangle) => boxes[Math.floor(triangle / FACES.length)].part));
    return { ...model, def: { ...model.def, ...def } };
}
/** Stands in for the 3D view and knows which figures are there. */
export class FakeModels implements ModelSource {
    readonly figures = new Set<Figure>();
    readonly forgotten: LoadedModel[] = [];
    readonly climate = createClimate();
    /** What the view shows of the things on the map. */
    readonly placed = new Map<object, Figure>();
    /** Blades that were too fast for a model. */
    readonly whirls: Whirl[] = [];
    /** Places where grass was pressed down. */
    readonly pressed: { x: number; z: number; angle: number; halfLength: number; halfWidth: number }[] = [];
    constructor(readonly models: Record<string, LoadedModel>) { }
    readonly isSimple = false;
    find(thing: object): Figure | undefined {
        return this.placed.get(thing);
    }
    findSite(): undefined { }
    findGone(): undefined { }
    readonly stage = { group: new THREE.Group(), uniforms: {} } as unknown as ModelSource['stage'];
    /** Nobody is there who could die as a figure of his own. */
    takeBody(): undefined { }
    makeBody(): undefined { }
    furnish(): boolean {
        return false;
    }
    get(name: string): LoadedModel | undefined {
        return this.models[name];
    }
    make(name: string): Figure | undefined {
        const model = this.models[name];
        return model && this.show(model);
    }
    show(model: LoadedModel): Figure {
        const figure = new Figure(model, 1, 0);
        this.figures.add(figure);
        return figure;
    }
    remove(figure: Figure): void {
        if (!this.figures.delete(figure)) {
            throw new Error(`${figure.model.name} was removed before`);
        }
    }
    forget(model: LoadedModel): void {
        this.forgotten.push(model);
    }
    flatten(x: number, z: number, angle: number, halfLength: number, halfWidth: number): void {
        this.pressed.push({ x, z, angle, halfLength, halfWidth });
    }
    expose(most?: number): Cover {
        return new Cover(this.climate, false, most);
    }
    whirl({ place, ...whirl }: Whirl): void {
        this.whirls.push({ ...whirl, place: place.clone() });
    }
}
export function createPlaces(models: Record<string, LoadedModel>) {
    const places = new ModelPlaces(), source = new FakeModels(models);
    places.source = source;
    return { places, source };
}
/** Height of the lowest corner of a figure in the world. */
export function findBottom({ model, turn, place, scale }: Figure): number {
    const { position } = model.source.attributes, corner = new THREE.Vector3();
    let lowest = Infinity;
    for (let i = 0; i < position.count; i++) {
        corner.fromBufferAttribute(position, i).multiplyScalar(POSITION_STEP * scale).applyQuaternion(turn).add(place);
        lowest = Math.min(lowest, corner.y);
    }
    return lowest;
}
