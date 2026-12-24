import * as THREE from 'three';
import type { PlacedModel } from '@/engine/vfx/core/ModelPlaces';
import type { LoadedModel } from './ModelLibrary';
import { Pose } from './Pose';
import { WatchedPlace } from './WatchedPlace';
/** How a figure looks at first, see the fields of these names. */
const NUMBERS = { scale: 1, team: 0, rust: 0, soot: 0, mud: 0, snow: -1, ice: 0, wet: -1, dust: 0, flash: 0, built: 1, opacity: 1, eaten: 0, heat: 0 };
const MARKS = { state: '', hasPower: true, isVisible: true, isReplaced: false, reach: undefined as unknown, coats: undefined as unknown };
/** One thing on the map that is drawn as a model. Change the fields at any time, the next frame shows them: it says by itself that it has changed. */
export class Figure implements PlacedModel {
    /** Has it changed since it was shown? Then it is on the list of those that have. */
    isTouched = false;
    /** Only needed when something has changed that it cannot know of. */
    readonly touch = (): void => {
        if (!this.isTouched) {
            this.isTouched = true;
            this.touched?.push(this);
        }
    };
    protected readonly numbers = Float64Array.from(Object.values(NUMBERS));
    protected readonly marks: unknown[] = Object.values(MARKS);
    /** Origin of the model in the world. */
    readonly place: THREE.Vector3 = new WatchedPlace(this.touch);
    readonly turn = new THREE.Quaternion()._onChange(() => this.handleTurn());
    /** The rotation it had when it was turned last: three.js also tells of one that changes nothing. */
    private readonly lastTurn = [0, 0, 0, 1];
    declare scale: number;
    /** Name of another state of the model, empty = as it was built. States the model lacks look like that too. */
    declare state: string;
    /** Row of the owner's colour, see `PaletteTexture.team`. */
    declare team: number;
    /** All 0..1. */
    declare rust: number;
    declare soot: number;
    declare mud: number;
    /**
     * What the weather has left on it. Snow may be more than 1, then it hides what lies there. Below 0 it has as much
     * of snow and ice, or of water and dust, as everything that has always stood on the map.
     */
    declare snow: number;
    declare ice: number;
    declare wet: number;
    declare dust: number;
    /** White flash 0..1. */
    declare flash: number;
    /** Share that is built, 1 = finished. What is not built yet lies below the ground. */
    declare built: number;
    declare hasPower: boolean;
    declare isVisible: boolean;
    /** An effect shows another model in its place. */
    declare isReplaced: boolean;
    /** Less than 1: one can look through it, without a shadow. */
    declare opacity: number;
    /** Share of it that a fire has eaten, in holes that grow. Only pieces that were cut out of another model can have them. */
    declare eaten: number;
    /** How much the hot places of such a piece glow, 0..1. */
    declare heat: number;
    /** World units from its middle to its end where that is less than its model tells, as for a limb of a person. */
    declare reach?: number;
    /** What lies on it like paint, such as the marks of hits: models whose vertices belong to the parts of this one. */
    declare coats?: readonly LoadedModel[];
    /** Was the thing or its shadow in the picture in the last frame? */
    isInView = false;
    /** First part in the pose texture. */
    slot = -1;
    private ownPose?: Pose;
    /**
     * @param id Number for the outline, 1..255
     * @param touched It puts itself on this list when it has changed, and at the beginning
     */
    constructor(readonly model: LoadedModel, readonly id: number, team: number, private readonly touched?: Figure[]) {
        this.team = team;
        this.touch();
    }
    /** Parts that move on their own. Only ask for it if they do: figures without one share the pose at rest. */
    get pose(): Pose {
        if (!this.ownPose) {
            this.ownPose = new Pose(this.model.def);
            this.ownPose.onChange = this.touch;
            this.touch();
        }
        return this.ownPose;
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
    private handleTurn(): void {
        const { lastTurn: last, turn: { x, y, z, w } } = this;
        if (x !== last[0] || y !== last[1] || z !== last[2] || w !== last[3]) {
            last[0] = x;
            last[1] = y;
            last[2] = z;
            last[3] = w;
            this.touch();
        }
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
interface Watched {
    numbers: Float64Array;
    marks: unknown[];
    touch(): void;
}
Object.keys(NUMBERS).forEach((name, i) => Object.defineProperty(Figure.prototype, name, {
    get(this: Watched) {
        return this.numbers[i];
    },
    set(this: Watched, value: number) {
        if (value !== this.numbers[i]) {
            this.numbers[i] = value;
            this.touch();
        }
    },
}));
Object.keys(MARKS).forEach((name, i) => Object.defineProperty(Figure.prototype, name, {
    get(this: Watched) {
        return this.marks[i];
    },
    set(this: Watched, value: unknown) {
        if (value !== this.marks[i]) {
            this.marks[i] = value;
            this.touch();
        }
    },
}));
