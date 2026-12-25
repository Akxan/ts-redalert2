import { planHouse, type HousePlan } from "@/engine/view3d/garrison/plan";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
/** Milliseconds of a frame that this may take: if somebody is on his way to a house, and if there is time. */
const HURRY = 3;
const LEISURE = 0.6;
/** They last as long as the models, the next match need not wait for them. Undefined if something went wrong with one. */
const plans = new WeakMap<LoadedModel, HousePlan | undefined>();
/** Works out how people get into every kind of house and fight from there, a little in every frame. */
export class HousePlans {
    /** Undefined as long as its paint is being read. */
    private readonly waiting = new Map<LoadedModel, Generator<void, HousePlan> | undefined>();
    /** Those of them to which somebody is on his way. */
    private readonly urgent = new Set<LoadedModel>();
    /**
     * @param isManned False if people only go in and out
     * @returns Undefined as long as it is not ready, but from now on somebody works on it
     */
    find(model: LoadedModel, isManned: boolean): HousePlan | undefined {
        if (!plans.has(model) && !this.waiting.has(model)) {
            void this.begin(model, isManned);
        }
        if (this.waiting.has(model)) {
            this.urgent.add(model);
        }
        return plans.get(model);
    }
    /** Works a house out before anybody needs it, one after the other. */
    foresee(model: LoadedModel, isManned: boolean): void {
        if (!this.waiting.size && !plans.has(model)) {
            void this.begin(model, isManned);
        }
    }
    update(): void {
        if (!this.waiting.size) {
            return;
        }
        const { urgent } = this, end = performance.now() + (urgent.size ? HURRY : LEISURE);
        for (const [model, steps] of this.waiting) {
            if (!steps || urgent.size && !urgent.has(model)) {
                continue;
            }
            try {
                do {
                    const { done, value } = steps.next();
                    if (done) {
                        this.settle(model, value as HousePlan);
                        break;
                    }
                } while (performance.now() < end);
            }
            catch (error) {
                this.giveUp(model, error);
            }
            if (performance.now() >= end) {
                return;
            }
        }
    }
    clear(): void {
        this.waiting.clear();
        this.urgent.clear();
    }
    private async begin(model: LoadedModel, isManned: boolean): Promise<void> {
        this.waiting.set(model, undefined);
        try {
            const paint = await model.source.readPaint?.();
            if (!paint) {
                throw new Error("No file to read its paint from");
            }
            // The match may be over by now.
            if (this.waiting.has(model)) {
                this.waiting.set(model, planHouse(model, isManned, paint));
            }
        }
        catch (error) {
            this.giveUp(model, error);
        }
    }
    /** Then people vanish at its walls, as they always did. */
    private giveUp(model: LoadedModel, error: unknown): void {
        console.error(`Nobody can be shown in "${model.name}"`, error);
        this.settle(model, undefined);
    }
    private settle(model: LoadedModel, plan: HousePlan | undefined): void {
        plans.set(model, plan);
        this.waiting.delete(model);
        this.urgent.delete(model);
    }
}
