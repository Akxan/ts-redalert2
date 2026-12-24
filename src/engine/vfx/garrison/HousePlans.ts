import { planHouse, type HousePlan } from "@/engine/view3d/garrison/plan";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
/** Milliseconds of a frame that this may take. */
const BUDGET = 1.5;
/** They last as long as the models, the next match need not wait for them. Undefined if something went wrong with one. */
const plans = new WeakMap<LoadedModel, HousePlan | undefined>();
/** Works out how people get into every kind of house and fight from there, a little in every frame. */
export class HousePlans {
    private readonly waiting = new Map<LoadedModel, Generator<void, HousePlan>>();
    /**
     * @param isManned False if people only go in and out
     * @returns Undefined as long as it is not ready, but from now on somebody works on it
     */
    find(model: LoadedModel, isManned: boolean): HousePlan | undefined {
        if (!plans.has(model) && !this.waiting.has(model)) {
            this.waiting.set(model, planHouse(model, isManned));
        }
        return plans.get(model);
    }
    update(): void {
        if (!this.waiting.size) {
            return;
        }
        const end = performance.now() + BUDGET;
        for (const [model, steps] of this.waiting) {
            try {
                do {
                    const { done, value } = steps.next();
                    if (done) {
                        plans.set(model, value as HousePlan);
                        this.waiting.delete(model);
                        break;
                    }
                } while (performance.now() < end);
            }
            catch (error) {
                // Then people vanish at its walls, as they always did.
                console.error(`Nobody can be shown in "${model.name}"`, error);
                plans.set(model, undefined);
                this.waiting.delete(model);
            }
            if (performance.now() >= end) {
                return;
            }
        }
    }
    clear(): void {
        this.waiting.clear();
    }
}
