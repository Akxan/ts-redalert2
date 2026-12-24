import * as THREE from 'three';
/** World units by which a whole box has to be inside or outside, so that no rounding can say something else of one of the things in it. */
const SLACK = 1;
/** How much of something can be seen. */
export enum Sight {
    None,
    /** Maybe not all of it. */
    Part,
    All,
}
/** The part of the world the camera sees, as a rectangle on the plane of the screen. */
export class ViewArea {
    readonly right = new THREE.Vector3();
    readonly up = new THREE.Vector3();
    /** Middle of the picture on the ground. */
    readonly focus = new THREE.Vector3();
    /** World units from the middle to the edges. */
    halfWidth = 0;
    halfHeight = 0;
    /** Another number after every update that has changed what can be seen. */
    version = 0;
    private x = 0;
    private y = 0;
    private readonly last = { right: new THREE.Vector3(), up: new THREE.Vector3(), halfWidth: 0, halfHeight: 0, x: 0, y: 0 };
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
        const { last } = this;
        if (last.x !== this.x || last.y !== this.y || last.halfWidth !== this.halfWidth || last.halfHeight !== this.halfHeight ||
            !last.right.equals(this.right) || !last.up.equals(this.up)) {
            last.x = this.x;
            last.y = this.y;
            last.halfWidth = this.halfWidth;
            last.halfHeight = this.halfHeight;
            last.right.copy(this.right);
            last.up.copy(this.up);
            this.version++;
        }
    }
    /** Can something of this size be seen? */
    isNear(place: Readonly<THREE.Vector3Like>, radius: number): boolean {
        return Math.abs(this.right.dot(place) - this.x) < this.halfWidth + radius &&
            Math.abs(this.up.dot(place) - this.y) < this.halfHeight + radius;
    }
    /**
     * The same for many things at once, whose middles all lie in one box that stands upright.
     * @param place Middle of the box
     * @param radius Size of the largest of them
     * @returns All or None only if `isNear` says the same of every one
     */
    look(place: Readonly<THREE.Vector3Like>, halfEdge: number, halfHeight: number, radius: number): Sight {
        const { right, up } = this;
        const across = Math.abs(right.dot(place) - this.x), wide = (Math.abs(right.x) + Math.abs(right.z)) * halfEdge + Math.abs(right.y) * halfHeight;
        const above = Math.abs(up.dot(place) - this.y), tall = (Math.abs(up.x) + Math.abs(up.z)) * halfEdge + Math.abs(up.y) * halfHeight;
        if (across - wide > this.halfWidth + radius + SLACK || above - tall > this.halfHeight + radius + SLACK) {
            return Sight.None;
        }
        return across + wide < this.halfWidth - SLACK && above + tall < this.halfHeight - SLACK ? Sight.All : Sight.Part;
    }
}
