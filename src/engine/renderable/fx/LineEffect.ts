import type * as THREE from 'three';
import type { PixelLines } from '@/engine/gfx/pixel/PixelLines';
import { reportFailure } from '@/engine/gfx/pixel/reportFailure';
interface Container {
    remove(item: LineEffect): void;
}
/** Something in the world that consists of pixel lines. After an exception it disappears and the match goes on. */
export abstract class LineEffect {
    private container?: Container;
    private lines?: PixelLines;
    private hasFailed = false;
    constructor(private readonly name: string) { }
    setContainer(container: Container): void {
        this.container = container;
    }
    get3DObject(): THREE.Object3D | undefined {
        return this.lines?.mesh;
    }
    create3DObject(): void {
        if (!this.lines) {
            this.lines = this.createLines();
            this.lines.mesh.name = this.name;
        }
    }
    update(now: number): void {
        const { lines } = this;
        if (!lines || this.hasFailed) {
            return;
        }
        try {
            this.animate(lines, now);
        }
        catch (error) {
            this.hasFailed = true;
            lines.mesh.visible = false;
            reportFailure(this.name, error);
        }
    }
    protected abstract createLines(): PixelLines;
    protected abstract animate(lines: PixelLines, now: number): void;
    remove(): void {
        this.container?.remove(this);
    }
    dispose(): void {
        this.lines?.dispose();
    }
}
