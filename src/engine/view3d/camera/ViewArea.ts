import * as THREE from 'three';
/** The part of the world the camera sees, as a rectangle on the plane of the screen. */
export class ViewArea {
    readonly right = new THREE.Vector3();
    readonly up = new THREE.Vector3();
    /** Middle of the picture on the ground. */
    readonly focus = new THREE.Vector3();
    /** World units from the middle to the edges. */
    halfWidth = 0;
    halfHeight = 0;
    /** Is everything around a place below the shroud? */
    isDark?: (x: number, z: number, reach: number) => boolean;
    private x = 0;
    private y = 0;
    /** @param camera Its matrix has to be up to date */
    update(camera: THREE.OrthographicCamera, focus: THREE.Vector3): void {
        const { elements } = camera.matrixWorld;
        this.right.set(elements[0], elements[1], elements[2]);
        this.up.set(elements[4], elements[5], elements[6]);
        this.focus.copy(focus);
        this.halfWidth = (camera.right - camera.left) / 2 / camera.zoom;
        this.halfHeight = (camera.top - camera.bottom) / 2 / camera.zoom;
        this.x = camera.position.dot(this.right);
        this.y = camera.position.dot(this.up);
    }
    /** Can something of this size be seen? */
    isNear(place: Readonly<THREE.Vector3>, radius: number): boolean {
        return Math.abs(this.right.dot(place) - this.x) < this.halfWidth + radius &&
            Math.abs(this.up.dot(place) - this.y) < this.halfHeight + radius;
    }
}
