import * as THREE from 'three';
import type { PlacedModel } from '@/engine/vfx/core/ModelPlaces';
import type { Phase } from '../phase/Phase';
import type { IronShell } from './IronShell';
import type { ModelEntry } from './FigureField';
import type { LoadedModel } from './ModelLibrary';
import { addLean } from './cloth/addLean';
import { Pose } from './Pose';
/** While something is built: how far the blocks of each part have come, twelve numbers per part (see `SITE_VERTEX`). */
export interface FigureWork {
    readonly values: Float32Array;
    /** First part in the pose texture. */
    slot: number;
    needsUpload: boolean;
}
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
    /** 1 is as high as the wheels of a truck, see MOST_MUD. */
    mud = 0;
    /** More soot on one side: how much, 0..1, and the way along the ground to where the fire was, `Math.atan2(z, x)`. */
    seared = 0;
    searedFrom = 0;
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
    /** How far the bite of the dead has got in somebody, 0..1: pale skin, black veins, and at last he looks like one of them. */
    infection = 0;
    /** Radiation eats its flesh, see `withered`, or the leaves of a plant. */
    isWithering = false;
    isPlant = false;
    /** There is no flesh on it: the poison eats into its bones. */
    isBone = false;
    /** White flash 0..1. */
    flash = 0;
    /** Share that is built, 1 = finished. What is not built yet lies below the ground. */
    built = 1;
    /** Only of a building that goes up or comes down in blocks. `built` is below 0 then. */
    work?: FigureWork;
    hasPower = true;
    /** Swims, hovers or flies: no snow piles up at its feet. */
    isAfloat = false;
    isVisible = true;
    /** An effect shows another model in its place. */
    isReplaced = false;
    /** Less than 1: one can look through it, without a shadow. */
    opacity = 1;
    /** On its way through time it falls into cubes, as long as this is set. */
    phase?: Phase;
    /** Share of it that a fire has eaten, in holes that grow. Only pieces that were cut out of another model can have them. */
    eaten = 0;
    /** How much the hot places of such a piece glow, 0..1. */
    heat = 0;
    /** Share of crystals in the ore that a miner carries, 0..1. */
    gems = 0;
    /** World units from its middle to its end where that is less than its model tells, as for a limb of a person. */
    reach?: number;
    /** How the wind bends it, see `swayShader` for plants (the last number is above 0) and `Streamers` for flags, aerials and cables (below 0). */
    sway?: THREE.Vector4;
    /** What lies on it like paint, such as the marks of hits: models whose vertices belong to the parts of this one. */
    coats?: readonly LoadedModel[];
    /** Covers it as long as it is set. */
    iron?: IronShell;
    /** Has the last word on where its parts are, as long as it is set: for effects that know more about a building than its model. */
    guide?: (pose: Pose) => void;
    /** Was the thing or its shadow in the picture in the last frame? */
    isInView = false;
    /** First part in the pose texture. */
    slot = -1;
    /** What the field knows of its model, only for the field. */
    entry?: ModelEntry;
    private ownPose?: Pose;
    private rusted = 0;
    private eatenAway = 0;
    /**
     * @param model Can be changed for another one with the same parts, such as the same soldier without his helmet
     * @param id Number for the outline, 1..255
     */
    constructor(public model: LoadedModel, readonly id: number, team: number) {
        this.team = team;
    }
    /** What withers does not rust: its share goes to the graphics card in the place of the rust, whoever counts that meanwhile. So does the share of a bite. */
    get rust(): number {
        return this.isWithering ? this.eatenAway : this.isTurning ? this.infection : this.rusted;
    }
    /** He was bitten, and nothing worse covers that up. */
    get isTurning(): boolean {
        return this.infection > 0 && !this.isWithering && !(this.taint > 0);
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
        const height = target.y * this.scale;
        target.multiplyScalar(this.scale).applyQuaternion(this.turn).add(this.place);
        addLean(this, height, target);
        return target;
    }
    /** The same for any place on one of its parts. @param at Seen from the joint of the part, in the units of the model */
    locateOn(part: string, at: readonly number[], target: THREE.Vector3): THREE.Vector3 | undefined {
        const index = this.pose.part(part);
        if (index < 0) {
            return undefined;
        }
        this.pose.locate(index, at, target);
        return target.multiplyScalar(this.scale).applyQuaternion(this.turn).add(this.place);
    }
}
