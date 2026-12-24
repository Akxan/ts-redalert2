import * as THREE from 'three';
import type { SolidMaterial } from '../../material/SolidMaterial';
import { LooseThings, type LooseThing } from './LooseThings';
/** Place, turn, axis, and snow, dust, seed, look. */
const FLOATS = 15, MOST = 512;
/** What makes a crystal of the field that crystal and no other one. */
export interface GemLook {
    /** Slope of its axis when it stood, height and radius in world units. */
    readonly leanX: number;
    readonly leanZ: number;
    readonly height: number;
    readonly radius: number;
    /** Its colour, and the number that makes its shape. See `gemPlaces`. */
    readonly look: number;
    readonly seed: number;
}
/** The crystals that have left their place in the field. */
export class LooseGems extends LooseThings<GemLook> {
    /** @param corners Those of the crystals that stand in the field, and the triangles between them */
    constructor(material: SolidMaterial, corners: THREE.BufferAttribute, triangles: readonly number[]) {
        const geometry = new THREE.InstancedBufferGeometry();
        geometry.setAttribute('aCorner', corners);
        // It has broken off, so it has a bottom too.
        geometry.setIndex([...triangles, ...[1, 2, 3, 4].flatMap((i) => [0, i + 1, i])]);
        super(material, [geometry], FLOATS, MOST);
        geometry.setAttribute('aAxis', new THREE.InterleavedBufferAttribute(this.numbers, 4, 7));
        geometry.setAttribute('aLoose', new THREE.InterleavedBufferAttribute(this.numbers, 4, 11));
    }
    protected override write({ look: { leanX, leanZ, height, radius, look, seed }, snow, dust }: LooseThing<GemLook>, numbers: Float32Array, at: number): void {
        numbers[at] = leanX;
        numbers[at + 1] = leanZ;
        numbers[at + 2] = height;
        numbers[at + 3] = radius;
        numbers[at + 4] = snow;
        numbers[at + 5] = dust;
        numbers[at + 6] = seed;
        numbers[at + 7] = look;
    }
}
