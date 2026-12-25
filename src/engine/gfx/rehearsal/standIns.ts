import type * as THREE from 'three';
import { isLate } from './cues';
export type Drawable = THREE.Object3D & { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; isInstancedMesh?: boolean };
/** Draws the smallest piece of a thing in its place, whether the thing is to be seen or not. */
export interface StandIn {
    /** The scene in which it stands. */
    readonly scene: THREE.Object3D;
    readonly object: Drawable;
}
/** Corners of two triangles, which are also some lines or points. */
const FEW_CORNERS = 6;
/** Settings of a material that make another kind of drawing out of the same shader. */
const MIXING = ['blending', 'blendSrc', 'blendDst', 'blendEquation', 'blendSrcAlpha', 'blendDstAlpha', 'blendEquationAlpha', 'transparent', 'premultipliedAlpha', 'colorWrite'] as const;
/**
 * One thing of each kind that can be drawn, also of those that are hidden now. Those that something else shows are left out.
 * @param camera What it does not show at all is left out too
 * @param shaderOf What two materials with the same shader have in common, undefined if it is not known
 */
export function castStandIns(scenes: readonly THREE.Object3D[], camera: THREE.Camera, shaderOf: (material: THREE.Material) => unknown): StandIn[] {
    const list: StandIn[] = [], kinds = new Kinds(shaderOf);
    visitDrawables(scenes, camera, (scene, thing) => {
        if (isEmpty(thing)) {
            return;
        }
        for (const material of [thing.material].flat()) {
            const standIn = { scene, object: createStandIn(thing, material) };
            if (kinds.isNew(standIn)) {
                list.push(standIn);
            }
        }
    });
    return list;
}
/** @param skips Leaves out something with all that is in it */
export function visitDrawables(scenes: readonly THREE.Object3D[], camera: THREE.Camera, visitor: (scene: THREE.Object3D, thing: Drawable) => void,
    skips: (thing: THREE.Object3D) => boolean = isLate): void {
    const visit = (scene: THREE.Object3D, thing: Drawable): void => {
        if (skips(thing)) {
            return;
        }
        if (isDrawable(thing) && thing.layers.test(camera.layers)) {
            visitor(scene, thing);
        }
        thing.children.forEach((child) => visit(scene, child as Drawable));
    };
    scenes.forEach((scene) => scene.children.forEach((child) => visit(scene, child as Drawable)));
}
/** The material that draws the shadow of a thing. */
export function shadowOf({ castShadow, userData }: THREE.Object3D): THREE.Material | undefined {
    return castShadow && userData.solid?.shadow || undefined;
}
/** Knows which stand-ins are all the same to a graphics card. */
export class Kinds {
    private readonly seen = new Set<string>();
    private readonly numbers = new Map<unknown, number>();
    /** @param shaderOf What two materials with the same shader have in common, undefined if it is not known */
    constructor(private readonly shaderOf: (material: THREE.Material) => unknown) { }
    isNew({ scene, object }: StandIn): boolean {
        const { shaderOf } = this, material = object.material as THREE.Material, shadow = shadowOf(object);
        // Planes that cut it make another shader, but only when it is drawn.
        const kind = [this.numberOf(scene), this.numberOf(shaderOf(material) ?? material), shadow && this.numberOf(shaderOf(shadow) ?? shadow),
            ...MIXING.map((name) => material[name]), material.clippingPlanes?.length ?? 0, describeLayout(object)].join();
        return this.seen.size < this.seen.add(kind).size;
    }
    private numberOf(thing: unknown): number {
        let number = this.numbers.get(thing);
        if (number === undefined) {
            this.numbers.set(thing, number = this.numbers.size);
        }
        return number;
    }
}
/** Has them stand in their scenes while something is drawn. The things themselves stay as they are. */
export function drawWith(standIns: readonly StandIn[], draw: () => void): void {
    const undo: (() => void)[] = [];
    try {
        for (const { scene: { children }, object } of standIns) {
            const geometry = object.geometry as THREE.InstancedBufferGeometry, { drawRange, instanceCount } = geometry;
            undo.push(() => {
                children.splice(children.indexOf(object), 1);
                geometry.drawRange = drawRange;
                if (geometry.isInstancedBufferGeometry) {
                    geometry.instanceCount = instanceCount;
                }
            });
            // Not with `add()`, which would take note of it.
            children.push(object);
            geometry.drawRange = { start: 0, count: FEW_CORNERS };
            if (geometry.isInstancedBufferGeometry) {
                geometry.instanceCount = 1;
            }
        }
        draw();
    }
    finally {
        // Some of them share a geometry, so the first one to come is the last one to go.
        undo.reverse().forEach((action) => action());
    }
}
function isDrawable({ isMesh, isLine, isPoints }: Drawable & { isMesh?: boolean; isLine?: boolean; isPoints?: boolean }): boolean {
    return !!(isMesh || isLine || isPoints);
}
/** There is nothing in it that could be drawn. */
export function isEmpty({ geometry: { index, attributes } }: Drawable): boolean {
    return !(index ? index.count : attributes.position?.count);
}
/** Has the place, the look and the vertices of the thing, but is always to be seen. */
export function createStandIn(thing: Drawable, material: THREE.Material): Drawable {
    const values = { visible: true, frustumCulled: false, children: [], material, count: 1 };
    return Object.create(thing, Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { value, writable: true, enumerable: true, configurable: true }])));
}
/** How the numbers of a corner lie in memory. */
function describeLayout({ geometry, isInstancedMesh }: Drawable): string {
    const parts = Object.entries(geometry.attributes).map(([name, attribute]) => {
        const { itemSize, normalized, data, offset, array, gpuType, meshPerAttribute } = attribute as THREE.BufferAttribute & Partial<THREE.InterleavedBufferAttribute & THREE.InstancedBufferAttribute>;
        const place = data ? `${data.stride}+${offset}/${(data as THREE.InstancedInterleavedBuffer).meshPerAttribute ?? 0}` : `/${meshPerAttribute ?? 0}`;
        return `${name}:${itemSize}${(data?.array ?? array).constructor.name}${normalized ? 'n' : ''}${gpuType ?? ''}${place}`;
    });
    return `${isInstancedMesh ? 'many ' : ''}${geometry.index ? geometry.index.array.constructor.name : ''} ${parts.join(' ')}`;
}
/** The same while nothing else stands in the scenes but the light, so that a first look at a few of them stays a short one. */
export function drawAlone(standIns: readonly StandIn[], scenes: readonly THREE.Object3D[], draw: () => void): void {
    const all = scenes.map(({ children }) => children);
    try {
        scenes.forEach((scene) => (scene.children = scene.children.filter((child) => (child as THREE.Light).isLight)));
        drawWith(standIns, draw);
    }
    finally {
        scenes.forEach((scene, i) => (scene.children = all[i]));
    }
}
