import type { Figure } from "@/engine/view3d/model/Figure";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { getSurface, type ModelSpot, type ModelSurface } from "@/engine/view3d/model/ModelSurface";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import type { ModelPlaces } from "../../core/ModelPlaces";
import { getCooling, getGlow, isLoose, MarkKind, type HitMark } from "../HitState";
import type { Matter } from "../matter";
import { createCoat, cutRelief, type CutMark, type PaintedPatch } from "./coats";
import type { MarkLook, MarkPicture } from "./MarkPicture";
import { Stage, type Stuff } from "./markPainters";
/** How many things can have marks at once. */
const MOST_COATS: Record<EffectsQuality, number> = {
    [EffectsQuality.Auto]: 0,
    [EffectsQuality.Minimal]: 0,
    [EffectsQuality.Low]: 16,
    [EffectsQuality.Medium]: 40,
    [EffectsQuality.High]: 80,
    [EffectsQuality.Ultra]: 140,
};
/** Work of one frame, the rest follows in the next ones. */
const PATCHES_PER_FRAME = 8;
const COATS_PER_FRAME = 2;
/** Heat from which on a mark glows, and from which on it is white. */
const WARM = 0.2;
const HOT = 0.55;
/** Frames after which nobody looks after a coat any more. */
const LOST_FRAMES = 8;
/** World units in front of a mark and behind it in which its surface is looked for: another state of a building has other walls. */
const NEAR = 14;
/** The same for marks that were made on the picture. */
const FAR = 160;
interface Coat {
    figure: Figure;
    /** What it is painted on. */
    surface: ModelSurface;
    model?: LoadedModel;
    /** Tells apart what it shows. */
    content: number;
    /** Number of the frame in which it was looked after. */
    seen: number;
    /** The marks as they were then: how many, the youngest one, and until when none of them cools down any further. */
    count: number;
    youngest?: HitMark;
    until: number;
}
interface Place extends CutMark {
    readonly surface: ModelSurface;
    /** Of the paint around it. */
    readonly color: number;
}
/** Paints the marks of hits onto the models of vehicles and buildings. They turn with the part that they are on, and are lit like it. */
export class ModelMarks {
    private readonly coats = new Map<object, Coat>();
    private readonly places = new WeakMap<HitMark, Place>();
    private version = -1;
    private frame = 0;
    private patchesLeft = 0;
    private coatsLeft = 0;
    private most = 0;
    /** There was no time in this frame for the last coat that was asked for. */
    isLate = false;
    constructor(private readonly models: ModelPlaces, private readonly picture: MarkPicture) { }
    applyQuality({ tier }: QualityProfile): void {
        this.most = MOST_COATS[tier];
    }
    get size(): number {
        return this.coats.size;
    }
    /** Call it once per frame, before anything is painted. */
    begin(): void {
        const { models, coats } = this;
        this.frame++;
        this.patchesLeft = PATCHES_PER_FRAME;
        this.coatsLeft = COATS_PER_FRAME;
        if (models.version !== this.version) {
            // The view that has shown them is gone.
            this.version = models.version;
            coats.clear();
        }
        const isFull = coats.size > this.most;
        for (const [target, { seen, figure }] of coats) {
            // A piece of a wreck stands for itself, see `WreckScars`.
            if (isFull && seen < this.frame - LOST_FRAMES || (target === figure ? !models.scarred.has(figure) : models.find(target) !== figure)) {
                this.forget(target);
            }
        }
    }
    /** Shows the marks on a figure as soon as there is time for it. */
    paint(target: object, figure: Figure, marks: readonly HitMark[], stuff: Stuff, now: number): void {
        const surface = getSurface(figure.model, figure.state, this.models.isSimple);
        let coat = this.coats.get(target);
        this.isLate = false;
        if (coat && coat.figure !== figure) {
            this.forget(target);
            coat = undefined;
        }
        if (!coat) {
            if (!marks.length || this.coats.size >= this.most) {
                return;
            }
            this.coats.set(target, (coat = { figure, surface, content: 0, seen: 0, count: 0, until: 0 }));
        }
        coat.seen = this.frame;
        if (coat.surface === surface && now < coat.until && coat.count === marks.length && coat.youngest === marks[marks.length - 1]) {
            return;
        }
        const content = describe(marks, now);
        if (coat.content === content && coat.surface === surface) {
            remember(coat, marks, now);
            return;
        }
        this.isLate = true;
        if (!this.picture.isReady || !this.coatsLeft) {
            return;
        }
        const patches: PaintedPatch[] = [];
        for (const mark of marks) {
            const look = this.picture.find(mark.kind, getStuff(mark, stuff));
            if (!look) {
                continue;
            }
            const place = this.findPlace(surface, mark, look);
            if (!place) {
                return;
            }
            const variant = mark.seed % look.areas.length, stage = look.glows ? findStage(mark, now) : Stage.Cold;
            if (place.patch) {
                // What lies along the way of a shot keeps its beginning and its end.
                patches.push({ patch: place.patch, area: look.areas[variant][stage], isMirrored: !look.isAlong && mark.seed % 7 > 3 });
            }
            if (place.scraps) {
                patches.push({ patch: place.scraps.outside, area: this.picture.findPaint(place.color) }, { patch: place.scraps.inside, area: this.picture.findBare(mark.seed, stage) });
            }
        }
        this.coatsLeft--;
        this.drop(coat);
        coat.content = content;
        coat.surface = surface;
        coat.model = patches.length ? createCoat(figure.model, this.picture.texture, patches) : undefined;
        figure.coats = coat.model && [coat.model];
        remember(coat, marks, now);
        this.isLate = false;
    }
    forget(target: object): void {
        const coat = this.coats.get(target);
        if (coat) {
            this.drop(coat);
            this.coats.delete(target);
        }
    }
    dispose(): void {
        for (const target of [...this.coats.keys()]) {
            this.forget(target);
        }
    }
    private drop({ figure, model }: Coat): void {
        if (model) {
            figure.coats = undefined;
            this.models.forget(model);
        }
    }
    /** What a mark covers, undefined if there is no time left to find out in this frame. */
    private findPlace(surface: ModelSurface, mark: HitMark, look: MarkLook): Place | undefined {
        const known = this.places.get(mark);
        if (known?.surface === surface) {
            return known;
        }
        if (!this.patchesLeft) {
            return undefined;
        }
        this.patchesLeft--;
        const spot = settle(surface, mark);
        const place = { surface, color: spot?.paint?.color ?? 0, ...spot && cutRelief(surface, spot, look, mark.size, mark.turn, mark.seed, mark.way) };
        this.places.set(mark, place);
        return place;
    }
}
/** What pictures a material needs. Sheets of a building open into its rooms, those of a vehicle do not. */
const STUFFS: Record<Matter, Stuff> = {
    armour: "hull", sheet: "thin", track: "hull", rubber: "rubber", glass: "glass", cloth: "cloth", wood: "wood", bark: "wood", brick: "brick", concrete: "concrete", plaster: "plaster", tile: "tile",
    earth: "earth", leaf: "wood",
};
/** @param whole What the target is made of for the most part */
export function getStuff({ matter, kind }: HitMark, whole: Stuff): Stuff {
    const isWide = kind === MarkKind.Hole || kind === MarkKind.Gap || kind === MarkKind.Crack;
    return !matter ? whole : matter === "sheet" && whole !== "hull" && isWide ? "steel" : STUFFS[matter];
}
/** The place on a surface where a mark lies, seen from outside. */
function settle(surface: ModelSurface, { x, y, z, nx, ny, nz, piece }: HitMark): ModelSpot | undefined {
    const way = piece === undefined ? FAR : NEAR;
    const found = surface.cast({ x: x + nx * way, y: y + ny * way, z: z + nz * way }, { x: -nx, y: -ny, z: -nz }, { reach: way * 2, isSolid: (part) => surface.isFirm(part) });
    return found && { ...found, nx, ny, nz };
}
function findStage(mark: HitMark, now: number): Stage {
    const glow = getGlow(mark, now);
    return glow > HOT ? Stage.Hot : glow > WARM ? Stage.Warm : Stage.Cold;
}
/** Until one of these marks comes, goes or cools down, nothing changes on this coat. */
function remember(coat: Coat, marks: readonly HitMark[], now: number): void {
    coat.count = marks.length;
    coat.youngest = marks[marks.length - 1];
    coat.until = Infinity;
    for (const mark of marks) {
        const warm = getCooling(mark, WARM), hot = getCooling(mark, HOT), next = hot > now ? hot : warm;
        if (next > now && next < coat.until) {
            coat.until = next;
        }
    }
}
/** A number that changes with what is to be seen of the marks. */
function describe(marks: readonly HitMark[], now: number): number {
    let content = 1;
    for (const mark of marks) {
        if (!isLoose(mark) || mark.kind === MarkKind.Leak) {
            content = (Math.imul(content, 31) + mark.seed * 3 + (mark.heat > 0 ? findStage(mark, now) : 0)) | 0;
        }
    }
    return content;
}
