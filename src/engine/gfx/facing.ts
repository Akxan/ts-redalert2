import * as THREE from 'three';
/** Set by the view of the match. Turns what was made to face the viewer of the classic view towards the camera. */
export const facing = new THREE.Quaternion();
/**
 * The direction pictures are made for. A camera that can turn keeps the one of the classic view, because pictures outlive
 * the moment they are made in: `faceViewer` turns them later.
 */
export function getPictureRotation(camera: THREE.Object3D): THREE.Euler {
    return camera.userData?.pictureRotation ?? camera.rotation;
}
/** True while the camera looks from another side than the pictures are made for. */
export function isTurned(): boolean {
    return facing.w < 0.999999;
}
const right = new THREE.Vector3();
/** @returns The direction in degrees whose picture shows a thing that looks there, seen from where the camera is now */
export function turnDirection(degrees: number): number {
    if (!isTurned()) {
        return degrees;
    }
    // The right side of the screen is level in every view, so it only tells how far the camera has walked around.
    right.set(Math.SQRT1_2, 0, -Math.SQRT1_2).applyQuaternion(facing);
    const yaw = THREE.MathUtils.radToDeg(Math.atan2(-right.z, right.x)) - 45;
    return THREE.MathUtils.euclideanModulo(degrees - yaw, 360);
}
const upright = new THREE.Quaternion();
/** Puts a part of a picture that faces the viewer to a place in the space its parent would have without that. */
export function placeUpright(object: THREE.Object3D, x: number, y: number, z: number): void {
    object.position.set(x, y, z).applyQuaternion(upright.copy(facing).invert());
}
/**
 * Lets a picture that belongs to a thing face the viewer again after the camera has walked around it.
 * @param pivot What the picture turns around, in the space of the parent. The place of the object by default
 */
export function faceViewer(object: THREE.Object3D, pivot?: THREE.Vector3): void {
    if (object.quaternion.equals(facing)) {
        return;
    }
    object.quaternion.copy(facing);
    if (pivot) {
        object.position.copy(pivot).applyQuaternion(facing).negate().add(pivot);
    }
    object.updateMatrix();
    object.matrixWorldNeedsUpdate = true;
}
