import { Coords } from '@/game/Coords';
import { RenderableContainer } from './RenderableContainer';
import type { BatchedMesh } from './batch/BatchedMesh';
import * as THREE from 'three';
/** Pictures and shadows reach this far from the position of their object. */
const REACH = 512 * Coords.ISO_WORLD_SCALE * Coords.COS_ISO_CAMERA_BETA;
/** Parent for which the world matrix of an object was computed. Missing on objects that are new or were left out. */
const PLACED_IN = Symbol('placedIn');
type PlacedObject = THREE.Object3D & {
    [PLACED_IN]?: THREE.Object3D | null;
};
/**
 * Walks through the entities once per frame, updates their matrices and collects what the batches need. Three.js would
 * walk through everything twice more, so its `children` are only the entities with something that is not in a batch.
 */
export class EntityGroup extends THREE.Object3D {
    /** Visible sources of the batches, in the order in which the entities were added. */
    readonly batchedMeshes: BatchedMesh[] = [];
    /** True when an entity throws a shadow without being part of a batch. */
    hasLooseCasters = false;
    /** Its children are all entities near the screen. For picking, never part of a scene. */
    readonly pickRoot = new THREE.Object3D();
    private readonly entities: THREE.Object3D[] = [];
    private readonly near = this.pickRoot.children;
    private isStale = true;
    constructor(private readonly camera: THREE.Camera) {
        super();
        this.name = 'entities';
        this.matrixAutoUpdate = false;
    }
    add(...objects: THREE.Object3D[]): this {
        for (const object of objects) {
            super.add(object);
            this.entities.push(object);
            this.near.push(object);
        }
        return this;
    }
    remove(...objects: THREE.Object3D[]): this {
        for (const object of objects) {
            if (drop(this.entities, object)) {
                drop(this.near, object);
                if (!this.children.includes(object)) {
                    this.children.push(object);
                }
                super.remove(object);
            }
        }
        return this;
    }
    /** Call this after entities have changed. */
    invalidate(): void {
        this.isStale = true;
    }
    /** Three.js asks again before it draws, but nothing has moved since the update of the frame. */
    updateMatrixWorld(force: boolean = false): void {
        if (this.matrixWorldNeedsUpdate || force) {
            this.updateWorldMatrix(false, false);
            this.matrixWorldNeedsUpdate = false;
            force = true;
        }
        if (!this.isStale && !force) {
            return;
        }
        this.isStale = false;
        this.findNearEntities();
        this.batchedMeshes.length = 0;
        this.hasLooseCasters = false;
        this.children.length = 0;
        for (const entity of this.near) {
            if (this.updateObject(entity, force)) {
                this.children.push(entity);
            }
        }
    }
    /** Returns true when Three.js has to draw a part of the object itself. */
    private updateObject(object: PlacedObject, force: boolean): boolean {
        if (!object.visible) {
            object[PLACED_IN] = undefined;
            return false;
        }
        let isLoose = false;
        if (object.type !== 'Object3D' && object.type !== 'Group') {
            const mesh = object as THREE.Mesh & { isBatchedMesh?: boolean };
            if (mesh.isBatchedMesh) {
                this.batchedMeshes.push(object as BatchedMesh);
            }
            else {
                isLoose = true;
                this.hasLooseCasters ||= mesh.castShadow;
            }
        }
        const { parent } = object;
        force ||= object[PLACED_IN] !== parent;
        object[PLACED_IN] = parent;
        if (object.updateMatrixWorld !== THREE.Object3D.prototype.updateMatrixWorld) {
            object.updateMatrixWorld(force);
        }
        else {
            if (object.matrixAutoUpdate) {
                object.updateMatrix();
            }
            if (force || object.matrixWorldNeedsUpdate) {
                object.matrixWorld.multiplyMatrices(parent!.matrixWorld, object.matrix);
                object.matrixWorldNeedsUpdate = false;
                force = true;
            }
        }
        const { children } = object;
        for (let i = 0; i < children.length; i++) {
            isLoose = this.updateObject(children[i], force) || isLoose;
        }
        return isLoose;
    }
    private findNearEntities(): void {
        const { entities, near } = this;
        const camera = this.camera as THREE.OrthographicCamera;
        if (!camera.isOrthographicCamera) {
            return;
        }
        const at = camera.matrixWorld.elements, own = this.matrixWorld.elements;
        const x = at[12] - own[12], y = at[13] - own[13], z = at[14] - own[14];
        const centerX = x * at[0] + y * at[1] + z * at[2] + (camera.left + camera.right) / 2;
        const centerY = x * at[4] + y * at[5] + z * at[6] + (camera.top + camera.bottom) / 2;
        const halfWidth = (camera.right - camera.left) / 2 / camera.zoom + REACH;
        const halfHeight = (camera.top - camera.bottom) / 2 / camera.zoom + REACH;
        near.length = 0;
        for (const entity of entities) {
            const { x, y, z } = entity.position;
            // Without a position nothing is known about the place of the object.
            if (x === 0 && y === 0 && z === 0 ||
                Math.abs(x * at[0] + y * at[1] + z * at[2] - centerX) <= halfWidth &&
                    Math.abs(x * at[4] + y * at[5] + z * at[6] - centerY) <= halfHeight) {
                near.push(entity);
            }
            else {
                (entity as PlacedObject)[PLACED_IN] = undefined;
            }
        }
    }
}
function drop(list: THREE.Object3D[], object: THREE.Object3D): boolean {
    const index = list.indexOf(object);
    if (index !== -1) {
        list.splice(index, 1);
    }
    return index !== -1;
}
/** Units, buildings and animations of the map. */
export class EntityContainer extends RenderableContainer {
    private readonly group: EntityGroup;
    constructor(camera: THREE.Camera) {
        const group = new EntityGroup(camera);
        super(group);
        this.group = group;
    }
    /** The entities near the screen as children of one object. The object in the scene does not have all of them. */
    getPickRoot(): THREE.Object3D {
        return this.group.pickRoot;
    }
    update(deltaTime: number, ...args: any[]): void {
        super.update(deltaTime, ...args);
        this.group.invalidate();
    }
}
