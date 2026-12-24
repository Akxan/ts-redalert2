import * as THREE from 'three';
import type { EdgeHangings, SnowRoll } from '@/engine/vfx/core/ModelPlaces';
import type { PaletteTexture } from '../material/PaletteTexture';
import { createSolidMesh, skipMeasuring, SolidMaterial } from '../material/SolidMaterial';
import { RAMP_START } from '../model/MasterPalette';
import type { ViewUniforms } from '../pipeline/ViewUniforms';
/** Pieces of snow and icicles at once. */
const MOST_ROLLS = 1300;
const MOST_ICICLES = 1600;
/** Slices of a piece of snow from one end to the other, and corners of an icicle. */
const SLICES = 5;
const CORNERS = 5;
/**
 * Slice of the thickest snow, from the roof over the edge to the wall below: way out from the edge and height above it in
 * world units. The first two lie on the roof, their way back is a share of how far it goes on.
 */
const SECTION = [[-1, 0.4], [-0.45, 7], [0, 9.5], [6, 8.2], [10.5, 1.6], [8.6, -5.4], [1.4, -8], [-0.6, -6]];
/** Rings of an icicle: width and way down, as shares. */
const RINGS = [[1, 0], [0.68, 0.4]];
const float = (value: number): string => value.toFixed(2);
const ROLL_VERTEX = `
/** Share of the way from one end to the other, number of the point in the slice. */
in vec2 position;
/** Each end, and how thick the snow is there. */
in vec4 aFrom;
in vec4 aTo;
/** The way out in x and z, how the roof rises behind the edge, how far it goes on. */
in vec4 aOut;
/** Thickness between the ends, number for the outline. */
in vec2 aMore;
out vec3 vPlace;
out vec3 vNormal;
flat out int vNumber;
const int LAST = ${SECTION.length - 1};
const vec2 SECTION[LAST + 1] = vec2[LAST + 1](${SECTION.map(([out, up]) => `vec2(${float(out)}, ${float(up)})`).join(', ')});
float thicknessAt(float way) {
    return way < 0.5 ? mix(aFrom.w, aMore.x, smoothstep(0.0, 1.0, way * 2.0)) : mix(aMore.x, aTo.w, smoothstep(0.0, 1.0, way * 2.0 - 1.0));
}
vec2 pointAt(int number, float thickness) {
    vec2 at = SECTION[clamp(number, 0, LAST)];
    if (number > 1) {
        return at * thickness;
    }
    float back = at.x * aOut.w * min(1.0, thickness * 2.5);
    return vec2(back, at.y * thickness - back * aOut.z);
}
void main() {
    vec3 along = aTo.xyz - aFrom.xyz, out3 = vec3(aOut.x, 0.0, aOut.y);
    int number = int(position.y + 0.5);
    vec3 edge = aFrom.xyz + along * position.x;
    // No two places are alike, and both ends of two pieces that meet are.
    float bulge = 1.0 + 0.16 * sin(edge.x * 0.11 + edge.z * 0.09 + edge.y * 0.2) + 0.1 * sin(edge.x * 0.27 - edge.z * 0.31);
    float thickness = thicknessAt(position.x) * bulge;
    vec2 at = pointAt(number, thickness), way = pointAt(number + 1, thickness) - pointAt(number - 1, thickness);
    vec2 side = normalize(vec2(-way.y, way.x) + vec2(0.0, 0.0001));
    float lean = (thicknessAt(position.x + 0.12) - thicknessAt(position.x - 0.12)) * 9.0 / (0.24 * max(length(along), 1.0));
    vPlace = edge + out3 * at.x + vec3(0.0, at.y, 0.0);
    vNormal = out3 * side.x + vec3(0.0, side.y, 0.0) - normalize(along + vec3(0.0001)) * lean;
    vNumber = int(aMore.y + 0.5);
    gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.0);
}`;
const ROLL_FRAGMENT = `
in vec3 vPlace;
in vec3 vNormal;
flat in int vNumber;
uniform sampler2D uPalette;
float chance(vec2 cell) {
    return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
}
/** Soft lumps, 0..1, all of them different. */
float lumps(vec3 p) {
    vec2 q = p.xz + p.y * vec2(0.83, -0.61), cell = floor(q), part = q - cell, next = vec2(1.0, 0.0);
    part *= part * (3.0 - 2.0 * part);
    return mix(mix(chance(cell), chance(cell + next), part.x), mix(chance(cell + next.yx), chance(cell + 1.0), part.x), part.y);
}
void main() {
#ifndef SHADOW
    vec3 normal = normalize(vNormal);
    // The same white as on the roof behind it, see the weathering.
    float tone = 6.0 + 0.8 * step(0.9, normal.y) - 1.2 * smoothstep(0.0, -0.7, normal.y) + (lumps(vPlace / 6.0 + 5.0) - 0.5) * 0.9;
    writeSurface(texelFetch(uPalette, ivec2(${RAMP_START.snow} + int(clamp(floor(tone + 0.5), 0.0, 7.0)), 0), 0).rgb, normal, 0.0, 0.0, vNumber);
#endif
}`;
const ICICLE_VERTEX = `
/** On a circle in x and z, share of the way down in y. */
in vec3 position;
/** Where it hangs, its length. */
in vec4 aPlace;
/** Its radius there, number for the outline. */
in vec2 aMore;
/** World units per pixel. */
uniform vec2 uPixel3;
out vec3 vNormal;
out float vDown;
flat out int vNumber;
void main() {
    // From far away it is still a pixel wide, or it would flicker.
    float radius = max(aMore.x, uPixel3.x * 0.5);
    vNormal = vec3(position.x, 0.12, position.z);
    vDown = position.y;
    vNumber = int(aMore.y + 0.5);
    gl_Position = projectionMatrix * viewMatrix * vec4(aPlace.xyz + vec3(position.x * radius, -position.y * aPlace.w, position.z * radius), 1.0);
}`;
const ICICLE_FRAGMENT = `
in vec3 vNormal;
in float vDown;
flat in int vNumber;
void main() {
#ifndef SHADOW
    // White where air is frozen in, clear towards the tip.
    writeSurface(mix(vec3(0.86, 0.93, 0.99), vec3(0.66, 0.80, 0.93), vDown), normalize(vNormal + vec3(0.0001)), 0.92, 0.2, vNumber);
#endif
}`;
/** The numbers of one copy on their way into the buffer. */
const copy = new Float32Array(14);
/** Copies of one shape that stay on the graphics card as they are until one of them changes. */
class Copies {
    readonly mesh: THREE.Mesh;
    count = 0;
    private readonly values: Float32Array;
    private readonly buffer: THREE.InstancedInterleavedBuffer;
    private hasChanged = false;
    private lastCount = 0;
    /** @param fields Names of the attributes of a copy and how many numbers each of them has */
    constructor(shape: THREE.BufferGeometry, private readonly material: SolidMaterial, private readonly most: number, fields: Record<string, number>) {
        const floats = Object.values(fields).reduce((sum, size) => sum + size, 0), geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
        this.values = new Float32Array(most * floats);
        this.buffer = new THREE.InstancedInterleavedBuffer(this.values, floats, 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
        geometry.setAttribute('position', shape.getAttribute('position'));
        geometry.setIndex(shape.getIndex());
        let first = 0;
        for (const [name, size] of Object.entries(fields)) {
            geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, size, first));
            first += size;
        }
        geometry.instanceCount = 0;
        this.mesh = createSolidMesh(geometry, material, false);
        this.mesh.visible = false;
    }
    begin(): void {
        this.count = 0;
    }
    /** Takes over what `copy` holds. */
    add(): void {
        if (this.count >= this.most) {
            return;
        }
        const { values, buffer: { stride } } = this, first = this.count++ * stride;
        for (let i = 0; i < stride; i++) {
            if (values[first + i] !== copy[i]) {
                values[first + i] = copy[i];
                this.hasChanged = true;
            }
        }
    }
    end(): void {
        const { mesh, count, buffer } = this;
        if (this.hasChanged) {
            buffer.clearUpdateRanges();
            buffer.addUpdateRange(0, count * buffer.stride);
            buffer.needsUpdate = true;
            this.hasChanged = false;
        }
        if (count !== this.lastCount) {
            (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.lastCount = count;
            mesh.visible = count > 0;
        }
    }
    dispose(): void {
        this.mesh.geometry.dispose();
        this.material.dispose();
    }
}
/** Snow that hangs over the edges of roofs as a rounded roll, and the icicles below it. */
export class Hangings implements EdgeHangings {
    /** Belongs into the scene of the solid things. */
    readonly group = new THREE.Group();
    private readonly rolls: Copies;
    private readonly icicles: Copies;
    constructor(palette: PaletteTexture, { uPixel3 }: ViewUniforms) {
        this.group.matrixAutoUpdate = false;
        this.rolls = new Copies(createRoll(), new SolidMaterial({
            vertex: ROLL_VERTEX, fragment: ROLL_FRAGMENT, uniforms: { uPalette: { value: palette.texture } }, side: THREE.DoubleSide,
        }), MOST_ROLLS, { aFrom: 4, aTo: 4, aOut: 4, aMore: 2 });
        this.icicles = new Copies(createIcicle(), new SolidMaterial({
            vertex: ICICLE_VERTEX, fragment: ICICLE_FRAGMENT, uniforms: { uPixel3 }, side: THREE.DoubleSide,
        }), MOST_ICICLES, { aPlace: 4, aMore: 2 });
        this.group.add(this.rolls.mesh, this.icicles.mesh);
    }
    begin(): void {
        this.rolls.begin();
        this.icicles.begin();
    }
    addSnow({ from, to, first, middle, last, out, depth, slope, id }: Readonly<SnowRoll>): void {
        write(0, from, first);
        write(4, to, last);
        copy[8] = out.x;
        copy[9] = out.z;
        copy[10] = slope;
        copy[11] = depth;
        copy[12] = middle;
        copy[13] = id;
        this.rolls.add();
    }
    addIcicle(place: Readonly<THREE.Vector3Like>, length: number, radius: number, id: number): void {
        write(0, place, length);
        copy[4] = radius;
        copy[5] = id;
        this.icicles.add();
    }
    end(): void {
        this.rolls.end();
        this.icicles.end();
    }
    dispose(): void {
        this.group.removeFromParent();
        this.rolls.dispose();
        this.icicles.dispose();
    }
}
/** A place and one number more. */
function write(at: number, { x, y, z }: Readonly<THREE.Vector3Like>, more: number): void {
    copy[at] = x;
    copy[at + 1] = y;
    copy[at + 2] = z;
    copy[at + 3] = more;
}
function createShape(corners: readonly number[], size: number, index: readonly number[]): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, size));
    geometry.setIndex([...index]);
    return geometry;
}
function createRoll(): THREE.BufferGeometry {
    const corners: number[] = [], index: number[] = [], points = SECTION.length;
    for (let slice = 0; slice < SLICES; slice++) {
        for (let point = 0; point < points; point++) {
            corners.push(slice / (SLICES - 1), point);
            if (slice && point) {
                const here = slice * points + point, before = here - points;
                index.push(before - 1, before, here, before - 1, here, here - 1);
            }
        }
    }
    return createShape(corners, 2, index);
}
function createIcicle(): THREE.BufferGeometry {
    const corners: number[] = [], index: number[] = [], tip = RINGS.length * CORNERS;
    RINGS.forEach(([width, down], ring) => {
        for (let i = 0; i < CORNERS; i++) {
            const angle = i / CORNERS * Math.PI * 2, here = ring * CORNERS + i, next = ring * CORNERS + (i + 1) % CORNERS;
            corners.push(Math.cos(angle) * width, down, Math.sin(angle) * width);
            if (ring) {
                index.push(here - CORNERS, next - CORNERS, next, here - CORNERS, next, here);
            }
            if (ring === RINGS.length - 1) {
                index.push(here, next, tip);
            }
        }
    });
    corners.push(0, 1, 0);
    return createShape(corners, 3, index);
}
