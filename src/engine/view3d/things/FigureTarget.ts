import * as THREE from 'three';
import type { Figure } from '../model/Figure';
import { getSurface } from '../model/ModelSurface';
const from = new THREE.Vector3();
const way = new THREE.Vector3();
const back = new THREE.Quaternion();
const sphere = new THREE.Sphere();
/** What the mouse meets of a thing: the shape of its model as it is shown right now. Has to hang on the picture that it stands for. */
export class FigureTarget extends THREE.Object3D {
    /** @param find Undefined while the thing has no model */
    constructor(private readonly find: () => Figure | undefined) {
        super();
        this.matrixAutoUpdate = false;
    }
    /** For vehicles and aircraft: they can still be met in the square around their middle too, small ones would be hard to hit. */
    hangOn(drawn: any, isModel: boolean): void {
        isModel ? drawn.get3DObject().add(this) : this.removeFromParent();
        drawn.modelTarget = isModel ? this : undefined;
    }
    override raycast({ ray }: THREE.Raycaster, meetings: THREE.Intersection[]): void {
        const figure = this.find();
        if (!figure?.isInView || !ray.intersectsSphere(surround(figure))) {
            return;
        }
        const { model, state, place, turn, scale } = figure, surface = getSurface(model, state, true);
        back.copy(turn).invert();
        from.copy(ray.origin).sub(place).applyQuaternion(back).divideScalar(scale);
        way.copy(ray.direction).applyQuaternion(back);
        const matrices = figure.hasOwnPose ? figure.pose.matrices : undefined, spot = surface.cast(from, way, { matrices });
        if (spot) {
            const point = new THREE.Vector3();
            matrices ? surface.follow(spot, matrices, point) : point.copy(spot);
            point.multiplyScalar(scale).applyQuaternion(turn).add(place);
            meetings.push({ distance: ray.origin.distanceTo(point), point, object: this });
        }
    }
}
/** Holds all of it, however its parts are turned. */
function surround({ model: { def: { bounds: [x0, y0, z0, x1, y1, z1] } }, place, scale }: Figure): THREE.Sphere {
    const reach = Math.hypot(Math.max(-x0, x1), Math.max(-y0, y1), Math.max(-z0, z1));
    sphere.center.copy(place);
    sphere.radius = reach * scale * 1.2;
    return sphere;
}
