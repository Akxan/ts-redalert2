import * as THREE from "three";
import { SpriteUtils } from "@/engine/gfx/SpriteUtils";
interface Point {
    x: number;
    y: number;
}
/** Catches the pointer on a rectangle of the HUD, but is not to be seen. */
export class HitArea {
    readonly mesh: THREE.Mesh;
    private left = 0;
    private top = 0;
    private width = 0;
    private height = 0;
    constructor() {
        const geometry = SpriteUtils.createRectGeometry(1, 1);
        geometry.translate(0.5, 0.5, 0);
        // The pointer passes through objects that are not visible, so only the material is.
        this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, visible: false }));
        this.mesh.frustumCulled = false;
        this.mesh.matrixAutoUpdate = false;
        this.mesh.visible = false;
    }
    set(left: number, top: number, width: number, height: number): void {
        Object.assign(this, { left, top, width, height });
        const { mesh } = this;
        mesh.visible = width > 0 && height > 0;
        mesh.position.set(left, top, 0);
        mesh.scale.set(width || 1, height || 1, 1);
        mesh.updateMatrix();
    }
    /** In the same place as the mesh, not on the screen. */
    get bounds(): { x: number; y: number; width: number; height: number } {
        return { x: this.left, y: this.top, width: this.width, height: this.height };
    }
    /** @param point In the same place as the rectangle, not on the screen */
    contains({ x, y }: Point): boolean {
        return x >= this.left && y >= this.top && x < this.left + this.width && y < this.top + this.height;
    }
    dispose(): void {
        this.mesh.geometry.dispose();
        (this.mesh.material as THREE.Material).dispose();
    }
}
