import * as THREE from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import type { ViewArea } from '../../camera/ViewArea';
import { createSolidMesh, SolidMaterial } from '../../material/SolidMaterial';
import { createFindGeometry, type FindRanges } from './findMesh';
import { FIND_FRAGMENT_SHADER, FIND_VERTEX_SHADER } from './findShader';
import { BLADE_VALUES, Find, FIND_VALUES, type GrowthPlan } from './growthPlan';
import { PLANT_FRAGMENT_SHADER, PLANT_VERTEX_SHADER } from './plantShader';
/** World units along one side of a piece that is drawn or left out as a whole. */
const PIECE = 16 * 256;
/** Heights along a blade at which it can bend. */
const JOINTS = [0, 0.3, 0.58, 0.82, 1];
/** Share of the blades that is drawn per quality level. */
const SHARES: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 0, [EffectsQuality.Low]: 0.4, [EffectsQuality.Medium]: 0.7, [EffectsQuality.High]: 1, [EffectsQuality.Ultra]: 1,
};
interface Piece {
    middle: THREE.Vector3;
    radius: number;
    meshes: THREE.Mesh[];
    plants?: { geometry: THREE.InstancedBufferGeometry; count: number };
}
/** Reeds, sedge, stones, driftwood, water lilies and floes along the banks. They are made once, and what happens to them the shaders read from the ground. */
export class BankGrowth {
    /** To be drawn with the solid things. */
    readonly group = new THREE.Group();
    private readonly pieces: Piece[] = [];
    private readonly plants: SolidMaterial;
    private readonly finds: SolidMaterial;
    private readonly strip = createStrip();
    /**
     * @param uniforms Of the land, the water and the view
     * @param levelAt Height of the open water at a place
     */
    constructor(ground: GroundModel, { blades, finds }: GrowthPlan, uniforms: Record<string, THREE.IUniform>, levelAt: (x: number, z: number) => number) {
        const defines = ground.isSnowy ? { BED_FROST: '' } : {};
        this.plants = new SolidMaterial({ vertex: PLANT_VERTEX_SHADER, fragment: PLANT_FRAGMENT_SHADER, uniforms, defines, side: THREE.DoubleSide });
        this.finds = new SolidMaterial({ vertex: FIND_VERTEX_SHADER, fragment: FIND_FRAGMENT_SHADER, uniforms });
        const spots = new Map<number, { blades: number[]; finds: number[] }>();
        const spotAt = (x: number, z: number) => {
            const key = Math.floor(x / PIECE) + Math.floor(z / PIECE) * 4096;
            return spots.get(key) ?? spots.set(key, { blades: [], finds: [] }).get(key)!;
        };
        for (let i = 0; i < blades.length / BLADE_VALUES; i++) {
            spotAt(blades[i * BLADE_VALUES], blades[i * BLADE_VALUES + 2]).blades.push(i);
        }
        for (let i = 0; i < finds.length / FIND_VALUES; i++) {
            const at = i * FIND_VALUES;
            if (finds[at + 5] >= Find.Pad) {
                finds[at + 1] = levelAt(finds[at], finds[at + 2]);
            }
            spotAt(finds[at], finds[at + 2]).finds.push(i);
        }
        for (const [key, spot] of spots) {
            const x = (key % 4096 + 0.5) * PIECE, z = (Math.floor(key / 4096) + 0.5) * PIECE;
            const piece: Piece = { middle: new THREE.Vector3(x, ground.mapY(x, z), z), radius: PIECE * 0.76, meshes: [] };
            if (spot.blades.length) {
                const geometry = this.createPlants(blades, spot.blades);
                piece.plants = { geometry, count: spot.blades.length };
                piece.meshes.push(createSolidMesh(geometry, this.plants));
            }
            const things = createFindGeometry(finds, spot.finds);
            things && piece.meshes.push(this.createFinds(things));
            piece.meshes.forEach((mesh) => this.group.add(mesh));
            this.pieces.push(piece);
        }
    }
    setQuality(tier: QualityTier): void {
        for (const { plants, meshes } of this.pieces) {
            if (plants) {
                plants.geometry.instanceCount = Math.ceil(plants.count * SHARES[tier]);
            }
            meshes.forEach((mesh) => mesh.castShadow = tier >= EffectsQuality.Medium);
        }
        this.group.visible = tier > EffectsQuality.Minimal;
    }
    /** Once per frame: only what is near the view is given to the graphics card. */
    update(area: ViewArea): void {
        for (const { middle, radius, meshes } of this.pieces) {
            const isNear = area.isNear(middle, radius);
            for (const mesh of meshes) {
                mesh.visible = isNear;
            }
        }
    }
    dispose(): void {
        this.group.removeFromParent();
        this.pieces.forEach(({ meshes }) => meshes.forEach(({ geometry }) => geometry.dispose()));
        this.strip.dispose();
        this.plants.dispose();
        this.finds.dispose();
    }
    private createFinds(geometry: THREE.BufferGeometry): THREE.Mesh {
        const mesh = createSolidMesh(geometry, this.finds), { seen, shadow } = geometry.userData.ranges as FindRanges;
        mesh.onBeforeRender = (_renderer, _scene, _camera, _geometry, half) => geometry.setDrawRange(...half === this.finds.shadow ? shadow : seen);
        return mesh;
    }
    private createPlants(blades: readonly number[], chosen: number[]): THREE.InstancedBufferGeometry {
        const values = new Float32Array(chosen.length * BLADE_VALUES);
        // In mixed order: a part of them is a thinner bed, not a shorter one.
        chosen.map((number, i) => [number, i * 0.618034 % 1]).sort((a, b) => a[1] - b[1]).forEach(([number], i) => values.set(blades.slice(number * BLADE_VALUES, (number + 1) * BLADE_VALUES), i * BLADE_VALUES));
        const buffer = new THREE.InstancedInterleavedBuffer(values, BLADE_VALUES, 1), geometry = new THREE.InstancedBufferGeometry();
        geometry.setAttribute('position', this.strip.getAttribute('position'));
        geometry.setIndex(this.strip.getIndex());
        geometry.setAttribute('aRoot', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
        geometry.setAttribute('aBlade', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
        geometry.instanceCount = chosen.length;
        return geometry;
    }
}
function createStrip(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry(), index: number[] = [];
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(JOINTS.flatMap((up) => [-1, up, 1, up]), 2));
    for (let i = 0; i < JOINTS.length - 1; i++) {
        index.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    }
    geometry.setIndex(index);
    return geometry;
}
