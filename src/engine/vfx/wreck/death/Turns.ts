import type { Figure } from "@/engine/view3d/model/Figure";
import type { ModelPlaces } from "../../core/ModelPlaces";
import type { ObjectLook } from "../art/ArtSource";
/** Work for one frame. */
const PER_FRAME = 1;
interface Waiting {
    cost: number;
    /** On the clock of the match. */
    due: number;
    /** Shows it until then. */
    figure: Figure;
    version: number;
    run: (figure?: Figure) => void;
}
/**
 * One bomb can take half a base in a single moment, and to break a model into pieces takes a while. So only a few things begin
 * to break in the same frame, the others stand there for some frames more. Nobody sees that, a stop of the picture everybody does.
 */
export class Turns {
    /** Whatever is due first comes first. */
    private waiting: Waiting[] = [];
    private spent = 0;
    private time = 0;
    constructor(private readonly models: ModelPlaces) { }
    get count(): number {
        return this.waiting.length;
    }
    /**
     * @param cost Share of what a frame can do
     * @param delay Seconds that it still stands, because what kills it has a way to go
     */
    take<T extends { look?: ObjectLook }>(death: T, cost: number, run: (death: T) => void, delay = 0): void {
        const { look } = death, { models, waiting } = this;
        const isBusy = delay > 0 || waiting.length > 0 || this.spent + cost > PER_FRAME + 0.01;
        const figure = isBusy && look?.figure && models.show(look.figure.model);
        if (!figure) {
            this.spent += cost;
            run(death);
            return;
        }
        copyLook(look.figure!, figure);
        const due = this.time + delay, next = waiting.findIndex((other) => other.due > due);
        waiting.splice(next < 0 ? waiting.length : next, 0, { cost, due, figure, version: models.version, run: (figure) => run({ ...death, look: { ...look, figure } }) });
    }
    /** Once in every frame, after everything that died before it. */
    update(dt: number): void {
        this.time += dt;
        while (this.waiting.length && this.waiting[0].due <= this.time && this.spent + this.waiting[0].cost <= PER_FRAME + 0.01) {
            const { cost, figure, version, run } = this.waiting.shift()!;
            this.spent += cost;
            // After a change of the view there is no model any more.
            run(version === this.models.version ? figure : undefined);
            this.models.remove(figure, version);
        }
        this.spent = 0;
    }
    clear(): void {
        this.waiting.forEach(({ figure, version }) => this.models.remove(figure, version));
        this.waiting.length = 0;
    }
}
function copyLook(from: Figure, to: Figure): void {
    const { scale, state, team, rust, soot, mud, snow, ice, wet, dust, built, hasPower, isVisible } = from;
    Object.assign(to, { scale, state, team, rust, soot, mud, snow, ice, wet, dust, built, hasPower, isVisible });
    to.place.copy(from.place);
    to.turn.copy(from.turn);
    if (from.hasOwnPose) {
        to.pose.matrices.set(from.pose.matrices);
    }
}
