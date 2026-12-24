import * as THREE from 'three';
import type { SolidMaterial } from '../../material/SolidMaterial';
import { LooseThings, type LooseThing } from './LooseThings';
import { createStoneGeometry, STONE_SHAPES, type StoneShape } from './stoneShapes';
/** Place, turn, and radius, foot, snow, dust. */
const FLOATS = 11, MOST = 1024;
/** What makes a stone of the field that stone and no other one. */
export interface StoneLook {
    /** World units. */
    readonly radius: number;
    /** The dice for its shape and its colours, and its share of metal, 0..255 each. See `stoneLayout`. */
    readonly dice: Readonly<ArrayLike<number>>;
    /** World units that its origin was above the ground when it lay in the field, below 0 if it was under it. Up to there earth sticks to it. */
    readonly foot: number;
}
/** The golden stones that have left their place in the field. */
export class LooseStones extends LooseThings<StoneLook> {
    /** As bytes, because the shader takes them apart again: a stone must not change when it comes loose. */
    private readonly dice = new THREE.InstancedBufferAttribute(new Uint8Array(MOST * 4), 4, true);
    private readonly shapes: readonly StoneShape[];
    private fineness = 0;
    constructor(material: SolidMaterial) {
        const shapes = [STONE_SHAPES.plain, STONE_SHAPES.fine];
        super(material, shapes.map((shape) => createStoneGeometry(shape, true)), FLOATS, MOST);
        this.shapes = shapes;
        this.dice.setUsage(THREE.DynamicDrawUsage);
        for (const geometry of this.geometries) {
            geometry.setAttribute('aLoose', new THREE.InterleavedBufferAttribute(this.numbers, 4, 7));
            geometry.setAttribute('aDice', this.dice);
        }
    }
    set isFine(isFine: boolean) {
        this.fineness = isFine ? 1 : 0;
        this.mesh.geometry = this.geometries[this.fineness];
    }
    get shape(): StoneShape {
        return this.shapes[this.fineness];
    }
    protected override write({ look: { radius, foot, dice }, snow, dust }: LooseThing<StoneLook>, numbers: Float32Array, at: number, index: number): void {
        const bytes = this.dice.array as Uint8Array;
        numbers[at] = radius;
        numbers[at + 1] = foot;
        numbers[at + 2] = snow;
        numbers[at + 3] = dust;
        for (let i = 0; i < 4; i++) {
            bytes[index * 4 + i] = dice[i];
        }
    }
    protected override sendMore(count: number): void {
        this.send(this.dice, count * 4);
    }
}
