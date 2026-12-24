import * as THREE from "three";
import { viewFrame } from "../../core/ViewFrame";
import type { VfxRandom } from "../../core/VfxRandom";
import { createPrimer } from "../shaderPrimer";
import { ADDED_LIGHT } from "./ArcField";
import type { Current } from "./Current";
import { SPREAD, type CurrentTree } from "./CurrentTree";
import { GLOW_FRAGMENT, GLOW_VERTEX } from "./glowShader";
import type { VoltContext } from "./tools";
import { REACH } from "./Wetland";
const TILE = 256;
/** Points of the picture of the light along a side, and what they cover: the cells that a current reaches and a little more. */
const SIDE = 64;
const COVER = (REACH * 2 + 2.25) * TILE;
const TEXEL = COVER / SIDE;
/** Below the arcs. */
const ORDER = 8.4;
/** Share of the light that goes on to the next point, for the glow in the water and at the edge of what the current reaches. */
const WIDE = 0.68;
const SOFT = 0.42;
/** Chance of a spark in every cell of the grid. */
const SPARKS = 0.1;
const near = new Float32Array(SIDE * SIDE), wide = new Float32Array(SIDE * SIDE), reached = new Float32Array(SIDE * SIDE), row = new Float32Array(SIDE);
/** Lets every value run out to both sides. */
function spread(values: Float32Array, keep: number): void {
    const take = 1 - keep;
    for (let line = 0; line < SIDE; line++) {
        const start = line * SIDE, end = start + SIDE - 1;
        for (let at = start + 1; at <= end; at++) {
            values[at] = values[at] * take + values[at - 1] * keep;
        }
        for (let at = end - 1; at >= start; at--) {
            values[at] = values[at] * take + values[at + 1] * keep;
        }
    }
    // The same downwards, a whole line at a time.
    for (let at = SIDE; at < values.length; at++) {
        values[at] = values[at] * take + values[at - SIDE] * keep;
    }
    for (let at = values.length - SIDE - 1; at >= 0; at--) {
        values[at] = values[at] * take + values[at + SIDE] * keep;
    }
}
/** A little softer, so that one sees no points. */
function smooth(values: Float32Array): void {
    row.set(values.subarray(0, SIDE));
    for (let at = SIDE; at < values.length - SIDE; at++) {
        const column = at % SIDE, before = row[column];
        row[column] = values[at];
        const aside = column > 0 && column < SIDE - 1 ? values[at + 1] + values[at - 1] : 2 * values[at];
        values[at] = values[at] * 0.4 + (before + values[at + SIDE] + aside) * 0.15;
    }
}
const toByte = (value: number) => (value >= 1 ? 255 : value > 0 ? value * 255 : 0);
/** The light of one current. */
class Pool {
    readonly mesh: THREE.Mesh;
    readonly glow = new THREE.Vector4();
    readonly spread = new THREE.Vector2();
    private readonly spot = new THREE.Vector4();
    private readonly data = new Uint8Array(SIDE * SIDE * 4).fill(255);
    private readonly map = new THREE.DataTexture(this.data, SIDE, SIDE);
    constructor(material: THREE.RawShaderMaterial, geometry: THREE.BufferGeometry) {
        const { map } = this;
        map.magFilter = map.minFilter = THREE.LinearFilter;
        const mesh = (this.mesh = new THREE.Mesh(geometry, material));
        mesh.renderOrder = ORDER;
        mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
        mesh.raycast = () => { };
        mesh.onBeforeRender = () => {
            const { uMap, uSpot, uGlow, uSpread } = material.uniforms;
            uMap.value = map;
            uSpot.value.copy(this.spot);
            uGlow.value.copy(this.glow);
            uSpread.value.copy(this.spread);
            material.uniformsNeedUpdate = true;
        };
    }
    /** Once for every current: where it gets. */
    outline({ x, y, z, path }: Current): void {
        const left = x - COVER / 2, top = z - COVER / 2;
        this.spot.set(x, z, COVER, y);
        reached.fill(0);
        for (const { tile, share } of path) {
            const from = Math.max(0, Math.ceil((tile.rx * TILE - left) / TEXEL - 0.5)), to = Math.min(SIDE, Math.ceil(((tile.rx + 1) * TILE - left) / TEXEL - 0.5));
            const above = Math.max(0, Math.ceil((tile.ry * TILE - top) / TEXEL - 0.5)), below = Math.min(SIDE, Math.ceil(((tile.ry + 1) * TILE - top) / TEXEL - 0.5));
            for (let line = above; line < below; line++) {
                reached.fill(0.42 + 0.58 * Math.sqrt(share), line * SIDE + from, line * SIDE + to);
            }
        }
        spread(reached, SOFT);
        for (let at = 0; at < reached.length; at++) {
            this.data[at * 4 + 1] = toByte(reached[at]);
        }
    }
    /** Once for every strike: the light of its arcs. */
    paint({ x, z }: Current, tree: CurrentTree, strength: number): void {
        const { data } = this, left = x - COVER / 2, top = z - COVER / 2;
        near.fill(0);
        for (let node = 0; node < tree.count; node++) {
            const u = (tree.x[node] - left) / TEXEL - 0.5, v = (tree.z[node] - top) / TEXEL - 0.5, column = Math.floor(u), line = Math.floor(v);
            if (column < 0 || line < 0 || column >= SIDE - 1 || line >= SIDE - 1) {
                continue;
            }
            const right = u - column, down = v - line, at = column + line * SIDE, light = (0.12 + tree.weight[node]) * strength;
            near[at] += (1 - right) * (1 - down) * light;
            near[at + 1] += right * (1 - down) * light;
            near[at + SIDE] += (1 - right) * down * light;
            near[at + SIDE + 1] += right * down * light;
        }
        // Where many kinks lie on one point it is not that much brighter.
        for (let at = 0; at < near.length; at++) {
            wide[at] = near[at] = near[at] / (0.6 + near[at]);
        }
        smooth(near);
        spread(wide, WIDE);
        for (let at = 0; at < near.length; at++) {
            data[at * 4] = toByte(near[at] * 1.5);
            data[at * 4 + 2] = toByte(wide[at] * 2.6);
        }
        this.map.needsUpdate = true;
    }
    dispose(): void {
        this.mesh.removeFromParent();
        this.map.dispose();
    }
}
/** The light of the arcs in the water below them and on everything around, in the 3D view. */
export class WaterGlow {
    private readonly pools: (Pool | undefined)[] = [];
    private readonly geometry = new THREE.BufferGeometry();
    private material?: THREE.RawShaderMaterial;
    private primer?: THREE.Mesh;
    private surfaces?: object;
    constructor(private readonly ctx: VoltContext, private readonly random: VfxRandom) {
        this.geometry.setAttribute("aCorner", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
        this.geometry.setIndex([0, 1, 2, 2, 1, 3]);
    }
    /** Call it once per frame while there is a 3D view. */
    prepare(): void {
        const { surfaces } = viewFrame, { root, water } = this.ctx;
        if (surfaces && this.surfaces !== surfaces) {
            this.release();
            this.surfaces = surfaces;
            this.material = new THREE.RawShaderMaterial({
                ...ADDED_LIGHT, glslVersion: THREE.GLSL3, vertexShader: GLOW_VERTEX, fragmentShader: GLOW_FRAGMENT,
                uniforms: {
                    ...surfaces, uMap: { value: null }, uShore: { value: null }, uField: { value: new THREE.Vector4(0, 0, 1, 1) }, uSpot: { value: new THREE.Vector4() },
                    uGlow: { value: new THREE.Vector4() }, uSpread: { value: new THREE.Vector2() },
                },
            });
            root.add(this.primer = createPrimer(this.material));
        }
        if (this.material && water.shore) {
            this.material.uniforms.uShore.value = water.shore.texture;
            this.material.uniforms.uField.value.copy(water.shore.area);
        }
    }
    begin(number: number, current: Current): void {
        if (this.material) {
            let pool = this.pools[number];
            if (!pool) {
                pool = this.pools[number] = new Pool(this.material, this.geometry);
                this.ctx.root.add(pool.mesh);
            }
            pool.outline(current);
        }
    }
    paint(number: number, current: Current, tree: CurrentTree): void {
        this.pools[number]?.paint(current, tree, (current.isBolt ? 1.5 : 0.75 + 0.5 * current.power) * this.random.range(0.85, 1.1));
    }
    /** @param sparks 0 to 1 */
    show(number: number, { age, light, broken, seed }: Current, sparks: number): void {
        const pool = this.pools[number];
        if (pool) {
            pool.mesh.visible = true;
            pool.glow.set(age, light, (0.22 + 0.3 * light) * (1 - broken), seed);
            pool.spread.set(SPREAD, SPARKS * sparks);
        }
    }
    hide(number: number): void {
        const pool = this.pools[number];
        if (pool) {
            pool.mesh.visible = false;
        }
    }
    dispose(): void {
        this.release();
        this.geometry.dispose();
    }
    private release(): void {
        this.pools.forEach((pool) => pool?.dispose());
        this.pools.length = 0;
        this.primer?.removeFromParent();
        this.primer?.geometry.dispose();
        this.material?.dispose();
        this.material = this.primer = this.surfaces = undefined;
    }
}
