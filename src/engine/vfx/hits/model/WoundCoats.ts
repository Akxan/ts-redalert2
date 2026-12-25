import type { Figure } from "@/engine/view3d/model/Figure";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { POSITION_STEP } from "@/engine/view3d/model/ModelPack";
import { getSurface } from "@/engine/view3d/model/ModelSurface";
import type { ModelPlaces } from "../../core/ModelPlaces";
import { DRYING_SECONDS } from "../body/Wounds";
import { MarkKind, type HitMark } from "../HitState";
import { createCoat, cutMark } from "./coats";
import type { MarkPicture } from "./MarkPicture";
import { Stage } from "./markPainters";
const DIRECTIONS = 8;
/** How far above the point for wounds somebody is hit, as a share of his height: in the belly and in the chest. */
const HEIGHTS = [-0.11, 0.02];
/** World units above the ground from which on it is the chest. */
const CHEST = 89;
/** Share of the height at which the bodies are that have no such point. */
const MIDDLE = 0.6;
const KINDS = [MarkKind.Blood, MarkKind.Graze, MarkKind.Pit, MarkKind.Scorch] as const;
/** After the heights come the parts of the model: wounds on the head, on arms and legs. */
const PARTS = 32;
const ZONES = HEIGHTS.length + PARTS;
/** Every so many directions there is a wound on them, and how large it is compared to one on the body. */
const TURNS = 2;
const LIMB_SIZE = 0.6;
const HEAD_SIZE = 0.5;
const HEAD = /^head$/;
const STAGES = [Stage.Cold, Stage.Warm] as const;
/** A weapon does not bleed. */
const WEAPON = /^weapon$/;
/** New wounds that are cut out per frame. */
const PER_FRAME = 2;
/** World units from the middle of a body from which it is looked at. */
const FAR = 200;
/** Wounds on the models of people and animals. All who have the same one share it, so that many of them take few draw calls. */
export class WoundCoats {
    /** By the parts of a model, which it shares with the one without its helmet, and by number of the wound. Undefined where there is no body. */
    private readonly coats = new Map<object, Map<number, LoadedModel | undefined>>();
    private readonly shown = new WeakMap<Figure, number>();
    /** The model that somebody had then. */
    private readonly worn = new WeakMap<Figure, LoadedModel>();
    /** Wounds are where the blow has hit, also on arms, legs and the head. Otherwise all of them are on the body. */
    isFine = true;
    private version = -1;
    private left = 0;
    /** There was no time in this frame for the last wounds that were asked for. */
    isLate = false;
    constructor(private readonly models: ModelPlaces, private readonly picture: MarkPicture) { }
    /** Call it once per frame. */
    begin(): void {
        const { models, coats } = this;
        this.left = PER_FRAME;
        if (models.version !== this.version) {
            // The view that has shown them is gone.
            this.version = models.version;
            coats.clear();
        }
    }
    /** Shows the wounds of somebody as soon as there is time for it. They stay on the figure when he dies. */
    show(figure: Figure, marks: readonly HitMark[], now: number): void {
        const { model } = figure, { parts } = model.def;
        let content = 1;
        for (const mark of marks) {
            content = (Math.imul(content, 131) + this.describe(mark, now, model) + 1) | 0;
        }
        this.isLate = false;
        if (this.shown.get(figure) === content && this.worn.get(figure) === model) {
            return;
        }
        this.isLate = true;
        if (!this.picture.isReady) {
            return;
        }
        let known = this.coats.get(parts);
        if (!known) {
            this.coats.set(parts, (known = new Map()));
        }
        const coats = new Set<LoadedModel>();
        for (const mark of marks) {
            const wound = this.describe(mark, now, model);
            if (!known.has(wound)) {
                if (!this.left) {
                    return;
                }
                this.left--;
                known.set(wound, this.cut(model, wound));
            }
            const coat = known.get(wound);
            if (coat) {
                coats.add(coat);
            }
        }
        figure.coats = coats.size ? [...coats] : undefined;
        this.shown.set(figure, content);
        this.worn.set(figure, model);
        this.isLate = false;
    }
    hide(figure: Figure): void {
        this.isLate = false;
        figure.coats = undefined;
        this.shown.delete(figure);
    }
    dispose(): void {
        this.coats.forEach((known) => known.forEach((coat) => coat && this.models.forget(coat)));
        this.coats.clear();
    }
    private cut(model: LoadedModel, wound: number): LoadedModel | undefined {
        const { def: { parts } } = model, surface = getSurface(model, "", this.models.isSimple), [min, max] = surface.bulk, tall = max.y - min.y;
        const direction = wound % DIRECTIONS, zone = Math.floor(wound / DIRECTIONS) % ZONES, rest = Math.floor(wound / (DIRECTIONS * ZONES)) % (KINDS.length * STAGES.length);
        const look = this.picture.find(KINDS[rest % KINDS.length], "flesh")!, stage = STAGES[Math.floor(rest / KINDS.length)];
        const angle = (direction / DIRECTIONS) * Math.PI * 2, x = Math.cos(angle), z = Math.sin(angle), limb = zone - HEIGHTS.length, isLimb = limb >= 0;
        const middle = isLimb ? findMiddle(model, limb) : { x: 0, y: (surface.locate("wound")?.y ?? min.y + tall * MIDDLE) + tall * HEIGHTS[zone], z: 0 };
        // The blood on an arm does not reach the body beside it, but it runs on to the next joint.
        const isSolid = isLimb ? (part: number) => part === limb : (part: number) => !WEAPON.test(parts[part].name);
        const isNear = isLimb ? (part: number) => part === limb || (parts[part].parent === limb && !WEAPON.test(parts[part].name)) : isSolid;
        const spot = middle && surface.cast({ x: middle.x + x * FAR, y: middle.y, z: middle.z + z * FAR }, { x: -x, y: 0, z: -z }, { isSolid });
        const patch = spot && cutMark(surface, { ...spot, nx: x, ny: 0, nz: z }, look, !isLimb ? 1 : HEAD.test(parts[limb].name) ? HEAD_SIZE : LIMB_SIZE, 0, isNear);
        return patch && createCoat(model, this.picture.texture, [{ patch, area: look.areas[wound % look.areas.length][look.glows ? stage : Stage.Cold] }]);
    }
    /** The number of a wound: from which side, where, how bad, whether it is fresh, and on a head whether that has a helmet on it. */
    private describe({ kind, nx, nz, y, piece, born }: HitMark, now: number, { def: { parts }, source }: LoadedModel): number {
        const isLimb = this.isFine && piece !== undefined && piece < parts.length, steps = isLimb ? DIRECTIONS / TURNS : DIRECTIONS;
        const direction = ((Math.round((Math.atan2(nz, nx) / (Math.PI * 2)) * steps) + steps) % steps) * (DIRECTIONS / steps);
        const isFresh = kind !== MarkKind.Blood && kind !== MarkKind.Scorch && now - born < DRYING_SECONDS, isBare = isLimb && !!source.twin && HEAD.test(parts[piece].name);
        const zone = isLimb ? HEIGHTS.length + piece : y > CHEST ? 1 : 0, look = KINDS.indexOf(kind as (typeof KINDS)[number]) + KINDS.length * (isFresh ? 1 : 0);
        return direction + DIRECTIONS * (zone + ZONES * (look + KINDS.length * STAGES.length * (isBare ? 1 : 0)));
    }
}
/** The middle of a part, everything at rest. Undefined if there is nothing of it to be seen. */
function findMiddle({ def: { parts }, source: { attributes: { position, aPart }, index }, range }: LoadedModel, part: number): { x: number; y: number; z: number } | undefined {
    const [first, count] = range("", "detail"), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], origin = [0, 0, 0];
    for (let i = first; i < first + count; i++) {
        const vertex = index.array[i] * 4;
        if (aPart.array[vertex] === part) {
            for (let axis = 0; axis < 3; axis++) {
                min[axis] = Math.min(min[axis], position.array[vertex + axis] * POSITION_STEP);
                max[axis] = Math.max(max[axis], position.array[vertex + axis] * POSITION_STEP);
            }
        }
    }
    for (let at = part; at >= 0; at = parts[at].parent) {
        parts[at].pivot.forEach((way, axis) => (origin[axis] += way));
    }
    const [x, y, z] = origin.map((from, axis) => from + (min[axis] + max[axis]) / 2);
    return Number.isFinite(x) ? { x, y, z } : undefined;
}
