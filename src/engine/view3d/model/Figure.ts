import * as THREE from 'three';
import type { PlacedModel } from '@/engine/vfx/core/ModelPlaces';
import type { LoadedModel } from './ModelLibrary';
import { Pose } from './Pose';
/** One thing on the map that is drawn as a model. Change the fields at any time, the next frame shows them. */
export class Figure implements PlacedModel {
    /** Origin of the model in the world. */
    readonly place = new THREE.Vector3();
    readonly turn = new THREE.Quaternion();
    scale = 1;
    /** Name of another state of the model, empty = as it was built. States the model lacks look like that too. */
    state = '';
    /** Row of the owner's colour, see `PaletteTexture.team`. */
    team: number;
    /** All 0..1, and `rust` too. */
    soot = 0;
    mud = 0;
    /**
     * What the weather has left on it. Snow may be more than 1, then it hides what lies there. Below 0 it has as much
     * of snow and ice, or of water and dust, as everything that has always stood on the map.
     */
    snow = -1;
    ice = 0;
    wet = -1;
    dust = 0;
    /** How much of the poison of radiation is on it, 0..1: skin glows, on a hull lies fallout. Below 0 as much as there is around whatever stands still. */
    taint = 0;
    /** Radiation eats its flesh, see `withered`, or the leaves of a plant. */
    isWithering = false;
    isPlant = false;
    /** White flash 0..1. */
    flash = 0;
    /** Share that is built, 1 = finished. What is not built yet lies below the ground. */
    built = 1;
    hasPower = true;
    isVisible = true;
    /** An effect shows another model in its place. */
    isReplaced = false;
    /** Less than 1: one can look through it, without a shadow. */
    opacity = 1;
    /** Share of it that a fire has eaten, in holes that grow. Only pieces that were cut out of another model can have them. */
    eaten = 0;
    /** How much the hot places of such a piece glow, 0..1. */
    heat = 0;
    /** World units from its middle to its end where that is less than its model tells, as for a limb of a person. */
    reach?: number;
    /** What lies on it like paint, such as the marks of hits: models whose vertices belong to the parts of this one. */
    coats?: readonly LoadedModel[];
    /** Was the thing or its shadow in the picture in the last frame? */
    isInView = false;
    /** First part in the pose texture. */
    slot = -1;
    private ownPose?: Pose;
    private rusted = 0;
    private eatenAway = 0;
    /** @param id Number for the outline, 1..255 */
    constructor(readonly model: LoadedModel, readonly id: number, team: number) {
        this.team = team;
    }
    /** What withers does not rust: its share goes to the graphics card in the place of the rust, whoever counts that meanwhile. */
    get rust(): number {
        return this.isWithering ? this.eatenAway : this.rusted;
    }
    set rust(share: number) {
        this.rusted = share;
    }
    /** What radiation has eaten of it, 0..1. */
    get withered(): number {
        return this.eatenAway;
    }
    set withered(share: number) {
        this.isWithering = share > 0;
        this.eatenAway = share;
    }
    /** Parts that move on their own. Only ask for it if they do: figures without one share the pose at rest. */
    get pose(): Pose {
        return this.ownPose ??= new Pose(this.model.def);
    }
    get hasOwnPose(): boolean {
        return !!this.ownPose;
    }
    /** Turns the figure around the vertical axis. A unit with the angle 0 looks along +x, a quarter turn further along −z. */
    face(angle: number): void {
        this.turn.set(0, Math.sin(angle / 2), 0, Math.cos(angle / 2));
    }
    /** In radians around the vertical axis, see `face`. */
    get angle(): number {
        const { x, y, z, w } = this.turn;
        return Math.atan2(2 * (w * y - x * z), 1 - 2 * (y * y + z * z));
    }
    count(name: string): number {
        return this.model.def.points?.[name]?.at.length ?? 0;
    }
    /** Where a named point of the model is in the world right now. */
    locate(name: string, target: THREE.Vector3, number = 0): THREE.Vector3 | undefined {
        const point = this.model.def.points?.[name];
        if (!point) {
            return undefined;
        }
        const place = number % point.at.length;
        this.pose.locate(point.parts?.[place] ?? point.part, point.at[place], target);
        return target.multiplyScalar(this.scale).applyQuaternion(this.turn).add(this.place);
    }
}
