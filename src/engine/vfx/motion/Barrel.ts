import * as THREE from "three";
/** How far a gun goes up and down against its hull, in radians, and how fast its crew turns the wheel, per second. */
const HIGHEST = 0.42;
const LOWEST = -0.1;
const SPEED = 0.9;
/** A lean that nobody corrects. */
const SLACK = 0.06;
/**
 * The barrel on a turret. Its crew keeps it level while the hull leans: it neither digs into the
 * water and the wall of a crater when the nose goes down, nor does it point to the sky on the way out.
 */
export class Barrel {
    /** Radians that the muzzle is raised. */
    private lift = 0;
    /** Its rear end, where it hangs in the turret. */
    private readonly hingeY: number = 0;
    private readonly hingeZ: number = 0;
    /** @param node Its muzzle points towards the negative z axis */
    constructor(private readonly node: THREE.Object3D) {
        const box = measure(node);
        if (!box.isEmpty()) {
            this.hingeY = ((box.min.y + box.max.y) / 2) * node.scale.y;
            this.hingeZ = box.max.z * node.scale.z;
        }
    }
    get isLevel(): boolean {
        return this.lift === 0;
    }
    /** False while its crew turns the wheel. */
    isSteady = true;
    /** @param lean Radians that the hull leans down towards the muzzle */
    level(lean: number, dt: number): void {
        const goal = Math.min(HIGHEST, Math.max(LOWEST, lean - Math.min(SLACK, Math.max(-SLACK, lean))));
        const way = SPEED * dt;
        this.isSteady = Math.abs(goal - this.lift) <= way;
        this.lift = this.isSteady ? goal : this.lift + Math.sign(goal - this.lift) * way;
    }
    /**
     * @param angle Direction on the hull in radians, to the left
     * @param slide World units that a shot has thrown it back
     */
    place(angle: number, slide: number): void {
        const { node, lift, hingeY, hingeZ } = this;
        const sin = Math.sin(lift);
        const cos = Math.cos(lift);
        const back = hingeZ * (1 - cos) - hingeY * sin + slide * cos;
        node.position.set(Math.sin(angle) * back, hingeY * (1 - cos) + (hingeZ - slide) * sin, Math.cos(angle) * back);
        node.rotation.set(lift, angle, 0, "YXZ");
        node.updateMatrix();
    }
    reset(): void {
        this.lift = 0;
    }
}
function measure(node: THREE.Object3D): THREE.Box3 {
    const box = new THREE.Box3();
    for (const child of node.children) {
        const { geometry } = child as THREE.Mesh;
        const part = measure(child);
        if (geometry) {
            geometry.boundingBox ?? geometry.computeBoundingBox();
            part.union(geometry.boundingBox!);
        }
        box.union(part.applyMatrix4(child.matrix));
    }
    return box;
}
