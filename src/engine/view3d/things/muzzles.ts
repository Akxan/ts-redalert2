import * as THREE from 'three';
import type { Figure } from '../model/Figure';
/** Each of them belongs to a turret of its own, or to a second gun. */
const BARRELS = ['muzzle', 'muzzle1', 'muzzle2', 'muzzle3'];
const RAILS = ['missile'];
/** World units. The match knows the pictures, whose barrels are shorter. What fires further away from a barrel of the model is something else. */
const MOST_ASIDE = 150;
/** Windows look to somebody if they are at least this share as far on his side as the one that is furthest there. */
const FACING_SHARE = 0.6;
const place = new THREE.Vector3();
/**
 * Finds the end of the barrel that fires.
 * @param muzzle Where the match has it, or rather its picture
 * @param isMissile It leaves a launcher or a wing, if the model has such a thing
 * @param reach World units that the barrel may be away
 */
export function findMuzzle(figure: Figure, muzzle: Readonly<THREE.Vector3Like>, isMissile: boolean, reach = getReach(figure)): THREE.Vector3 | undefined {
    const { points = {} } = figure.model.def;
    let nearest: THREE.Vector3 | undefined;
    for (const name of isMissile && points.missile ? RAILS : BARRELS) {
        const point = points[name];
        for (let i = 0; point && i < point.at.length; i++) {
            const distance = figure.pose.isShown(point.parts?.[i] ?? point.part) ? figure.locate(name, place, i)!.distanceTo(muzzle) : Infinity;
            if (distance < reach) {
                reach = distance;
                nearest = (nearest ?? new THREE.Vector3()).copy(place);
            }
        }
    }
    return nearest;
}
/**
 * Finds a window out of which somebody in a house fires.
 * @param chance 0 to 1, tells which of those on the side of his target it is
 */
export function findWindow(figure: Figure, target: Readonly<THREE.Vector3Like>, chance: number): THREE.Vector3 | undefined {
    const [left, , back, right, , front] = figure.model.def.bounds;
    place.set((left + right) / 2, 0, (back + front) / 2).multiplyScalar(figure.scale).applyQuaternion(figure.turn).add(figure.place);
    const { x, z } = place, dx = target.x - x, dz = target.z - z;
    const windows = Array.from({ length: figure.count('window') }, (_, i) => figure.locate('window', new THREE.Vector3(), i)!);
    const ways = windows.map((window) => (window.x - x) * dx + (window.z - z) * dz), least = Math.max(0, ...ways) * FACING_SHARE;
    const facing = windows.filter((_, i) => ways[i] > least);
    return facing[Math.floor(chance * facing.length)];
}
/** On a ship everything is further apart. */
function getReach({ model: { def: { bounds } }, scale }: Figure): number {
    return Math.max(MOST_ASIDE, (bounds[3] - bounds[0]) / 2 * scale);
}
