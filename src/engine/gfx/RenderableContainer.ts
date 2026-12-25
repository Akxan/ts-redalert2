import * as THREE from 'three';
/** How often something has to be updated. */
export enum Rhythm {
    EveryFrame,
    /** In every frame while it is near the screen, elsewhere now and then. */
    InSight,
    /** It only shows what the match has made of it, a few frames sooner or later: some of them in each frame, one after the other. */
    InTurns,
    /** Nothing about it changes by itself. */
    Never
}
/** Frames after which everything that is updated in turns had its turn. */
const TURNS = 4;
/** Tells whether something is near the screen at the moment. */
export interface Sight {
    readonly isNear: boolean;
}
interface Slot {
    readonly child: Renderable;
    /** Missing for what is updated in every frame, wherever it is. */
    sight?: Sight;
    /** Which of the frames is its own while it is not near the screen. */
    readonly turn: number;
}
export interface Renderable {
    /** `Rhythm.EveryFrame` if it says nothing. A map has a thousand things that just stand there. */
    readonly rhythm?: Rhythm;
    create3DObject(): void;
    get3DObject(): THREE.Object3D | undefined;
    update(deltaTime: number, ...args: any[]): void;
    destroy?(): void;
}
export class RenderableContainer {
    private children: Map<Renderable, Slot> = new Map();
    private renderQueue: Renderable[] = [];
    /** Those of them that are updated in every frame, those that wait for their turn, and those that did not have one yet. */
    private readonly lively = new Set<Slot>();
    private readonly patient: Renderable[] = [];
    private readonly fresh: Renderable[] = [];
    private turn = 0;
    private frame = 0;
    private container?: THREE.Object3D;
    constructor(container?: THREE.Object3D) {
        if (container) {
            this.set3DObject(container);
        }
    }
    set3DObject(container: THREE.Object3D): void {
        this.container = container;
    }
    get3DObject(): THREE.Object3D | undefined {
        return this.container;
    }
    getChildren(): Renderable[] {
        return [...this.children.keys()];
    }
    add(...objects: Renderable[]): void {
        for (const obj of objects) {
            if (!this.children.has(obj)) {
                const slot = { child: obj, turn: this.children.size % TURNS }, { rhythm = Rhythm.EveryFrame } = obj;
                this.children.set(obj, slot);
                this.renderQueue.push(obj);
                if (rhythm === Rhythm.InTurns) {
                    this.fresh.push(obj);
                }
                else if (rhythm !== Rhythm.Never) {
                    this.lively.add(slot);
                }
            }
        }
    }
    remove(...objects: Renderable[]): void {
        for (const obj of objects) {
            const slot = this.children.get(obj);
            if (slot) {
                this.children.delete(obj);
                if (!this.lively.delete(slot) && obj.rhythm === Rhythm.InTurns) {
                    drop(this.fresh, obj);
                    drop(this.patient, obj);
                }
                const queueIndex = this.renderQueue.indexOf(obj);
                if (queueIndex === -1) {
                    const obj3d = obj.get3DObject();
                    if (obj3d && obj3d.parent && this.get3DObject()) {
                        this.get3DObject()!.remove(obj3d);
                    }
                }
                else {
                    this.renderQueue.splice(queueIndex, 1);
                }
            }
        }
    }
    removeAll(): void {
        this.remove(...this.children.keys());
    }
    processRenderQueue(): void {
        if (!this.get3DObject()) {
            throw new Error('A THREE.Object3D must be passed in the constructor or using the setter.');
        }
        let obj: Renderable | undefined;
        while ((obj = this.renderQueue.shift())) {
            obj.create3DObject();
            const obj3d = obj.get3DObject(), slot = this.children.get(obj);
            if (obj3d) {
                const sight = this.attach(obj3d, obj);
                if (slot && obj.rhythm === Rhythm.InSight) {
                    slot.sight = sight;
                }
            }
        }
    }
    /**
     * Puts the object of something new into its place.
     * @returns Who knows whether it is near the screen, if there is somebody
     */
    protected attach(object: THREE.Object3D, _of: Renderable): Sight | undefined {
        this.get3DObject()!.add(object);
        return undefined;
    }
    create3DObject(): void {
        this.processRenderQueue();
    }
    update(deltaTime: number, ...args: any[]): void {
        if (this.renderQueue.length) {
            this.processRenderQueue();
        }
        for (const slot of this.lively) {
            if (this.renderQueue.length) {
                this.processRenderQueue();
            }
            if (!slot.sight || slot.sight.isNear || slot.turn === this.frame) {
                slot.child.update(deltaTime, ...args);
            }
        }
        this.frame = (this.frame + 1) % TURNS;
        this.updateInTurns(deltaTime, args);
    }
    private updateInTurns(deltaTime: number, args: any[]): void {
        const { fresh, patient } = this;
        if (fresh.length) {
            // What is new is seen in this frame already, and has to look right at once.
            for (const child of fresh.splice(0)) {
                child.update(deltaTime, ...args);
                patient.push(child);
            }
        }
        for (let i = Math.ceil(patient.length / TURNS); i > 0 && patient.length; i--) {
            this.turn = (this.turn + 1) % patient.length;
            patient[this.turn].update(deltaTime, ...args);
        }
    }
}
function drop(list: Renderable[], child: Renderable): void {
    const index = list.indexOf(child);
    if (index !== -1) {
        list.splice(index, 1);
    }
}
