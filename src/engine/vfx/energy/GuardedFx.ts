import type * as THREE from "three";
interface Batch {
    readonly mesh: THREE.Mesh;
    begin(): void;
    end(): void;
    dispose(): void;
}
interface Container {
    remove(effect: unknown): void;
}
/**
 * Base of the effects that are part of the normal drawing of a match, where an exception would end
 * it: an effect that fails disappears instead.
 */
export abstract class GuardedFx<T extends Batch> {
    private container?: Container;
    private batch?: T;
    private startMillis?: number;
    private over = false;
    constructor(private name: string) { }
    setContainer(container: Container): void {
        this.container = container;
    }
    get3DObject(): THREE.Object3D | undefined {
        return this.batch?.mesh;
    }
    create3DObject(): void {
        if (!this.batch && !this.over) {
            try {
                this.batch = this.createBatch();
                this.batch.mesh.name = this.name;
            }
            catch (error) {
                this.report(error);
            }
        }
    }
    update(timeMillis: number): void {
        if (this.over) {
            return;
        }
        this.startMillis ??= timeMillis;
        if (!this.drawFrame(Math.max(0, timeMillis - this.startMillis) / 1000)) {
            this.container?.remove(this);
            this.dispose();
        }
    }
    dispose(): void {
        this.over = true;
        this.batch?.dispose();
    }
    protected abstract createBatch(): T;
    /**
     * Fills the batch for one frame. Returns false when the effect is over.
     * @param seconds Since the first frame
     */
    protected abstract draw(batch: T, seconds: number): boolean;
    private drawFrame(seconds: number): boolean {
        const { batch } = this;
        if (!batch) {
            return false;
        }
        try {
            batch.begin();
            const isAlive = this.draw(batch, seconds);
            batch.end();
            return isAlive;
        }
        catch (error) {
            this.report(error);
            return false;
        }
    }
    private report(error: unknown): void {
        console.error(`The effect "${this.name}" was removed after an error`, error);
    }
}
