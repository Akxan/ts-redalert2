import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import type { ClipDef } from "@/engine/view3d/model/ModelPack";
import { Limb } from "../figureCutter";
import { mix, multiply, rotate, type Numbers } from "./turns";
/** Numbers per part in a set of frames: its place x, y, z, then its turn as a quaternion. */
export const FRAME = 7;
/** How somebody holds himself: the turn of every part compared to its parent, and the shift of the whole body. */
export interface Bearing {
    readonly turns: Float32Array;
    readonly shift: Float32Array;
}
/** The limbs are named by their side in the picture from the front, so his right arm is the one to the left. */
const LIMB_PARTS: Record<Limb, readonly string[]> = {
    [Limb.Head]: ["head", "neck"],
    [Limb.LeftArm]: ["armR", "thighFR"],
    [Limb.RightArm]: ["armL", "thighFL"],
    [Limb.LeftLeg]: ["thighR", "thighRR"],
    [Limb.RightLeg]: ["thighL", "thighRL"],
    [Limb.Torso]: ["chest", "front"],
};
/** The middle of a body, by which one says where it lies. */
const CORE = ["hips", "chest", "rear", "front"];
/** What a body does that lacks a movement. */
const INSTEAD: Record<string, string> = {
    Guard: "Ready", Cheer: "Ready", Panic: "Walk", Down: "Ready", Prone: "Ready", Crawl: "Walk", Tread: "Swim", Swim: "Walk", Tumble: "Ready",
    Die1_2: "Die1", Die1_3: "Die1", Die2: "Die1", Die2_2: "Die2", Die3: "Die1", Die4: "Die1", Die5: "Die1", WetDie1: "Die1", WetDie2: "Die1",
};
/** Falls that end on the ground. */
const FALLS = ["Die1", "Die1_2", "Die1_3", "Die2", "Die2_2", "Die3", "Die4"];
/** Nobody lies whose middle is still this high, in units of the model. */
const LYING = 26;
/** Whoever only falls over does not rise higher than this above where he stood. */
const LIFTED = 9;
/** Steps in which the way from upright to flat is divided. */
const STEPS = 16;
/** A way to fall over, and how the body lies in the end. */
export interface Fall {
    readonly clip: ClipDef;
    /** Direction from the hips to the head compared to the one he looked to, radians like those of `Figure.face()`. */
    readonly head: number;
    readonly isOnBack: boolean;
    /** He stays on the ground meanwhile, nothing throws him. */
    readonly isTipping: boolean;
    /** Number of the pose in which he has tipped over by so many steps, from the last time he was upright on. */
    readonly poses: Float32Array;
}
/** Number of the pose after a share of the way from upright to flat. */
export function findPose({ poses }: Fall, share: number): number {
    const at = Math.min(1, Math.max(0, share)) * STEPS, step = Math.min(STEPS - 1, Math.floor(at));
    return poses[step] + (poses[step + 1] - poses[step]) * (at - step);
}
/** What there is to know about the body of a model: its parts, how they hang together, and its movements. */
export class Skeleton {
    readonly count: number;
    readonly names: readonly string[];
    readonly parents: Int8Array;
    readonly pivots: Float32Array;
    /** Parts that make up the middle. */
    readonly core: readonly number[];
    /** Goes upright on two legs. */
    readonly isHuman: boolean;
    private ownFalls?: Fall[];
    constructor(readonly model: LoadedModel) {
        const { parts } = model.def;
        this.count = parts.length;
        this.names = parts.map(({ name }) => name);
        this.parents = Int8Array.from(parts, ({ parent }) => parent);
        this.pivots = Float32Array.from(parts.flatMap(({ pivot }) => pivot));
        const core = CORE.map((name) => this.find(name)).filter((part) => part >= 0);
        this.core = core.length ? core : [0];
        this.isHuman = this.find("chest") >= 0 && this.find("armL") >= 0;
    }
    /** Number of a part, -1 if there is none of this name. */
    find(name: string): number {
        return this.names.indexOf(name);
    }
    /** A limb with everything that hangs on it. */
    partsOf(limb: Limb): number[] {
        const first = LIMB_PARTS[limb].map((name) => this.find(name)).filter((part) => part >= 0);
        return this.names.flatMap((_, part) => first.some((other) => this.hangsOn(part, other)) ? part : []);
    }
    /** Is a part the other one, or does it move along with it? */
    hangsOn(part: number, other: number): boolean {
        for (let at = part; at >= 0; at = this.parents[at]) {
            if (at === other) {
                return true;
            }
        }
        return false;
    }
    clip(name: string): ClipDef | undefined {
        for (let wanted: string | undefined = name, i = 0; wanted && i < 4; wanted = INSTEAD[wanted], i++) {
            const clip = this.model.clip(wanted);
            if (clip) {
                return clip;
            }
        }
        return this.model.clip("Ready") ?? this.model.clip("Swim");
    }
    /** All ways to fall over that leave him on the ground. */
    get falls(): readonly Fall[] {
        return this.ownFalls ??= this.readFalls();
    }
    createBearing(): Bearing {
        const turns = new Float32Array(this.count * 4);
        for (let i = 3; i < turns.length; i += 4) {
            turns[i] = 1;
        }
        return { turns, shift: new Float32Array(3) };
    }
    createFrames(): Float32Array {
        return new Float32Array(this.count * FRAME);
    }
    /** @param at Number of the pose within the clip. Between two of them the body moves on smoothly. */
    read({ frames, loop }: ClipDef, at: number, { turns, shift }: Bearing): void {
        const count = frames.length;
        const place = loop ? ((at % count) + count) % count : Math.min(count - 1, Math.max(0, at));
        const first = Math.floor(place) % count, share = place - Math.floor(place);
        const from = frames[first], to = frames[loop ? (first + 1) % count : Math.min(count - 1, first + 1)];
        for (let i = 0; i < 3; i++) {
            shift[i] = from[i] + (to[i] - from[i]) * share;
        }
        for (let i = 0; i < this.count; i++) {
            mix(from, 3 + i * 4, to, 3 + i * 4, share, turns, i * 4);
        }
    }
    /**
     * Where all parts are.
     * @param root Turn of the whole body about a place
     * @param about This place in the body, @param to and where it comes to lie
     */
    place({ turns, shift }: Bearing, root: Numbers, about: Numbers, to: Numbers, frames: Float32Array): void {
        const { parents, pivots, count } = this;
        for (let i = 0; i < count; i++) {
            const parent = parents[i], at = i * FRAME, x = pivots[i * 3], y = pivots[i * 3 + 1], z = pivots[i * 3 + 2];
            if (parent < 0) {
                rotate(root, 0, x + shift[0] - about[0], y + shift[1] - about[1], z + shift[2] - about[2], frames, at);
                multiply(root, 0, turns, i * 4, frames, at + 3);
                frames[at] += to[0];
                frames[at + 1] += to[1];
                frames[at + 2] += to[2];
                continue;
            }
            const from = parent * FRAME;
            rotate(frames, from + 3, x, y, z, frames, at);
            multiply(frames, from + 3, turns, i * 4, frames, at + 3);
            frames[at] += frames[from];
            frames[at + 1] += frames[from + 1];
            frames[at + 2] += frames[from + 2];
        }
    }
    /**
     * How a body lies or flies.
     * @param head Vector from the hips to the head
     * @returns Whether his breast points down
     */
    readPosture(frames: Float32Array, head: Numbers): boolean {
        const low = this.core[0] * FRAME, high = Math.max(this.find("head"), this.core[this.core.length - 1]) * FRAME;
        // The breast looks along x as long as somebody stands.
        rotate(frames, this.core[this.core.length - 1] * FRAME + 3, 1, 0, 0, head, 0);
        const breast = head[1];
        for (let i = 0; i < 3; i++) {
            head[i] = frames[high + i] - frames[low + i];
        }
        return breast < 0;
    }
    /** Middle of the body in a set of frames. */
    findMiddle(frames: Float32Array, target: Numbers): void {
        target[0] = target[1] = target[2] = 0;
        for (const part of this.core) {
            for (let i = 0; i < 3; i++) {
                target[i] += frames[part * FRAME + i] / this.core.length;
            }
        }
    }
    private readFalls(): Fall[] {
        const bearing = this.createBearing(), frames = this.createFrames(), axis = [0, 0, 0];
        const [low, high] = [this.core[0], this.find("head")].map((part) => part * FRAME), trunk = this.core[this.core.length - 1] * FRAME + 3;
        return FALLS.flatMap((name) => {
            const clip = this.model.clip(name);
            if (!clip || high < 0) {
                return [];
            }
            let top = 0;
            const leans = clip.frames.map((_, i) => {
                this.read(clip, i, bearing);
                this.place(bearing, [0, 0, 0, 1], [0, 0, 0], [0, 0, 0], frames);
                top = Math.max(top, frames[low + 1]);
                rotate(frames, trunk, 0, 1, 0, axis, 0);
                return Math.acos(Math.min(1, Math.max(-1, axis[1])));
            });
            // The breast looks along x as long as somebody stands.
            rotate(frames, trunk, 1, 0, 0, axis, 0);
            const head = Math.atan2(frames[low + 2] - frames[high + 2], frames[high] - frames[low]);
            return frames[low + 1] < LYING && frames[high + 1] < LYING && frames[low + 1] > -LYING
                ? [{ clip, head, isOnBack: axis[1] > 0, isTipping: top < this.pivots[low / FRAME * 3 + 1] + LIFTED, poses: findPoses(leans) }] : [];
        });
    }
}
/** @param leans Radians from the vertical in every pose */
function findPoses(leans: readonly number[]): Float32Array {
    const poses = new Float32Array(STEPS + 1);
    let pose = leans.length - 1, lean = leans[pose];
    for (let step = STEPS; step >= 0; step--) {
        const wanted = leans[leans.length - 1] * step / STEPS;
        // Backwards from the end, so that only the last time counts that he leans over.
        for (let next = Math.ceil(pose) - 1; lean > wanted && next >= 0; next--) {
            if (leans[next] < lean) {
                const share = Math.min(1, (lean - wanted) / (lean - leans[next]));
                pose += (next - pose) * share;
                lean += (leans[next] - lean) * share;
            }
            else if (leans[next] > lean + SWAYING) {
                break;
            }
        }
        poses[step] = pose;
    }
    return poses;
}
/** Radians: whoever leaned over by more than this before he fell stood up again. */
const SWAYING = 0.35;
const skeletons = new WeakMap<LoadedModel, Skeleton>();
export function getSkeleton(model: LoadedModel): Skeleton {
    let skeleton = skeletons.get(model);
    if (!skeleton) {
        skeletons.set(model, skeleton = new Skeleton(model));
    }
    return skeleton;
}
