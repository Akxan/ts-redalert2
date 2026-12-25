import { setLate } from '@/engine/gfx/rehearsal/cues';
import * as THREE from 'three';
import type { RiverFlow } from '@/engine/vfx/terrain/water/RiverFlow';
import { shoreAt, type ShoreField } from '@/engine/vfx/terrain/water/ShoreField';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import { skipMeasuring } from '../../material/SolidMaterial';
import type { ViewPipeline } from '../../pipeline/ViewPipeline';
import type { BankLine } from './bankLines';
import { chanceAt } from './BankTraits';
import { Find, FIND_VALUES } from './growthPlan';
import { WAKE_FRAGMENT_SHADER, WAKE_VERTEX_SHADER, Whirl } from './wakeShader';
/** World units from the line between water and land from which on there is water around a stone, and the smallest stone that moves it. */
const AFLOAT = 5, LEAST_STONE = 8;
/** World units between places that are looked at along a bank, and between two whirls. */
const LOOK = 90, APART = 520;
/** Where the current is measured in front of a bank, and where the whirl turns, in world units from it. */
const STREAM = 170, SHELTER = 120;
/** Slower currents make no whirls. Shares of the usual pace. */
const LEAST_PACE = 0.28;
/** How much a bank must turn away from the current: 1 = it lies right behind the land. */
const TURNED = 0.34;
/** Values of one place: middle and radius, way of the current, its pace and what it is. */
export const WAKE_VALUES = 8;
/** At a zoom with more world units per pixel nobody sees them. */
const FARTHEST = 9;
const way = { x: 0, z: 0 };
/** Stones that stand in the water, and the places behind points of land where the current turns back. */
export function planWakes(lines: readonly BankLine[], finds: readonly number[], field: ShoreField, flow: Pick<RiverFlow, 'at'>, levelAt: (x: number, z: number) => number): number[] {
    const spots: number[] = [];
    for (let i = 0; i < finds.length; i += FIND_VALUES) {
        const [x, , z, size, , kind, seed] = finds.slice(i, i + FIND_VALUES);
        if (kind === Find.Stone && size >= LEAST_STONE && shoreAt(field, x, z) > AFLOAT) {
            flow.at(x, z, way);
            const pace = Math.hypot(way.x, way.z), isMoving = pace > 0.05;
            spots.push(x, levelAt(x, z), z, size * 1.05, isMoving ? way.x / pace : 1, isMoving ? way.z / pace : 0, Math.min(1.3, pace), Whirl.Stone + seed * 0.99);
        }
    }
    const whirls: number[] = [];
    for (const { count, points, normals, ways } of lines) {
        for (let i = 0, next = 0; i < count; i++) {
            if (ways[i] < next) {
                continue;
            }
            next = ways[i] + LOOK;
            const x = points[i * 2], z = points[i * 2 + 1], nx = normals[i * 2], nz = normals[i * 2 + 1];
            flow.at(x + nx * STREAM, z + nz * STREAM, way);
            const pace = Math.hypot(way.x, way.z), away = (way.x * nx + way.z * nz) / Math.max(pace, 1e-3);
            if (pace < LEAST_PACE || away < TURNED || shoreAt(field, x + nx * 2 * SHELTER, z + nz * 2 * SHELTER) < SHELTER * 1.5) {
                continue;
            }
            const px = x + nx * SHELTER, pz = z + nz * SHELTER;
            let isAlone = true;
            for (let k = 0; k < whirls.length && isAlone; k += 2) {
                isAlone = Math.hypot(whirls[k] - px, whirls[k + 1] - pz) > APART;
            }
            if (isAlone) {
                whirls.push(px, pz);
                const roll = chanceAt(x, z, 71), isRight = way.x * nz - way.z * nx > 0;
                spots.push(px, levelAt(px, pz), pz, 84 + 42 * roll, way.x / pace, way.z / pace, Math.min(1.3, pace), (isRight ? Whirl.Right : Whirl.Left) + roll * 0.99);
            }
        }
    }
    return spots;
}
/** One square for every place. */
export function createWakeGeometry(spots: readonly number[]): THREE.BufferGeometry | undefined {
    const count = spots.length / WAKE_VALUES;
    if (!count) {
        return undefined;
    }
    const corners = new Float32Array(count * 8), spot = new Float32Array(count * 16), ways = new Float32Array(count * 16), index = new Uint32Array(count * 6);
    for (let i = 0; i < count; i++) {
        corners.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8);
        index.set([0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner), i * 6);
        for (let k = 0; k < 4; k++) {
            spot.set(spots.slice(i * WAKE_VALUES, i * WAKE_VALUES + 4), (i * 4 + k) * 4);
            ways.set(spots.slice(i * WAKE_VALUES + 4, i * WAKE_VALUES + 8), (i * 4 + k) * 4);
        }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(corners, 2));
    geometry.setAttribute('aSpot', new THREE.BufferAttribute(spot, 4));
    geometry.setAttribute('aWay', new THREE.BufferAttribute(ways, 4));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    return skipMeasuring(geometry);
}
/** Foam around stones and whirls in the current. Nothing is worked out per frame. */
export class BankWakes {
    private readonly mesh?: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
    private isWanted = false;
    /**
     * @param spots See `WAKE_VALUES`
     * @param uniforms Of the water and the banks
     */
    constructor(private readonly pipeline: ViewPipeline, spots: readonly number[], uniforms: Record<string, THREE.IUniform>) {
        const geometry = createWakeGeometry(spots), { lightState } = pipeline;
        if (geometry) {
            this.mesh = new THREE.Mesh(geometry, new THREE.RawShaderMaterial({
                glslVersion: THREE.GLSL3, vertexShader: WAKE_VERTEX_SHADER, fragmentShader: WAKE_FRAGMENT_SHADER, side: THREE.DoubleSide,
                uniforms: { ...uniforms, ...pipeline.surfaceUniforms, uSunLight: { value: lightState.sun }, uShade: { value: lightState.shade }, uTint: { value: lightState.tint }, uOvercast: { value: 0 } },
                transparent: true, depthTest: false, depthWrite: false,
                blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
            }));
            this.mesh.frustumCulled = false;
            this.mesh.matrixAutoUpdate = false;
            this.mesh.renderOrder = -11;
            this.mesh.raycast = () => { };
            setLate(this.mesh, true);
            pipeline.water.add(this.mesh);
        }
    }
    setQuality(tier: QualityTier): void {
        this.isWanted = tier >= EffectsQuality.Medium;
    }
    /** @param overcast 0 clear sky .. 1 grey */
    update(overcast: number): void {
        if (this.mesh) {
            this.mesh.visible = this.isWanted && this.pipeline.uniforms.uPixel3.value.x < FARTHEST;
            this.mesh.material.uniforms.uOvercast.value = overcast;
        }
    }
    dispose(): void {
        this.mesh?.removeFromParent();
        this.mesh?.geometry.dispose();
        this.mesh?.material.dispose();
    }
}
