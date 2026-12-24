import type * as THREE from "three";
import type { VfxRandom } from "../../core/VfxRandom";
import { findMainSection, measureHull, type HullShape, type Rim, type VoxelSection } from "./HullShape";
export interface Point {
    x: number;
    y: number;
    z: number;
}
interface VoxelBuilder {
    readonly vxlFile?: { sections: VoxelSection[] };
    build(): THREE.Object3D;
    getSection(name: string): THREE.Object3D | undefined;
}
/** A part of a drawn vehicle: places on its model are asked for in voxels and given in the world. */
export class HullPart {
    /** The model of the 3D view is larger than the voxels: how much, and around which place. */
    private stretch = 1;
    private middle: Readonly<Point> = { x: 0, y: 0, z: 0 };
    /** Most vehicles are not asked for any place in most frames, and the way up to the scene is long. */
    private isStale = true;
    constructor(readonly shape: HullShape, private readonly mesh: THREE.Object3D) { }
    /** All places are asked for on a model of another size from now on. */
    fit(middle: Readonly<Point>, stretch: number): void {
        this.middle = middle;
        this.stretch = stretch;
    }
    /** Call once per frame, before any place is asked for. */
    refresh(): void {
        this.isStale = true;
    }
    /** World units per voxel. */
    get scale(): number {
        const { elements } = this;
        return Math.hypot(elements[0], elements[1], elements[2]);
    }
    toWorld(x: number, y: number, z: number, out: Point): Point {
        const { elements, middle, stretch } = this;
        out.x = middle.x + (elements[0] * x + elements[4] * y + elements[8] * z + elements[12] - middle.x) * stretch;
        out.y = middle.y + (elements[1] * x + elements[5] * y + elements[9] * z + elements[13] - middle.y) * stretch;
        out.z = middle.z + (elements[2] * x + elements[6] * y + elements[10] * z + elements[14] - middle.z) * stretch;
        return out;
    }
    /** Way out of the model at its rim as a direction in the world, longer than 1 for big models. */
    outwards({ outX, outY }: Rim, out: Point): Point {
        const { elements } = this;
        out.x = elements[0] * outX + elements[4] * outY;
        out.y = elements[1] * outX + elements[5] * outY;
        out.z = elements[2] * outX + elements[6] * outY;
        return out;
    }
    /** @param pick Any whole number */
    toDeck(pick: number, out: Point): Point {
        const { deck } = this.shape;
        const first = (pick % (deck.length / 3)) * 3;
        return this.toWorld(deck[first], deck[first + 1], deck[first + 2], out);
    }
    private get elements(): ArrayLike<number> {
        if (this.isStale) {
            this.isStale = false;
            this.mesh.updateWorldMatrix(true, false);
        }
        return this.mesh.matrixWorld.elements;
    }
}
/** The parts of a drawn vehicle that matter in the weather. */
export class HullModel {
    readonly parts: readonly HullPart[];
    private constructor(readonly body: HullPart, readonly turret?: HullPart, readonly barrel?: HullPart) {
        this.parts = [body, turret, barrel].filter((part) => part !== undefined);
    }
    /** @returns Undefined for vehicles that are drawn as pictures */
    static read(drawn: any): HullModel | undefined {
        const builders: VoxelBuilder[] = drawn.vxlBuilders ?? [];
        const find = (object: THREE.Object3D | undefined) => {
            const builder = object && builders.find((candidate) => candidate.build() === object);
            return builder && readPart(builder);
        };
        const body = drawn.bodyVxlBuilder && readPart(drawn.bodyVxlBuilder);
        return body && new HullModel(body, find(drawn.turret), find(drawn.barrel));
    }
    /** The part that something out of the sky hits, big ones more often. */
    pick(random: VfxRandom): HullPart {
        const roll = random.next();
        return (roll > 0.94 ? this.barrel : roll > 0.62 ? this.turret : undefined) ?? this.body;
    }
    /** @param shown The model that is seen in place of the voxels */
    refresh(shown?: { readonly place: Readonly<Point>; readonly scale: number }): void {
        for (const part of this.parts) {
            part.refresh();
            if (shown) {
                part.fit(shown.place, shown.scale);
            }
        }
    }
}
function readPart(builder: VoxelBuilder): HullPart | undefined {
    const section = builder.vxlFile && findMainSection(builder.vxlFile.sections);
    const mesh = section && builder.getSection(section.name);
    return mesh && section.spans.length ? new HullPart(measureHull(section), mesh) : undefined;
}
