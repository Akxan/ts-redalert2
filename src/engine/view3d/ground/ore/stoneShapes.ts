import * as THREE from 'three';
interface Ring {
    readonly height: number;
    readonly wide: number;
}
export interface StoneShape {
    readonly sides: number;
    readonly rings: readonly Ring[];
}
/** Corners of a small stone, of one that is looked at from near by, and of a boulder. The lowest ring is below the ground. */
export const STONE_SHAPES = {
    plain: { sides: 5, rings: [{ height: -0.45, wide: 1 }, { height: 0.62, wide: 0.78 }] },
    fine: { sides: 6, rings: [{ height: -0.45, wide: 0.95 }, { height: 0.3, wide: 1 }, { height: 0.86, wide: 0.56 }] },
    boulder: { sides: 9, rings: [{ height: -0.35, wide: 0.95 }, { height: 0.22, wide: 1.02 }, { height: 0.6, wide: 0.84 }, { height: 0.88, wide: 0.45 }] },
} as const satisfies Record<string, StoneShape>;
/**
 * Rings of corners above each other with a lid on top. The shader pushes the corners about.
 * @param isLoose It may turn over, so it has a bottom too
 */
export function createStoneShape({ sides, rings }: StoneShape, isLoose = false): { positions: Float32Array; indices: Uint16Array } {
    const positions: number[] = [], indices: number[] = [];
    rings.forEach(({ height, wide }, ring) => {
        for (let i = 0; i < sides; i++) {
            // Every other ring is turned by half a side.
            const angle = (i + (ring % 2) / 2) / sides * Math.PI * 2;
            positions.push(Math.cos(angle) * wide, height, Math.sin(angle) * wide);
        }
    });
    for (let ring = 0; ring + 1 < rings.length; ring++) {
        for (let i = 0; i < sides; i++) {
            const here = ring * sides + i, next = ring * sides + (i + 1) % sides, isTurned = ring % 2 === 1;
            const above = here + sides, aboveNext = next + sides;
            indices.push(...(isTurned ? [here, above, aboveNext, here, aboveNext, next] : [here, above, next, next, above, aboveNext]));
        }
    }
    const top = (rings.length - 1) * sides;
    for (let i = 1; i + 1 < sides; i++) {
        indices.push(top, top + i + 1, top + i);
        if (isLoose) {
            indices.push(0, i, i + 1);
        }
    }
    return { positions: new Float32Array(positions), indices: new Uint16Array(indices) };
}
export function createStoneGeometry(shape: StoneShape, isLoose = false): THREE.InstancedBufferGeometry {
    const { positions, indices } = createStoneShape(shape, isLoose), geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    return geometry;
}
