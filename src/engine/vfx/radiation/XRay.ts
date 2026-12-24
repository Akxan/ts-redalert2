import type { Figure } from "@/engine/view3d/model/Figure";
import type { ModelPlaces } from "../core/ModelPlaces";
import type { VfxRandom } from "../core/VfxRandom";
import { litThrough } from "./litThrough";
const BONES = "SKELETON";
/** Seconds that somebody is lit through, how long at a time one sees his bones, and how long himself in between. */
const SECONDS = 0.5;
const SHOWN = [0.05, 0.12] as const;
const HIDDEN = [0.03, 0.09] as const;
/** More than nothing: then the bones glow all over, see `Figure.withered`. */
const TRACE = 0.004;
interface Lit {
    readonly unit: object;
    readonly figure: Figure;
    readonly bones: Figure;
    readonly version: number;
    left: number;
    /** Seconds until it changes. */
    clock: number;
}
/** Whoever survives the ray of a desolator is lit through by it: his bones flicker in it for a blink. */
export class XRay {
    private readonly lit: Lit[] = [];
    constructor(private readonly models: ModelPlaces, private readonly random: VfxRandom) { }
    /** @param dt Match seconds */
    update(dt: number): void {
        const { lit, models, random } = this;
        if (litThrough.size) {
            litThrough.forEach((unit) => this.begin(unit));
            litThrough.clear();
        }
        for (let i = lit.length - 1; i >= 0; i--) {
            const one = lit[i], { figure, bones, unit } = one;
            one.left -= dt;
            one.clock -= dt;
            // If he is dead by now, others have his figure.
            if (one.left <= 0 || models.find(unit) !== figure) {
                this.end(one);
                lit.splice(i, 1);
                continue;
            }
            if (one.clock <= 0) {
                figure.isReplaced = !figure.isReplaced;
                const [least, most] = figure.isReplaced ? SHOWN : HIDDEN;
                one.clock = random.range(least, most);
            }
            bones.isVisible = figure.isReplaced && figure.isVisible;
            if (bones.isVisible) {
                bones.place.copy(figure.place);
                bones.turn.copy(figure.turn);
                bones.scale = figure.scale;
                bones.pose.matrices.set(figure.pose.matrices);
                bones.pose.needsUpload = true;
            }
        }
    }
    clear(): void {
        this.lit.forEach((one) => this.end(one));
        this.lit.length = 0;
        litThrough.clear();
    }
    private begin(unit: object): void {
        const { lit, models } = this, known = lit.find((one) => one.unit === unit), figure = models.find(unit);
        if (known) {
            known.left = SECONDS;
            return;
        }
        const bones = figure?.isInView ? models.make(BONES) : undefined;
        if (!figure || !bones) {
            return;
        }
        if (bones.model.def.parts.length !== figure.model.def.parts.length) {
            // An animal, or somebody with other parts than most.
            models.remove(bones);
            return;
        }
        bones.isVisible = false;
        bones.taint = 1;
        bones.withered = TRACE;
        bones.flash = 0.35;
        lit.push({ unit, figure, bones, version: models.version, left: SECONDS, clock: 0 });
    }
    private end({ figure, bones, version }: Lit): void {
        figure.isReplaced = false;
        this.models.remove(bones, version);
    }
}
