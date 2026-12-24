import * as THREE from "three";
import { createSolidMesh, SolidMaterial } from "@/engine/view3d/material/SolidMaterial";
import type { viewFrame } from "../core/ViewFrame";
import { POINTS, type Arm } from "./Arm";
import { ARM_FRAGMENT, ARM_VERTEX, ARMS } from "./armShader";
type Stage = NonNullable<typeof viewFrame.stage>;
/** Corners around an arm. The first and the last one are the same place. */
const SIDES = 9;
const ROW = (POINTS + 1) * 4;
const at = new THREE.Vector3(), across = new THREE.Vector3();
/** All arms of all squids in one draw call. The processor only tells where the middle of an arm runs. */
export class ArmMesh {
    private readonly rows = new Float32Array(ARMS * ROW);
    private readonly texture = new THREE.DataTexture(this.rows, POINTS + 1, ARMS, THREE.RGBAFormat, THREE.FloatType);
    private readonly geometry = new THREE.InstancedBufferGeometry();
    private readonly material: SolidMaterial;
    private readonly mesh: THREE.Mesh;
    private count = 0;
    constructor(stage: Stage) {
        const { geometry, texture } = this, corners: number[] = [], index: number[] = [];
        for (let i = 0; i < POINTS; i++) {
            for (let side = 0; side < SIDES; side++) {
                corners.push(i, (side / (SIDES - 1) * 2 - 1) * Math.PI);
                if (i && side) {
                    const d = i * SIDES + side, c = d - 1, b = d - SIDES, a = b - 1;
                    index.push(a, b, c, c, b, d);
                }
            }
        }
        geometry.setAttribute("aCorner", new THREE.BufferAttribute(new Float32Array(corners), 2));
        geometry.setIndex(index);
        geometry.instanceCount = 0;
        this.material = new SolidMaterial({ vertex: ARM_VERTEX, fragment: ARM_FRAGMENT, uniforms: { uSpines: { value: texture } }, side: THREE.DoubleSide });
        this.mesh = createSolidMesh(geometry, this.material);
        this.mesh.visible = false;
        stage.solids.add(this.mesh);
    }
    begin(): void {
        this.count = 0;
    }
    /** @param ship From the space of the ship to the world */
    add({ spine, side }: Arm, ship: THREE.Matrix4): void {
        const { rows } = this;
        if (this.count >= ARMS) {
            return;
        }
        let to = this.count++ * ROW;
        for (let i = 0; i < POINTS * 4; i += 4, to += 4) {
            at.set(spine[i], spine[i + 1], spine[i + 2]).applyMatrix4(ship);
            rows[to] = at.x;
            rows[to + 1] = at.y;
            rows[to + 2] = at.z;
            rows[to + 3] = spine[i + 3];
        }
        across.set(-side, 0, 0).transformDirection(ship).toArray(rows, to);
        rows[to + 3] = 0;
    }
    end(): void {
        const { mesh, geometry, texture, count } = this;
        mesh.visible = count > 0;
        geometry.instanceCount = count;
        texture.needsUpdate = count > 0;
    }
    dispose(): void {
        this.mesh.removeFromParent();
        this.geometry.dispose();
        this.material.dispose();
        this.texture.dispose();
    }
}
