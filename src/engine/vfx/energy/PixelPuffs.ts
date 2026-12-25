import * as THREE from "three";
import type { Palette } from "@/data/Palette";
import type { ShpFile } from "@/data/ShpFile";
import { ImageUtils } from "@/engine/gfx/ImageUtils";
import { DITHER_GLSL, followGrid, GRID_GLSL, GRID_UNIFORMS } from "./pixelGrid";
const VERTEX_SHADER = `
precision highp float;
${GRID_GLSL}
uniform float uSize;
uniform float uLean;
in vec2 corner;
in vec4 aPlace;
in vec2 aLook;
out vec2 vTexel;
flat out float vLeft;
flat out float vCoverage;
void main() {
    // What lies on the ground is nearer at its lower edge, like the ground itself.
    vec3 middle = toCell(aPlace.xyz, aLook.y + uLean * (0.5 - corner.y) * uSize);
    vec2 lowerLeft = middle.xy - uSize * 0.5;
    lowerLeft = uSolid > 0.5 ? lowerLeft : floor(lowerLeft);
    gl_Position = fromCell(lowerLeft + corner * uSize, middle.z);
    bool isMirrored = aPlace.w < 0.0;
    vTexel = vec2(isMirrored ? 1.0 - corner.x : corner.x, 1.0 - corner.y) * uSize;
    vLeft = (isMirrored ? -1.0 - aPlace.w : aPlace.w) * uSize;
    vCoverage = aLook.x;
}`;
const FRAGMENT_SHADER = `
precision highp float;
${DITHER_GLSL}
uniform sampler2D uSheet;
in vec2 vTexel;
flat in float vLeft;
flat in float vCoverage;
out vec4 fragColor;
void main() {
    vec4 color = texelFetch(uSheet, ivec2(floor(vTexel) + vec2(vLeft, 0.0)), 0);
    if (color.a < 0.5 || vCoverage <= bayer4(vTexel)) {
        discard;
    }
    fragColor = vec4(color.rgb, 1.0);
}`;
/** All images of a file in one row, with the material that shows them. */
interface Sheet {
    texture: THREE.DataTexture;
    materials: (THREE.RawShaderMaterial | undefined)[];
}
const sheets = new Map<ShpFile, Sheet>();
function getSheet(file: ShpFile, palette: Palette): Sheet {
    let sheet = sheets.get(file);
    if (!sheet) {
        const { data, width, height } = ImageUtils.convertShpToBitmap(file, palette, true);
        const pixels = new Uint8Array(width * height * 4);
        for (let i = 0; i < width * height; i++) {
            if (data[i]) {
                const { r, g, b } = palette.getColor(data[i]);
                pixels.set([r, g, b, 255], i * 4);
            }
        }
        const texture = new THREE.DataTexture(pixels, width, height);
        texture.needsUpdate = true;
        sheet = { texture, materials: [] };
        sheets.set(file, sheet);
    }
    return sheet;
}
/** @param texture All images of a file in one row */
function createPuffMaterial(texture?: THREE.DataTexture, isFloor: boolean = false): THREE.RawShaderMaterial {
    return new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        uniforms: {
            ...GRID_UNIFORMS, uSheet: { value: texture ?? null }, uSize: { value: texture?.image.height ?? 1 },
            uLean: { value: Number(isFloor) },
        },
        // See PixelStrokes: what lies on the ground has to be drawn before the units.
        transparent: !isFloor,
        depthWrite: false,
    });
}
function createPuffGeometry(capacity: number) {
    const geometry = new THREE.InstancedBufferGeometry();
    const places = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    const looks = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
    places.setUsage(THREE.DynamicDrawUsage);
    looks.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
    geometry.setAttribute("aPlace", places);
    geometry.setAttribute("aLook", looks);
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    geometry.instanceCount = 0;
    return { geometry, places, looks };
}
/** Is never seen, but as long as it is in a scene the graphics card knows how to draw puffs before the first real ones come. */
export function createPuffSample(isFloor: boolean): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
    const mesh = new THREE.Mesh(createPuffGeometry(1).geometry, createPuffMaterial(undefined, isFloor));
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    mesh.raycast = () => { };
    return mesh;
}
/** Frees the images of the files that belong to the current game data. */
export function clearPuffSheets(): void {
    for (const { texture, materials } of sheets.values()) {
        texture.dispose();
        materials.forEach((material) => material?.dispose());
    }
    sheets.clear();
}
/** Small images of the game's own files on the pixel grid of the map, in one draw call. They thin out by dithering. */
export class PixelPuffs {
    readonly mesh: THREE.Mesh;
    count = 0;
    private geometry: THREE.InstancedBufferGeometry;
    private places: THREE.InstancedBufferAttribute;
    private looks: THREE.InstancedBufferAttribute;
    /** @param isFloor For images on the ground or water that units stand on */
    constructor(readonly capacity: number, file: ShpFile, palette: Palette, renderOrder: number, isFloor: boolean) {
        const { geometry, places, looks } = createPuffGeometry(capacity), { texture, materials } = getSheet(file, palette);
        this.geometry = geometry;
        this.places = places;
        this.looks = looks;
        this.mesh = new THREE.Mesh(geometry, (materials[Number(isFloor)] ??= createPuffMaterial(texture, isFloor)));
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
     * @param image Number within the file
     * @param coverage 0 to 1, how much of the dither pattern is filled
     * @param nearer Pixels it is moved towards the viewer for the depth test
     */
    add(x: number, y: number, z: number, image: number, coverage: number, nearer: number, isMirrored: boolean): void {
        if (this.count < this.capacity) {
            this.places.setXYZW(this.count, x, y, z, isMirrored ? -1 - image : image);
            this.looks.setXY(this.count++, coverage, nearer);
        }
    }
    end(): void {
        this.geometry.instanceCount = this.count;
        this.mesh.visible = this.count > 0;
        this.places.needsUpdate = this.looks.needsUpdate = this.count > 0;
    }
    dispose(): void {
        this.geometry.dispose();
    }
}
