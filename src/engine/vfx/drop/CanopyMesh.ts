import * as THREE from "three";
import { SUN_DIRECTION } from "@/engine/view3d/light/Sun";
import { createSolidMesh, SolidMaterial } from "@/engine/view3d/material/SolidMaterial";
import type { viewFrame } from "../core/ViewFrame";
import { CANOPIES, CLOTH_FRAGMENT, CLOTH_ROWS, CLOTH_VERTEX, CORD_FRAGMENT, CORD_VERTEX } from "./canopyShader";
import { RINGS, type Cloth } from "./Cloth";
import { COLUMNS, CORNER_INDICES, CORNERS, indexCanopy, weave } from "./weave";
type Stage = NonNullable<typeof viewFrame.stage>;
/** Pieces of a cord that hangs through, cords in all, and numbers per cord. */
const PIECES = 5;
const CORD_ROOM = CANOPIES * 22;
const CORD_FLOATS = 10;
/** The cloth of all parachutes in one draw call, and all cords in another one. */
export class CanopyMesh {
    private readonly cloth: THREE.Mesh;
    private readonly cords: THREE.Mesh;
    private readonly places = new THREE.BufferAttribute(new Float32Array(CANOPIES * CORNERS * 3), 3);
    private readonly normals = new THREE.BufferAttribute(new Float32Array(CANOPIES * CORNERS * 3), 3);
    private readonly rows: THREE.Vector4[] = Array.from({ length: CANOPIES * CLOTH_ROWS }, () => new THREE.Vector4());
    private readonly day = { value: 1 };
    private readonly material: SolidMaterial;
    private readonly lineMaterial: SolidMaterial;
    private readonly lines = new Float32Array(CORD_ROOM * CORD_FLOATS);
    private readonly buffer = new THREE.InstancedInterleavedBuffer(this.lines, CORD_FLOATS, 1);
    private readonly geometry = new THREE.InstancedBufferGeometry();
    private count = 0;
    private top = 0;
    constructor(private readonly stage: Stage) {
        const { places, normals } = this, geometry = new THREE.BufferGeometry();
        const cells = new Float32Array(CANOPIES * CORNERS * 3), index = new Uint16Array(CANOPIES * CORNER_INDICES);
        for (let number = 0, i = 0; number < CANOPIES; number++) {
            indexCanopy(index, number * CORNER_INDICES, number * CORNERS);
            for (let ring = 0; ring < RINGS; ring++) {
                for (let column = 0; column < COLUMNS; column++, i += 3) {
                    cells[i] = column / 2;
                    cells[i + 1] = ring / (RINGS - 1);
                    cells[i + 2] = number;
                }
            }
        }
        places.setUsage(THREE.DynamicDrawUsage);
        normals.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute("aPlace", places);
        geometry.setAttribute("aNormal", normals);
        geometry.setAttribute("aCell", new THREE.BufferAttribute(cells, 3));
        geometry.setIndex(new THREE.BufferAttribute(index, 1));
        geometry.setDrawRange(0, 0);
        this.material = new SolidMaterial({
            vertex: CLOTH_VERTEX, fragment: CLOTH_FRAGMENT, side: THREE.DoubleSide,
            uniforms: { uCloths: { value: this.rows }, uSun: { value: SUN_DIRECTION }, uDay: this.day },
        });
        this.cloth = createSolidMesh(geometry, this.material);
        this.lineMaterial = new SolidMaterial({ vertex: CORD_VERTEX, fragment: CORD_FRAGMENT, side: THREE.DoubleSide, uniforms: { uPixel3: stage.uniforms.uPixel3 } });
        this.cords = createSolidMesh(this.stringCords(), this.lineMaterial, false);
        this.cloth.visible = this.cords.visible = false;
        stage.solids.add(this.cloth, this.cords);
    }
    /** @param share Of it that is still there, @param snow On it, 0..1 */
    paint(number: number, owner: THREE.Color, cloth: THREE.Color, share: number, snow: number): void {
        this.rows[number * CLOTH_ROWS].set(owner.r, owner.g, owner.b, share);
        this.rows[number * CLOTH_ROWS + 1].set(cloth.r, cloth.g, cloth.b, snow);
    }
    begin(): void {
        this.count = this.top = 0;
        this.places.clearUpdateRanges();
        this.normals.clearUpdateRanges();
    }
    /** @param hasMoved Leave it out where it was when it lies still */
    add(number: number, cloth: Cloth, hasMoved: boolean): void {
        this.top = Math.max(this.top, number + 1);
        if (hasMoved) {
            const { places, normals } = this, first = number * CORNERS;
            weave(cloth, places.array as Float32Array, normals.array as Float32Array, first);
            for (const attribute of [places, normals]) {
                attribute.addUpdateRange(first * 3, CORNERS * 3);
                attribute.needsUpdate = true;
            }
        }
    }
    /** The place of a canopy that is gone shows nothing until another one takes it. */
    clear(number: number): void {
        this.rows[number * CLOTH_ROWS].w = 0;
    }
    /** @param slack How far it hangs through in the middle @param floor Height of the ground below it */
    string(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, width: number, slack: number, tone: number, floor: number): void {
        if (this.count < CORD_ROOM) {
            const { lines } = this, at = this.count++ * CORD_FLOATS;
            lines[at] = x0;
            lines[at + 1] = y0;
            lines[at + 2] = z0;
            lines[at + 3] = width;
            lines[at + 4] = x1;
            lines[at + 5] = y1;
            lines[at + 6] = z1;
            lines[at + 7] = slack;
            lines[at + 8] = tone;
            lines[at + 9] = floor;
        }
    }
    end(): void {
        const { cloth, cords, buffer, geometry, count, top, stage: { lightState: { sun, overcast } } } = this;
        cloth.visible = top > 0;
        cloth.geometry.setDrawRange(0, top * CORNER_INDICES);
        this.day.value = Math.min(1, sun.y) * (1 - 0.75 * overcast);
        cords.visible = count > 0;
        geometry.instanceCount = count;
        if (count) {
            buffer.clearUpdateRanges();
            buffer.addUpdateRange(0, count * CORD_FLOATS);
            buffer.needsUpdate = true;
        }
    }
    dispose(): void {
        for (const mesh of [this.cloth, this.cords]) {
            mesh.removeFromParent();
            mesh.geometry.dispose();
        }
        this.material.dispose();
        this.lineMaterial.dispose();
    }
    private stringCords(): THREE.InstancedBufferGeometry {
        const { geometry, buffer } = this, corners: number[] = [], index: number[] = [];
        for (let i = 0; i <= PIECES; i++) {
            corners.push(i / PIECES, -1, i / PIECES, 1);
            if (i) {
                const a = i * 2 - 2;
                index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
            }
        }
        buffer.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute("aCorner", new THREE.BufferAttribute(new Float32Array(corners), 2));
        geometry.setAttribute("aFrom", new THREE.InterleavedBufferAttribute(buffer, 4, 0));
        geometry.setAttribute("aTo", new THREE.InterleavedBufferAttribute(buffer, 4, 4));
        geometry.setAttribute("aLook", new THREE.InterleavedBufferAttribute(buffer, 2, 8));
        geometry.setIndex(index);
        geometry.instanceCount = 0;
        return geometry;
    }
}
