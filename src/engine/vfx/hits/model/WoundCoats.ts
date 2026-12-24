import type { Figure } from "@/engine/view3d/model/Figure";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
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
const KINDS = [MarkKind.Blood, MarkKind.Graze, MarkKind.Pit] as const;
const STAGES = [Stage.Cold, Stage.Warm] as const;
/** A weapon does not bleed. */
const WEAPON = /^weapon$/;
/** New wounds that are cut out per frame. */
const PER_FRAME = 2;
/** World units from the middle of a body from which it is looked at. */
const FAR = 200;
/** Wounds on the models of people and animals. All who have the same one share it, so that many of them take few draw calls. */
export class WoundCoats {
    /** By model and number of the wound. Undefined where there is no body. */
    private readonly coats = new Map<LoadedModel, Map<number, LoadedModel | undefined>>();
    private readonly shown = new WeakMap<Figure, number>();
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
        let content = 1;
        for (const mark of marks) {
            content = (Math.imul(content, 131) + describe(mark, now) + 1) | 0;
        }
        this.isLate = false;
        if (this.shown.get(figure) === content) {
            return;
        }
        this.isLate = true;
        if (!this.picture.isReady) {
            return;
        }
        let known = this.coats.get(figure.model);
        if (!known) {
            this.coats.set(figure.model, (known = new Map()));
        }
        const coats = new Set<LoadedModel>();
        for (const mark of marks) {
            const wound = describe(mark, now);
            if (!known.has(wound)) {
                if (!this.left) {
                    return;
                }
                this.left--;
                known.set(wound, this.cut(figure.model, wound));
            }
            const coat = known.get(wound);
            if (coat) {
                coats.add(coat);
            }
        }
        figure.coats = coats.size ? [...coats] : undefined;
        this.shown.set(figure, content);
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
        const isBody = (part: number) => !WEAPON.test(parts[part].name), middle = surface.locate("wound")?.y ?? min.y + tall * MIDDLE;
        const direction = wound % DIRECTIONS, height = Math.floor(wound / DIRECTIONS) % HEIGHTS.length, rest = Math.floor(wound / (DIRECTIONS * HEIGHTS.length));
        const look = this.picture.find(KINDS[rest % KINDS.length], "flesh")!, stage = STAGES[Math.floor(rest / KINDS.length)];
        const angle = (direction / DIRECTIONS) * Math.PI * 2, x = Math.cos(angle), z = Math.sin(angle);
        const spot = surface.cast({ x: x * FAR, y: middle + tall * HEIGHTS[height], z: z * FAR }, { x: -x, y: 0, z: -z }, { isSolid: isBody });
        const patch = spot && cutMark(surface, { ...spot, nx: x, ny: 0, nz: z }, look, 1, 0, isBody);
        return patch && createCoat(model, this.picture.texture, [{ patch, area: look.areas[wound % look.areas.length][look.glows ? stage : Stage.Cold] }]);
    }
}
/** The number of a wound: from which side, how high, how bad, and whether it is fresh. */
function describe({ kind, nx, nz, y, born }: HitMark, now: number): number {
    const direction = (Math.round((Math.atan2(nz, nx) / (Math.PI * 2)) * DIRECTIONS) + DIRECTIONS) % DIRECTIONS;
    const isFresh = kind !== MarkKind.Blood && now - born < DRYING_SECONDS;
    return direction + DIRECTIONS * ((y > CHEST ? 1 : 0) + HEIGHTS.length * (KINDS.indexOf(kind as (typeof KINDS)[number]) + KINDS.length * (isFresh ? 1 : 0)));
}
