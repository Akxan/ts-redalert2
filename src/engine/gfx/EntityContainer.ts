import { Coords } from '@/game/Coords';
import { RenderableContainer, Rhythm, type Renderable, type Sight } from './RenderableContainer';
import type { BatchedMesh } from './batch/BatchedMesh';
import { StillEntity } from './StillEntity';
import * as THREE from 'three';
/** Pictures and shadows reach this far from the position of their object. */
const REACH = 512 * Coords.ISO_WORLD_SCALE * Coords.COS_ISO_CAMERA_BETA;
/** The view may shake or scroll this far until somebody looks again which of the things that never move are near. */
const SLACK = 256;
/** Parent for which the world matrix of an object was computed. Missing on objects that are new or were left out. */
const PLACED_IN = Symbol('placedIn');
type PlacedObject = THREE.Object3D & {
    [PLACED_IN]?: THREE.Object3D | null;
};
interface Entity extends Sight {
    readonly object: THREE.Object3D;
    /** It never moves. */
    readonly isFixed: boolean;
    isNear: boolean;
    /** The last walk through it had nothing to do. */
    isQuiet: boolean;
    still?: StillEntity;
}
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
    private readonly entities: Entity[] = [];
    /** Those of them that can move. */
    private readonly movable: Entity[] = [];
    private readonly near = this.pickRoot.children;
    /** What is known about them, in the same order. */
    private readonly nearEntities: Entity[] = [];
    /** Something had to be done in the current walk. */
    private isBusy = false;
    private isStale = true;
    /** Things have come that never move, and nobody has looked yet whether they are near. */
    private isNearStale = true;
    /** What the camera saw when the entities near the screen were looked up. */
    private readonly seen = new Float64Array(10);
    constructor(private readonly camera: THREE.Camera) {
        super();
        this.name = 'entities';
        this.matrixAutoUpdate = false;
    }
    add(...objects: THREE.Object3D[]): this {
        for (const object of objects) {
            this.addEntity(object, false);
        }
        return this;
    }
    /** @param isFixed It stays where it is, so nobody has to look every frame whether it is near the screen */
    addEntity(object: THREE.Object3D, isFixed: boolean): Sight {
        const entity: Entity = { object, isFixed, isNear: true, isQuiet: false };
        super.add(object);
        this.entities.push(entity);
        if (!isFixed) {
            this.movable.push(entity);
        }
        this.near.push(object);
        this.nearEntities.push(entity);
        this.isNearStale ||= isFixed;
        return entity;
    }
    remove(...objects: THREE.Object3D[]): this {
        for (const object of objects) {
            if (dropEntity(this.entities, object)) {
                dropEntity(this.movable, object);
                if (dropEntity(this.nearEntities, object)) {
                    this.near.splice(this.near.lastIndexOf(object), 1);
                }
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
        const { nearEntities } = this;
        for (let i = 0; i < nearEntities.length; i++) {
            const entity = nearEntities[i], object: PlacedObject = entity.object;
            // Most things of the map are drawn by a layer or a model, their own object is empty.
            if (!force && !object.children.length && !object.matrixWorldNeedsUpdate && !object.matrixAutoUpdate && object[PLACED_IN] === this &&
                object.type === 'Object3D') {
                continue;
            }
            if (this.updateEntity(entity, force)) {
                this.children.push(object);
            }
        }
    }
    /** Returns true when Three.js has to draw a part of it itself. */
    private updateEntity(entity: Entity, force: boolean): boolean {
        const { still } = entity;
        if (!force && still?.holds()) {
            const { batched, loose } = still;
            for (let i = 0; i < batched.length; i++) {
                this.batchedMeshes.push(batched[i]);
            }
            for (let i = 0; i < loose.length; i++) {
                this.hasLooseCasters ||= loose[i].castShadow;
            }
            return loose.length > 0;
        }
        this.isBusy = false;
        const isLoose = this.updateObject(entity.object, force);
        // What moves is not worth a note.
        entity.still = entity.isQuiet && !this.isBusy ? new StillEntity(entity.object) : undefined;
        entity.isQuiet = !this.isBusy;
        return isLoose;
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
            this.isBusy = true;
            object.updateMatrixWorld(force);
        }
        else {
            if (object.matrixAutoUpdate) {
                object.updateMatrix();
            }
            if (force || object.matrixWorldNeedsUpdate) {
                object.matrixWorld.multiplyMatrices(parent!.matrixWorld, object.matrix);
                object.matrixWorldNeedsUpdate = false;
                force = this.isBusy = true;
            }
        }
        const { children } = object;
        for (let i = 0; i < children.length; i++) {
            isLoose = this.updateObject(children[i], force) || isLoose;
        }
        return isLoose;
    }
    private findNearEntities(): void {
        const { entities, movable, near, nearEntities, seen } = this;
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
        const hasMoved = this.isNearStale || at[0] !== seen[0] || at[1] !== seen[1] || at[2] !== seen[2] || at[4] !== seen[3] || at[5] !== seen[4] || at[6] !== seen[5] ||
            Math.abs(centerX - seen[6]) > SLACK || Math.abs(centerY - seen[7]) > SLACK || halfWidth !== seen[8] || halfHeight !== seen[9];
        // As long as the view stays about where it is, only what moves can come into it.
        const looked = hasMoved ? entities : movable;
        let hasChanged = false;
        for (let i = 0; i < looked.length; i++) {
            const entity = looked[i], { x, y, z } = entity.object.position, slack = entity.isFixed ? SLACK : 0;
            // Without a position nothing is known about the place of the object.
            const isNear = x === 0 && y === 0 && z === 0 ||
                Math.abs(x * at[0] + y * at[1] + z * at[2] - centerX) <= halfWidth + slack &&
                    Math.abs(x * at[4] + y * at[5] + z * at[6] - centerY) <= halfHeight + slack;
            if (isNear !== entity.isNear) {
                entity.isNear = isNear;
                hasChanged = true;
            }
        }
        if (hasMoved) {
            this.isNearStale = false;
            seen[0] = at[0];
            seen[1] = at[1];
            seen[2] = at[2];
            seen[3] = at[4];
            seen[4] = at[5];
            seen[5] = at[6];
            seen[6] = centerX;
            seen[7] = centerY;
            seen[8] = halfWidth;
            seen[9] = halfHeight;
        }
        if (!hasChanged) {
            return;
        }
        near.length = nearEntities.length = 0;
        for (const entity of entities) {
            if (entity.isNear) {
                near.push(entity.object);
                nearEntities.push(entity);
            }
            else {
                (entity.object as PlacedObject)[PLACED_IN] = entity.still = undefined;
            }
        }
    }
}
/** What goes has mostly come not long ago, like flashes and smoke: it is looked for from the end. */
function dropEntity(list: Entity[], object: THREE.Object3D): boolean {
    let index = list.length - 1;
    while (index >= 0 && list[index].object !== object) {
        index--;
    }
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
    protected attach(object: THREE.Object3D, { rhythm }: Renderable): Sight {
        return this.group.addEntity(object, rhythm === Rhythm.InTurns || rhythm === Rhythm.Never);
    }
    update(deltaTime: number, ...args: any[]): void {
        super.update(deltaTime, ...args);
        this.group.invalidate();
    }
}
