import * as THREE from "three";
import type { RectPainter } from "./PixelPainter";
const colorCache = new Map<string, THREE.Color>();
function getColor(style: string): THREE.Color {
    let color = colorCache.get(style);
    if (!color) {
        color = new THREE.Color(style);
        colorCache.set(style, color);
    }
    return color;
}
/**
 * Takes the same calls as a canvas but builds flat quads in one mesh, so moving marks need no texture upload.
 * Later rectangles cover earlier ones. Whatever goes beyond the capacity or outside the clip area is dropped.
 */
export class QuadPainter implements RectPainter {
    fillStyle: string = "#ffffff";
    readonly mesh: THREE.Mesh;
    private readonly positions: THREE.BufferAttribute;
    private readonly colors: THREE.BufferAttribute;
    private count = 0;
    private clipLeft = -Infinity;
    private clipTop = -Infinity;
    private clipRight = Infinity;
    private clipBottom = Infinity;
    constructor(private readonly capacity: number) {
        this.positions = new THREE.BufferAttribute(new Float32Array(capacity * 12), 3);
        this.colors = new THREE.BufferAttribute(new Float32Array(capacity * 12), 3);
        const index = new Uint16Array(capacity * 6);
        for (let i = 0; i < capacity; i++) {
            index.set([0, 1, 2, 2, 1, 3].map((corner) => i * 4 + corner), i * 6);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", this.positions);
        geometry.setAttribute("color", this.colors);
        geometry.setIndex(new THREE.BufferAttribute(index, 1));
        geometry.setDrawRange(0, 0);
        this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
            vertexColors: true,
            transparent: true,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        }));
        this.mesh.frustumCulled = false;
        this.mesh.raycast = (): void => { };
    }
    setClip(x: number, y: number, width: number, height: number): void {
        this.clipLeft = x;
        this.clipTop = y;
        this.clipRight = x + width;
        this.clipBottom = y + height;
    }
    /** Forgets everything painted so far. */
    begin(): void {
        this.count = 0;
    }
    fillRect(x: number, y: number, width: number, height: number): void {
        const left = Math.max(this.clipLeft, x);
        const top = Math.max(this.clipTop, y);
        const right = Math.min(this.clipRight, x + width);
        const bottom = Math.min(this.clipBottom, y + height);
        if (this.count >= this.capacity || right <= left || bottom <= top) {
            return;
        }
        const vertex = this.count * 4;
        const { r, g, b } = getColor(this.fillStyle);
        this.positions.setXYZ(vertex, left, top, 0);
        this.positions.setXYZ(vertex + 1, right, top, 0);
        this.positions.setXYZ(vertex + 2, left, bottom, 0);
        this.positions.setXYZ(vertex + 3, right, bottom, 0);
        for (let i = 0; i < 4; i++) {
            this.colors.setXYZ(vertex + i, r, g, b);
        }
        this.count++;
    }
    /** Hands the painted rectangles to the GPU. */
    end(): void {
        this.positions.needsUpdate = true;
        this.colors.needsUpdate = true;
        this.mesh.geometry.setDrawRange(0, this.count * 6);
        this.mesh.visible = this.count > 0;
    }
    dispose(): void {
        this.mesh.geometry.dispose();
        (this.mesh.material as THREE.Material).dispose();
    }
}
