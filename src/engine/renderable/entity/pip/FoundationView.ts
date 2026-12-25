import * as THREE from 'three';
import { Coords } from '../../../../game/Coords';
import { facing } from '../../../gfx/facing';
/** What pictures of the classic view look at: from the ground to the viewer, and to the right. */
const CLASSIC_BACK = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(-Coords.ISO_CAMERA_ALPHA, Coords.ISO_CAMERA_BETA, 0, 'YXZ'));
const CLASSIC_RIGHT = new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2);
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);
const towards = new THREE.Vector3();
const right = new THREE.Vector3();
const place = new THREE.Vector3();
const bend = new THREE.Vector3();
const inverse = new THREE.Quaternion();
/**
 * The corners of a foundation as the viewer sees them now. The signs of a building hang in an object that turns with the
 * view around the middle of the foundation, so that they face the viewer. This puts them back to their edges and corners.
 * All places are world units from the corner of the foundation that is at the back in the classic view.
 */
export class FoundationView {
    /** The middle. */
    readonly pivot: THREE.Vector3;
    readonly back = new THREE.Vector3();
    readonly left = new THREE.Vector3();
    /** Cells of the edge that goes from the corner at the back to the left one. */
    leftSize: number;
    /** From the corner at the back to the left and to the right one, unit vectors. */
    private readonly wayLeft = Z.clone();
    private readonly wayRight = X.clone();
    /** The view that all this was found for. */
    private readonly seen = new THREE.Quaternion();
    /** @param width Cells along x, @param height cells along z */
    constructor(private readonly width: number, private readonly height: number) {
        this.pivot = new THREE.Vector3(width / 2, 0, height / 2).multiplyScalar(Coords.getWorldTileSize());
        this.leftSize = height;
        this.update();
    }
    get isOutdated(): boolean {
        return !this.seen.equals(facing);
    }
    update(): void {
        const { width, height, back, left, wayLeft, wayRight } = this, cell = Coords.getWorldTileSize();
        this.seen.copy(facing);
        towards.copy(CLASSIC_BACK).applyQuaternion(facing);
        right.copy(CLASSIC_RIGHT).applyQuaternion(facing);
        // Away from the corner at the back, along both edges.
        const alongX = towards.x < 0 ? -1 : 1, alongZ = towards.z < 0 ? -1 : 1, isLeftAlongZ = alongZ * right.z <= alongX * right.x;
        back.set(alongX < 0 ? width * cell : 0, 0, alongZ < 0 ? height * cell : 0);
        (isLeftAlongZ ? wayLeft : wayRight).set(0, 0, alongZ);
        (isLeftAlongZ ? wayRight : wayLeft).set(alongX, 0, 0);
        this.leftSize = isLeftAlongZ ? height : width;
        left.copy(back).addScaledVector(wayLeft, this.leftSize * cell);
    }
    /** Puts something that belongs to a corner there. */
    place(object: THREE.Object3D, { x, z }: THREE.Vector3, y: number): void {
        this.toSpaceOfSigns(object.position.set(x, y, z));
        object.updateMatrix();
        object.matrixWorldNeedsUpdate = true;
    }
    /**
     * A row that was built along z goes along the edge on the left.
     * @param inset Way from this edge to the row, which is part of its geometry
     */
    alignLeft(row: THREE.Object3D, inset: number, y: number): void {
        place.copy(this.back).addScaledVector(this.wayRight, inset).setY(y);
        this.align(row, Z, this.wayLeft, place, inset);
    }
    /** A row that was built along x goes along the edge between the left corner and the one in front, on the ground. */
    alignFront(row: THREE.Object3D): void {
        this.align(row, X, this.wayRight, place.copy(this.left), 0);
    }
    /**
     * The pictures of the row go on facing the viewer, only their places are moved.
     * @param axis Direction of the row in its geometry, @param way the one it shall have
     * @param start Where the point of its geometry goes that is `inset` away from its origin along x. Is changed
     */
    private align(row: THREE.Object3D, axis: THREE.Vector3, way: THREE.Vector3, start: THREE.Vector3, inset: number): void {
        this.toSpaceOfSigns(start);
        bend.copy(way).applyQuaternion(inverse).sub(axis).divideScalar(axis.dot(CLASSIC_BACK));
        const { x, y, z } = CLASSIC_BACK;
        row.matrix.set(
            1 + bend.x * x, bend.x * y, bend.x * z, start.x - (1 + bend.x * x) * inset,
            bend.y * x, 1 + bend.y * y, bend.y * z, start.y - bend.y * x * inset,
            bend.z * x, bend.z * y, 1 + bend.z * z, start.z - bend.z * x * inset,
            0, 0, 0, 1,
        );
        row.matrixWorldNeedsUpdate = true;
    }
    /** From the space of the building into the one of its signs. */
    private toSpaceOfSigns(position: THREE.Vector3): THREE.Vector3 {
        return position.sub(this.pivot).applyQuaternion(inverse.copy(facing).invert()).add(this.pivot);
    }
}
