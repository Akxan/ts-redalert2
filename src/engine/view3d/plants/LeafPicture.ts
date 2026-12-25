import * as THREE from 'three';
import { LEAF_FLOATS, leafSwarm } from '@/engine/vfx/flora/LeafSwarm';
import { LeafShape } from '@/engine/vfx/flora/leafKinds';
import { createSolidMesh, SolidMaterial } from '../material/SolidMaterial';
import type { ViewUniforms } from '../pipeline/ViewUniforms';
/** Eight corners: the stem, left, middle and right in front of it, the same three further on, the tip. x across, y up, z along, one unit long. */
type Corners = readonly number[];
const CORNERS: Readonly<Record<LeafShape, Corners>> = {
    [LeafShape.Leaf]: [0, 0, -.55, -.3, .07, -.15, 0, 0, -.12, .3, .07, -.15, -.24, .09, .2, 0, .02, .2, .24, .09, .2, 0, .06, .5],
    [LeafShape.Petal]: [0, 0, -.5, -.36, .1, -.05, 0, 0, -.1, .36, .1, -.05, -.3, .16, .32, 0, .05, .28, .3, .16, .32, 0, .1, .42],
    // Two needles that hold together at one end.
    [LeafShape.Needles]: [0, 0, -.5, -.09, .02, .42, 0, 0, -.5, .09, .02, .42, -.16, 0, .5, 0, 0, -.5, .16, 0, .5, 0, 0, -.5],
    [LeafShape.Blade]: [0, 0, -.5, -.032, .04, -.2, 0, .03, -.2, .032, .04, -.2, -.026, .13, .15, 0, .12, .15, .026, .13, .15, 0, .26, .46],
    [LeafShape.Twig]: [0, 0, -.5, -.03, 0, -.15, 0, .035, -.15, .03, 0, -.15, -.01, .02, .2, .02, .055, .2, .045, .02, .2, -.05, .05, .5],
};
const FACES = [0, 1, 2, 1, 4, 2, 2, 4, 5, 4, 7, 5, 0, 2, 3, 2, 6, 3, 2, 5, 6, 5, 7, 6];
const VERTEX = `
in vec3 position;
in vec3 aPetal;
in vec3 aNeedles;
in vec3 aBlade;
in vec3 aTwig;
/** Place, length. */
in vec4 aSpot;
/** Turn around the vertical axis, tilt, roll, see packLook. */
in vec4 aTurn;
uniform vec2 uPixel3;
out vec3 vNormal;
out vec2 vLeaf;
flat out vec4 vTone;
vec3 turned(vec3 p, vec3 s, vec3 c) {
    p = vec3(p.x * c.z - p.y * s.z, p.x * s.z + p.y * c.z, p.z);
    p = vec3(p.x, p.y * c.y - p.z * s.y, p.y * s.y + p.z * c.y);
    return vec3(p.x * c.x + p.z * s.x, p.y, p.z * c.x - p.x * s.x);
}
void main() {
    float look = aTurn.w, red = floor(look / 65536.0);
    look -= red * 65536.0;
    float green = floor(look / 1024.0);
    look -= green * 1024.0;
    float blue = floor(look / 16.0), shape = look - blue * 16.0;
    bool lies = shape > 7.5;
    shape -= lies ? 8.0 : 0.0;
    vTone = vec4(vec3(red, green, blue) / 63.0, shape);
    vec3 corner = shape < 0.5 ? position : shape < 1.5 ? aPetal : shape < 2.5 ? aNeedles : shape < 3.5 ? aBlade : aTwig;
    vLeaf = corner.xz;
    // From far away it is still a speck of its colour, and never less than a pixel, or it would flicker.
    float size = max(aSpot.w, 1.3 * uPixel3.x), side = sign(corner.x) * (shape > 1.5 && shape < 2.5 ? sign(abs(corner.x) - 0.125) : 1.0);
    vec3 at = corner * size + vec3(side * 0.26 * uPixel3.x, 0.0, 0.0), s = sin(aTurn.xyz), c = cos(aTurn.xyz);
#ifdef SHADOW
    // What lies on the ground hides its own shadow.
    if (lies) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
#endif
    vNormal = turned(normalize(vec3(-1.3 * corner.x, 1.0, -0.3 * corner.z)), s, c);
    gl_Position = projectionMatrix * viewMatrix * vec4(aSpot.xyz + turned(at, s, c), 1.0);
}`;
const FRAGMENT = `
in vec3 vNormal;
in vec2 vLeaf;
flat in vec4 vTone;
uniform vec4 uClimate;
uniform vec2 uPixel3;
void main() {
#ifndef SHADOW
    vec3 color = vTone.rgb;
    float fine = smoothstep(3.0, 1.2, uPixel3.x), bright = dot(color, vec3(0.35, 0.5, 0.15));
    if (vTone.a < 1.5 || (vTone.a > 2.5 && vTone.a < 3.5)) {
        // The underside is dull and pale: a cloud of leaves glitters where it turns over.
        color = gl_FrontFacing ? color : mix(color, vec3(1.02, 1.06, 0.94) * bright + 0.07, 0.5);
        if (vTone.a < 0.5) {
            // A rib, and veins that run forward from it.
            float across = abs(vLeaf.x), vein = abs(fract((vLeaf.y - across * 0.8) * 7.0) - 0.5) * 2.0;
            color *= 1.0 + fine * (0.2 * smoothstep(0.05, 0.015, across) - 0.09 * smoothstep(0.7, 1.0, vein));
        }
    }
    writeSurface(color * (1.0 - 0.22 * uClimate.y), normalize(gl_FrontFacing ? vNormal : -vNormal), 0.12 + 0.45 * uClimate.y, 0.0, 0);
#endif
}`;
/** Draws everything that plants have lost, thousands of pieces with one call: see `leafSwarm`. */
export class LeafPicture {
    readonly mesh: THREE.Mesh;
    private readonly buffer = new THREE.InstancedInterleavedBuffer(leafSwarm.shown, LEAF_FLOATS, 1);
    private readonly geometry = new THREE.InstancedBufferGeometry();
    private readonly material: SolidMaterial;
    constructor({ uPixel3, uClimate }: ViewUniforms) {
        const { geometry, buffer } = this;
        buffer.setUsage(THREE.DynamicDrawUsage);
        ([['position', LeafShape.Leaf], ['aPetal', LeafShape.Petal], ['aNeedles', LeafShape.Needles], ['aBlade', LeafShape.Blade], ['aTwig', LeafShape.Twig]] as const)
            .forEach(([name, shape]) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(CORNERS[shape], 3)));
        geometry.setAttribute('aSpot', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
        geometry.setAttribute('aTurn', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
        geometry.setIndex(FACES);
        geometry.instanceCount = 0;
        this.material = new SolidMaterial({ vertex: VERTEX, fragment: FRAGMENT, uniforms: { uPixel3, uClimate }, side: THREE.DoubleSide });
        this.mesh = createSolidMesh(geometry, this.material);
        leafSwarm.hasChanged = true;
    }
    /** Once per frame, after everything has moved. */
    update(): void {
        const { count, hasChanged } = leafSwarm;
        this.mesh.visible = count > 0;
        if (hasChanged) {
            leafSwarm.hasChanged = false;
            this.geometry.instanceCount = count;
            this.buffer.clearUpdateRanges();
            this.buffer.addUpdateRange(0, count * LEAF_FLOATS);
            this.buffer.needsUpdate = true;
        }
    }
    dispose(): void {
        this.geometry.dispose();
        this.material.dispose();
    }
}
