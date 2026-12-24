import * as THREE from "three";
import { Part, type SurfacePoint } from "../HitState";
interface Vector {
    x: number;
    y: number;
    z: number;
}
/** The scene nodes of a drawn vehicle, ship or aircraft. */
export interface DrawnHull {
    mainObj?: THREE.Object3D;
    tiltObj?: THREE.Object3D;
    turret?: THREE.Object3D;
}
const sizes = new THREE.Vector3();
/** Where a part of a unit is drawn right now, with recoil, lean and everything else that moves it. */
export class HullFrame {
    private matrix = new THREE.Matrix4();
    /** @returns False if the unit has no such part */
    read(drawn: DrawnHull | undefined, part: Part): boolean {
        const node = part === Part.Turret ? drawn?.turret : drawn?.mainObj ?? drawn?.tiltObj;
        if (!node) {
            return false;
        }
        // The scene brings its matrices up to date only after all effects.
        node.updateWorldMatrix(true, false);
        // The nodes that hold voxels are scaled to the size of the world, marks already have it.
        const { elements } = node.matrixWorld;
        const scale = 1 / Math.hypot(elements[0], elements[1], elements[2]);
        this.matrix.copy(node.matrixWorld).scale(sizes.setScalar(scale));
        return true;
    }
    /** From the space of the marks to the world. */
    toWorld({ x, y, z }: Readonly<Vector>, target: Vector): Vector {
        const m = this.matrix.elements;
        // The front of a drawn unit is at -z, its right side at +x.
        target.x = m[0] * z + m[4] * y - m[8] * x + m[12];
        target.y = m[1] * z + m[5] * y - m[9] * x + m[13];
        target.z = m[2] * z + m[6] * y - m[10] * x + m[14];
        return target;
    }
    /** Turns a direction of the world into the space of the marks. */
    toLocal({ x, y, z }: Readonly<Vector>, target: Vector): Vector {
        const m = this.matrix.elements;
        target.z = m[0] * x + m[1] * y + m[2] * z;
        target.y = m[4] * x + m[5] * y + m[6] * z;
        target.x = -(m[8] * x + m[9] * y + m[10] * z);
        return target;
    }
    /** From the world to the space of the marks. */
    toPart({ x, y, z }: Readonly<Vector>, target: Vector): Vector {
        const m = this.matrix.elements;
        return this.toLocal({ x: x - m[12], y: y - m[13], z: z - m[14] }, target);
    }
    /** Turns a direction from the space of the marks into the world. */
    turn({ nx, ny, nz }: SurfacePoint, target: Vector): Vector {
        const m = this.matrix.elements;
        target.x = m[0] * nz + m[4] * ny - m[8] * nx;
        target.y = m[1] * nz + m[5] * ny - m[9] * nx;
        target.z = m[2] * nz + m[6] * ny - m[10] * nx;
        return target;
    }
}
