import * as THREE from 'three';
import type { PaletteTexture } from '../../material/PaletteTexture';
import { createSolidMesh, SolidMaterial } from '../../material/SolidMaterial';
import { RAMP_START } from '../../model/MasterPalette';
import type { ViewUniforms } from '../../pipeline/ViewUniforms';
import { PIECE } from './members';
import type { PieceSink } from './PiecePen';
const FLOATS = 16;
/** So many for all sites together: ten of the largest buildings at the same moment. Only what is used is sent. */
const MOST = 13000;
const FIELDS = ['aPlace', 'aSize', 'aTurn', 'aMark'];
/**
 * One instance = one block, girder or board.
 * aPlace  its middle, what it looks like (see `PIECE`)
 * aSize   its size, colour of the palette
 * aTurn   rotation as a quaternion
 * aMark   row of the player's colour, number for the outline, how fresh it is (above 0 bright, below 0 hot), chance
 */
const VERTEX = `
in vec3 position;
in vec3 normal;
in vec4 aPlace;
in vec4 aSize;
in vec4 aTurn;
in vec4 aMark;
/** Place on the piece in world units. */
out vec3 vSpot;
out vec3 vNormal;
flat out vec3 vSide;
flat out vec3 vSize;
flat out ivec4 vLook;
flat out vec2 vFresh;
vec3 turned(vec4 q, vec3 v) {
    return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
void main() {
    vSpot = position * aSize.xyz;
    vSide = abs(normal);
    vSize = aSize.xyz;
    vNormal = turned(aTurn, normal);
    vLook = ivec4(vec4(aPlace.w, aSize.w, aMark.xy) + 0.5);
    vFresh = aMark.zw;
    gl_Position = projectionMatrix * viewMatrix * vec4(aPlace.xyz + turned(aTurn, vSpot), 1.0);
}`;
const FRAGMENT = `
in vec3 vSpot;
in vec3 vNormal;
flat in vec3 vSide;
flat in vec3 vSize;
flat in ivec4 vLook;
flat in vec2 vFresh;
uniform sampler2D uPalette;
/** World units per pixel. */
uniform vec2 uPixel3;
#ifndef SHADOW
/** A tone of the same colour, lighter or darker by some steps. */
vec3 shade(int paint, int team, float steps) {
    int by = int(floor(steps + 0.5));
    if (paint >= 16 && paint < 32) {
        return texelFetch(uPalette, ivec2(clamp(paint - by, 16, 31), team), 0).rgb;
    }
    return texelFetch(uPalette, ivec2(paint < 32 ? paint : (paint & ~7) + clamp((paint & 7) + by, 0, 7), 0), 0).rgb;
}
#endif
void main() {
    int kind = vLook.x;
    // Along and across the face, from its middle, and how large it is.
    bool isEnd = vSide.x > 0.5;
    vec2 spot = isEnd ? vSpot.zy : vSide.y > 0.5 ? vSpot.xz : vSpot.xy, size = isEnd ? vSize.zy : vSide.y > 0.5 ? vSize.xz : vSize.xy;
    vec2 edges = 0.5 * size - abs(spot);
    float edge = min(edges.x, edges.y), fine = max(1.3, uPixel3.x * 0.8);
    if (kind == ${PIECE.lattice} && !isEnd && size.y > 3.6 * uPixel3.x) {
        // Two chords, and bars that run to and fro between them.
        float zigzag = abs(fract(spot.x / size.y * 0.5 + 0.25) * 2.0 - 1.0) - 0.5 - spot.y / size.y;
        if (edges.y > max(size.y * 0.17, fine) && abs(zigzag) * size.y * 0.7 > max(size.y * 0.09, fine * 0.55)) {
            discard;
        }
    }
#ifndef SHADOW
    float steps = 0.0, gloss = 0.12;
    if (kind == ${PIECE.block}) {
        steps = vSide.y > 0.5 ? 0.6 : 0.0;
        steps += edge < fine ? 1.0 : 0.0;
    }
    else if (kind == ${PIECE.girder} && !isEnd) {
        steps = edges.y < size.y * 0.24 ? 1.0 : -1.4;
        gloss = 0.3;
    }
    else if (kind == ${PIECE.lattice}) {
        steps = edges.y < size.y * 0.2 ? 1.0 : 0.0;
        gloss = 0.3;
    }
    else if (kind == ${PIECE.planks}) {
        // Boards side by side, with a gap wherever one ends.
        float board = floor(spot.y / 8.0), end = fract((spot.x + board * 23.0) / 58.0) * 58.0;
        steps = fract(spot.y / 8.0) < 0.14 || end < 2.0 ? -2.0 : mod(board, 2.0) * 0.8;
        gloss = 0.0;
    }
    else if (kind == ${PIECE.tube}) {
        steps = 1.6 - 4.6 * abs(spot.y / max(size.y, 1.0) - 0.12);
        gloss = 0.4;
    }
    else if (kind == ${PIECE.float}) {
        float band = fract(spot.x / 38.0);
        steps = band < 0.12 ? -2.0 : 1.4 - 3.4 * abs(spot.y / max(size.y, 1.0));
        gloss = 0.35;
    }
    vec3 color = shade(vLook.y, vLook.z, steps);
    if (kind == ${PIECE.plate}) {
        color = fract((spot.x + spot.y) / 26.0) < 0.5 ? texelFetch(uPalette, ivec2(${RAMP_START.gold + 4}, 0), 0).rgb : texelFetch(uPalette, ivec2(${RAMP_START.asphalt + 1}, 0), 0).rgb;
    }
    float fresh = abs(vFresh.x), glow = 0.0;
    if (fresh > 0.0) {
        // Its edges catch the light.
        float shine = edge < fine * 1.2 ? fresh : fresh * 0.1;
        color = mix(color, vFresh.x < 0.0 ? mix(vec3(0.95, 0.40, 0.12), vec3(1.0, 0.88, 0.58), fresh) : mix(vec3(0.68, 0.82, 0.94), vec3(1.0, 1.0, 0.97), fresh), shine);
        glow = shine * 0.7;
    }
    writeSurface(color, normalize(vNormal), gloss, glow, vLook.w);
#endif
}`;
/** Blocks on their way, frames, scaffolds and cranes of all building sites: one draw call, and none when nobody builds. */
export class SitePieces implements PieceSink {
    readonly mesh: THREE.Mesh;
    /** Of this picture. */
    count = 0;
    private readonly values = new Float32Array(MOST * FLOATS);
    private readonly buffer = new THREE.InstancedInterleavedBuffer(this.values, FLOATS, 1);
    private readonly geometry = new THREE.InstancedBufferGeometry();
    private readonly material: SolidMaterial;
    constructor(palette: PaletteTexture, { uPixel3 }: ViewUniforms) {
        const { geometry, buffer } = this, box = new THREE.BoxGeometry(1, 1, 1);
        geometry.setIndex(box.getIndex());
        geometry.setAttribute('position', box.getAttribute('position'));
        geometry.setAttribute('normal', box.getAttribute('normal'));
        buffer.setUsage(THREE.DynamicDrawUsage);
        FIELDS.forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)));
        geometry.instanceCount = 0;
        // Both sides, or one could look through a lattice into nothing.
        this.material = new SolidMaterial({ vertex: VERTEX, fragment: FRAGMENT, uniforms: { uPalette: { value: palette.texture }, uPixel3 }, side: THREE.DoubleSide });
        this.mesh = createSolidMesh(geometry, this.material);
        this.mesh.visible = false;
    }
    begin(): void {
        this.count = 0;
    }
    add(kind: number, paint: number, x: number, y: number, z: number, long: number, high: number, wide: number,
        qx: number, qy: number, qz: number, qw: number, team: number, fresh = 0, id = 0): void {
        if (this.count >= MOST) {
            return;
        }
        const { values } = this, at = this.count++ * FLOATS;
        values[at] = x;
        values[at + 1] = y;
        values[at + 2] = z;
        values[at + 3] = kind;
        values[at + 4] = long;
        values[at + 5] = high;
        values[at + 6] = wide;
        values[at + 7] = paint;
        values[at + 8] = qx;
        values[at + 9] = qy;
        values[at + 10] = qz;
        values[at + 11] = qw;
        values[at + 12] = team;
        values[at + 13] = id;
        values[at + 14] = fresh;
        values[at + 15] = 0;
    }
    /** Everything has been added. */
    end(): void {
        const { count, buffer, geometry, mesh } = this;
        mesh.visible = count > 0;
        if (count) {
            buffer.clearUpdateRanges();
            buffer.addUpdateRange(0, count * FLOATS);
            buffer.needsUpdate = true;
            geometry.instanceCount = count;
        }
    }
    dispose(): void {
        this.geometry.dispose();
        this.material.dispose();
    }
}
