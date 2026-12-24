import * as THREE from "three";
import { DITHER_GLSL, GRID_GLSL, GRID_UNIFORMS, followGrid } from "./pixelGrid";
const FLOATS = 8;
const BYTES = 8;
const VERTEX_SHADER = `
precision highp float;
${GRID_GLSL}
in vec2 corner;
in vec4 aFrom;
in vec4 aTo;
in vec4 aColor;
in vec4 aLook;
out vec2 vCell;
flat out vec4 vEnds;
flat out vec2 vWidth;
flat out vec3 vColor;
flat out vec2 vCoverage;
void main() {
    vec3 from = toCell(aFrom.xyz, aLook.z * 255.0);
    vec3 to = toCell(aTo.xyz, aLook.z * 255.0);
    vec2 along = to.xy - from.xy;
    float size = length(along);
    vec2 dir = size > 0.0 ? along / size : vec2(1.0, 0.0);
    float reach = max(aFrom.w, aTo.w) * 0.5 + 1.5;
    vec3 end = corner.x < 0.0 ? from : to;
    vCell = end.xy + (dir * corner.x + vec2(-dir.y, dir.x) * corner.y) * reach;
    gl_Position = fromCell(vCell, end.z);
    vEnds = vec4(from.xy, to.xy);
    vWidth = vec2(aFrom.w, aTo.w);
    vColor = aColor.rgb;
    vCoverage = aLook.xy;
}`;
const FRAGMENT_SHADER = `
precision highp float;
uniform float uSolid;
in vec2 vCell;
flat in vec4 vEnds;
flat in vec2 vWidth;
flat in vec3 vColor;
flat in vec2 vCoverage;
out vec4 fragColor;
${DITHER_GLSL}
void main() {
    vec2 cell = uSolid > 0.5 ? vCell : floor(vCell) + 0.5;
    vec2 along = vEnds.zw - vEnds.xy;
    float size = length(along);
    vec2 dir = size > 0.0 ? along / size : vec2(1.0, 0.0);
    vec2 offset = cell - vEnds.xy;
    float at = dot(offset, dir);
    float side = offset.y * dir.x - offset.x * dir.y;
    float t = size > 0.0 ? clamp(at / size, 0.0, 1.0) : 0.0;
    float width = mix(vWidth.x, vWidth.y, t);
    bool thin = width < 1.5;
    // A thin line takes exactly one cell per step along its longer axis.
    float reach = 0.5 * (thin ? max(abs(dir.x), abs(dir.y)) : width);
    // A dot needs a little length where there are no cells.
    float end = uSolid > 0.5 ? 0.5 : 0.01;
    bool inside = at > -end && at < size + end && side >= -reach && side < reach;
    float beyond = max(-at, at - size);
    bool rounded = !thin && beyond * beyond + side * side < reach * reach - 0.01;
    if (!(inside || rounded) || mix(vCoverage.x, vCoverage.y, t) <= bayer4(uSolid > 0.5 ? (cell - vEnds.xy) * 2.0 + 512.0 : cell)) {
        discard;
    }
    fragColor = vec4(vColor, 1.0);
}`;
const materials: (THREE.RawShaderMaterial | undefined)[] = [];
/** All batches share two materials: one for lines above things, one for lines below them. */
export function getStrokeMaterial(isFloor: boolean): THREE.RawShaderMaterial {
    return (materials[Number(isFloor)] ??= new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        uniforms: GRID_UNIFORMS,
        side: THREE.DoubleSide,
        // three.js draws everything opaque first: the ground needs its lines before the units come.
        transparent: !isFloor,
        depthWrite: false,
    }));
}
/**
 * Lines made of hard pixels on a grid that sticks to the map, all in one draw call. Later
 * strokes cover earlier ones. Needs nothing but three.js, so it works without the effect system.
 */
