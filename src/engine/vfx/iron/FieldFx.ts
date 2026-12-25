import * as THREE from "three";
import { skipMeasuring } from "@/engine/view3d/material/SolidMaterial";
import type { LightState } from "@/engine/view3d/light/LightState";
import type { ViewUniforms } from "@/engine/view3d/pipeline/ViewUniforms";
import { LINES, RINGS } from "./dustShader";
import { GROUND_FRAGMENT, GROUND_VERTEX, LINE_FRAGMENT, LINE_VERTEX, TUBE_FRAGMENT, TUBE_VERTEX } from "./fieldShader";
import type { FloorPicture } from "./FloorPicture";
import { SHEETS, STORM_FRAGMENT, STORM_VERTEX } from "./stormShader";
/** Pieces of a line, and of the tube around and up. */
const JOINTS = 18;
const AROUND = 40;
const STORIES = 10;
/** Every line has a number of its own, so that not all of them shine at once. */
const lines = Float32Array.from({ length: LINES * RINGS * 3 }, (_, i) => {
    const line = Math.floor(i / 3);
    return i % 3 === 0 ? line % LINES : i % 3 === 1 ? Math.floor(line / LINES) : (line * 0.618) % 1;
});
/** The light of a magnetic field: its lines, a storm above a target or a pillar of dust above the coils, and its shade on the ground. */
export class FieldFx {
    /** Seconds since it began, seconds until it slams, light of its lines 0..1. */
    readonly field = new THREE.Vector4(0, 0, 0, 0);
    /** See `TUBE_VERTEX`, only for coils. */
    readonly tube = new THREE.Vector4(0, 0, 0, 0);
    readonly whirl = new THREE.Vector4(0, 0, 0, 0);
    /** See `STORM_VERTEX`, only for a target. */
    readonly storm = new THREE.Vector4(0, 0, 0, 0);
    /** See `GROUND_VERTEX`. */
    readonly ground = new THREE.Vector4(0, 0, 0, 0);
    readonly earth = new THREE.Vector3(0.44, 0.35, 0.26);
    private readonly lineMesh: THREE.Mesh;
    private readonly dustMesh: THREE.Mesh;
    private readonly groundMesh: THREE.Mesh;
    private readonly geometries: THREE.BufferGeometry[] = [];
    private readonly materials: THREE.Material[] = [];
    /** @param isCoil Belongs to the building and not to a target */
    constructor(place: THREE.Vector3, floor: FloorPicture, isCoil: boolean, { uTime, uPixel3 }: ViewUniforms, { sun, shade, tint }: LightState,
        surfaces: Readonly<Record<string, THREE.IUniform>>) {
        const { uRight, uUp, uBack } = surfaces, shared = { uPlace: { value: place }, uField: { value: this.field }, uTime };
        const daylight = { uSunLight: { value: sun }, uShade: { value: shade }, uTint: { value: tint } };
        const strip = createGrid(JOINTS, 1), ribbons = skipMeasuring(new THREE.InstancedBufferGeometry());
        ribbons.setIndex(strip.index);
        ribbons.setAttribute("aStrip", strip.place);
        ribbons.setAttribute("aLine", new THREE.InstancedBufferAttribute(lines, 3));
        ribbons.instanceCount = LINES * RINGS;
        const tube = skipMeasuring(new THREE.InstancedBufferGeometry()), rings = createGrid(AROUND, STORIES, true);
        tube.setIndex(rings.index);
        tube.setAttribute("aTube", rings.place);
        tube.instanceCount = isCoil ? 1 : SHEETS;
        const quad = skipMeasuring(new THREE.BufferGeometry()), square = createGrid(1, 1);
        quad.setIndex(square.index);
        quad.setAttribute("aStrip", square.place);
        this.lineMesh = this.create(ribbons, LINE_VERTEX, LINE_FRAGMENT, { ...shared, ...floor.uniforms, uRight, uUp, uBack, uPixel3, uStorm: { value: this.storm }, uKind: { value: isCoil ? 1 : 0 } });
        this.dustMesh = isCoil ? this.create(tube, TUBE_VERTEX, TUBE_FRAGMENT, { ...shared, ...daylight, uBack, uTube: { value: this.tube }, uWhirl: { value: this.whirl } })
            : this.create(tube, STORM_VERTEX, STORM_FRAGMENT, { ...shared, ...daylight, uStorm: { value: this.storm } });
        this.groundMesh = this.create(quad, GROUND_VERTEX, GROUND_FRAGMENT, {
            ...surfaces, ...shared, ...daylight, uGround: { value: this.ground }, uEarth: { value: this.earth },
        }, false);
        this.update();
    }
    /** What lies on the ground belongs below the sprites, everything else above them. */
    addTo({ water, late }: { water: THREE.Scene; late: THREE.Scene }): void {
        water.add(this.groundMesh);
        late.add(this.dustMesh, this.lineMesh);
    }
    /** Leaves out what one does not see now. */
    update(hasLines = true): void {
        this.lineMesh.visible = hasLines && this.field.z > 0.01;
        this.dustMesh.visible = this.whirl.x > 0.01 || this.storm.w > 0.01;
        this.groundMesh.visible = this.ground.y > 0.01 || this.ground.w > 0.01;
    }
    hide(): void {
        this.lineMesh.visible = this.dustMesh.visible = this.groundMesh.visible = false;
    }
    dispose(): void {
        [this.lineMesh, this.dustMesh, this.groundMesh].forEach((mesh) => mesh.removeFromParent());
        [...this.geometries, ...this.materials].forEach((thing) => thing.dispose());
    }
    private create(geometry: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, depthTest = true): THREE.Mesh {
        const material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, side: THREE.DoubleSide, depthTest, depthWrite: false, transparent: true,
            // The colour is multiplied already: light adds to the picture, dust hides it.
            blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        this.geometries.push(geometry);
        this.materials.push(material);
        return mesh;
    }
}
/**
 * Corners of a grid: x 0..1 along the first number, y 0..1, or -1..1 if it is one step wide.
 * @param isRound Its columns stand around something: the ones in the middle are the farthest and have to come first
 */
function createGrid(width: number, height: number, isRound = false): { place: THREE.BufferAttribute; index: THREE.BufferAttribute } {
    const place: number[] = [], index: number[] = [], columns = Array.from({ length: width }, (_, x) => x);
    if (isRound) {
        columns.sort((a, b) => Math.abs(a + 0.5 - width / 2) - Math.abs(b + 0.5 - width / 2));
    }
    for (let y = 0; y <= height; y++) {
        for (let x = 0; x <= width; x++) {
            place.push(x / width, height === 1 ? y * 2 - 1 : y / height);
        }
    }
    for (const x of columns) {
        for (let y = 0; y < height; y++) {
            const at = y * (width + 1) + x;
            index.push(at, at + 1, at + width + 1, at + 1, at + width + 2, at + width + 1);
        }
    }
    return { place: new THREE.BufferAttribute(new Float32Array(place), 2), index: new THREE.BufferAttribute(new Uint16Array(index), 1) };
}
