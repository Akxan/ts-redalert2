import * as THREE from 'three';
import { landPoison } from '@/engine/vfx/terrain/paint/LandPoison';
import type { Lamps } from '../light/Lamps';
import type { Figure } from '../model/Figure';
/** The part of a person that he carries on his back, and where in it the light is, in units of the model. */
const PACK = 'gear';
const BEHIND = [-24, 2, 0] as const;
/** How far the light gets, world units, and that of a gun in the ground. */
const REACH = 105;
const GROUND_REACH = 260;
const place = new THREE.Vector3();
/** The tanks of somebody who carries radiation glow, and so does the muzzle of his gun when it is in the ground. */
export function lightTanks(figure: Figure, lamps: Lamps, charge: number, isDeployed: boolean): void {
    const part = figure.model.def.parts.findIndex(({ name }) => name === PACK), { lamp } = landPoison;
    if (part >= 0) {
        figure.pose.locate(part, BEHIND, place);
        place.multiplyScalar(figure.scale).applyQuaternion(figure.turn).add(figure.place);
        lamps.add(place.x, place.y, place.z, REACH, lamp, 2.2 * charge);
    }
    if (isDeployed && figure.locate('muzzle', place)) {
        lamps.add(place.x, place.y + 8, place.z, GROUND_REACH, lamp, 1.6 * charge);
    }
}