export class PixelStrokes {
    readonly mesh: THREE.Mesh;
    count = 0;
    /** Strokes beyond this number are left out. */
    limit: number;
    private geometry = new THREE.InstancedBufferGeometry();
    private ends: Float32Array;
    private looks: Uint8Array;
    private endBuffer: THREE.InstancedInterleavedBuffer;
    private lookBuffer: THREE.InstancedInterleavedBuffer;
    /** @param isFloor For lines on the ground that units stand on */
    constructor(readonly capacity: number, renderOrder: number, isFloor: boolean = false) {
        this.limit = capacity;
        this.ends = new Float32Array(capacity * FLOATS);
        this.looks = new Uint8Array(capacity * BYTES);
        this.endBuffer = new THREE.InstancedInterleavedBuffer(this.ends, FLOATS);
        this.lookBuffer = new THREE.InstancedInterleavedBuffer(this.looks, BYTES);
        this.endBuffer.setUsage(THREE.DynamicDrawUsage);
        this.lookBuffer.setUsage(THREE.DynamicDrawUsage);
        const { geometry } = this;
        geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array([-1, 1, -1, -1, 1, 1, 1, -1]), 2));
        geometry.setAttribute("aFrom", new THREE.InterleavedBufferAttribute(this.endBuffer, 4, 0));
        geometry.setAttribute("aTo", new THREE.InterleavedBufferAttribute(this.endBuffer, 4, 4));
        geometry.setAttribute("aColor", new THREE.InterleavedBufferAttribute(this.lookBuffer, 4, 0, true));
        geometry.setAttribute("aLook", new THREE.InterleavedBufferAttribute(this.lookBuffer, 4, 4, true));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        geometry.instanceCount = 0;
        this.mesh = new THREE.Mesh(geometry, getStrokeMaterial(isFloor));
        this.mesh.renderOrder = renderOrder;
        this.mesh.frustumCulled = false;
        this.mesh.matrixAutoUpdate = false;
        this.mesh.visible = false;
        this.mesh.raycast = () => { };
        followGrid(this.mesh);
    }
    begin(): void {
        this.count = 0;
    }
    /**
     * Two equal ends make a dot.
     * @param width In drawn pixels
     * @param coverage 0 to 1, how much of the dither pattern is filled
     * @param nearer Pixels the stroke is moved towards the viewer for the depth test
     */
    add(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, width: number, color: number,
        coverage: number = 1, nearer: number = 0, endWidth: number = width, endCoverage: number = coverage): void {
        if (this.count >= this.limit) {
            return;
        }
        const { ends, looks } = this;
        let i = this.count * FLOATS;
        ends[i] = x0;
        ends[i + 1] = y0;
        ends[i + 2] = z0;
        ends[i + 3] = width;
        ends[i + 4] = x1;
        ends[i + 5] = y1;
        ends[i + 6] = z1;
        ends[i + 7] = endWidth;
        i = this.count++ * BYTES;
        looks[i] = color >> 16;
        looks[i + 1] = color >> 8;
        looks[i + 2] = color;
        looks[i + 4] = toByte(coverage);
        looks[i + 5] = toByte(endCoverage);
        looks[i + 6] = Math.min(255, Math.max(0, nearer));
    }
    /** Uploads the strokes added since `begin()`. */
    end(): void {
        const { count, geometry, mesh } = this;
        geometry.instanceCount = count;
        mesh.visible = count > 0;
        if (count) {
            this.endBuffer.clearUpdateRanges();
            this.endBuffer.addUpdateRange(0, count * FLOATS);
            this.endBuffer.needsUpdate = true;
            this.lookBuffer.clearUpdateRanges();
            this.lookBuffer.addUpdateRange(0, count * BYTES);
            this.lookBuffer.needsUpdate = true;
        }
    }
    dispose(): void {
        this.geometry.dispose();
    }
}
function toByte(share: number): number {
    return share >= 1 ? 255 : share > 0 ? share * 255 : 0;
}
