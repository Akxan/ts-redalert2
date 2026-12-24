import * as THREE from "three";
import { skipMeasuring } from "@/engine/view3d/material/SolidMaterial";
import type { viewFrame } from "../core/ViewFrame";
import { MARK_FRAGMENT, MARK_VERTEX, MarkKind } from "./markShader";
export { MarkKind };
const FLOATS = 8;
/** Before the water, the sprites and everything else that is drawn after the light. */
const RENDER_ORDER = -20;
type Stage = NonNullable<typeof viewFrame.stage>;
type Surfaces = NonNullable<typeof viewFrame.surfaces>;
/** Marks on the ground of the 3D view that change while one looks: they keep the light and the shadows there. Filled anew for every frame. */
export class SurfaceMarks {
    private readonly values: Float32Array;
    private readonly buffer: THREE.InstancedInterleavedBuffer;
    private readonly geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
    private readonly meshes: THREE.Mesh[];
    private count = 0;
    private isBright = false;
    private isHot = false;
    constructor({ water }: Stage, surfaces: Surfaces, private readonly room: number) {
        const { geometry } = this;
        this.values = new Float32Array(room * FLOATS);
        const buffer = this.buffer = new THREE.InstancedInterleavedBuffer(this.values, FLOATS, 1);
        buffer.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute("aCorner", new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        geometry.setAttribute("aPlace", new THREE.InterleavedBufferAttribute(buffer, 4, 0));
        geometry.setAttribute("aLook", new THREE.InterleavedBufferAttribute(buffer, 4, 4));
        geometry.instanceCount = 0;
        this.meshes = (["FIRST", "SECOND", "GLOW"] as const).map((pass, i) => {
            const isGlow = pass === "GLOW";
            const mesh = new THREE.Mesh(geometry, new THREE.RawShaderMaterial({
                glslVersion: THREE.GLSL3, vertexShader: MARK_VERTEX, fragmentShader: MARK_FRAGMENT, uniforms: { ...surfaces }, defines: { [pass]: "" },
                depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
                blending: THREE.CustomBlending, blendSrc: isGlow ? THREE.OneFactor : THREE.DstColorFactor, blendDst: isGlow ? THREE.OneFactor : THREE.SrcAlphaFactor,
                blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
            }));
            mesh.renderOrder = RENDER_ORDER + i;
            mesh.frustumCulled = false;
            mesh.matrixAutoUpdate = false;
            mesh.visible = false;
            mesh.raycast = () => { };
            water.add(mesh);
            return mesh;
        });
    }
    begin(): void {
        this.count = 0;
        this.isBright = this.isHot = false;
    }
    /** @param amount How much of it is there, 0..1 @param heat How much of it still glows, 0..1 */
    add(kind: MarkKind, x: number, y: number, z: number, radius: number, amount: number, heat: number, seed: number): void {
        if (this.count < this.room && (amount > 0.01 || heat > 0.01)) {
            const { values } = this, at = this.count++ * FLOATS;
            values[at] = x;
            values[at + 1] = y;
            values[at + 2] = z;
            values[at + 3] = radius;
            values[at + 4] = kind;
            values[at + 5] = amount;
            values[at + 6] = heat;
            values[at + 7] = seed;
            this.isBright ||= kind === MarkKind.Frost && amount > 0.01;
            this.isHot ||= heat > 0.01;
        }
    }
    end(): void {
        const { count, buffer, geometry, meshes: [first, second, glow] } = this;
        first.visible = count > 0;
        second.visible = count > 0 && this.isBright;
        glow.visible = count > 0 && this.isHot;
        geometry.instanceCount = count;
        if (count) {
            buffer.clearUpdateRanges();
            buffer.addUpdateRange(0, count * FLOATS);
            buffer.needsUpdate = true;
        }
    }
    dispose(): void {
        this.geometry.dispose();
        for (const mesh of this.meshes) {
            mesh.removeFromParent();
            (mesh.material as THREE.Material).dispose();
        }
    }
}
