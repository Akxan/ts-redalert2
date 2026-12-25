import { setLate } from "@/engine/gfx/rehearsal/cues";
import { createShadowMaterial, SHADOW_SURFACE_LAYER, SHADOW_SURFACE_ORDER } from "@/engine/renderable/entity/map/MapSurface";
import * as THREE from "three";
import { viewFrame } from "../core/ViewFrame";
import { NEARER } from "./Motion";
const MAX_UNITS = 48;
/** After everything that lies on the ground and before the units. */
const RENDER_ORDER = -0.25;
/** World units below the surface that are hidden. */
const DEPTH = 110;
/** Shadows are drawn on the map, not on a box that stands in front of it: goes there along the line of sight. */
const ONTO_MAP = `#include <worldpos_vertex>
#ifdef USE_SHADOWMAP
    worldPosition.xyz += (level - worldPosition.y) * vec3(${NEARER}, 1.0, ${NEARER});
#endif`;
/**
 * Lets hulls stand in the water of a crater instead of on it. The picture of the water is drawn before
 * them, so it stays visible where nothing of a hull is drawn: a box that reaches up to the surface and
 * only counts for the depth test hides what is below. It would also cut a hole into the shadows, so it shows them itself.
 */
export class Waterline {
    readonly mesh: THREE.InstancedMesh;
    private readonly shade: THREE.InstancedMesh;
    private readonly levels = new THREE.InstancedBufferAttribute(new Float32Array(MAX_UNITS), 1);
    private count = 0;
    constructor() {
        const box = new THREE.BoxGeometry(2, DEPTH, 2).translate(0, -DEPTH / 2, 0);
        box.setAttribute("level", this.levels.setUsage(THREE.DynamicDrawUsage));
        this.mesh = createBoxes(box, new THREE.MeshBasicMaterial({ colorWrite: false }), RENDER_ORDER);
        this.mesh.name = "vfx_waterline";
        setLate(this.mesh, true);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.visible = false;
        this.shade = createBoxes(box, createShade(), SHADOW_SURFACE_ORDER);
        this.shade.instanceMatrix = this.mesh.instanceMatrix;
        this.shade.receiveShadow = true;
        this.shade.layers.set(SHADOW_SURFACE_LAYER);
        this.mesh.add(this.shade);
    }
    begin(): void {
        this.count = 0;
    }
    /**
     * @param y Height of the surface
     * @param level Height of the map there
     * @param heading Direction of the nose in radians
     */
    add(x: number, y: number, z: number, level: number, heading: number, halfWidth: number, halfLength: number): void {
        if (this.count === MAX_UNITS) {
            return;
        }
        const sin = Math.sin(heading);
        const cos = Math.cos(heading);
        const { array } = this.mesh.instanceMatrix;
        this.levels.array[this.count] = level;
        const first = this.count++ * 16;
        array[first] = cos * halfWidth;
        array[first + 2] = -sin * halfWidth;
        array[first + 5] = 1;
        array[first + 8] = sin * halfLength;
        array[first + 10] = cos * halfLength;
        array[first + 12] = x;
        array[first + 13] = y;
        array[first + 14] = z;
        array[first + 15] = 1;
    }
    end(): void {
        const { mesh, shade, levels, count } = this;
        mesh.count = shade.count = count;
        // The water of the 3D view hides by itself what is below it.
        mesh.visible = count > 0 && !viewFrame.isSolid;
        mesh.instanceMatrix.needsUpdate = levels.needsUpdate = count > 0;
    }
    clear(): void {
        this.begin();
        this.end();
    }
    dispose(): void {
        this.mesh.removeFromParent();
        this.mesh.geometry.dispose();
        for (const boxes of [this.mesh, this.shade]) {
            (boxes.material as THREE.Material).dispose();
            boxes.dispose();
        }
    }
}
function createBoxes(box: THREE.BufferGeometry, material: THREE.Material, renderOrder: number): THREE.InstancedMesh {
    const boxes = new THREE.InstancedMesh(box, material, MAX_UNITS);
    boxes.renderOrder = renderOrder;
    boxes.frustumCulled = false;
    boxes.matrixAutoUpdate = false;
    boxes.raycast = () => { };
    return boxes;
}
function createShade(): THREE.Material {
    const material = createShadowMaterial();
    const beforeCompile = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
        beforeCompile(shader, renderer);
        shader.vertexShader = "attribute float level;\n" + shader.vertexShader.replace("#include <worldpos_vertex>", ONTO_MAP);
    };
    return material;
}
